// The Sleeper. Curled up somewhere, and harmless until enough noise, light and fiddling with things has woken it. Then it is
// faster than anyone can run, and it doesn't stop.
//
//   asleep -> stirring -> chase
import { between, pick } from './common.js';
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';

const FAR_FROM_START = 16;
/** How far one metre of loudness wakes it, right beside it. */
const WAKE_PER_LOUDNESS = 0.0016;
const LIGHT_PER_SECOND = 0.05;
const LIGHT_RANGE = 12;
const BURST_WAKES = 0.25;
const ITEM_WAKES = 0.05;
const ITEM_RANGE = 18;
const POWER_WAKES = 0.25;
/** Fuses going in keep it from sleeping as deeply again: this much of the meter for all of them. */
const RESTLESS = 0.35;
const SETTLES_AFTER = 4;
const SETTLE_RATE = 0.006;
const MUSIC_SETTLES = 0.04;
const MUSIC_RANGE = 14;
const STIR_SECONDS = 1.6;
const RISE_SECONDS = 1.4;
const CHASE_SPEED = 6.8;
const GRAB = 1.3;
/** Shoving it wakes it outright. */
const TOUCH_RANGE = 1.1;

export class Sleeper extends PartyWalker {
  constructor(options) {
    super(options);
    this.chaseHint = 'It is awake. Nobody outruns it. Shut doors in its way, trip it, and get out.';
    this.deaths = {
      awake: ['You woke it', 'Noise, light, and every item used nearby wakes it a little more. Once it is up, nothing outruns it.'],
      locker: ['It pulled you out', 'Once it is awake a locker door won’t stop it.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.wake = 0;
    this.quietFor = 0;
    this.wasPowered = false;
    this.lit = false;
    const [start] = this.level.find('S');
    // Other storeys sit far away on the plan, so a bed has to be on the start floor as well as far from S.
    const beds = this.level.floor.filter((cell) => cell.char === '.' && between(cell, start) > FAR_FROM_START
      && this.level.storeyOf(cell.x) === this.level.storeyOf(start.x)
      && this.level.findPath(start.x, start.z, cell.x, cell.z).length);
    const bed = beds.length ? pick(beds) : this.level.find('M')[0];
    Object.assign(this, { x: bed.x, z: bed.z, heading: Math.random() * Math.PI * 2 });
    this.enter('asleep');
    this.afterStun = 'chase';
  }

  disturb(amount) {
    if (this.state !== 'asleep' || !(amount > 0)) return;
    this.wake = Math.min(1, this.wake + amount);
    this.quietFor = 0;
  }

  musicNear() {
    return (this.game?.activeItems?.active ?? []).filter((item) => item.kind === 'musicbox' && item.landed
      && this.distanceTo(item.mesh.position) < MUSIC_RANGE);
  }

  /** Walls have already shortened `radius`, see hearing.js. */
  hear(x, z, radius, loudness) {
    // A tune settles it, so its own chimes don't count against you.
    if (this.musicNear().some((item) => between(item.mesh.position, { x, z }) < 0.5)) return;
    const distance = this.distanceTo({ x, z });
    if (distance < radius) this.disturb(WAKE_PER_LOUDNESS * loudness * (1 - distance / radius));
  }

  /** Anyone using anything: the rustle and the glow of it. */
  onItemUse(at) {
    const distance = this.distanceTo(at);
    if (distance < ITEM_RANGE) this.disturb(ITEM_WAKES * (1 - distance / ITEM_RANGE) * (this.sees(at) ? 1 : 0.35));
  }

  /** The flashlight's squeal, close by. */
  stun() {
    this.disturb(BURST_WAKES);
  }

  hitStun(seconds) {
    if (this.state === 'asleep') {
      this.wake = 1;
      return;
    }
    super.hitStun(seconds);
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    if (!this.begin(dt)) {
      if (this.state === 'asleep') this.sleep(dt, party);
      else if (this.state === 'stirring') this.stir(party);
      else if (this.state === 'rise') this.rise(party);
      else this.chase(dt, party);
    }
    this.animate(dt);
  }

  sleep(dt, party) {
    this.quietFor += dt;
    this.lit = false;
    for (const s of party) {
      const distance = this.distanceTo(s);
      if (distance < TOUCH_RANGE && !s.isStill) this.disturb(dt * 0.5);
      if (!s.flashlightOn || s.locker || distance > LIGHT_RANGE) continue;
      const aimed = ((this.x - s.x) * -Math.sin(s.yaw) + (this.z - s.z) * -Math.cos(s.yaw)) / (distance || 1);
      if (aimed < 0.9 || !this.sees(s)) continue;
      this.lit = true;
      this.disturb(LIGHT_PER_SECOND * dt * (1.3 - distance / LIGHT_RANGE));
    }
    const powered = !!this.game?.world?.powered;
    if (powered && !this.wasPowered) this.disturb(POWER_WAKES);
    this.wasPowered = powered;

    const settling = this.musicNear().length ? MUSIC_SETTLES : this.quietFor > SETTLES_AFTER ? SETTLE_RATE : 0;
    this.wake = Math.max(this.anger * RESTLESS, this.wake - settling * dt);
    if (this.wake < 1) return;
    this.enter('stirring');
    cry(this, 'sleeperWake');
    this.game?.announce?.('Something just got up.', 3.5);
  }

  stir(party) {
    const near = this.nearest(party);
    if (near) this.turnTowards(near, 0.12);
    if (this.stateTime > STIR_SECONDS) this.enter('rise');
  }

  rise(party) {
    const near = this.nearest(party);
    if (near) this.turnTowards(near, 0.08);
    if (this.stateTime > RISE_SECONDS) this.enter('chase');
  }

  chase(dt, party) {
    this.go('chase');
    this.prey = this.nearest(party);
    const { prey } = this;
    if (!prey) return;
    if (prey.locker ? this.distanceTo(prey.locker.front) < 0.9 : this.canGrab(prey, GRAB)) {
      this.catchOne(prey, prey.locker ? 'locker' : 'awake');
      return;
    }
    this.walkTo(prey.locker?.front ?? prey, CHASE_SPEED, dt, 0.5);
  }

  isComingFor(player) {
    return this.state === 'chase' && this.prey === player;
  }

  netState() {
    return { wake: Math.round(this.wake * 100) / 100 };
  }

  applyNet({ wake }) {
    if (wake != null) this.wake = wake;
  }

  animate(dt) {
    super.animate(dt);
  }
}
