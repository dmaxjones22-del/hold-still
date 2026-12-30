// The Mimic. It looks like a survivor: same block body, a name tag, a human gait. It copies a teammate in co-op, or
// the rescue survivor in solo, and fakes footsteps and pickups. Tells: a limp, a flickering name, no flashlight.
// It learns hiding places and lure habits across runs (mimicMemory.js) and uses them on the next visit.
//
//   patrol -> mimic / stalk -> ambush -> hunt        burst or sound grenade -> stunned (brief)
import { Walker, between, pick, rand } from './common.js';
import { getSenseMul } from '../senses.js';
import { survivorVariantIndex } from '../models/glbCache.js';
import { cry } from './sounds.js';
import { counters, loadMemory, observe, playerKey } from './mimicMemory.js';

const SPEED = { patrol: 1.7, mimic: 2.1, stalk: 2.4, ambush: 1.1, hunt: 4.2 };
const CATCH_DISTANCE = 1.28;
const SIGHT = 12;
const DARK_SIGHT = 5.5;
const STUN_SECONDS = 2.8;
const OPENING_SECONDS = 8;
const CALLOUTS = ['Over here.', 'I found a fuse.', 'This way.', 'Locker\'s clear.'];

const cellKey = (level, x, z) => {
  const cell = level.cellAt(x, z);
  return cell ? `${cell.row},${cell.col}` : '';
};
const cellOf = (level, key) => {
  const [row, col] = String(key).split(',').map(Number);
  return Number.isInteger(row) && Number.isInteger(col) ? level.at(row, col) : null;
};

export class Mimic extends Walker {
  /** It can see. Holding still does not hide you. */
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['It caught you', 'It copies people. Watch for the limp, the flickering name, and the missing flashlight.'],
      moved: ['It caught you', 'The one with no light was never on your team. Get away, or stun it.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.memory = loadMemory();
    this.alive = 0;
    this.stunFor = STUN_SECONDS;
    this.goal = null;
    this.disguise = null;
    this.copied = null;
    this.hint = null;
    this.hinted = false;
    this.fakeIn = rand(4, 8);
    this.callIn = rand(9, 16);
    this.observeIn = 0;
    this.lastSprint = false;
    this.revealed = false;
    this.applyTells();
    this.enter('patrol');
  }

  applyTells() {
    if (!this.model) return;
    this.model.limp = 1;
    this.model.flicker = 1;
    this.model.hasLight = false;
  }

  /** Hand Mirror: a Mimic has no reflection — reveal the fake. */
  onMirror(player) {
    if (!player || this.distanceTo(player) > 14) return;
    if (this.revealed) return;
    this.revealed = true;
    this.hint = 'No reflection. That one is not on your team.';
    this.model?.setRevealed?.(true);
    this.model && (this.model.blank = 1);
    cry(this, 'mimicWhisper', 1.2);
    this.enter('hunt');
    this.game?.hud?.say?.('No reflection — that is the Mimic.', 3);
  }

  hear(x, z, radius, loudness = radius) {
    if (this.state === 'stunned' || this.distanceTo({ x, z }) > radius * (1 + this.anger * 0.2)) return;
    const key = cellKey(this.level, x, z);
    const stats = counters(this.memory, playerKey(this.lastPlayer));
    if (loudness >= 30) {
      observe(this.lastPlayer, 'lure', { kind: loudness >= 45 ? 'bottle' : 'musicbox', key });
      this.memory = loadMemory();
      if ((stats.lureSpots[key] || 0) > 3) return;
    }
    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    this.goal = reachable ? { x, z } : this.level.nearestFloor(x, z);
    this.repathIn = 0;
    if (this.state === 'hunt') return;
    this.enter(this.distanceTo({ x, z }) < 10 ? 'hunt' : 'stalk');
    if (this.distanceTo({ x, z }) < 14) cry(this, 'mimicWhisper');
  }

  stun(seconds = STUN_SECONDS) {
    const left = this.state === 'stunned' ? this.stunFor - this.stateTime : 0;
    this.stunFor = Math.max(seconds, left, 1.2);
    this.disguise = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  deafen(seconds) { this.stun(seconds ?? STUN_SECONDS); }

  isInEarshot(player) {
    if (this.state === 'stunned' || !player) return false;
    return this.state === 'hunt' && this.distanceTo(player) < 3.2 && this.level.canSee(this.x, this.z, player.x, player.z);
  }

  isComingFor(player) {
    return ['hunt', 'stalk', 'ambush'].includes(this.state) && player && this.distanceTo(player) < 12;
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = this.pickFocus(survivors) || player;
    this.lastPlayer = focus;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    this._dt = dt;
    this.observeParty(dt, survivors);
    this.applyTells();
    if (this.state !== 'stunned') {
      for (const survivor of survivors) if (this.catches(survivor)) return;
    }
    switch (this.state) {
      case 'patrol': this.patrol(dt, focus, survivors); break;
      case 'mimic': this.mimic(dt, focus, survivors); break;
      case 'stalk': this.stalk(dt, focus); break;
      case 'ambush': this.ambush(dt, focus); break;
      case 'hunt': this.hunt(dt, focus, survivors); break;
      case 'stunned': if (this.stateTime > this.stunFor) this.enter('patrol'); break;
    }
    this.maybeHint();
    this.animate(dt);
  }

  pickFocus(survivors) {
    if (!survivors?.length) return null;
    return survivors.reduce((best, s) => {
      const score = (p) => 80 - this.distanceTo(p) + (!p.isStill ? 20 : 0) + (p.flashlightOn ? 12 : 0) - (p.locker ? 18 : 0);
      return score(s) > score(best) ? s : best;
    });
  }

  observeParty(dt, survivors) {
    this.observeIn -= dt;
    if (this.observeIn > 0) return;
    this.observeIn = 0.45;
    for (const s of survivors) {
      const key = cellKey(this.level, s.x, s.z);
      if (key) observe(s, 'route', key);
      if (s.flashlightOn) observe(s, 'flashlight', true);
      const lockerIndex = s.locker ? this.level.lockers.indexOf(s.locker) : -1;
      if (lockerIndex >= 0) { observe(s, 'locker', lockerIndex); observe(s, 'hide', key); }
      const sprinting = this.sprinting(s);
      if (sprinting && !this.lastSprint) observe(s, 'sprint');
      if (this.lastSprint && !sprinting && this.distanceTo(s) > 6) observe(s, 'escape', key);
      this.lastSprint = sprinting;
    }
    this.memory = loadMemory();
  }

  sprinting(player) {
    if (!player || player.locker) return false;
    if (player.adrenaline > 0) return true;
    return Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0) > 4.2;
  }

  sees(player) {
    if (!player || player.locker) return false;
    const distance = this.distanceTo(player);
    const range = player.flashlightOn ? SIGHT : DARK_SIGHT;
    return distance <= range && this.level.canSee(this.x, this.z, player.x, player.z);
  }

  catches(player) {
    if (!player || player.locker || player.downed || player.escaped) return false;
    if (this.state !== 'hunt' && this.state !== 'ambush') return false;
    if (this.distanceTo(player) >= CATCH_DISTANCE || !this.level.canSee(this.x, this.z, player.x, player.z)) return false;
    if (player.id != null && this.onCatchRemote) this.onCatchRemote(player.id, 'chase');
    else this.onCatch('chase');
    return true;
  }

  patrol(dt, player, survivors) {
    if (this.alive < OPENING_SECONDS) {
      if (!this.goal || this.walkTo(this.goal, SPEED.patrol, dt)) this.goal = this.wanderSpot(player, true);
      return;
    }
    if (survivors.some((s) => this.sees(s))) return this.beginMimic(survivors);
    if (this.shouldAmbush()) { this.enter('ambush'); this.goal = this.ambushSpot(player); return; }
    if (!this.goal || this.walkTo(this.goal, SPEED.patrol, dt)) this.goal = this.searchSpot(player);
  }

  beginMimic(survivors) {
    const mate = survivors.find((s) => s.id != null && s !== this.lastPlayer) || survivors.find((s) => s.id != null);
    const survivor = this.game?.objectives?.survivor;
    this.copied = mate || survivor || this.lastPlayer;
    const name = mate?.name || (survivor ? 'Survivor' : 'Survivor');
    const roster = this.game?.coop?.players ?? [];
    const variant = survivorVariantIndex(roster, mate?.id ?? this.game?.coop?.playerId);
    this.model?.setDisguise?.({ name, variant });
    this.disguise = { name, variant, yaw: this.copied?.yaw ?? 0, gait: mate ? 0.18 : 0.22 };
    this.enter('mimic');
    cry(this, 'mimicWhisper');
  }

  mimic(dt, player, survivors) {
    this.fakeLife(dt);
    const prey = survivors.find((s) => this.sees(s));
    if (prey && this.distanceTo(prey) < 4.5) { this.enter('hunt'); this.goal = { x: prey.x, z: prey.z }; return; }
    const target = this.copied && !this.copied.downed ? this.copied : player;
    if (this.distanceTo(target) > 3.2) this.walkTo(target, SPEED.mimic, dt, 2.4);
    else this.heading += Math.sin(this.stateTime * 1.4) * dt * 0.6;
    if (this.stateTime > 11) this.enter(this.sees(player) ? 'stalk' : 'patrol');
  }

  stalk(dt, player) {
    this.fakeLife(dt);
    if (this.sees(player) && this.distanceTo(player) < 7) { this.enter('hunt'); this.goal = { x: player.x, z: player.z }; return; }
    this.walkTo(this.cutOffSpot(player) || player, SPEED.stalk, dt, 1.2);
    if (this.stateTime > 8 && !this.sees(player)) this.enter('patrol');
  }

  ambush(dt, player) {
    if (!this.goal) this.goal = this.ambushSpot(player);
    if (this.distanceTo(this.goal) > 0.6) this.walkTo(this.goal, SPEED.ambush, dt);
    else this.heading += Math.sin(this.stateTime * 1.1) * dt;
    this.checkFavouriteLocker(player);
    if (this.sees(player) && this.distanceTo(player) < 6) { this.enter('hunt'); this.goal = { x: player.x, z: player.z }; return; }
    if (this.stateTime > 9) this.enter('patrol');
  }

  hunt(dt, player, survivors) {
    const prey = survivors.find((s) => this.sees(s)) || player;
    if (this.sees(prey)) this.goal = this.cutOffSpot(prey) || { x: prey.x, z: prey.z };
    if (!this.goal) { this.enter('stalk'); return; }
    if (this.walkTo(this.goal, SPEED.hunt, dt, 0.45) && !this.sees(prey)) {
      this.checkFavouriteLocker(prey);
      this.enter('ambush');
      this.goal = this.ambushSpot(prey);
    }
  }

  habits(player) { return counters(this.memory, playerKey(player)); }

  searchSpot(player) {
    const stats = this.habits(player);
    const locker = stats.favouriteLockers.map((i) => this.level.lockers[i]).find(Boolean);
    if (locker && Math.random() < 0.55) { this.markAdapt(); return locker.front; }
    const hide = stats.favouriteHides.map((key) => cellOf(this.level, key)).find((cell) => cell && !this.level.blocksMovement(cell));
    if (hide && Math.random() < 0.4) { this.markAdapt(); return hide; }
    return this.wanderSpot(player);
  }

  ambushSpot(player) {
    const stats = this.habits(player);
    const route = stats.commonRoutes.map((key) => cellOf(this.level, key)).find((cell) => cell && !this.level.blocksMovement(cell));
    if (route) { this.markAdapt(); return route; }
    const locker = stats.favouriteLockers.map((i) => this.level.lockers[i]).find(Boolean);
    return locker ? locker.front : this.wanderSpot(player);
  }

  cutOffSpot(player) {
    if (!this.sprinting(player) && this.habits(player).sprints < 2) return null;
    const escape = this.habits(player).escapeRoutes.map((key) => cellOf(this.level, key)).find((cell) => cell && !this.level.blocksMovement(cell));
    if (escape) { this.markAdapt(); return escape; }
    const yaw = player.yaw ?? 0;
    return this.level.nearestFloor(player.x - Math.sin(yaw) * 4, player.z - Math.cos(yaw) * 4);
  }

  shouldAmbush() {
    const stats = this.habits(this.lastPlayer);
    return stats.commonRoutes.length > 0 || stats.favouriteLockers.length > 0;
  }

  checkFavouriteLocker(player) {
    const locker = this.habits(player).favouriteLockers.map((i) => this.level.lockers[i])
      .find((item) => item && between(item.front, this) < 2.2);
    if (locker && player.locker === locker) {
      if (player.id != null && this.onCatchRemote) this.onCatchRemote(player.id, 'chase');
      else this.onCatch('chase');
    }
  }

  fakeLife() {
    const focus = this.lastPlayer ?? this.game?.player;
    const tell = getSenseMul(focus, 'deception');
    this.fakeIn -= (this._dt ?? 1 / 30) / tell;
    this.callIn -= (this._dt ?? 1 / 30) / tell;
    if (this.fakeIn <= 0) {
      this.fakeIn = rand(2.4, 5.5);
      this.audio.monsterStep?.({ x: this.x + rand(-1.2, 1.2), z: this.z + rand(-1.2, 1.2) }, 0.35);
      if (Math.random() < 0.35) this.audio.pickUp?.();
    }
    if (this.callIn <= 0) {
      this.callIn = rand(10, 18);
      const warped = pick(CALLOUTS).replace(/e/i, '3');
      if (this.game?.hud?.say) this.game.hud.say(`"${warped}"`, 2.2);
      else cry(this, 'mimicWhisper');
    }
    if (this.disguise) this.model.disguise = this.disguise;
  }

  markAdapt() {
    if (this.hinted) return;
    this.hinted = true;
    this.hint = 'It\'s learning your hiding places.';
  }

  maybeHint() {
    if (!this.hint || !this.game?.hud?.say) return;
    this.game.hud.say(this.hint, 4);
    this.hint = null;
  }

  stepSound(weight) { this.audio.monsterStep(this, weight * 0.55); }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading + (this.disguise?.gait ?? 0) * 0.15;
    this.applyTells();
    if (this.disguise) model.disguise = this.disguise;
    model.update(dt, {
      speed: this.speed, reach: this.state === 'hunt' ? 1 : 0,
      jaw: this.state === 'hunt' ? 0.7 : 0.05, stunned: this.state === 'stunned' ? 1 : 0, limp: 1,
    });
    model.alignFace(null, 1);
  }
}
