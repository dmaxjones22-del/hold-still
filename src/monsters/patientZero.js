// Patient Zero. Slow, shambling, and it sees movement. Crouch in the dark and hold still to hide.
// When it has no prey it kneels to raise a body. Co-op deaths rise as AI zombies.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';
import {
  KIND, RAISE_SECONDS, beginRaise, finishRaise, interruptRaise, nearestRaisable,
  raisableBodies,
} from './infected.js';

export const SHAMBLE_SPEED = 1.6;
export const LUNGE_SPEED = 3.15;
export const LUNGE_SECONDS = 0.42;
export const LUNGE_RANGE = 2.2;
export const LUNGE_WINDUP = 0.6;
export const SIGHT_RANGE = 8;
export const CATCH = 1.22;
export const LOUD_HEAR = 28;
export const SALT_STEP = 0.55;

const LAMP_LIT = 0.55;
const LIGHT_RANGE = 7.5;

function litItems(game) {
  return (game?.activeItems?.active ?? []).filter((item) =>
    item.landed && ['flare', 'worklamp', 'soulcandle'].includes(item.kind));
}

/** True when this survivor is standing in usable light. */
export function playerLit(game, s) {
  if (!s || s.locker) return true;
  if (s.flashlightOn || (s.burst ?? 0) > 0.2) return true;
  const lamps = game?.world?.lamps ?? game?.monster?.lamps ?? [];
  if (lamps.some((lamp) => (lamp.level ?? 1) >= LAMP_LIT && between(lamp, s) < LIGHT_RANGE)) return true;
  return litItems(game).some((item) => between(item.mesh?.position ?? item, s) < 9);
}

export function isMoving(s) {
  if (!s) return false;
  if (s.isStill === true) return false;
  if (s.isStill === false) return true;
  const v = s.velocity;
  if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) return Math.hypot(v.x, v.z) > 0.2;
  return false;
}

/** Crouching in the dark and holding still hides you. */
export function hiddenFromPatientZero(game, s) {
  if (!s || s.locker) return true;
  if (!s.crouching) return false;
  if (isMoving(s)) return false;
  return !playerLit(game, s);
}

export function seesSurvivor(monster, s) {
  if (!s || s.downed || s.escaped || s.dead) return false;
  if (hiddenFromPatientZero(monster.game, s)) return false;
  if (!isMoving(s) && !s.sprinting) return false;
  const range = (monster.sightRange ?? SIGHT_RANGE) * getSenseMul(s, 'sight');
  if (monster.distanceTo(s) > range) return false;
  return monster.level.canSee(monster.x, monster.z, s.x, s.z);
}

export class PatientZero extends PartyWalker {
  blind = false;

  constructor(options) {
    super(options);
    this.kind = KIND;
    this.sightRange = SIGHT_RANGE;
    this.shambleSpeed = SHAMBLE_SPEED;
    this.raiseSeconds = RAISE_SECONDS;
    this.loudHear = LOUD_HEAR;
    this.chaseHint = 'It sees movement. Crouch in the dark and hold still. Stop bodies rising.';
    this.deaths = {
      chase: ['It caught you', 'It sees movement. Crouch in the dark and hold still.'],
      moved: ['You moved', 'It sees movement within a few metres. Crouch in the dark and freeze.'],
      zombie: ['A raised body took you', 'Salt a body, burn it, cover it, or weigh it down before it rises.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.lungeFor = 0;
    this.windupFor = 0;
    this.raiseFor = 0;
    this.prey = null;
  }

  /** No rest after a catch: the infection does not pause. */
  catchOne(s, reason) {
    this.restFor = 0;
    if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, reason);
    else this.onCatch(reason);
  }

  begin(dt) {
    this.restFor = 0;
    return super.begin(dt);
  }

  hear(x, z, radius, loudness = radius) {
    if (this.banished || this.state === 'stunned') return;
    if ((loudness ?? 0) < (this.loudHear ?? LOUD_HEAR)) return;
    if (this.distanceTo({ x, z }) > radius) return;
    this.onNoise(this.level.blocksMovement(this.level.cellAt(x, z)) ? this.level.nearestFloor(x, z) : { x, z });
  }

  hitByBottle(at) {
    if (!at) return;
    this.onNoise(at);
  }

  onNoise(spot) {
    if (this.state === 'raise') this.interruptRaising();
    this.goal = spot;
    this.prey = null;
    this.repathIn = 0;
    this.go('lured');
  }

  interruptRaising() {
    const infected = this.game?.infected;
    if (infected) interruptRaise(infected);
    this.raiseFor = 0;
    if (this.state === 'raise') this.go('wander');
  }

  hitStun(seconds) {
    this.interruptRaising();
    super.hitStun(seconds);
  }

  onSalt(spot) {
    this.game?.infectedSalt?.(spot);
  }

  isComingFor(player) {
    return this.prey === player || (this.state === 'hunt' && this.prey && this.distanceTo(player) < 10);
  }

  isInEarshot() {
    return false;
  }

  spotted(party) {
    return party.filter((s) => seesSurvivor(this, s));
  }

  saltSlow() {
    return this.game?.worldEffects?.saltNear?.(this) ? SALT_STEP : 1;
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    const infected = this.game?.infected;
    if (!this.begin(dt)) this.think(dt, party, infected);
    this.animate(dt);
  }

  think(dt, party, infected) {
    const seen = this.spotted(party);
    const prey = seen.length ? this.nearest(seen) : null;
    if (prey) {
      this.prey = prey;
      if (this.state === 'raise') this.interruptRaising();
      if (this.canGrab(prey, CATCH)) {
        this.catchOne(prey, isMoving(prey) ? 'moved' : 'chase');
        return;
      }
      if (this.distanceTo(prey) <= LUNGE_RANGE && this.state !== 'lunge' && this.state !== 'windup') {
        this.windupFor = LUNGE_WINDUP;
        this.go('windup');
      } else if (this.state !== 'lunge' && this.state !== 'windup') {
        this.go('hunt');
      }
    } else if (this.state === 'hunt' || this.state === 'lunge' || this.state === 'windup') {
      this.prey = null;
      this.windupFor = 0;
      this.go('wander');
    }

    if (this.state === 'windup') {
      this.speed = 0;
      this.windupFor -= dt;
      if (this.windupFor <= 0) {
        this.lungeFor = LUNGE_SECONDS;
        this.go('lunge');
      }
      return;
    }

    if (this.state === 'lunge') {
      this.lungeFor -= dt;
      if (this.prey) this.walkTo(this.prey, LUNGE_SPEED * this.saltSlow(), dt, 0.4);
      if (this.lungeFor <= 0) this.go(this.prey ? 'hunt' : 'wander');
      return;
    }

    if (this.state === 'hunt' && this.prey) {
      this.walkTo(this.prey, this.shambleSpeed * this.saltSlow(), dt, 0.45);
      return;
    }

    if (this.state === 'lured' && this.goal) {
      if (this.walkTo(this.goal, this.shambleSpeed * this.saltSlow(), dt, 0.6)) this.go('wander');
      return;
    }

    if (this.state === 'raise') {
      this.speed = 0;
      this.raiseFor += dt;
      const body = infected?.bodies?.find((row) => row.id === infected.raiseTarget);
      if (!body || body.status !== 'raising') {
        this.go('wander');
        return;
      }
      body.raiseT = this.raiseFor;
      if (this.raiseFor >= (this.raiseSeconds ?? RAISE_SECONDS)) {
        finishRaise(infected, body);
        this.raiseFor = 0;
        this.go('wander');
      }
      return;
    }

    const body = infected && raisableBodies(infected).length ? nearestRaisable(infected, this) : null;
    if (body && this.state !== 'stunned') {
      this.go('seek');
      if (this.distanceTo(body) > 1.15) {
        this.walkTo(body, this.shambleSpeed * this.saltSlow(), dt, 0.7);
        return;
      }
      beginRaise(infected, body);
      this.raiseFor = 0;
      this.speed = 0;
      this.go('raise');
      cry(this, 'sniff');
      return;
    }

    this.go('wander');
    this.wander(dt, this.shambleSpeed * 0.85 * this.saltSlow(), party);
  }

  stepSound(weight) {
    this.audio?.burst?.({ at: this, duration: 0.18, freq: 90, type: 'lowpass', gain: 0.35 * weight, echo: 0.2 });
  }
}
