// The Hush — steals sound within ~10 m. Doesn't kill; it makes everything else deadlier.
// Wildcard-only. Banish: overload it with a music box or sound grenade within 3 m, twice.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { drift: 0.85 };
const MUTE_RANGE = 10;
const OVERLOAD_RANGE = 3;
export const HUSH_OVERLOADS = 2;
const STUN_SECONDS = 3;
const OPENING = 5;

export class Hush extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      hush: ['You never heard it coming', 'It steals sound. Overload it with a music box or sound grenade — twice, up close.'],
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
    this.overloads = 0;
    this.mute = 0;
    this.notice = null;
    this.enter('drift');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.7;
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
  }
  /** Deaf — HEARING.hush.mul is 0; makeNoise never calls this. */
  hear() {}
  isInEarshot() { return false; }
  isComingFor() { return false; }

  /** A music box / sound grenade that lands within OVERLOAD_RANGE. */
  overload(at) {
    if (this.banished || !at) return false;
    if (this.distanceTo(at) > OVERLOAD_RANGE) return false;
    this.overloads += 1;
    this.banishProgress = Math.min(1, this.overloads / HUSH_OVERLOADS);
    this._playOverload = true;
    cry(this, 'hushRing', 1.2);
    if (this.overloads >= HUSH_OVERLOADS) {
      cry(this, 'hushShatter', 1.4);
      this.game?.banishWildcard?.('hush');
      return true;
    }
    return true;
  }

  loudest(survivors) {
    let best = survivors[0];
    let score = -1;
    for (const s of survivors) {
      const noise = (s.burst ? 2 : 0) + (s.isStill ? 0 : 1) + (s.flashlightOn ? 0.2 : 0) + (s.holdingBreath ? -0.5 : 0);
      if (noise > score) {
        score = noise;
        best = s;
      }
    }
    return best;
  }

  update(dt, player, party = null) {
    if (this.banished) {
      this.applyMute(0);
      this.animate(dt);
      return;
    }
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = this.loudest(survivors) || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('drift');
      this.animate(dt);
      return;
    }

    // Mute field around the Hush.
    const near = survivors.reduce((best, s) => Math.min(best, this.distanceTo(s)), Infinity);
    const strength = near < MUTE_RANGE ? 1 - near / MUTE_RANGE : 0;
    this.mute = Math.max(0, Math.min(1, strength));
    this.applyMute(this.mute);
    if (this.mute > 0.35 && !this.notice) this.notice = 'The sound is going out of the world.';

    const mul = this._speedMul ?? 1;
    if (this.alive > OPENING) {
      if (!this.goal || this.walkTo(this.goal, SPEED.drift * mul, dt)) {
        this.goal = this.level.nearestFloor(focus.x, focus.z);
      }
    } else if (!this.goal || this.walkTo(this.goal, SPEED.drift * 0.6 * mul, dt)) {
      this.goal = this.wanderSpot(focus, true);
    }

    if (Math.random() < dt * 0.25) cry(this, 'hushRing', 0.25 + this.mute * 0.4);
    this.animate(dt);
  }

  applyMute(amount) {
    const look = this.game?.look;
    if (look) {
      look.hush = amount;
      look.desaturate = Math.max(look.desaturate ?? 0, amount * 0.55);
    }
    const audio = this.audio ?? this.game?.audio;
    if (audio) audio.hushAmount = amount;
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.opacity = 0.25 + this.mute * 0.35;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: 0,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      hush: this.mute,
    });
  }
}
