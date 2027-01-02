// What using each of the newer items does: salt, crowbar, soul candle, hand warmer, air freshener, walkie-talkie, old
// sheet, duct tape, smoke bomb and bandage. The older ten are in items.js and salts.js.
//
// `useKind` runs twice in co-op: on the player's own machine, for the feedback and to say no at once, and then on the host
// with that player's place and heading, which is the only run that changes the world (`authority`).
import {
  HAND_WARMER_SECONDS, ITEMS, SHEET_SECONDS, spendUse, usesLeft,
} from './inventory.js';
import { applyThrownHit, cooldownStunScale } from './monsters/hits.js';
import { coverNearBodies } from './monsters/infected.js';
import { noteRevive } from './progression/runStats.js';
import { fillStamina, maxStaminaOf } from './stamina.js';

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const ahead = (who, metres) => ({ x: who.x - Math.sin(who.yaw) * metres, z: who.z - Math.cos(who.yaw) * metres });

export const SWING = {
  /** Seconds into the swing during which the bar can connect. Outside it, a grab goes through. */
  from: 0.18,
  to: 0.36,
  /** Seconds before another swing, landed or not. */
  recovery: 1.1,
  reach: 1.9,
  /** Cosine of the half angle it has to be aimed within. */
  aim: 0.82,
  stun: 2.5,
  knockback: 2.5,
  /** How far a miss carries, in metres. */
  missNoise: 20,
};
/** With a threat this close the crowbar is swung. Further off, it is a tool. */
const THREAT_NEAR = 5;
const REACH = 2.4;
const REVIVE_REACH = 2.4;
const LOOKING_DOWN = -0.7;

export const isNewItem = (kind) => Object.hasOwn(USES, kind ?? '');

/**
 * The passage in front of someone: a walkable cell with something solid on both sides of it. Null if there is none, or it
 * is the exit, or anyone or anything is standing in it.
 */
export function doorwayAhead(game, who) {
  const { level } = game;
  for (const metres of [1.4, 2.2]) {
    const spot = ahead(who, metres);
    const cell = level.cellAt(spot.x, spot.z);
    if (!cell || cell === level.cellAt(who.x, who.z)) continue;
    if (level.blocksMovement(cell) || cell.char === 'X') return null;
    const solid = (dr, dc) => level.blocksMovement(level.at(cell.row + dr, cell.col + dc));
    const across = solid(0, -1) && solid(0, 1) && !solid(-1, 0) && !solid(1, 0);
    const along = solid(-1, 0) && solid(1, 0) && !solid(0, -1) && !solid(0, 1);
    if (!across && !along) continue;
    if (game.threats().some((threat) => !threat.bodiless && between(threat, cell) < 1.6)) return null;
    const taken = game.activeItems.active.some((item) => ['ducttape', 'crowbar'].includes(item.kind) && !item.vent && between(item.mesh.position, cell) < 1);
    return taken ? null : { x: cell.x, z: cell.z, yaw: across ? 0 : Math.PI / 2 };
  }
  return null;
}

/** The nearest reflective surface in reach that is still open, with the Stray that uses it. */
function surfaceNear(game, who) {
  for (const threat of game.wildcards ?? []) {
    const surface = !threat.banished && threat.surfaceNear?.(who, REACH);
    if (surface) return { threat, surface };
  }
  return null;
}

/** The other person lying down within reach, as a co-op id. */
function downedNear(game, who) {
  const { coop } = game;
  if (!coop?.active) return null;
  const down = [...coop.remotes.values()].filter((remote) => remote.downed).map((remote) => ({ id: remote.id, name: remote.name, at: remote.at }));
  if (coop.downed && who !== game.player) down.push({ id: coop.playerId, name: coop.localName, at: game.player });
  return down.filter(({ at }) => between(at, who) < REVIVE_REACH).sort((a, b) => between(a.at, who) - between(b.at, who))[0] ?? null;
}

function facing(who, thing) {
  const distance = between(who, thing) || 1;
  return (-(thing.x - who.x) * Math.sin(who.yaw) - (thing.z - who.z) * Math.cos(who.yaw)) / distance;
}

/** Another carried item that has been used but not used up. */
function wornGear({ slots, charges, selected }) {
  return slots.findIndex((kind, i) => i !== selected && kind && kind !== 'bandage' && ITEMS[kind].uses && usesLeft(slots, charges, i) < ITEMS[kind].uses);
}

const compass = (who, thing) => {
  const turn = wrapAngle(Math.atan2(-(thing.x - who.x), -(thing.z - who.z)) - who.yaw);
  if (Math.abs(turn) < Math.PI / 4) return 'ahead';
  if (Math.abs(turn) > (Math.PI * 3) / 4) return 'behind you';
  return turn > 0 ? 'to your left' : 'to your right';
};

/**
 * `trusted` is the host redoing what a teammate's own machine has already allowed.
 * Each returns 'spend', 'keep' (it did something but costs nothing yet), or a line saying why not.
 */
const USES = {
  salt({ game, who, authority, say, place }) {
    game.audio.burst({ at: who, duration: 0.5, freq: 4200, type: 'highpass', gain: 0.5, attack: 0.08 });
    if (authority) {
      const spot = game.level.canWalk(who.x, who.z, ahead(who, 0.9).x, ahead(who, 0.9).z, 0.25) ? ahead(who, 0.9) : who;
      place('salt', spot);
      for (const threat of game.threats()) threat.onSalt?.(spot, who);
    }
    say('Salt down. It won’t cross that for a while.', 2.5);
    return 'spend';
  },

  crowbar({ game, who, authority, say, place }) {
    if (who.swing) return '';
    const near = game.threats().some((threat) => between(threat, who) < THREAT_NEAR && !threat.bodiless);
    if (!near) {
      const locker = game.level.lockers.find((entry) => entry.locked && between(entry, who) < REACH);
      if (locker) {
        if (authority) {
          locker.locked = false;
          game.lockerNoise(locker);
        }
        say('The lock gives.', 2);
        return 'spend';
      }
      const glass = surfaceNear(game, who);
      if (glass) {
        game.audio.shatter(glass.surface);
        if (authority) {
          glass.threat.closeSurface(glass.surface, 'smashed');
          game.makeNoise(glass.surface.x, glass.surface.z, 40);
        }
        say('Nothing is coming out of that one.', 2.5);
        return 'spend';
      }
      const door = doorwayAhead(game, who);
      if (door) {
        if (authority) place('crowbar', door, { yaw: door.yaw });
        game.audio.burst({ at: door, duration: 0.2, freq: 700, type: 'bandpass', gain: 2, echo: 0.6 });
        say('Wedged. It will hold for a bit.', 2.5);
        return 'spend';
      }
    }
    who.swing = { t: 0, struck: false };
    game.audio.burst({ at: who, duration: 0.3, freq: 500, sweepTo: 1300, type: 'bandpass', q: 1.5, gain: 1.4, attack: 0.12 });
    return 'keep';
  },

  soulcandle({ game, who, authority, say, place }) {
    if (authority) place('soulcandle', ahead(who, 0.6));
    game.audio.burst({ at: who, duration: 0.35, freq: 2600, type: 'highpass', gain: 0.5, attack: 0.02 });
    say('The flame leans, as if something breathed on it.', 3);
    return 'spend';
  },

  handwarmer({ game, who, trusted, say }) {
    if (!trusted && who.handWarmFor > 5) return 'Still warm.';
    who.handWarmFor = HAND_WARMER_SECONDS;
    game.audio.burst({ at: who, duration: 0.08, freq: 1500, type: 'bandpass', q: 3, gain: 0.7 });
    say('Warmth, for now.', 2);
    return 'spend';
  },

  airfreshener({ game, who, authority, say, place }) {
    if (authority) place('airfreshener', who);
    game.audio.burst({ at: who, duration: 0.7, freq: 5200, type: 'highpass', gain: 0.8, attack: 0.03 });
    say('Your trail ends here.', 2.5);
    return 'spend';
  },

  walkietalkie({ game, who, authority, say }) {
    game.audio.burst({ at: who, duration: 0.25, freq: 2200, type: 'bandpass', q: 1.2, gain: 0.9 });
    if (authority) {
      game.makeNoise(who.x, who.z, 8);
      if (game.threats().some((threat) => threat.exposeCall?.(who))) return 'spend';
    }
    const mates = [...(game.coop?.active ? game.coop.remotes.values() : [])].filter((remote) => remote !== who && remote.living);
    if (mates.length) {
      say(mates.map((mate) => `${mate.name}: ${Math.round(between(mate, who))} m ${compass(who, mate)}`).join('  ·  '), 4);
      return 'spend';
    }
    const close = Math.min(...game.threats().map((threat) => threat.distanceTo(who)));
    const loud = Math.max(0.15, 1 - close / 30);
    game.audio.burst({ at: who, duration: 1.2, freq: 1500, type: 'bandpass', q: 0.8, gain: 1.6 * loud, attack: 0.1 });
    say(close < 8 ? 'The static roars. It is right here.' : close < 18 ? 'Heavy static. Something is not far off.' : 'Thin static. Nothing close.', 3);
    return 'spend';
  },

  sheet({ game, who, authority, trusted, say, place }) {
    if (authority && game.monster?.kind === 'patientzero' && game.infected) {
      const covered = coverNearBodies(game.infected, who);
      if (covered) {
        game.audio.burst({ at: who, duration: 0.4, freq: 600, sweepTo: 300, type: 'lowpass', gain: 1, attack: 0.1 });
        say('Covered. It will not rise for a while.', 3);
        return 'spend';
      }
    }
    const glass = surfaceNear(game, who);
    if (glass) {
      const { x, z, dx, dz } = glass.surface;
      if (authority) {
        place('sheet', { x: x - dx * 0.06, z: z - dz * 0.06 }, { yaw: Math.atan2(-dx, -dz) });
        glass.threat.closeSurface(glass.surface, 'covered');
      }
      game.audio.burst({ at: who, duration: 0.4, freq: 600, sweepTo: 300, type: 'lowpass', gain: 1.2, attack: 0.1 });
      say('Covered. Whatever was in there can’t use it now.', 3);
      return 'spend';
    }
    if (!trusted && who.sheetFor > 3) return 'You are already under it.';
    who.sheetFor = SHEET_SECONDS;
    game.audio.burst({ at: who, duration: 0.4, freq: 600, sweepTo: 300, type: 'lowpass', gain: 1, attack: 0.1 });
    say('Under the sheet. Don’t move.', 3);
    return 'spend';
  },

  ducttape({ game, who, authority, say, place, pockets }) {
    const worn = wornGear(pockets);
    const patch = () => {
      const kind = pockets.slots[worn];
      pockets.charges[worn] = usesLeft(pockets.slots, pockets.charges, worn) + 1;
      if (pockets.charges[worn] >= ITEMS[kind].uses) pockets.charges[worn] = null;
      say(`Patched up: ${ITEMS[kind].label}.`, 2.5);
    };
    game.audio.burst({ at: who, duration: 0.4, freq: 1800, sweepTo: 2600, type: 'bandpass', q: 1.5, gain: 1.4 });
    if (worn >= 0 && who.pitch < LOOKING_DOWN) {
      patch();
      return 'spend';
    }
    const door = doorwayAhead(game, who);
    if (door) {
      if (authority) place('ducttape', door, { yaw: door.yaw });
      say('Taped shut. You can still duck through; it can’t.', 3);
      return 'spend';
    }
    const wall = ahead(who, 1.4);
    if (game.monster.kind === 'crawler' && game.level.blocksSight(game.level.cellAt(wall.x, wall.z))) {
      if (game.worldEffects.ventSealedAt(who, 3)) return 'These vents are taped already.';
      if (authority) {
        place('ducttape', ahead(who, 0.75), { yaw: Math.round(who.yaw / (Math.PI / 2)) * (Math.PI / 2), vent: true });
        game.monster.grate = null;
      }
      say('The vents here are sealed.', 2.5);
      return 'spend';
    }
    if (worn < 0) return 'Face a doorway to tape it shut.';
    patch();
    return 'spend';
  },

  bandage({ game, who, authority, trusted, say }) {
    const patient = downedNear(game, who);
    if (patient) {
      if (authority) {
        noteRevive(game, who.id ?? game.coop.playerId);
        game.coop._revive(patient.id);
      }
      say(`${patient.name} is back on their feet.`, 3);
      return 'spend';
    }
    const hurt = who.infection > 0.05 || (who.stamina ?? maxStaminaOf(who)) < maxStaminaOf(who) * 0.9 || (who.lungs ?? 1) < 0.9 || who.exhausted;
    if (!trusted && !hurt) return 'You don’t need it yet.';
    Object.assign(who, { infection: 0, exhausted: false, lungs: 1, rotSlow: 1 });
    fillStamina(who);
    if (who.perkMods?.fieldMedic) who.medicRegenFor = 10;
    say(who.perkMods?.fieldMedic ? 'Better. Your hands stay steady for a bit.' : 'Better.', 2);
    game.audio.burst({ at: who, duration: 0.3, freq: 1200, sweepTo: 700, type: 'bandpass', gain: 0.7 });
    return 'spend';
  },
};
// Thrown, so ActiveItems does the rest once it lands.
USES.smokebomb = ({ game, authority, throwIt }) => {
  game.audio.throwBottle();
  if (authority) throwIt();
  return 'spend';
};

/** Puts a used item into play. It is dressed for what it does there by worldEffects.js. */
function placer(game) {
  return (kind, { x, z }, extra = {}) => {
    const item = game.activeItems.add({ kind, x, y: game.level.heightAt(x, z) + 0.01, z });
    Object.assign(item, extra);
    game.activeItems.land(item);
  };
}

/** Solo, or the player's own machine in co-op. Returns true if it was used, so the host can be told. */
export function useNewItem(game, deny) {
  const { player } = game;
  const { inventory } = player;
  const kind = inventory.current;
  const authority = !game.coop?.active || game.coop.isHost;
  const result = USES[kind]({
    game, who: player, authority, pockets: inventory, place: placer(game),
    say: (text, seconds) => game.hud.say(text, seconds),
    throwIt: () => game.activeItems.throwItem(kind),
  });
  if (result === 'spend') spendUse(inventory.slots, inventory.charges, inventory.selected);
  else if (result !== 'keep') {
    deny(result);
    return false;
  }
  return true;
}

/** Host: the same for a teammate. Their own machine has already told them how it went. */
export function useNewItemFor(game, remote, slot, kind) {
  const { x, z } = remote.at;
  // Reads come from where the host has them; anything written lands on the teammate themselves.
  const who = new Proxy(remote, {
    get: (target, key) => (key === 'x' ? x : key === 'z' ? z : key === 'yaw' ? target.aim : target[key]),
  });
  const pockets = { slots: remote.inventory, charges: remote.charges, selected: slot };
  const result = USES[kind]({
    game, who, authority: true, trusted: true, pockets, place: placer(game), say() {}, throwIt: () => game.throwFor(remote, kind),
  });
  if (result === 'spend') spendUse(remote.inventory, remote.charges, slot);
}

// ---------------------------------------------------------------- the swing

/** Advances every crowbar swing. Only the host or a solo game lets one connect. */
export function tickSwings(game, dt) {
  const { player, coop } = game;
  const authority = !coop?.active || coop.isHost;
  tickSwing(game, player, player, dt, authority, () => {
    const i = player.inventory.current === 'crowbar' ? player.inventory.selected : player.inventory.slots.indexOf('crowbar');
    if (i >= 0) spendUse(player.inventory.slots, player.inventory.charges, i);
  });
  if (!authority) return;
  for (const remote of coop?.remotes?.values() ?? []) {
    tickSwing(game, remote, { ...remote.at, yaw: remote.aim, id: remote.id }, dt, true, () => {
      const i = remote.inventory.indexOf('crowbar');
      if (i >= 0) spendUse(remote.inventory, remote.charges, i);
    });
  }
}

function tickSwing(game, owner, at, dt, authority, spend) {
  const { swing } = owner;
  if (!swing) return;
  const before = swing.t;
  const closes = SWING.from + (SWING.to - SWING.from) * (game.perkMods?.crowbarWindowMul ?? 1);
  swing.t += dt;
  if (authority && !swing.struck && swing.t >= SWING.from && before <= closes) {
    const target = game.threats().find((threat) => !threat.bodiless && between(threat, at) < SWING.reach
      && facing(at, threat) > SWING.aim && (threat.throughWalls || game.level.canSee(at.x, at.z, threat.x, threat.z)));
    if (target) {
      swing.struck = true;
      strike(game, target, at);
      spend();
    } else if (swing.t > closes) {
      swing.struck = true;
      game.makeNoise(at.x, at.z, SWING.missNoise);
      game.audio.burst({ at, duration: 0.12, freq: 1700, type: 'bandpass', q: 5, gain: 1.4, echo: 0.8 });
    }
  }
  if (swing.t >= SWING.recovery) owner.swing = null;
}

/** Knocks a threat back and stuns it. It has to be close and about to grab someone, so there is no cooldown to wait out. */
export function strike(game, threat, from) {
  const away = Math.atan2(threat.x - from.x, threat.z - from.z);
  for (let moved = 0; moved < SWING.knockback; moved += 0.25) {
    const next = { x: threat.x + Math.sin(away) * 0.25, z: threat.z + Math.cos(away) * 0.25 };
    if (!game.level.canWalk(threat.x, threat.z, next.x, next.z, 0.3)) break;
    Object.assign(threat, next);
  }
  const stun = (threat.wildcard ? SWING.stun + 1 : SWING.stun) * cooldownStunScale(threat, game);
  applyThrownHit(threat, 'crowbar', stun, { at: { x: threat.x, z: threat.z }, game });
}
