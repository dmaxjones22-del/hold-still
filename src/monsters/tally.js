// The Tally. It hunts by breath, not by footsteps. Every survivor leaks a soft inhale unless they hold it;
// holding drains the lungs, and an empty chest forces a gasp that carries across the building.
// Hold still is not the trick here: breathing is. The flashlight burst and sound grenades deafen it.
//
//   patrol -> alert (heard a breath) -> hunt -> listen -> patrol        any -> stunned (deafened)
//
// Integrator hooks: Game/tests should call updateLungs (or Tally.breathe) each frame. Tally.update will
// also run breathe if it can see keys on this._keys (set from updateParty) or player.holdingBreath.
import { Walker, between, pick, rand } from './common.js';
import { Sounds, cry } from './sounds.js';

const SPEED = { patrol: 1.35, hunt: 3.8, listen: 0.7 };
const CATCH_DISTANCE = 1.2;
const BREATH_EVERY = [1.6, 2.6];
const BREATH_RADIUS = [8, 14];
const GASP_RADIUS = 40;
const LUNG_DRAIN = 0.22;
const LUNG_REFILL = 0.35;
const GASP_LOCK = 1.2;
const ALERT_SECONDS = 0.45;
const LISTEN_SECONDS = 3.2;
const STUN_SECONDS = 5.5;
const OPENING_SECONDS = 8;

/**
 * Advances one survivor's lungs. Call from Game, tests, or Tally.breathe.
 * `holdingBreath` true drains; at 0 it forces a gasp and locks refill for 1.2s.
 */
export function updateLungs(player, dt, { holdingBreath = false, fear = 0, sprinting = false } = {}) {
  if (!player) return { gasped: false, radius: 0 };
  if (player.lungs == null) player.lungs = 1;
  if (player.gaspNoise == null) player.gaspNoise = 0;
  if (player.gaspLock == null) player.gaspLock = 0;
  player.holdingBreath = Boolean(holdingBreath) && player.gaspLock <= 0;
  player.gaspNoise = Math.max(0, player.gaspNoise - dt);
  player.gaspLock = Math.max(0, player.gaspLock - dt);

  if (player.holdingBreath) {
    const lungMul = player.perkMods?.lungDrainMul ?? 1;
    player.lungs = Math.max(0, player.lungs - LUNG_DRAIN * dt * lungMul);
    if (player.lungs <= 0 && player.gaspLock <= 0) {
      player.holdingBreath = false;
      player.gaspNoise = 0.9;
      player.gaspLock = GASP_LOCK;
      player.lungs = 0;
      const loud = player.perkMods?.breathNoiseMul ?? 1;
      return { gasped: true, radius: GASP_RADIUS * loud };
    }
    return { gasped: false, radius: 0 };
  }

  if (player.gaspLock > 0) return { gasped: false, radius: 0 };
  const refill = player.perkMods?.lungRefillMul ?? 1;
  player.lungs = Math.min(1, player.lungs + LUNG_REFILL * dt * refill);
  player.breathIn = (player.breathIn ?? rand(...BREATH_EVERY)) - dt;
  if (player.breathIn > 0) return { gasped: false, radius: 0 };
  player.breathIn = rand(...BREATH_EVERY) * (sprinting ? 0.55 : 1);
  let radius = rand(...BREATH_RADIUS);
  if (sprinting) radius += 6;
  if (fear > 0.5) radius += 4;
  radius *= player.perkMods?.breathNoiseMul ?? 1;
  return { gasped: false, radius };
}

export class Tally extends Walker {
  /** Breathing is the mechanic; the HUD should not tell you to hold still. */
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      breath: ['It heard you breathe', 'Hold your breath when it is close. A gasp will call it from across the building.'],
      gasp: ['You gasped', 'Empty lungs force a gasp. Let the air out before they hit zero.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.lastBreath = null;
    this.gaspGoal = false;
    this.stunFor = STUN_SECONDS;
    this.settled = false;
    this.wait = 0;
    this._keys = null;
    this.enter('patrol');
  }

  /** Game may call this so HoldBreath keys reach breathe(). */
  updateParty(dt, survivors, focus, keys = null) {
    this._keys = keys;
    this.update(dt, focus || survivors?.[0], survivors);
  }

  hear(x, z, radius, loudness = radius) {
    if (this.state === 'stunned') return;
    const distance = this.distanceTo({ x, z });
    // Footsteps only matter up close; a gasp or a nearby breath is what it follows.
    if (loudness < 16 && distance > radius * 0.55) return;
    if (distance > radius * (1 + this.anger * 0.2)) return;
    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    this.goal = reachable ? { x, z } : this.level.nearestFloor(x, z);
    this.lastBreath = this.goal;
    this.gaspGoal = loudness >= GASP_RADIUS - 1;
    this.repathIn = 0;
    if (this.state === 'alert' || this.state === 'hunt') return;
    this.enter('alert');
    if (this.gaspGoal) cry(this, 'tallyGasp');
    else if (distance < 14) cry(this, 'tallyInhale');
  }

  stun(seconds = STUN_SECONDS) {
    const left = this.state === 'stunned' ? this.stunFor - this.stateTime : 0;
    this.stunFor = Math.max(seconds, left);
    this.goal = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  deafen(seconds) {
    this.stun(seconds);
  }

  isInEarshot(player) {
    if (this.state === 'stunned' || !player) return false;
    return this.distanceTo(player) < 4 && this.level.canSee(this.x, this.z, player.x, player.z);
  }

  isComingFor(player) {
    return ['alert', 'hunt'].includes(this.state) && this.distanceTo(player) < 14;
  }

  breathe(dt, survivor, keys = this._keys) {
    const holding = keys?.has?.('KeyC') || keys?.has?.('ShiftRight') || Boolean(survivor.holdingBreath);
    const speed = Math.hypot(survivor.velocity?.x ?? 0, survivor.velocity?.z ?? 0);
    const sprinting = speed > 4;
    const fear = survivor.fear ?? Math.max(0, 1 - this.distanceTo(survivor) / 12);
    const result = updateLungs(survivor, dt, { holdingBreath: holding, fear, sprinting });
    if (result.gasp) {
      cry(this, 'tallyGasp');
      this.emitBreath(survivor, GASP_RADIUS);
    } else if (result.radius > 0 && !survivor.locker) {
      this.emitBreath(survivor, result.radius);
    }
    return result;
  }

  emitBreath(survivor, radius) {
    if (this.game?.makeNoise) this.game.makeNoise(survivor.x, survivor.z, radius, 'breath');
    else this.hear(survivor.x, survivor.z, radius);
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    for (const survivor of survivors) this.breathe(dt, survivor, survivor === player ? this._keys : null);

    if (this.state !== 'stunned') {
      for (const survivor of survivors) {
        if (this.catches(survivor)) return;
      }
    }

    switch (this.state) {
      case 'patrol': this.patrol(dt, focus); break;
      case 'alert': this.alert(); break;
      case 'hunt': this.hunt(dt, focus); break;
      case 'listen': this.listen(dt, focus); break;
      case 'stunned': if (this.stateTime > this.stunFor) this.enter('listen'); break;
    }
    this.animate(dt);
  }

  catches(survivor) {
    if (!survivor || survivor.downed || survivor.escaped) return false;
    if (this.distanceTo(survivor) > CATCH_DISTANCE) return false;
    if (!this.level.canSee(this.x, this.z, survivor.x, survivor.z) && !survivor.locker) return false;
    const gasping = (survivor.gaspNoise ?? 0) > 0;
    const breathing = !survivor.holdingBreath && (survivor.gaspLock ?? 0) <= 0;
    if (!gasping && !breathing) return false;
    const reason = gasping ? 'gasp' : 'breath';
    if (survivor.id != null && this.onCatchRemote) this.onCatchRemote(survivor.id, reason);
    else this.onCatch(reason);
    return true;
  }

  patrol(dt, player) {
    if (this.lookAround(dt)) return;
    if (!this.goal) this.wander(player, !this.settled || this.alive < OPENING_SECONDS);
    this.settled = true;
    if (!this.walkTo(this.goal, SPEED.patrol, dt)) return;
    this.goal = null;
    this.wait = rand(0.8, 2.4);
  }

  wander(player, farAway) {
    const { floor } = this.level;
    if (this.lastBreath && Math.random() < 0.4) {
      this.goal = this.lastBreath;
      return;
    }
    if (farAway) {
      const distant = floor.filter((cell) => between(cell, player) > 18);
      this.goal = pick(distant.length ? distant : floor);
    } else {
      this.goal = pick(floor);
    }
  }

  alert() {
    if (this.goal) this.turnTowards(this.goal, 0.2);
    if (this.stateTime > ALERT_SECONDS) this.enter('hunt');
  }

  hunt(dt, player) {
    const target = this.goal ?? this.lastBreath ?? player;
    const speed = this.gaspGoal ? SPEED.hunt * 1.15 : SPEED.hunt;
    if (this.walkTo(target, speed, dt, 0.4)) this.enter('listen');
  }

  listen(dt, player) {
    this.heading += Math.sin(this.stateTime * 1.8) * dt * 1.1;
    if (this.lastBreath && this.distanceTo(this.lastBreath) > 1.2) this.walkTo(this.lastBreath, SPEED.listen, dt);
    if (this.stateTime > LISTEN_SECONDS) {
      this.gaspGoal = false;
      this.goal = null;
      this.wander(player, true);
      this.enter('patrol');
    }
  }

  lookAround(dt) {
    if (this.wait <= 0) return false;
    this.wait -= dt;
    this.heading += Math.sin(this.stateTime * 2) * dt;
    return true;
  }

  stepSound(weight) {
    Sounds.tallyInhale?.(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, {
      speed: this.speed,
      reach: this.state === 'hunt' ? 1 : 0,
      jaw: this.state === 'listen' || this.state === 'alert' ? 0.7 : 0.15,
      stunned: this.state === 'stunned' ? 1 : 0,
      listen: this.state === 'listen' || this.state === 'alert' ? 1 : 0,
    });
    model.alignFace?.(null, 1);
  }
}
