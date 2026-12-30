// The Second Shadow — detaches from a player and hunts them through light. Wildcard-only.
// Fast in lit areas / flashlight spill; slow in darkness. Touch drains health and stamina.
// Banish: stand in total darkness for ~8 s while it is detached and near you.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { dark: 0.55, lit: 3.6, attached: 0 };
const CATCH_DISTANCE = 1.05;
const DRAIN = { stamina: 0.55, battery: 0.12 };
export const SHADOW_BANISH_SECONDS = 8;
const STUN_SECONDS = 2.5;
const OPENING = 6;
const DETACH_AFTER = 5;

export class SecondShadow extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      drain: ['Your shadow took you', 'It hunts light. Stand in the dark until it fades back into you.'],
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
    this.detached = false;
    this._didDetachAnim = false;
    this.host = null;
    this.attachFor = 0;
    this.darkFor = 0;
    this.lag = [];
    this.notice = null;
    this.enter('attach');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.72;
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
  }
  isInEarshot() { return false; }

  /** Once it is loose, it goes after whoever is making noise beside it. */
  onNoise(spot) {
    if (!this.detached) return;
    const loud = this._survivors?.find((survivor) => between(survivor, spot) < 1.5);
    if (loud) this.host = loud;
  }

  isComingFor(player) {
    return this.detached && this.host === player && this.distanceTo(player) < 10;
  }

  isLit(body) {
    const world = this.world ?? this.game?.world;
    if (body?.flashlightOn) {
      // Standing in your own spill counts as lit for the shadow's speed.
      if (this.distanceTo(body) < 7) return true;
    }
    for (const lamp of world?.lamps ?? []) {
      const lx = lamp.x ?? lamp.mesh?.position?.x;
      const lz = lamp.z ?? lamp.mesh?.position?.z;
      if (!Number.isFinite(lx + lz)) continue;
      if ((lamp.level ?? 0) > 0.3 && between(this, { x: lx, z: lz }) < 5) return true;
    }
    if (world?.powered) {
      // Hall lights roughly on when power is up — treat open floor as mildly lit.
      return true;
    }
    return false;
  }

  playerInDarkness(player) {
    if (player.flashlightOn) return false;
    const world = this.world ?? this.game?.world;
    for (const lamp of world?.lamps ?? []) {
      const lx = lamp.x ?? lamp.mesh?.position?.x;
      const lz = lamp.z ?? lamp.mesh?.position?.z;
      if (!Number.isFinite(lx + lz)) continue;
      if ((lamp.level ?? 0) > 0.25 && between(player, { x: lx, z: lz }) < 4.5) return false;
    }
    // Generator / exit glow when powered.
    if (world?.powered) {
      const gen = this.level.find('G')[0];
      if (gen && between(player, gen) < 3) return false;
    }
    return true;
  }

  update(dt, player, party = null) {
    if (this.banished) {
      this.animate(dt);
      return;
    }
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    this._survivors = survivors;
    const focus = this.host && survivors.includes(this.host) ? this.host : (survivors[0] || player);
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter(this.detached ? 'hunt' : 'attach');
      this.animate(dt);
      return;
    }

    if (!this.detached) {
      this.host = focus;
      // Subtle lag trail while attached.
      this.lag.push({ x: focus.x, z: focus.z, yaw: focus.yaw ?? 0, t: this.alive });
      if (this.lag.length > 20) this.lag.shift();
      const sample = this.lag[Math.max(0, this.lag.length - 8)] || focus;
      this.x = sample.x;
      this.z = sample.z;
      this.heading = sample.yaw ?? this.heading;
      this.attachFor += dt;
      if (this.alive > OPENING && this.attachFor > DETACH_AFTER) {
        this.detached = true;
        if (!this._didDetachAnim) {
          this._playDetach = true;
          this._didDetachAnim = true;
        }
        this.enter('hunt');
        cry(this, 'shadowPeel', 0.9);
        if (!this.notice) this.notice = 'Something peeled away from you.';
      }
      this.darkFor = 0;
      this.banishProgress = 0;
      if (this.game?.look) this.game.look.shadowMerge = 0;
      this.animate(dt);
      return;
    }

    // Detached: hunt the host through light.
    const lit = this.isLit(focus);
    const mul = this._speedMul ?? 1;
    const pace = (lit ? SPEED.lit : SPEED.dark) * mul;
    this.walkTo(focus, pace, dt);

    if (this.distanceTo(focus) < CATCH_DISTANCE && !focus.locker) {
      if (!(focus.saltsFor > 0 || focus._shadowDrainImmune)) {
        focus.stamina = Math.max(0, (focus.stamina ?? 1) - DRAIN.stamina * dt);
        focus.battery = Math.max(0, (focus.battery ?? 1) - DRAIN.battery * dt);
      }
      if ((focus.stamina ?? 1) <= 0.02) {
        if (focus.id != null && this.onCatchRemote) this.onCatchRemote(focus.id, 'drain');
        else this.onCatch('drain');
        return;
      }
    }

    // Banish: host stands in total darkness while the shadow is near.
    if (this.distanceTo(focus) < 5 && this.playerInDarkness(focus)) {
      this.darkFor += dt;
      this.banishProgress = Math.min(1, this.darkFor / SHADOW_BANISH_SECONDS);
      if (this.game?.look) this.game.look.shadowMerge = this.banishProgress;
      if (this.darkFor >= SHADOW_BANISH_SECONDS) {
        cry(this, 'shadowMerge', 1);
        this.game?.banishWildcard?.('shadow');
        return;
      }
    } else {
      this.darkFor = Math.max(0, this.darkFor - dt * 0.6);
      this.banishProgress = Math.min(1, this.darkFor / SHADOW_BANISH_SECONDS);
      if (this.game?.look) this.game.look.shadowMerge = this.banishProgress;
    }

    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.flat = 1;
    this.model.detached = this.detached ? 1 : 0;
    const focus = this.host || this._survivors?.[0];
    const grabbing = Boolean(
      this.detached && focus && !focus.locker && this.distanceTo(focus) < CATCH_DISTANCE,
    );
    this._grabbing = grabbing;
    this._shadowLit = focus ? this.isLit(focus) : false;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: this.detached ? 0.6 : 0,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      flat: 1,
      detached: this.detached ? 1 : 0,
    });
  }
}
