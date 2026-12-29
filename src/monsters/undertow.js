// The Undertow — moves through water and puddles; drags anyone wading. Wildcard-only.
// Banish: open a drain valve, or lure it into a puddle and electrify it at a fuse panel.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { drift: 1.3, drag: 2.6 };
const CATCH_DISTANCE = 1.15;
const STUN_SECONDS = 4;
const OPENING = 6;

export class Undertow extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      drag: ['The water took you', 'Stay out of the puddles. Drain them, or electrify one while it is in it.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.banished = false;
    this.banishProgress = 0;
    this.valve = null;
    this.valveOpen = false;
    this.panel = null;
    this.inPuddle = false;
    this.notice = null;
    this.placeProps();
    this.enter('drift');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.7;
  }

  placeProps() {
    const start = this.level.find('S')[0];
    const wet = this.level.floor.filter((c) => c.char === '~' || c.char === 'w' || between(c, start) > 10);
    this.valve = pick(wet.length ? wet : this.level.floor.filter((c) => between(c, start) > 8));
    this.panel = this.level.find('G')[0] || pick(this.level.floor);
  }

  hear() {}
  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'undertowWash');
  }
  isInEarshot() { return false; }
  isComingFor(player) {
    return this.state === 'drag' && this.distanceTo(player) < 9;
  }

  isInWater(body) {
    const cell = this.level.cellAt(body.x, body.z);
    if (!cell) return false;
    if (cell.char === '~' || cell.char === 'w') return true;
    // Flooded map / puddle heuristic: low areas near the Undertow trail.
    return this.puddles?.some((p) => between(body, p) < 1.4) ?? false;
  }

  openValve() {
    if (this.banished || this.valveOpen || !this.valve) return false;
    this.valveOpen = true;
    this.banishProgress = 1;
    cry(this, 'undertowDrain', 1);
    this.game?.banishWildcard?.('undertow');
    return true;
  }

  /** Electrify the current puddle from the generator panel while the Undertow is in water. */
  electrify() {
    if (this.banished) return false;
    if (!this.isInWater(this)) return false;
    this.banishProgress = 1;
    cry(this, 'undertowZap', 1.2);
    this.game?.banishWildcard?.('undertow');
    return true;
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.inPuddle = this.isInWater(this);

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('drift');
      this.animate(dt);
      return;
    }

    const wader = survivors.find((s) => this.isInWater(s));
    if (this.alive > OPENING && wader) {
      this.enter('drag');
      this.goal = wader;
      if (!this.notice) this.notice = 'Something pulls under the water.';
    }

    for (const s of survivors) {
      if (s.locker) continue;
      if (this.isInWater(s) && this.distanceTo(s) < CATCH_DISTANCE) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'drag');
        else this.onCatch('drag');
        return;
      }
    }

    const mul = this._speedMul ?? 1;
    if (this.state === 'drag' && wader) {
      this.walkTo(wader, SPEED.drag * mul, dt);
      if (!this.isInWater(wader) && this.stateTime > 3) this.enter('drift');
    } else {
      if (!this.goal || this.walkTo(this.goal, SPEED.drift * mul, dt)) {
        // Prefer wet cells when present.
        const wet = this.level.floor.filter((c) => c.char === '~' || c.char === 'w');
        this.goal = pick(wet.length ? wet : this.level.floor);
      }
      if (Math.random() < dt * 0.3) cry(this, 'undertowWash', 0.4);
    }
    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.update?.(dt, {
      speed: this.speed,
      reach: this.state === 'drag' ? 0.9 : 0.2,
      jaw: 0.2,
      stunned: this.state === 'stunned' ? 1 : 0,
      wet: this.inPuddle ? 1 : 0,
    });
  }
}
