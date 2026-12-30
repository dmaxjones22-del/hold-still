// The Cold One — frost spreads as it draws near; heat holds it back and can drive it off.
import { Walker, between, rand } from './common.js';
import { cry } from './sounds.js';

export const FROST_RANGE = 18;
export const COLD_SPEED = { drift: 0.72, approach: 1.35, rush: 2.85, retreat: 0.48 };
export const CATCH_DISTANCE = 1.12;
const OPENING_SECONDS = 7;
const STUN_SECONDS = 2.4;
const HEAT_RETREAT = 0.38;
const HEAT_CATCH_BLOCK = 0.52;

export class Cold extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      freeze: ['The cold took you', 'It is relentless in frost and shy of heat. Stay near lamps, hand-warmers, or fire.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.prey = null;
    this.localFrost = 0;
    this.creakIn = 1.5;
    this.enter('drift');
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.prey = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  hear() {}
  isInEarshot() { return false; }

  isComingFor(player) {
    return (this.state === 'approach' || this.state === 'rush') && this.prey === player && this.distanceTo(player) < 14;
  }

  get chasing() {
    return this.state === 'approach' || this.state === 'rush';
  }

  heatAt(place) {
    return this.game?.worldEffects?.heatAt?.(place) ?? 0;
  }

  nearestSurvivor(survivors) {
    return survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best));
  }

  frostFor(dist) {
    if (dist == null || dist > FROST_RANGE) return 0;
    const base = 1 - dist / FROST_RANGE;
    return Math.min(1, base * base + this.localFrost * 0.35);
  }

  applyLook(frost, dist) {
    const look = this.game?.look;
    if (!look) return;
    look.frost = Math.max(look.frost ?? 0, frost);
    look.frostAmount = Math.max(look.frostAmount ?? 0, frost);
    look.breathCold = dist != null && dist < FROST_RANGE ? Math.max(look.breathCold ?? 0, frost * 0.85) : look.breathCold ?? 0;
  }

  moveSpeed(frost, heat) {
    const chill = 0.65 + frost * 0.85;
    const base = COLD_SPEED.approach * chill;
    if (heat > HEAT_RETREAT) return COLD_SPEED.retreat;
    if (frost > 0.65 && heat < 0.15) return Math.max(base, COLD_SPEED.rush);
    return base;
  }

  update(dt, player, party = null) {
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = this.nearestSurvivor(survivors);
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    const dist = focus ? this.distanceTo(focus) : null;
    const frost = this.frostFor(dist);
    this.localFrost = Math.min(1, this.localFrost + (frost - this.localFrost) * Math.min(1, dt * 0.8));
    this.applyLook(frost, dist);

    const selfHeat = this.heatAt(this);
    const preyHeat = focus ? this.heatAt(focus) : 0;
    const fieldHeat = Math.max(selfHeat, preyHeat * 0.85);

    this.creakIn -= dt;
    if (this.creakIn <= 0 && frost > 0.2) {
      this.creakIn = rand(2.5, 4.8);
      cry(this, 'coldCreak', 0.4 + frost * 0.9);
    }

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('drift');
      this.animate(dt);
      return;
    }

    if (this.alive > OPENING_SECONDS && focus && !focus.locker && this.distanceTo(focus) < CATCH_DISTANCE
      && preyHeat < HEAT_CATCH_BLOCK && selfHeat < HEAT_CATCH_BLOCK) {
      if (focus.id != null && this.onCatchRemote) this.onCatchRemote(focus.id, 'freeze');
      else this.onCatch('freeze');
      return;
    }

    if (this.alive < OPENING_SECONDS) {
      if (!this.goal || this.walkTo(this.goal, COLD_SPEED.drift * 0.6, dt)) {
        this.goal = this.wanderSpot(focus, true);
      }
      this.animate(dt);
      return;
    }

    if (fieldHeat >= HEAT_RETREAT) {
      this.prey = null;
      this.enter('retreat');
      const away = { x: this.x + (this.x - focus.x), z: this.z + (this.z - focus.z) };
      const spot = this.level.nearestFloor(away.x, away.z);
      this.walkTo(spot, COLD_SPEED.retreat, dt, 0.6);
      this.animate(dt);
      return;
    }

    this.prey = focus;
    this.enter('approach');
    const speed = this.moveSpeed(frost, fieldHeat);
    if (focus && preyHeat > HEAT_RETREAT * 0.85) {
      const ring = this.level.nearestFloor(focus.x + rand(-3, 3), focus.z + rand(-3, 3));
      this.walkTo(ring, speed * 0.65, dt, 1);
    } else {
      this.walkTo(focus, speed, dt, 0.55);
    }
    this.animate(dt);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    const frost = this.localFrost;
    model.update(dt, {
      speed: this.speed,
      reach: frost > 0.45 ? 0.55 : 0.2,
      jaw: 0.15 + frost * 0.35,
      stunned: this.state === 'stunned' ? 1 : 0,
      frost,
    });
    model.alignFace?.(this.prey, 0.35);
  }
}