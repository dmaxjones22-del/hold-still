// The Echo. A dark copy of you, walking the path you took a few seconds ago.
// Design: per-player echoes in co-op. Your own past stalks you, and four trails of ~60 samples stay cheap.
// One visible body follows the focus player's delayed trail; this.shadows[] holds every survivor's echo pose.
// Kill if ANY echo touches its owner (distance < 0.85). Sound and most items do nothing; a stun only freezes it.
//
// Integrator: snapshot this.shadows and model.glitch if guests should see the extra trails.
import { Walker, between } from './common.js';
import { Sounds, cry } from './sounds.js';

const SAMPLE_EVERY = 0.1;
const TRAIL_MAX = 60;
const DELAY_START = 5.5;
const DELAY_END = 2.2;
const DELAY_SHRINK = 100;
const TOUCH = 0.85;
const STUN_SECONDS = 1.4;
const OPENING_SECONDS = 8;

export class Echo extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      touch: ['You walked into yourself', 'It is a few seconds behind you. Do not double back on your own path.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.age = 0;
    this.sampleIn = 0;
    this.trails = new Map();
    this.shadows = [];
    this._netShadows = null;
    this.frozen = 0;
    this.stunFor = STUN_SECONDS;
    this.delayBonus = 0;
    this.banished = false;
    this.enter('follow');
  }

  applyWildcardScale(scale) {
    this.delayBonus = scale?.delayBonus ?? 2.5;
  }


  stun(seconds = STUN_SECONDS) {
    this.frozen = Math.max(this.frozen, seconds);
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'echoGlitch');
  }

  isInEarshot() {
    return false;
  }

  hear() { /* follows your trail only; ignores noise */ }

  isComingFor(player) {
    const shadow = this.shadows.find((item) => item.owner === player || item.id === player?.id);
    return Boolean(shadow && between(shadow, player) < 8);
  }

  get chasing() {
    return this.shadows.some((shadow) => shadow.near);
  }

  delay() {
    const t = Math.min(1, (this.age / DELAY_SHRINK) + this.anger * 0.35);
    return DELAY_START + (this.delayBonus || 0) + (DELAY_END - DELAY_START) * t;
  }

  netState() {
    return {
      glitch: Math.round((this.model?.glitch ?? 0) * 100) / 100,
      shadows: (this.shadows ?? []).map((shadow) => ({
        id: shadow.id ?? 0,
        x: Math.round(shadow.x * 100) / 100,
        z: Math.round(shadow.z * 100) / 100,
        yaw: Math.round((shadow.yaw ?? 0) * 100) / 100,
        speed: Math.round((shadow.speed ?? 0) * 100) / 100,
        near: !!shadow.near,
      })),
    };
  }

  applyNet(net = {}) {
    if (net.glitch != null && this.model) this.model.glitch = net.glitch;
    if (!Array.isArray(net.shadows)) return;
    this._netShadows = net.shadows;
    this.shadows = net.shadows.map((shadow) => ({ ...shadow, owner: null }));
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    if (this._netShadows?.length) {
      this.age += dt;
      this.frozen = Math.max(0, this.frozen - dt);
      this.shadows = this._netShadows.map((shadow) => ({ ...shadow, owner: null }));
      const body = this.shadows[0];
      if (body && this.frozen <= 0) {
        this.x = body.x;
        this.z = body.z;
        this.heading = body.yaw;
        this.speed = body.speed;
      }
      this.animate(dt);
      return;
    }
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] ?? player;
    this.age += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.frozen = Math.max(0, this.frozen - dt);
    if (this.frozen <= 0 && (this.blinkOut ?? 0) <= 0) {
      if (this.model?.root) this.model.root.visible = true;
    }

    this.sampleIn -= dt;
    if (this.sampleIn <= 0) {
      this.sampleIn += SAMPLE_EVERY;
      for (const survivor of survivors) this.record(survivor);
    }

    const wait = this.delay();
    this.shadows = survivors.map((survivor) => this.poseFor(survivor, wait));

    const body = this.shadows.find((shadow) => shadow.owner === focus) ?? this.shadows[0];
    if (body && this.frozen <= 0) {
      this.x = body.x;
      this.z = body.z;
      this.heading = body.yaw;
      this.speed = body.speed;
    }

    if (this.age > OPENING_SECONDS && this.frozen <= 0) {
      for (const shadow of this.shadows) {
        const owner = shadow.owner;
        if (!owner || owner.locker) continue;
        if (between(shadow, owner) < TOUCH) {
          if (owner.id != null && this.onCatchRemote) this.onCatchRemote(owner.id, 'touch');
          else this.onCatch('touch');
          return;
        }
      }
    }

    if (this.state === 'stunned' && this.frozen <= 0) this.enter('follow');
    if (Math.random() < dt * 0.35) cry(this, 'echoGlitch', 0.5);
    this.animate(dt);
  }

  record(survivor) {
    const key = survivor.id ?? survivor;
    let trail = this.trails.get(key);
    if (!trail) {
      trail = [];
      this.trails.set(key, trail);
    }
    trail.push({ x: survivor.x, z: survivor.z, yaw: survivor.yaw ?? 0, t: this.age });
    const scent = (survivor.charmMods?.sense?.scent ?? 1) * (survivor.perkMods?.sense?.scent ?? 1);
    const fade = survivor.charmMods?.trailFadeMul ?? 1;
    const max = Math.max(12, Math.round(TRAIL_MAX * scent / fade));
    while (trail.length > max) trail.shift();
  }

  poseFor(survivor, wait) {
    const key = survivor.id ?? survivor;
    const trail = this.trails.get(key) ?? [];
    const targetT = this.age - wait;
    let sample = trail[0] ?? { x: survivor.x, z: survivor.z, yaw: survivor.yaw ?? 0, t: this.age };
    for (let i = 0; i < trail.length; i++) {
      if (trail[i].t <= targetT) sample = trail[i];
      else break;
    }
    const next = trail.find((item) => item.t > sample.t);
    let { x, z, yaw } = sample;
    if (next && next.t !== sample.t) {
      const u = Math.min(1, Math.max(0, (targetT - sample.t) / (next.t - sample.t)));
      // Up the stairs where they went up the stairs, whichever storey each footprint belongs to.
      const step = { x: sample.x + (this.level.fold(next, sample.x).x - sample.x) * u, z: sample.z + (next.z - sample.z) * u };
      this.level.cross(step);
      ({ x, z } = step);
      yaw = sample.yaw + (next.yaw - sample.yaw) * u;
    }
    const dist = between({ x, z }, survivor);
    return { owner: survivor, id: survivor.id, x, z, yaw, speed: dist > 0.2 ? 2.2 : 0, near: dist < 8 };
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    const closeness = this.shadows.reduce((best, shadow) => (
      shadow.owner ? Math.min(best, between(shadow, shadow.owner)) : best
    ), 20);
    model.glitch = Math.min(1, 0.25 + (1 - Math.min(1, closeness / 10)) * 0.75 + (this.frozen > 0 ? 0.4 : 0));
    model.update(dt, {
      threat: this,
      speed: this.speed,
      reach: closeness < 2 ? 0.8 : 0.2,
      jaw: 0.2,
      stunned: this.frozen > 0 ? 1 : 0,
    });
    model.alignFace?.(null, 1);
  }
}
