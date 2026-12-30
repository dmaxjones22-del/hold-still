// The Mourner — follows each survivor's decaying scent trail along the path they walked.
import { Walker, between, rand } from './common.js';
import { cry } from './sounds.js';

export const TRAIL_SAMPLE_EVERY = 0.12;
export const TRAIL_MAX = 80;
export const TRAIL_POINT_GAP = 0.38;
export const DOUBLING_BACK_RANGE = 1.15;
export const DOUBLING_BACK_COS = -0.35;
const SPEED = { roam: 0.7, track: 2.35, chase: 3.8 };
export const CATCH_DISTANCE = 1.05;
const OPENING_SECONDS = 6;
const STUN_SECONDS = 1.6;
const WATER_HEIGHT = 0.08;

export class Mourner extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      catch: ['The scent caught up', 'It walks the trail you left. Double back on your own path, cross water, or wipe your scent to break it.'],
    };
    this.trails = new Map();
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.sampleIn = 0;
    this.trackTarget = null;
    this.trailIndex = 0;
    this.moanIn = 1.2;
    this.enter('roam');
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  hear() {}
  isInEarshot() { return false; }

  isComingFor(player) {
    return (this.state === 'track' || this.state === 'chase') && this.trackTarget === player && this.distanceTo(player) < 12;
  }

  get chasing() {
    return this.state === 'chase';
  }

  effects() {
    return this.game?.worldEffects;
  }

  isWaterAt(x, z) {
    const cell = this.level.cellAt(x, z);
    if (!cell) return true;
    if ('~wW'.includes(cell.char)) return true;
    const flooded = this.level.map?.theme?.floodedTrack;
    if (flooded && this.level.heightAt(x, z) < WATER_HEIGHT) return true;
    return false;
  }

  scentBlockedAt(x, z) {
    const fx = this.effects();
    if (fx?.scentWipedAt?.({ x, z })) return true;
    return false;
  }

  record(survivor) {
    const key = survivor.id ?? survivor;
    if (survivor.scentCleared) {
      this.trails.delete(key);
      return;
    }
    const at = { x: survivor.x, z: survivor.z };
    if (this.isWaterAt(at.x, at.z) || this.scentBlockedAt(at.x, at.z)) {
      this.trails.delete(key);
      return;
    }

    let trail = this.trails.get(key);
    if (!trail) {
      trail = [];
      this.trails.set(key, trail);
    }

    const yaw = survivor.yaw ?? 0;
    const last = trail[trail.length - 1];
    if (last && between(last, at) < TRAIL_POINT_GAP * 0.35) return;

    const cut = trail.findIndex((sample, i) => {
      if (i >= trail.length - 3) return false;
      if (between(sample, at) > DOUBLING_BACK_RANGE) return false;
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const backX = Math.sin(sample.yaw ?? 0);
      const backZ = Math.cos(sample.yaw ?? 0);
      return fwdX * backX + fwdZ * backZ < DOUBLING_BACK_COS;
    });
    if (cut >= 0) trail.splice(0, cut + 1);

    trail.push({ x: at.x, z: at.z, yaw, t: this.alive });
    if (trail.length > TRAIL_MAX) trail.shift();
  }

  pickTrail(survivors) {
    let choice = null;
    for (const s of survivors) {
      const key = s.id ?? s;
      const trail = this.trails.get(key);
      if (!trail?.length) continue;
      const end = trail[trail.length - 1];
      const score = between(this, end) + between(end, s) * 0.35;
      if (!choice || score < choice.score) {
        choice = { survivor: s, trail, score };
      }
    }
    return choice;
  }

  waypoint(trail, index) {
    return trail[Math.min(Math.max(0, index), trail.length - 1)];
  }

  update(dt, player, party = null) {
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] ?? player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    this.sampleIn -= dt;
    if (this.sampleIn <= 0) {
      this.sampleIn += TRAIL_SAMPLE_EVERY;
      for (const s of survivors) this.record(s);
    }

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('roam');
      this.animate(dt);
      return;
    }

    if (this.alive > OPENING_SECONDS && this.trackTarget && !this.trackTarget.locker
      && this.distanceTo(this.trackTarget) < CATCH_DISTANCE) {
      if (this.trackTarget.id != null && this.onCatchRemote) this.onCatchRemote(this.trackTarget.id, 'catch');
      else this.onCatch('catch');
      return;
    }

    const choice = this.pickTrail(survivors);
    if (!choice) {
      this.trackTarget = null;
      this.trailIndex = 0;
      if (!this.goal || this.walkTo(this.goal, SPEED.roam, dt)) {
        this.goal = this.wanderSpot(focus, this.alive < OPENING_SECONDS);
      }
      if (this.state !== 'roam') this.enter('roam');
    } else {
      const { survivor, trail } = choice;
      this.trackTarget = survivor;
      if (this.trailIndex < 0 || this.trailIndex >= trail.length) this.trailIndex = Math.max(0, trail.length - 6);
      const target = this.waypoint(trail, this.trailIndex);
      const nearWp = this.distanceTo(target) < TRAIL_POINT_GAP;
      if (nearWp) this.trailIndex = Math.min(trail.length - 1, this.trailIndex + 1);

      const closeToOwner = between(target, survivor) < 4.5 || this.distanceTo(survivor) < 5.5;
      const moveSpeed = closeToOwner ? SPEED.chase : SPEED.track;
      const dest = closeToOwner ? survivor : this.waypoint(trail, this.trailIndex);
      this.enter(closeToOwner ? 'chase' : 'track');
      this.walkTo(dest, moveSpeed, dt, closeToOwner ? 0.45 : TRAIL_POINT_GAP * 0.85);
    }

    this.moanIn -= dt;
    if (this.moanIn <= 0 && (this.state === 'track' || this.state === 'chase')) {
      this.moanIn = rand(2.2, 4.1);
      cry(this, 'mournerMoan', this.state === 'chase' ? 1 : 0.65);
    }
    this.animate(dt);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    const near = this.trackTarget ? Math.min(1, 8 / Math.max(1, this.distanceTo(this.trackTarget))) : 0;
    model.update(dt, {
      speed: this.speed,
      reach: near * 0.75,
      jaw: 0.2 + near * 0.25,
      stunned: this.state === 'stunned' ? 1 : 0,
    });
    model.alignFace?.(this.trackTarget, 0.4);
  }
}