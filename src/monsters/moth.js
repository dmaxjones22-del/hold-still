// The Moth. Sound barely registers. Light is everything: a flashlight beam, a burning flare, a live ceiling lamp.
// Kill the lights and it drifts, slow and lost. Lock onto a beam and it dives. The burst stuns it for a moment.
//
//   drift (dark) -> drawn (a light) -> dive (on the beam) -> roost        burst -> stunned
import { Walker, between, pick, rand } from './common.js';
import { Sounds, cry } from './sounds.js';

const SPEED = { drift: 0.9, drawn: 2.4, dive: 5.2, roost: 0.4 };
const CATCH_DISTANCE = 1.15;
const LAMP_LIT = 0.55;
const DARK_RANGE = 7;
const STUN_SECONDS = 2.2;
const OPENING_SECONDS = 9;

export class Moth extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.lamps = this.level.find('*');
    this.deaths = {
      dive: ['It found the light', 'It comes to lamps, flares and your flashlight. Kill the beam and stand in the dark.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.lock = null;
    this.stunFor = STUN_SECONDS;
    this.flutterIn = 1;
    this.enter('drift');
  }

  /** Almost deaf. A squeal or a bottle is just another noise in a dark hall. */
  hear() {}

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.lock = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  isInEarshot() {
    return false;
  }

  isComingFor(player) {
    return (this.state === 'drawn' || this.state === 'dive') && this.distanceTo(player) < 14;
  }

  get chasing() {
    return this.state === 'dive';
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    this.flutterIn -= dt;
    if (this.flutterIn <= 0 && this.state !== 'stunned') {
      this.flutterIn = rand(1.4, 2.8);
      if (this.distanceTo(focus) < 16) cry(this, 'mothFlutter', this.state === 'dive' ? 1.1 : 0.7);
    }

    if (this.state === 'dive') {
      const victim = survivors.find((s) => !s.locker && this.distanceTo(s) < CATCH_DISTANCE);
      if (victim) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'dive');
        else this.onCatch('dive');
        return;
      }
    }

    const attractor = this.pickAttractor(survivors);
    switch (this.state) {
      case 'drift': this.drift(dt, focus, attractor); break;
      case 'drawn': this.drawn(dt, focus, attractor); break;
      case 'dive': this.dive(dt, focus, attractor); break;
      case 'roost': this.roost(dt, focus, attractor); break;
      case 'stunned': if (this.stateTime > this.stunFor) this.enter('drift'); break;
    }
    this.animate(dt);
  }

  pickAttractor(survivors) {
    const lights = [];
    for (const s of survivors) {
      if (s.flashlightOn && !s.locker) lights.push({ x: s.x, z: s.z, kind: 'beam', who: s, weight: 1.4 });
      if (s.burst > 0.2) lights.push({ x: s.x, z: s.z, kind: 'burst', who: s, weight: 2 });
    }
    const items = this.game?.activeItems?.active ?? this.activeItems ?? [];
    for (const item of items) {
      if (!item.landed) continue;
      if (item.kind !== 'flare' && item.kind !== 'worklamp') continue;
      const at = item.mesh?.position ?? item;
      lights.push({ x: at.x, z: at.z, kind: item.kind, weight: item.kind === 'worklamp' ? 1.8 : 1.6 });
    }
    const lamps = this.world?.lamps ?? this.lamps;
    for (const lamp of lamps) {
      const level = lamp.level ?? 1;
      if (level < LAMP_LIT) continue;
      lights.push({ x: lamp.x, z: lamp.z, kind: 'lamp', weight: 0.7 + level * 0.4 });
    }
    if (!lights.length) return null;
    lights.sort((a, b) => (between(a, this) / a.weight) - (between(b, this) / b.weight));
    return lights[0];
  }

  inDarkness(survivors) {
    const anyBeam = survivors.some((s) => s.flashlightOn && !s.locker && this.distanceTo(s) < 16);
    if (anyBeam) return false;
    const lamps = this.world?.lamps ?? [];
    const litNear = lamps.some((lamp) => (lamp.level ?? 1) >= LAMP_LIT && this.distanceTo(lamp) < DARK_RANGE);
    if (litNear) return false;
    const items = this.game?.activeItems?.active ?? [];
    return !items.some((item) => item.kind === 'flare' && item.landed && between(item.mesh?.position ?? item, this) < 10);
  }

  drift(dt, player, attractor) {
    if (attractor && this.alive > OPENING_SECONDS) {
      this.lock = attractor;
      this.enter(attractor.kind === 'beam' || attractor.kind === 'burst' ? 'dive' : 'drawn');
      return;
    }
    if (!this.goal || this.walkTo(this.goal, SPEED.drift, dt)) this.goal = this.wanderSpot(player, this.alive < OPENING_SECONDS);
  }

  drawn(dt, player, attractor) {
    const target = attractor ?? this.lock;
    if (!target) {
      this.enter('drift');
      return;
    }
    this.lock = target;
    if (target.kind === 'beam' && this.distanceTo(target) < 10) {
      this.enter('dive');
      return;
    }
    if (this.walkTo(target, SPEED.drawn, dt, 0.8)) this.enter('roost');
    if (this.inDarkness([player]) && this.stateTime > 2) this.enter('drift');
  }

  dive(dt, player, attractor) {
    const beam = attractor?.kind === 'beam' || attractor?.kind === 'burst' ? attractor : this.lock;
    if (!beam || (beam.who && (!beam.who.flashlightOn || beam.who.locker))) {
      this.lock = null;
      this.enter(this.inDarkness([player]) ? 'drift' : 'drawn');
      return;
    }
    this.lock = beam;
    this.walkTo(beam, SPEED.dive, dt, 0.4);
  }

  roost(dt, player, attractor) {
    this.heading += Math.sin(this.stateTime * 2.4) * dt;
    if (attractor && attractor.kind === 'beam') {
      this.enter('dive');
      return;
    }
    if (this.stateTime > rand(2.5, 4.5) || this.inDarkness([player])) this.enter(attractor ? 'drawn' : 'drift');
  }

  stepSound(weight) {
    Sounds.mothFlutter?.(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, {
      speed: this.speed,
      reach: this.state === 'dive' ? 1 : this.state === 'drawn' ? 0.4 : 0,
      jaw: this.state === 'dive' ? 0.8 : 0.1,
      stunned: this.state === 'stunned' ? 1 : 0,
    });
    model.alignFace?.(null, 1);
  }
}
