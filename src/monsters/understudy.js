// The Understudy. Learns hiding spots, routes and items during a session (and across rounds in that tab).
// Clumsy early, ahead of you late. Mimic no longer does this — it only steals face and gait.
import { Walker, pick, rand } from './common.js';
import { cry } from './sounds.js';
import { counters, loadMemory, observe, playerKey, saveMemory } from './mimicMemory.js';

const SPEED = { early: 1.55, late: 3.6 };
const CATCH = 1.26;
const STUN = 2.5;
const OPENING = 10;

const cellKey = (level, x, z) => {
  const cell = level.cellAt(x, z);
  return cell ? `${cell.row},${cell.col}` : '';
};
const cellOf = (level, key) => {
  const [row, col] = String(key).split(',').map(Number);
  return Number.isInteger(row) && Number.isInteger(col) ? level.at(row, col) : null;
};

export class Understudy extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      ambush: ['It was waiting where you hide', 'It studies your routes. Change lockers and paths each round.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.memory = loadMemory();
    this.alive = 0;
    this.goal = null;
    this.observeIn = 0;
    this.stunFor = STUN;
    this.enter('study');
  }

  stun(seconds = STUN) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  hitStun(seconds) { this.stun(seconds); }

  /** It learns routes and lockers; stillness does not hide you. */
  isInEarshot() { return false; }

  isComingFor(player) {
    return this.state === 'ambush' && this.distanceTo(player) < 11;
  }

  habits(player) { return counters(this.memory, playerKey(player)); }

  skill() {
    return Math.min(1, Math.max(0, (this.alive - OPENING) / 70));
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.observeParty(dt, survivors);
    this._checkingHide = Boolean(this.goal && this.level.lockers.some((locker) => {
      const at = locker.front ?? locker;
      return Math.hypot((at.x ?? 0) - this.goal.x, (at.z ?? 0) - this.goal.z) < 0.9;
    }));
    if (this.state !== 'stunned') {
      const victim = survivors.find((s) => !s.locker && this.distanceTo(s) < CATCH && this.level.canSee(this.x, this.z, s.x, s.z));
      if (victim) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'ambush');
        else this.onCatch('ambush');
        return;
      }
    }
    const spd = SPEED.early + (SPEED.late - SPEED.early) * this.skill();
    switch (this.state) {
      case 'study':
        if (this.alive > OPENING) this.enter('ambush');
        if (!this.goal || this.walkTo(this.goal, spd * 0.7, dt)) this.goal = this.searchSpot(focus);
        break;
      case 'ambush':
        if (!this.goal || this.walkTo(this.goal, spd, dt, 0.5)) this.goal = this.searchSpot(focus);
        break;
      case 'stunned':
        if (this.stateTime > this.stunFor) this.enter('ambush');
        break;
    }
    this.animate(dt);
  }

  observeParty(dt, survivors) {
    this.observeIn -= dt;
    if (this.observeIn > 0) return;
    this.observeIn = 0.5;
    for (const s of survivors) {
      const key = cellKey(this.level, s.x, s.z);
      if (key) observe(s, 'route', key);
      const lockerIndex = s.locker ? this.level.lockers.indexOf(s.locker) : -1;
      if (lockerIndex >= 0) { observe(s, 'locker', lockerIndex); observe(s, 'hide', key); }
      if (s.inventory?.slots) {
        for (const kind of s.inventory.slots) if (kind) observe(s, 'lure', { kind, key });
      }
    }
    this.memory = loadMemory();
    saveMemory(this.memory);
  }

  searchSpot(player) {
    const stats = this.habits(player);
    const miss = this.skill() < 0.35 && Math.random() > this.skill() + 0.25;
    if (miss) return this.wanderSpot(player, true);
    const locker = stats.favouriteLockers.map((i) => this.level.lockers[i]).find(Boolean);
    if (locker && Math.random() < 0.5) return locker.front;
    const hide = stats.favouriteHides.map((k) => cellOf(this.level, k)).find((c) => c && !this.level.blocksMovement(c));
    if (hide && Math.random() < 0.45) return hide;
    const route = stats.commonRoutes.map((k) => cellOf(this.level, k)).find((c) => c && !this.level.blocksMovement(c));
    if (route) return route;
    return this.wanderSpot(player, true);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, {
      speed: this.speed,
      reach: this.state === 'ambush' ? 0.45 : 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      threat: this,
    });
  }
}
