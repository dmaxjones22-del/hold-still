// The Wraith — blind, deaf, and wall-walking. It feels souls within ~10 m, tilts toward you, then claims.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

export const SOUL_RANGE = 10;
export const TILT_SECONDS = 0.7;
const LOCKER_SOUL_MUL = 1.35;
const CLAIM_SPEED = 6.4;
const WANDER_SPEED = 0.95;
const CATCH_DISTANCE = 1.1;
const OPENING_SECONDS = 8;
const STUN_SECONDS = 2;

export class Wraith extends Walker {
  blind = true;
  throughWalls = true;
  snareImmune = true;
  centreHeight = 1.45;

  constructor(options) {
    super(options);
    this.deaths = {
      claim: ['It found your soul', 'It cannot hear or see you — but it feels you nearby. Break line of soul before it claims you.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.prey = null;
    this.whisperIn = 0.8;
    this.enter('wander');
  }

  hear() {}
  snare() { return false; }
  isInEarshot() { return false; }

  isComingFor(player) {
    return (this.state === 'tilt' || this.state === 'claim') && this.prey === player;
  }

  get chasing() {
    return this.state === 'claim';
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.prey = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  soulDistance(survivor) {
    const raw = this.distanceTo(survivor);
    return survivor.locker ? raw * LOCKER_SOUL_MUL : raw;
  }

  nearestSoul(survivors) {
    let best = null;
    let dist = SOUL_RANGE;
    for (const s of survivors) {
      const d = this.soulDistance(s);
      if (d < dist) {
        dist = d;
        best = s;
      }
    }
    return best ? { survivor: best, dist } : null;
  }

  applyLook(nearestDist) {
    const look = this.game?.look;
    if (!look) return;
    const near = nearestDist != null ? Math.max(0, 1 - nearestDist / SOUL_RANGE) : 0;
    look.wraithWhisper = near;
    look.wraithCold = near * near;
  }

  blockedBySalt(target) {
    const fx = this.game?.worldEffects;
    if (!fx?.spiritBlockedBySalt) return false;
    return fx.spiritBlockedBySalt({ x: this.x, z: this.z }, target);
  }

  update(dt, player, party = null) {
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    const soul = this.nearestSoul(survivors);
    const soulDist = soul?.dist ?? null;
    this.applyLook(soulDist);

    this.whisperIn -= dt;
    if (this.whisperIn <= 0 && soul && this.state !== 'stunned') {
      this.whisperIn = rand(1.8, 3.6);
      cry(this, 'wraithWhisper', 0.35 + (1 - soulDist / SOUL_RANGE) * 0.75);
    }

    if (this.state === 'claim') {
      const victim = this.prey && !this.prey.locker && this.distanceTo(this.prey) < CATCH_DISTANCE ? this.prey : null;
      if (victim) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'claim');
        else this.onCatch('claim');
        return;
      }
    }

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('wander');
      this.animate(dt);
      return;
    }

    if (this.alive < OPENING_SECONDS) {
      if (!this.goal || this.walkTo(this.goal, WANDER_SPEED * 0.65, dt)) {
        this.goal = this.wanderSpot(focus, true);
      }
      this.animate(dt);
      return;
    }

    switch (this.state) {
      case 'wander': this.wander(dt, focus, soul); break;
      case 'tilt': this.tilt(dt, soul); break;
      case 'claim': this.claim(dt); break;
    }
    this.animate(dt);
  }

  wander(dt, player, soul) {
    if (soul) {
      this.prey = soul.survivor;
      this.enter('tilt');
      return;
    }
    this.prey = null;
    if (!this.goal || this.walkTo(this.goal, WANDER_SPEED, dt)) {
      this.goal = pick(this.level.floor);
    }
  }

  tilt(dt, soul) {
    if (!soul || soul.survivor !== this.prey || soul.dist > SOUL_RANGE) {
      this.prey = null;
      this.enter('wander');
      return;
    }
    this.turnTowards(this.prey, dt * 4.5);
    if (this.stateTime >= TILT_SECONDS) this.enter('claim');
  }

  claim(dt) {
    if (!this.prey || this.prey.downed || this.prey.escaped) {
      this.prey = null;
      this.enter('wander');
      return;
    }
    if (this.soulDistance(this.prey) > SOUL_RANGE * 1.15) {
      this.prey = null;
      this.enter('wander');
      return;
    }
    const next = { x: this.prey.x, z: this.prey.z };
    if (this.blockedBySalt(next)) {
      this.enter('wander');
      this.prey = null;
      return;
    }
    this.walkTo(next, CLAIM_SPEED, dt, 0.35);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.position.y = 0.25 + Math.sin(this.alive * 1.6) * 0.06;
    model.root.rotation.y = this.heading;
    const reach = this.state === 'claim' ? 1 : this.state === 'tilt' ? 0.35 : 0;
    model.update(dt, {
      speed: this.speed,
      reach,
      jaw: this.state === 'claim' ? 0.5 : 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      tilt: this.state === 'tilt' ? Math.min(1, this.stateTime / TILT_SECONDS) : 0,
    });
    model.alignFace?.(this.prey, 0.6);
  }
}