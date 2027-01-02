// The Wraith. Deaf and blind, and walls are nothing to it. It feels souls nearby, draws itself up, and flies at one.
//
//   wander -> windup -> fly -> lunge -> rest -> wander
//
// It turns slowly in flight, so stepping aside late makes it overshoot. Salt lines stop it, and a Soul Candle passes for a soul.
import { rand } from './common.js';
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const SENSE_RANGE = 10;
/** A locker's walls dull a soul a little: it has to be this much closer. */
const LOCKER_DULLS = 1.35;
const CANDLE_DRAWS = 0.6;
const WINDUP = 1.7;
const BREAK_AWAY = 14;
const DRIFT_SPEED = 1.3;
const FLY_SPEED = 5.6;
const FLY_SECONDS = 3.2;
const FLY_TURN = 1.5; // radians a second
const LUNGE_FROM = 2.1;
const LUNGE_SECONDS = 0.45;
const LUNGE_SPEED = 3.4;
const GRAB = 1.35;
const REST = 6.5;
const CALM_START = 12;

export class Wraith extends PartyWalker {
  constructor(options) {
    super(options);
    this.throughWalls = true;
    this.snareImmune = true;
    this.chaseHint = 'It has felt you. Walls won’t stop it. Put salt between you, or step aside at the last moment.';
    this.deaths = {
      claim: ['It took your soul', 'It can’t hear or see you, only feel you. When it draws itself up, get well away, pour salt, or leave it a candle.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.inWall = false;
  }

  /** Everything it could take for a soul: people, and lit candles. */
  souls(party) {
    const { level, game } = this;
    const candles = game?.worldEffects?.placed('soulcandle') ?? [];
    return [
      ...party.map((s) => ({ s, x: s.x, z: s.z, felt: (this.distanceTo(s) * (s.locker ? LOCKER_DULLS : 1)) / getSenseMul(s, 'soul') })),
      ...candles.map((item) => ({ item, x: item.mesh.position.x, z: item.mesh.position.z, felt: this.distanceTo(item.mesh.position) * CANDLE_DRAWS })),
    ].filter((soul) => soul.felt < SENSE_RANGE && !level.sealed?.has(level.cellAt(soul.x, soul.z)))
      .sort((a, b) => a.felt - b.felt);
  }

  get target() {
    return this.prey ?? (this.candle && !this.candle.spent && this.candle.mesh.parent ? this.candle.mesh.position : null);
  }

  update(dt, player, survivors) {
    if (this.possessHidden) {
      this.speed = 0;
      if (this.model?.root) this.model.root.visible = false;
      this.model?.syncAnimation?.(this);
      return;
    }
    const party = this.living(player, survivors);
    if ((this.frenzyFor ?? 0) > 0) {
      this.frenzyFor -= dt;
      this.huntFrenzy(dt, party);
      this.inWall = this.level.isInsideSolid(this.x, this.z);
      this.animate(dt);
      if (this.frenzyFor <= 0) this.enter('wander');
      return;
    }
    if (!this.begin(dt)) this.think(dt, party);
    this.inWall = this.level.isInsideSolid(this.x, this.z);
    this.animate(dt);
  }

  /** After a failed possession: faster, and it goes for whoever is nearest. */
  huntFrenzy(dt, party) {
    const [near] = [...party].sort((a, b) => this.distanceTo(a) - this.distanceTo(b));
    if (!near) return;
    this.prey = near;
    this.turnTowards(near, dt * FLY_TURN * 1.6);
    if (!this.glide(FLY_SPEED * 1.35, dt)) return;
    if (this.distanceTo(near) < GRAB) this.catchOne(near, 'claim');
  }

  think(dt, party) {
    if (this.prey && !party.includes(this.prey)) this.giveUp();
    switch (this.state) {
      case 'windup': this.windUp(dt); break;
      case 'fly': this.fly(dt); break;
      case 'lunge': this.lunge(dt); break;
      case 'rest':
        if (this.stateTime > REST) this.enter('wander');
        break;
      default: this.drift(dt, party);
    }
  }

  drift(dt, party) {
    this.go('wander');
    const from = { x: this.x, z: this.z };
    this.wander(dt, DRIFT_SPEED, party, [0.4, 1.2]);
    if (this.crossesSalt(from)) this.goal = null;
    if (this.alive < CALM_START) return;
    const [soul] = this.souls(party);
    if (!soul) return;
    this.prey = soul.s ?? null;
    this.candle = soul.item ?? null;
    this.enter('windup');
    cry(this, 'wraithRise');
  }

  windUp(dt) {
    const { target } = this;
    if (!target || this.distanceTo(target) > BREAK_AWAY) {
      this.giveUp();
      return;
    }
    this.turnTowards(target, dt * 5);
    if (this.stateTime < WINDUP) return;
    this.enter('fly');
    cry(this, 'wraithFly');
  }

  fly(dt) {
    const { target } = this;
    if (!target || this.stateTime > FLY_SECONDS || this.distanceTo(target) > BREAK_AWAY) {
      this.giveUp();
      return;
    }
    this.turnTowards(target, dt * FLY_TURN);
    if (!this.glide(FLY_SPEED * (1 + this.anger * 0.1), dt)) return;
    if (this.distanceTo(target) < LUNGE_FROM && this.facing(target) > 0.5) {
      this.enter('lunge');
      cry(this, 'wraithLunge');
    }
  }

  lunge(dt) {
    if (!this.glide(LUNGE_SPEED, dt)) return;
    if (this.stateTime < LUNGE_SECONDS) return;
    const { prey, candle, target } = this;
    const reached = target && this.distanceTo(target) < GRAB;
    this.giveUp();
    if (!reached) return;
    if (candle) {
      candle.elapsed = Infinity;
      cry(this, 'wraithLunge', 0.5);
      return;
    }
    this.catchOne(prey, 'claim');
  }

  facing({ x, z }) {
    const distance = this.distanceTo({ x, z }) || 1;
    return ((x - this.x) * Math.sin(this.heading) + (z - this.z) * Math.cos(this.heading)) / distance;
  }

  /** Moves the way it is facing. False if salt or the edge of the building stopped it. */
  glide(speed, dt) {
    const from = { x: this.x, z: this.z };
    this.speed = speed;
    this.x += Math.sin(this.heading) * speed * dt;
    this.z += Math.cos(this.heading) * speed * dt;
    const stopped = this.crossesSalt(from);
    this.level.cross(this);
    if (!stopped && this.level.cellAt(this.x, this.z)) return true;
    Object.assign(this, from);
    this.giveUp();
    return false;
  }

  /** Puts it back and makes it recoil if this step would take it over a salt line. */
  crossesSalt(from) {
    const effects = this.game?.worldEffects;
    // Poured on top of it, it is let out.
    if (!effects?.saltNear(this) || effects.saltNear(from)) return false;
    Object.assign(this, from);
    this.speed = 0;
    cry(this, 'wraithRecoil');
    return true;
  }

  giveUp() {
    this.prey = null;
    this.candle = null;
    this.goal = null;
    this.idleFor = rand(0.2, 1);
    this.enter('rest');
  }

  isComingFor(player) {
    return this.prey === player && this.state !== 'rest';
  }
}
