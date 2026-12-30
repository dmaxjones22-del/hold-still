// The Caller — Stray. Lures one survivor alone toward its lair with imitated teammate pings.
// Wildcard-only. Banish: expose the fake call (walkie while it rings, or answer together).
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const STUN_SECONDS = 3;
const OPENING = 5;
const PING_EVERY = [7, 12];
const FAKE_CALL_SECONDS = [8, 14];
const LAIR_CATCH_RANGE = 5.5;
const CATCH_DISTANCE = 1.1;
const ALONE_RANGE = 8;
export const CALLER_TEAM_RANGE = 6;
export const CALLER_BANISH_EXPOSES = 1;
export const CALLER_FAKE_TELL = true;

export class Caller extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      lured: ['You went alone toward the voice', 'Fake teammate pings pull you from the group. Answer together or catch the lie on the walkie.'],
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
    this.exposes = 0;
    this.fakeCall = null;
    this.pingIn = rand(...PING_EVERY);
    this.lair = this.pickLair();
    this.x = this.lair.x;
    this.z = this.lair.z;
    this.level.collide(this, 0.3);
    this.target = null;
    this.notice = null;
    this.enter('lurk');
  }

  pickLair() {
    const start = this.level.find('S')[0];
    const far = this.level.floor.filter((cell) => between(cell, start) > 22);
    const spot = pick(far.length ? far : this.level.floor);
    return { x: spot.x, z: spot.z };
  }

  applyWildcardScale(scale) {
    this._pingMul = scale?.pingRate ?? 0.85;
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
  }

  hear() {}

  isInEarshot() { return false; }

  isComingFor(player) {
    if (!player || !this.target) return false;
    return this.target === player && this.distanceTo(player) < 12;
  }

  /** Investigators at the fake ping site can expose it. */
  expose(at) {
    if (this.banished || !this.fakeCall || !at) return false;
    if (between(at, this.fakeCall) > 2.8) return false;
    return this.finishExpose();
  }

  /** Walkie answer or a group reply while a fake call is live banishes the Caller. */
  verifyCall(player, { withWalkie = false, together = false } = {}) {
    if (this.banished || !this.fakeCall || !player) return false;
    const forMe = this.fakeCall.forId == null || this.fakeCall.forId === player.id;
    if (!forMe && !together) return false;
    if (withWalkie || together) return this.finishExpose();
    return false;
  }

  finishExpose() {
    this.exposes += 1;
    this.banishProgress = Math.min(1, this.exposes / CALLER_BANISH_EXPOSES);
    this.fakeCall = null;
    cry(this, 'callerPing', 1.15);
    if (this.exposes >= CALLER_BANISH_EXPOSES) {
      this.game?.banishWildcard?.('caller');
      return true;
    }
    return true;
  }

  teamTogether(survivors) {
    const up = survivors.filter((s) => s && !s.downed && !s.escaped);
    if (up.length < 2) return false;
    for (let i = 0; i < up.length; i++) {
      for (let j = i + 1; j < up.length; j++) {
        if (between(up[i], up[j]) <= CALLER_TEAM_RANGE) return true;
      }
    }
    return false;
  }

  isAlone(player, survivors) {
    for (const s of survivors) {
      if (!s || s === player || s.downed || s.escaped) continue;
      if (between(player, s) < ALONE_RANGE) return false;
    }
    return true;
  }

  pickLoneTarget(survivors) {
    const candidates = survivors.filter((s) => s && !s.downed && !s.escaped && this.isAlone(s, survivors));
    if (!candidates.length) return null;
    return candidates.reduce((best, s) => (between(s, this.lair) > between(best, this.lair) ? s : best));
  }

  emitFakeCall(target, survivors) {
    if (!target) return;
    const bias = 0.28 + Math.random() * 0.42;
    const spot = this.level.nearestFloor(
      target.x + (this.lair.x - target.x) * bias + rand(-2.5, 2.5),
      target.z + (this.lair.z - target.z) * bias + rand(-2.5, 2.5),
    );
    const voice = pick(survivors.filter((s) => s && s !== target)) || target;
    this.fakeCall = {
      x: spot.x,
      z: spot.z,
      forId: voice.id ?? null,
      until: this.alive + rand(...FAKE_CALL_SECONDS),
      tell: CALLER_FAKE_TELL,
    };
    this.target = target;
    cry(this, 'callerPing', 0.9);
    if (!this.notice) this.notice = 'A teammate is calling from somewhere wrong.';
  }

  update(dt, player, party = null) {
    if (this.banished) {
      this.fakeCall = null;
      this.animate(dt);
      return;
    }
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('lurk');
      this.animate(dt);
      return;
    }

    if (this.fakeCall && this.alive > this.fakeCall.until) this.fakeCall = null;

    const pingMul = this._pingMul ?? 1;
    if (this.alive > OPENING) {
      this.pingIn -= dt * pingMul;
      if (this.pingIn <= 0) {
        this.pingIn = rand(...PING_EVERY);
        const lone = this.pickLoneTarget(survivors);
        if (lone) this.emitFakeCall(lone, survivors);
        else if (survivors.length === 1) this.emitFakeCall(focus, survivors);
      }
    }

    // Stay at the lair; shuffle slightly so it is not a perfect point.
    this.x = this.lair.x + Math.sin(this.alive * 0.4) * 0.12;
    this.z = this.lair.z + Math.cos(this.alive * 0.33) * 0.12;
    this.heading = Math.atan2(focus.x - this.x, focus.z - this.z);

    const prey = this.target && survivors.includes(this.target) ? this.target : this.pickLoneTarget(survivors);
    if (prey && this.isAlone(prey, survivors) && between(prey, this.lair) < LAIR_CATCH_RANGE) {
      if (this.distanceTo(prey) < CATCH_DISTANCE && !prey.locker) {
        if (prey.id != null && this.onCatchRemote) this.onCatchRemote(prey.id, 'lured');
        else this.onCatch('lured');
        return;
      }
    }

    if (this.fakeCall && prey && between(prey, this.fakeCall) < 2.2 && this.isAlone(prey, survivors)) {
      this.goal = this.lair;
    }

    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.root.visible = !this.banished;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: 0.5,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      fakeCall: this.fakeCall ? 1 : 0,
    });
  }
}