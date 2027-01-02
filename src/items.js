// Extra consumables: placement from the current map, models, and what using each item does.
// Map legend: O bottle, B battery, N music box, A adrenaline.
// Marked items sit on tables/workbenches. Everything else is rolled into searchable containers (src/loot).
import * as THREE from 'three';
import { ITEM_NAMES, SET_SNARE_SCALE, buildPickup } from './itemModels.js';
import { CELL, SIDES } from './level.js';
import {
  ADRENALINE_SECONDS, BATTERY_CHARGE, FLARE_RANGE, FLARE_SECONDS, ITEMS, MIRROR_SECONDS, MUSIC_BOX_LURE,
  MUSIC_BOX_RANGE, MUSIC_BOX_SECONDS, SOUND_GRENADE_RANGE,
  SOUND_GRENADE_SECONDS, WORK_LAMP_RANGE, WORK_LAMP_SECONDS,
} from './inventory.js';
import { tryHitThreats } from './monsters/hits.js';
import {
  SNARE_HOLD_SECONDS, SNARE_WILDCARD_HOLD_SECONDS, animateSnareClamp, trySnareThreats,
} from './snareTrap.js';
import { applySalts, shatterSalts } from './salts.js';
import { fillStamina } from './stamina.js';
import { isNewItem, useNewItem } from './itemUse.js';
import { dressPlaced, runPlaced } from './worldEffects.js';
import { lookupInherited } from './monsters/families.js';

/** Relative loot weight for a counter item when its monster or Stray is on the map. Never a guarantee. */
export const COUNTER_WEIGHT = 1.5;

/**
 * Counter items per monster. Presence raises those items' spawn weight by COUNTER_WEIGHT.
 * Repeat listings in one entry do not stack. stockSpecials no longer places these as guaranteed loot.
 */
export const SPECIALS = {
  watcher: ['musicbox', 'soundgrenade', 'bottle', 'salts'],
  hollow: ['soundgrenade', 'musicbox', 'bottle', 'mirror'],
  // Salt and Flare are a 1.5× loot weight on Patient Zero maps, not a guarantee.
  patientzero: [],
  still: ['flare', 'battery', 'mirror', 'worklamp'],
  crawler: ['snare', 'bottle', 'musicbox', 'flare'],
  mimic: ['mirror', 'soundgrenade', 'bottle', 'salts'],
  tally: ['adrenaline', 'battery', 'musicbox', 'salts'],
  moth: ['flare', 'worklamp', 'battery', 'bottle'],
  lantern: ['flare', 'worklamp', 'battery', 'bottle'],
  twins: ['mirror', 'salts', 'flare', 'soundgrenade'],
  understudy: ['bottle', 'snare', 'smokebomb', 'adrenaline'],
  lullaby: ['musicbox', 'soundgrenade', 'bottle', 'adrenaline'],
  // Counters are not guaranteed. Special spots roll as ordinary loot, with salts and sheet weighted up.
  anesthetist: [],
  taxidermist: ['worklamp', 'bottle', 'flare', 'mirror'],
  grinner: ['salts', 'mirror', 'battery', 'flare'],
  wraith: ['salt', 'soulcandle', 'bottle', 'salts'],
  mourner: ['airfreshener', 'smokebomb', 'bottle', 'adrenaline'],
  cold: ['soulcandle', 'flare', 'adrenaline', 'battery'],
  inquisitor: ['soundgrenade', 'snare', 'bottle', 'bandage'],
  sleeper: ['musicbox', 'snare', 'smokebomb', 'crowbar'],
  rot: ['salt', 'flare', 'bandage', 'flare'],
  echo: ['mirror', 'salts', 'smokebomb', 'adrenaline'],
  wendigo: ['flare', 'snare', 'bottle', 'adrenaline'],
  shuck: ['salts', 'mirror', 'flare', 'smokebomb'],
  gashadokuro: ['bottle', 'snare', 'crowbar', 'smokebomb'],
  // Wildcards / tests
  hunger: ['bottle', 'salts'],
  hostess: ['soundgrenade', 'bottle'],
  collector: ['soundgrenade', 'bottle'],
  tenant: ['soundgrenade', 'bottle'],
  warden: ['crowbar', 'ducttape'],
  faceless: ['bottle', 'flare'],
  hush: ['musicbox', 'soundgrenade'],
  shadow: ['salts', 'battery'],
  puppeteer: ['bottle', 'mirror'],
  swarm: ['flare', 'worklamp'],
};
const SPECIAL_SPOTS = 4;
/** Counter items whose spawn weight rises when that Stray is on the map. Not guaranteed. */
export const STRAY_COUNTERS = {
  warden: 'crowbar',
  caller: 'walkietalkie', reflection: 'sheet', illusioner: 'salt',
  llorona: ['musicbox', 'salt'], kuchisake: 'mirror', domovoi: 'salt', hungryghost: 'soulcandle',
  banshee: 'sheet', krasue: 'salt', jorogumo: 'flare', kappa: 'bottle',
};

function addCounterKinds(into, entry) {
  const list = Array.isArray(entry) ? entry : (entry ? [entry] : []);
  for (const kind of list) if (kind) into.add(kind);
}

/** Unique counter kinds for the monsters present. Two monsters boosting the same item still apply 1.5× once. */
export function counterKindsFor(mainKind, strayIds = [], extraMainIds = []) {
  const kinds = new Set();
  const mains = [mainKind, ...(extraMainIds ?? [])].filter(Boolean);
  for (const id of mains) addCounterKinds(kinds, lookupInherited(SPECIALS, id, null));
  // Patient Zero lists no guaranteed counters; its Salt and Flare still get the 1.5× weight.
  if (mains.includes('patientzero')) { kinds.add('salt'); kinds.add('flare'); }
  // The Anesthetist lists no guaranteed counters; its Smelling Salts and Old Sheet still get the 1.5× weight.
  if (mains.includes('anesthetist')) { kinds.add('salts'); kinds.add('sheet'); }
  for (const id of strayIds ?? []) {
    addCounterKinds(kinds, lookupInherited(SPECIALS, id, null));
    addCounterKinds(kinds, lookupInherited(STRAY_COUNTERS, id, null));
  }
  return kinds;
}
/** A missed or misused grenade is as loud as breaking glass. */
const GRENADE_NOISE = 45;

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function nearestSurvivor(game, at, range) {
  const coop = game.coop;
  const list = coop?.livingSurvivors?.() ?? [game.player];
  let best = null;
  let bestD = range;
  for (const s of list) {
    if (!s || s.downed || s.escaped) continue;
    const d = distance(s, at);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/** Marked map cells only — no random floor fills. Specials are stocked into containers. */
export function extraItemSpawns(level, existing = []) {
  const spawns = [];
  for (const kind of Object.keys(ITEMS)) {
    const marker = ITEMS[kind].marker;
    if (!marker) continue;
    for (const cell of level.find(marker)) spawns.push({ kind, cell, onFurniture: true });
  }
  const starts = level.find('S');
  const start = starts[0];
  const walked = new Map([[start, 0]]);
  const queue = [start];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.step(cell, dr, dc);
      if (level.blocksMovement(next) || walked.has(next)) continue;
      walked.set(next, walked.get(cell) + 1);
      queue.push(next);
    }
  }
  const exits = level.find('X');
  const fixed = [
    ...existing.map((item) => level.cellAt(item.x, item.z)),
    ...exits, ...level.find('SPMH'),
    ...level.lockers.map((locker) => locker.front),
  ];
  const candidates = level.floor.filter((cell) => cell.char === '.' && walked.has(cell)
    && walked.get(cell) >= 2
    && SIDES.some(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#')
    && !fixed.some((spot) => distance(spot, cell) < CELL * 1.5));
  for (let i = 0; i < SPECIAL_SPOTS; i++) {
    if (!candidates.length) break;
    const [cell] = candidates.splice(Math.min(i * 3, candidates.length - 1), 1);
    spawns.push({ kind: 'special', cell, inContainer: true });
  }
  return spawns;
}

/** Every item in itemModels.js, including the ones with no pickup marker or use yet. */
export const BUILDERS = Object.fromEntries(Object.keys(ITEM_NAMES).map((kind) => [kind, () => buildPickup(kind)]));
/** These light up once they are in play. */
const LIT_IN_PLAY = ['flare', 'worklamp'];

export function itemMesh(kind) {
  return BUILDERS[kind]?.() ?? null;
}

/** Items that stay in play after they are used. The rest take effect at once. */
export const DEPLOYABLE = [
  'soundgrenade', 'musicbox', 'flare', 'snare', 'worklamp',
  'salt', 'crowbar', 'soulcandle', 'airfreshener', 'sheet', 'ducttape',
];
/** Everything that flies through the air and can score a direct hit. */
export const THROWABLE = [
  'bottle', 'soundgrenade', 'musicbox', 'flare', 'worklamp', 'smokebomb',
];
/** Self-use items: the use key applies the effect instead of throwing. */
export const SELF_USE = ['battery', 'adrenaline', 'salts', 'mirror'];

/** Called at the end of World.buildItems. Marked loot sits on a table or bench — never on bare floor. */
export function addExtraItems(world, add) {
  for (const { kind, cell, onFurniture, inContainer } of extraItemSpawns(world.level, world.items)) {
    if (kind === 'special' || inContainer || !onFurniture) continue;
    const mesh = itemMesh(kind);
    if (!mesh) continue;
    const y = kind === 'worklamp' ? 0.88 : 0.82;
    add(kind, mesh, cell.x, y, cell.z);
    const item = world.items.at(-1);
    item.onFurniture = true;
  }
}

/**
 * Former special-spot guarantee. Counters now roll as ordinary loot with a 1.5× weight
 * (`stockContainers`). Kept so older callers do not put items back into those spots.
 */
export function stockSpecials(_world, _monsterKind) {}

const TUNE = [784, 659, 988, 880, 784, 587, 659, 523];

export class ActiveItems {
  constructor(game) {
    this.game = game;
    this.active = [];
    this.nextId = 1;
    // Made once and kept dark: adding a light mid-run makes the renderer rebuild every material, which freezes the game.
    this.lights = Array.from({ length: 2 }, () => {
      const light = new THREE.PointLight(0xff4a2a, 0, 12, 1.3);
      game.scene.add(light);
      return { light, item: null };
    });
  }

  reset() {
    for (const item of [...this.active]) this.remove(item);
  }

  remove(item) {
    item.mesh.removeFromParent();
    this.active.splice(this.active.indexOf(item), 1);
    for (const slot of this.lights) {
      if (slot.item !== item) continue;
      slot.item = null;
      slot.light.intensity = 0;
    }
  }

  /** Gives an item one of the spare lights, taking the oldest if both are burning. */
  lightUp(item, colour) {
    const slot = this.lights.find((entry) => !entry.item)
      ?? this.lights.filter((entry) => entry.item).reduce((a, b) => (a.item.elapsed > b.item.elapsed ? a : b), null);
    if (!slot) return;
    slot.item = item;
    slot.light.color.setHex(colour);
    slot.light.position.copy(item.mesh.position).setY(this.game.level.heightAt(item.mesh.position.x, item.mesh.position.z) + 0.5);
  }

  lightOf(item) {
    return this.lights.find((slot) => slot.item === item)?.light;
  }

  /** In co-op only the host's items affect the world. The host also puts guests' items into play (see CoopSession), and guests show copies. */
  get isGuest() {
    const { coop } = this.game;
    return Boolean(coop?.active && !coop.isHost);
  }

  add({ id = this.nextId++, kind, x, y, z, velocity = null }) {
    const mesh = buildPickup(kind, LIT_IN_PLAY.includes(kind) ? { lit: true } : {});
    if (kind === 'snare') mesh.scale.setScalar(SET_SNARE_SCALE);
    mesh.position.set(x, y, z);
    this.game.scene.add(mesh);
    const item = { id, kind, mesh, velocity: velocity && new THREE.Vector3(...velocity), landed: !velocity, elapsed: 0, rings: 0 };
    this.active.push(item);
    return item;
  }

  /** Place a work lamp at the player's feet (also used when throw lands). */
  setWorkLamp(who = this.game.player) {
    if (this.isGuest) return;
    this.add({ kind: 'worklamp', x: who.x, y: 0.05, z: who.z });
    const item = this.active.at(-1);
    item.landed = true;
    this.land(item);
  }

  throwItem(kind, origin = this.game.camera.position, direction = this.game.player.forward()) {
    if (this.isGuest) return;
    const throwMul = this.game.player?.perkMods?.throwSpeedMul ?? 1;
    const spread = this.game.player?.perkMods?.throwSpread ?? 0;
    const dir = direction.clone();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * 2 * spread;
      dir.z += (Math.random() - 0.5) * 2 * spread;
      dir.normalize();
    }
    const velocity = dir.multiplyScalar(11 * throwMul);
    velocity.y += 2;
    const { x, y, z } = origin;
    this.add({ kind, x, y: y - 0.2, z, velocity: velocity.toArray() });
  }

  /** Sets a snare on the floor a step ahead, or underfoot when there is no room. */
  setSnare(who = this.game.player) {
    if (this.isGuest) return;
    const { level } = this.game;
    const ahead = { x: who.x - Math.sin(who.yaw) * 0.9, z: who.z - Math.cos(who.yaw) * 0.9 };
    const { x, z } = level.canWalk(who.x, who.z, ahead.x, ahead.z, 0.25) ? ahead : who;
    this.add({ kind: 'snare', x, y: level.heightAt(x, z), z });
  }

  /** Host: what guests need to draw the items in play. */
  snapshot() {
    return this.active.map(({ id, kind, mesh, landed, sprung, snareVictimWildcard, yaw, vent }) => ({
      id, kind, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, landed,
      sprung: Boolean(sprung), snareVictimWildcard: Boolean(snareVictimWildcard), yaw, vent,
    }));
  }

  /** Guest: matches the items in play to the host's list. */
  mirror(list) {
    for (const item of [...this.active]) if (!list.some((entry) => entry.id === item.id)) this.remove(item);
    for (const entry of list) {
      const item = this.active.find((other) => other.id === entry.id)
        ?? Object.assign(this.add(entry), { landed: entry.kind === 'snare' });
      item.mesh.position.set(entry.x, entry.y, entry.z);
      item.yaw = entry.yaw;
      item.vent = entry.vent;
      if (entry.landed && !item.landed) {
        item.landed = true;
        this.land(item);
      }
      if (entry.snareVictimWildcard) item.snareVictimWildcard = true;
      if (entry.sprung && !item.sprung) this.spring(item);
    }
  }

  spring(item) {
    const { audio, hud } = this.game;
    const at = item.mesh.position;
    audio.burst({ at, duration: 0.12, freq: 2200, type: 'bandpass', gain: 5, echo: 0.8 });
    audio.tone({ at, type: 'square', from: 320, to: 110, duration: 0.25, gain: 0.8, echo: 0.6 });
    hud.say('It’s caught in the snare. Get away from it.', 3);
    item.sprung = true;
    item.elapsed = 0;
  }

  land(item) {
    const at = item.mesh.position;
    const { game } = this;
    if (!this.isGuest) this.tryFeedHunger(item.kind, at.x, at.z);
    if (item.kind === 'soundgrenade') this.detonate(item);
    else if (item.kind === 'musicbox') {
      // First note + Hush overload on land; run() keeps the lure going.
      if (!this.isGuest) {
        for (const threat of game.threats?.() ?? [game.monster]) {
          if (threat?.overload?.(at)) item._overloadChimed = true;
        }
        game.makeNoise(at.x, at.z, MUSIC_BOX_LURE);
      }
      game.audio.tone({ at, type: 'triangle', from: TUNE[0], duration: 0.8, gain: 0.5, echo: 0.7 });
    } else if (item.kind === 'flare') {
      this.lightUp(item, 0xff4a2a);
      game.audio.burst({ at, duration: 0.5, freq: 3200, type: 'highpass', gain: 1.4, attack: 0.02 });
    } else if (item.kind === 'soulcandle') this.lightUp(item, 0xffc27a);
    else if (item.kind === 'smokebomb') {
      game.audio.burst({ at, duration: 1.6, freq: 2400, sweepTo: 900, type: 'bandpass', q: 0.6, gain: 2, attack: 0.05 });
      if (!this.isGuest) game.makeNoise(at.x, at.z, 12);
    } else if (item.kind === 'worklamp') {
      this.lightUp(item, 0xffe0a0);
      game.audio.burst({ at, duration: 0.2, freq: 800, type: 'bandpass', gain: 0.8, attack: 0.02 });
      game.hud.say('The lamp steadies the lights nearby.', 2.8);
    } else if (item.kind === 'salts') {
      shatterSalts(game, at);
      // Near landing also gives the personal buff (throw at your feet).
      const who = nearestSurvivor(game, at, 2.8);
      if (who) applySalts(who, game);
      item.mesh.visible = false;
      item.elapsed = 0;
      item._saltsCloud = true;
    } else if (item.kind === 'battery') {
      // Last-resort throw: charge if it lands near a survivor.
      const who = nearestSurvivor(game, at, 2.8);
      if (who?.chargeBattery) {
        who.chargeBattery(BATTERY_CHARGE);
        game.audio.burst({ at, duration: 0.06, freq: 1800, type: 'bandpass', gain: 0.3 });
        game.hud.say('Battery — charged.', 2);
      }
      item.elapsed = 99;
    } else if (item.kind === 'adrenaline') {
      const who = nearestSurvivor(game, at, 2.8);
      if (who) {
        who.adrenaline = ADRENALINE_SECONDS * (who.perkMods?.stimDurationMul ?? 1);
        fillStamina(who);
        who.exhausted = false;
        who.lungs = 1;
        who.gaspLock = 0;
        game.hud.say('Adrenaline.', 2);
      }
      item.elapsed = 99;
    } else if (item.kind === 'mirror') {
      const who = nearestSurvivor(game, at, 2.8);
      if (who) {
        who.mirrorFor = MIRROR_SECONDS;
        game.hud.say('The mirror catches what is behind you.', 2.5);
      }
      item.elapsed = 99;
    }
    dressPlaced(item);
  }

  /** The Hunger eats thrown gear that lands on its growth. */
  tryFeedHunger(kind, x, z) {
    for (const monster of this.game.threats?.() ?? [this.game.monster, this.game.wildcard]) {
      if (monster?.feed?.(kind, x, z)) {
        this.game.hud.say('It feeds. The growth goes quiet.', 2.5);
        return true;
      }
    }
    return false;
  }

  detonate(item) {
    const { game } = this;
    const at = item.mesh.position;
    const { audio, monster, look } = game;
    audio.burst({ at, duration: 0.5, freq: 1600, sweepTo: 160, gain: 6, echo: 1.2 });
    for (const from of [3100, 3170]) audio.tone({ at, type: 'square', from, to: 2600, duration: 1.6, gain: 0.7, echo: 1 });
    this.lightUp(item, 0xffffff);
    item.mesh.visible = false;
    if (distance(at, game.player) < SOUND_GRENADE_RANGE) {
      look.tint.setRGB(1, 1, 1);
      look.tintAmount = Math.max(look.tintAmount, 0.45);
    }
    if (this.isGuest) return;
    // Sound grenade counters the Hollow; also overloads the Hush up close.
    let hit = false;
    for (const threat of game.threats?.() ?? [monster]) {
      if (!threat || threat.bodiless || threat.distanceTo(at) > SOUND_GRENADE_RANGE) continue;
      if (!threat.throughWalls && !game.level?.canSee?.(at.x, at.z, threat.x, threat.z)) continue;
      if (threat.hitStun) {
        threat.hitStun(SOUND_GRENADE_SECONDS);
        hit = true;
      } else if (threat.deafen) {
        threat.deafen(SOUND_GRENADE_SECONDS);
        hit = true;
      } else if (typeof threat.stun === 'function') {
        threat.stun(SOUND_GRENADE_SECONDS);
        hit = true;
      }
      if (threat.overload?.(at)) hit = true;
      game.coop?.tryKillSaveHit?.(threat, 'soundgrenade');
    }
    if (hit) game.hud.say(monster.kind === 'hollow' ? 'It’s stunned. Move.' : 'It can’t hear anything. Move.', 3);
    else game.makeNoise(at.x, at.z, GRENADE_NOISE);
  }

  /** Runs an item that has landed. Returns true once it is used up. */
  run(item) {
    const { game } = this;
    const { monster, audio, level } = game;
    const at = item.mesh.position;
    const light = this.lightOf(item);
    switch (item.kind) {
      case 'soundgrenade':
        if (light) light.intensity = 90 * Math.max(0, 1 - item.elapsed / 0.35);
        return item.elapsed > 0.4;
      case 'musicbox':
        if (item.elapsed >= item.rings * 0.42) {
          audio.tone({ at, type: 'triangle', from: TUNE[item.rings % TUNE.length], duration: 0.8, gain: 0.5, echo: 0.7 });
          item.rings++;
          if (!this.isGuest) game.makeNoise(at.x, at.z, MUSIC_BOX_LURE);
        }
        if (!this.isGuest) {
          // Lure noise-seekers; calm the Lullaby; Hollow entrance; Hush overload on each chime up close.
          for (const threat of game.threats?.() ?? [monster]) {
            if (!threat) continue;
            if (threat.kind === 'lullaby' && threat.distanceTo(at) < MUSIC_BOX_RANGE) {
              threat.wound = Math.max(threat.wound ?? 0, 0.85);
              threat.calmFromBox = Math.max(threat.calmFromBox ?? 0, MUSIC_BOX_SECONDS - item.elapsed);
            }
            if (threat.entrance && threat.distanceTo(at) < MUSIC_BOX_RANGE) {
              threat.entrance(at, Math.max(0, MUSIC_BOX_SECONDS - item.elapsed));
            }
            if (item.rings > 0 && item.rings % 3 === 0 && item.rings !== item._overloadRing && threat.overload) {
              if (threat.overload(at)) {
                item._overloadRing = item.rings;
                item._overloadChimed = true;
              }
            }
          }
        }
        return item.elapsed >= MUSIC_BOX_SECONDS;
      case 'flare': {
        const left = FLARE_SECONDS - item.elapsed;
        const flicker = Math.random();
        if (light) light.intensity = (14 + flicker * 5) * Math.min(1, left / 2);
        // Never quite 0: a guest keeps drawing it until the host removes it.
        item.mesh.getObjectByName('flame').scale.setScalar((0.8 + flicker * 0.35) * Math.max(0.01, Math.min(1, left / 2)));
        if (item.elapsed >= item.rings * 0.35) {
          audio.burst({ at, duration: 0.4, freq: 3800, type: 'highpass', gain: 0.35, attack: 0.1, echo: 0.1 });
          item.rings++;
        }
        if (!this.isGuest && monster.hold && monster.distanceTo(at) < FLARE_RANGE && level.canSee(at.x, at.z, monster.x, monster.z)) monster.hold(0.15);
        // Swarm banish: a burning flare in its path counts once per flare (not every frame).
        if (!this.isGuest && !item._swarmHit) {
          for (const threat of game.threats?.() ?? []) {
            if (threat?.flareHit?.(at)) item._swarmHit = true;
          }
        }
        return left <= 0;
      }
      case 'worklamp': {
        const left = WORK_LAMP_SECONDS - item.elapsed;
        if (light) light.intensity = (18 + Math.random() * 4) * Math.min(1, left / 3);
        if (!this.isGuest) {
          // Steady zone: kill flicker on nearby lamps; Taxidermist cannot move inside.
          for (const lamp of game.world?.lamps ?? []) {
            if (distance(lamp, at) < WORK_LAMP_RANGE) {
              lamp.level = 1;
              lamp.nextFlicker = 0.5;
              lamp._workSteady = true;
            }
          }
          if (monster?.kind === 'taxidermist' && monster.distanceTo(at) < WORK_LAMP_RANGE) {
            monster.flickering = false;
            monster.buzzIn = null;
            monster.nextFlickerIn = Math.max(monster.nextFlickerIn ?? 0, 1.2);
            if (monster.state === 'lunge') monster.enter('posed');
          }
        }
        return left <= 0;
      }
      case 'snare':
        if (item.sprung) {
          animateSnareClamp(item.mesh, item.elapsed);
          const hold = item.snareVictimWildcard ? SNARE_WILDCARD_HOLD_SECONDS : SNARE_HOLD_SECONDS;
          return item.elapsed >= hold;
        }
        if (this.isGuest) return false;
        const victim = trySnareThreats(game, at);
        if (!victim) return false;
        item.snareVictimWildcard = !!victim.wildcard;
        this.spring(item);
        return false;
      case 'salts':
        // Cloud lifetime is owned by salts.js; the vial prop just despawns.
        return item.elapsed > 0.15;
      case 'battery':
      case 'adrenaline':
      case 'mirror':
        return item.elapsed > 0.2;
      default:
        return runPlaced(item, game, light) ?? false;
    }
  }

  update(dt) {
    const { game } = this;
    if (game.mode !== 'playing') return;
    for (const item of [...this.active]) {
      if (!item?.mesh) continue;
      const { mesh, velocity } = item;
      if (!item.landed) {
        if (this.isGuest) continue; // the host moves it
        const steps = Math.max(1, Math.ceil(dt / 0.02));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          velocity.y -= 12 * h;
          const next = mesh.position.clone().addScaledVector(velocity, h);
          if (game.level.isInsideSolid(next.x, next.z)) {
            velocity.x = 0;
            velocity.z = 0;
          } else {
            mesh.position.x = next.x;
            mesh.position.z = next.z;
          }
          mesh.position.y = next.y;
          const roof = game.level.topAt(mesh.position.x, mesh.position.z) - 0.3;
          const ground = game.level.heightAt(mesh.position.x, mesh.position.z) + 0.04;
          if (mesh.position.y > roof) {
            mesh.position.y = roof;
            velocity.y = Math.min(0, velocity.y);
          }
          // Direct hit on any threat while flying (salts also start the cloud pipeline on contact).
          if (!item._hitMonster) {
            const hit = tryHitThreats(game, item.kind, mesh.position);
            if (hit) item._hitMonster = true;
          }
          if (mesh.position.y <= ground) {
            mesh.position.y = ground;
            // Beds are solid for pathfinding; make sure the ringing spot can be reached.
            if (game.level.isInsideSolid(mesh.position.x, mesh.position.z)) {
              const near = game.level.nearestFloor(mesh.position.x, mesh.position.z);
              mesh.position.x = near.x;
              mesh.position.z = near.z;
              mesh.position.y = near.y + 0.04;
            }
            item.landed = true;
            this.land(item);
            break;
          }
        }
        continue;
      }
      item.elapsed += dt;
      if (this.run(item) && !this.isGuest) this.remove(item);
    }
  }
}

/** Uses and consumes the selected item. A failed use leaves it in the inventory. */
export function useSelectedItem(game) {
  const { player, audio, world } = game;
  const inventory = player.inventory;
  const kind = inventory.current;
  const deny = (message) => {
    audio.denied();
    if (message) game.hud.say(message, 2.5);
  };

  if (!kind) return deny();
  if (player.asleep && kind !== 'salts') return deny('You are asleep. Use Smelling Salts.');
  if (player.locker && kind !== 'battery') return deny('Get out of the locker to use that.');
  if (isNewItem(kind)) return useNewItem(game, deny);

  switch (kind) {
    case 'flashlight':
      return game.toggleFlashlight();
    case 'bottle':
      audio.throwBottle();
      world.throwBottle(game.camera.position, player.forward(), player);
      break;
    case 'battery': {
      if (player.battery >= 0.999) return deny('Your flashlight is already fully charged.');
      const wasDead = player.battery === 0;
      player.chargeBattery(BATTERY_CHARGE);
      if (wasDead && !player.locker) player.flashlightOn = true;
      audio.burst({ duration: 0.06, freq: 1800, type: 'bandpass', gain: 0.3 });
      audio.burst({ duration: 0.05, freq: 2600, type: 'bandpass', gain: 0.3, delay: 0.12 });
      game.hud.say('Battery — charged.', 2);
      break;
    }
    case 'adrenaline':
      if (player.adrenaline > 0) return deny('The adrenaline is still working.');
      player.adrenaline = ADRENALINE_SECONDS * (player.perkMods?.stimDurationMul ?? 1);
      fillStamina(player);
      player.exhausted = false;
      player.crouching = false;
      player.lungs = 1;
      player.gaspLock = 0;
      audio.burst({ duration: 0.55, freq: 900, sweepTo: 1600, type: 'bandpass', gain: 0.3, attack: 0.08 });
      game.hud.say('Adrenaline.', 2);
      break;
    case 'salts':
      applySalts(player, game);
      break;
    case 'mirror':
      player.mirrorFor = MIRROR_SECONDS;
      audio.burst({ duration: 0.12, freq: 2400, type: 'bandpass', gain: 0.35 });
      game.hud.say('The mirror catches what is behind you.', 2.5);
      break;
    case 'soundgrenade':
    case 'musicbox':
    case 'flare':
    case 'worklamp':
      audio.throwBottle();
      game.activeItems.throwItem(kind);
      break;
    case 'snare':
      audio.burst({ duration: 0.15, freq: 1200, type: 'bandpass', q: 3, gain: 0.4 });
      game.activeItems.setSnare();
      break;
    case 'medicine':
      return deny('Take medicine to the safe room and press [E].');
    case 'fuel':
      return deny('Pour it into the car by the exit with [E].');
    case 'carkeys':
      return deny('Put them in the car by the exit with [E].');
    default:
      return deny();
  }
  if (kind === 'flashlight') return true;
  const index = inventory.selected;
  inventory.slots[index] = null;
  inventory.charges[index] = null;
  return true;
}
