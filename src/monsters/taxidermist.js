// The Taxidermist — posed stuffed figures; one of them moves only while the lights flicker.
// Always an electrical buzz before a flicker. Bottle smashed near a light starts a local flicker.
import * as THREE from 'three';
import { Walker, between, pick, rand, isWatched } from './common.js';
import { cry } from './sounds.js';
import { createTaxidermyDummy } from '../models/modelFactories.js';

const SPEED = { lunge: 5.2, relocate: 0 };
const CATCH_DISTANCE = 1.2;
const STUN_SECONDS = 3.5;
const OPENING = 10;
const NOISE_FLICKER = 2;
const FIGURE_COUNT = [6, 10];
const BUZZ_LEAD = 0.55;

export class Taxidermist extends Walker {
  blind = false;
  silent = true;

  constructor(options) {
    super(options);
    this.deaths = {
      mounted: ['You were mounted', 'It only moves in the flicker. Watch for wet stitches — and listen for the buzz before the lights die.'],
    };
    this.decoys = [];
    this.reset();
  }

  reset() {
    this.clearDecoys();
    this.placeAtStart();
    this.alive = 0;
    this.stunFor = STUN_SECONDS;
    this.flickering = false;
    this.flickerFor = 0;
    this.nextFlickerIn = rand(8, 14);
    this.buzzIn = null;
    this.poseIndex = 0;
    this.poses = this.pickPoses(rand(...FIGURE_COUNT));
    this.realIndex = Math.floor(Math.random() * this.poses.length);
    this.placeAtPose(this.realIndex);
    this.spawnDecoys();
    this.lungeTarget = null;
    this.tell = Math.random() < 0.5 ? 'stitches' : 'head';
    this.enter('posed');
  }

  clearDecoys() {
    for (const dummy of this.decoys) {
      dummy.root.parent?.remove(dummy.root);
    }
    this.decoys = [];
  }

  pickPoses(count) {
    const start = this.level.find('S')[0];
    const pool = [...this.level.floor].sort(() => Math.random() - 0.5);
    const chosen = [];
    for (const cell of pool) {
      if (between(cell, start) < 6) continue;
      if (chosen.some((p) => between(p, cell) < 3.5)) continue;
      chosen.push({ x: cell.x, z: cell.z, yaw: rand(0, Math.PI * 2), pose: Math.floor(rand(0, 5)) });
      if (chosen.length >= count) break;
    }
    while (chosen.length < count) {
      const cell = pick(this.level.floor);
      chosen.push({ x: cell.x, z: cell.z, yaw: rand(0, Math.PI * 2), pose: Math.floor(rand(0, 5)) });
    }
    return chosen;
  }

  spawnDecoys() {
    const scene = this.game?.scene;
    for (let i = 0; i < this.poses.length; i++) {
      if (i === this.realIndex) continue;
      const pose = this.poses[i];
      const dummy = createTaxidermyDummy(pose.pose % 3);
      dummy.root.position.set(pose.x, 0, pose.z);
      dummy.root.rotation.y = pose.yaw;
      dummy.setPose(pose.pose);
      dummy.wetStitches = 0;
      scene?.add(dummy.root);
      this.decoys.push(dummy);
    }
  }

  placeAtPose(index) {
    const pose = this.poses[index];
    this.poseIndex = index;
    this.x = pose.x;
    this.z = pose.z;
    this.heading = pose.yaw;
    this.speed = 0;
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.flickering = false;
    this.enter('stunned');
    cry(this, 'hurt');
  }
  isInEarshot() { return false; }

  /** A noise beside it brings the next flicker forward. */
  onNoise() {
    this.nextFlickerIn = Math.min(this.nextFlickerIn, NOISE_FLICKER);
  }

  isComingFor() {
    return this.flickering && this.state === 'lunge';
  }

  /** Bottle smash near a ceiling lamp shorts it into a local flicker. */
  hitByBottle(at) {
    if (!at) return false;
    const lamps = this.world?.lamps ?? this.game?.world?.lamps ?? [];
    let nearest = null;
    let best = Infinity;
    for (const lamp of lamps) {
      const d = between(at, lamp);
      if (d < best) { best = d; nearest = lamp; }
    }
    if (!nearest || best > 3.5) return false;
    this.startLocalFlicker(nearest);
    return true;
  }

  startLocalFlicker(lamp) {
    cry(this, 'taxidermistBuzz', 0.9);
    this.buzzIn = 0.2;
    this.pendingLocal = lamp;
    this.nextFlickerIn = Math.min(this.nextFlickerIn, BUZZ_LEAD);
  }

  scheduleFlicker() {
    // Bursts get more frequent over the round.
    const age = Math.max(0, this.alive - OPENING);
    const base = Math.max(2.5, 12 - age * 0.08);
    this.nextFlickerIn = rand(base * 0.6, base * 1.1);
    this.buzzIn = BUZZ_LEAD;
    cry(this, 'taxidermistBuzz', 1);
  }

  beginFlicker() {
    this.flickering = true;
    this.flickerFor = rand(0.9, 1.6);
    this.pendingLocal = null;
    // Relocate or lunge.
    if (Math.random() < 0.55) {
      const others = this.poses.map((_, i) => i).filter((i) => i !== this.poseIndex);
      this.placeAtPose(pick(others));
      this.realIndex = this.poseIndex;
      this.enter('posed');
      cry(this, 'taxidermistScrape', 0.6);
    } else {
      this.enter('lunge');
      cry(this, 'taxidermistScrape', 1);
    }
  }

  update(dt, player, party = null) {
    // Ensure decoys exist once the game scene is wired.
    if (!this.decoys.length && this.poses?.length && this.game?.scene) this.spawnDecoys();

    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      this.flickering = false;
      if (this.stateTime > this.stunFor) this.enter('posed');
      this.animate(dt, focus);
      return;
    }

    if (this.alive > OPENING) {
      if (this.buzzIn != null) {
        this.buzzIn -= dt;
        if (this.buzzIn <= 0) {
          this.buzzIn = null;
          this.beginFlicker();
        }
      } else if (!this.flickering) {
        this.nextFlickerIn -= dt;
        if (this.nextFlickerIn <= 0) this.scheduleFlicker();
      }
    }

    if (this.pendingLocal && this.buzzIn == null && !this.flickering) {
      // Local short: dim that lamp hard for a bit and allow a short move window.
      const lamp = this.pendingLocal;
      lamp.level = 0.05;
      lamp.nextFlicker = 0.08;
      this.beginFlicker();
    }

    if (this.flickering) {
      this.flickerFor -= dt;
      if (this.state === 'lunge') {
        this.walkTo(focus, SPEED.lunge, dt, 0.4);
        const victim = survivors.find((s) => !s.locker && this.distanceTo(s) < CATCH_DISTANCE);
        if (victim) {
          if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'mounted');
          else this.onCatch('mounted');
          return;
        }
      }
      if (this.flickerFor <= 0) {
        this.flickering = false;
        this.enter('posed');
        // Snap to nearest pose spot after a lunge.
        let best = 0;
        let bestD = Infinity;
        this.poses.forEach((p, i) => {
          const d = between(this, p);
          if (d < bestD) { bestD = d; best = i; }
        });
        this.placeAtPose(best);
        this.realIndex = best;
      }
    }

    this.animate(dt, focus);
  }

  animate(dt, focus) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.frozen = this.flickering ? 0 : 1;
    this.model.wetStitches = 0;
    this.model.lookYaw = 0;

    // Subtle tell while steady: wet stitches in the flashlight, or head turned toward you.
    if (!this.flickering && focus?.camera) {
      const lit = focus.flashlightOn && isWatched(focus.camera, this.level, this, { slack: 0.15, range: 12 });
      if (this.tell === 'stitches' && lit) this.model.wetStitches = 1;
      if (this.tell === 'head' && this.distanceTo(focus) < 14) {
        const desired = Math.atan2(focus.x - this.x, focus.z - this.z);
        let delta = desired - this.heading;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        this.model.lookYaw = THREE.MathUtils.clamp(delta, -0.45, 0.45);
      }
    }

    const pose = this.poses[this.poseIndex];
    this.model.setPose?.(pose?.pose ?? 0);
    this.model.update?.(dt, {
      speed: this.speed,
      reach: this.state === 'lunge' ? 0.8 : 0,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      frozen: this.flickering ? 0 : 1,
      wetStitches: this.model.wetStitches,
      lookYaw: this.model.lookYaw,
    });
  }
}
