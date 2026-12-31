// The Lullaby — a porcelain marionette. Harmless while a music box somewhere plays;
// when the tune dies it hunts hard. Hold E at the box to wind it.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { wander: 1.2, hunt: 4.4 };
const WIND_RATE = 0.35;
const DRAIN_BASE = 0.018;
const STUN_SECONDS = 4.5;
const OPENING = 10;
const MOVE_BOX_EVERY = [45, 70];

export class Lullaby extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['The music stopped', 'Keep the music box wound. When the tune dies, it comes for you.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.wound = 1;
    this.age = 0;
    this.stunFor = STUN_SECONDS;
    this.box = this.pickBoxSpot(null);
    this.moveBoxIn = rand(...MOVE_BOX_EVERY);
    this.tuneIn = 0;
    this.boxPrompt = false;
    this.goal = null;
    this.calmFromBox = 0;
    this.enter('wander');
  }

  pickBoxSpot(avoid) {
    const marked = this.level.map?.musicBox;
    if (marked && !avoid) {
      const cell = this.level.at(marked[0], marked[1]);
      if (cell) return { ...cell };
    }
    const far = this.level.floor.filter((cell) => !avoid || between(cell, avoid) > 10);
    return { ...(pick(far.length ? far : this.level.floor)) };
  }


  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  isInEarshot() { return false; }

  isComingFor(player) {
    return this.wound <= 0.05 && ['hunt', 'alert'].includes(this.state) && this.distanceTo(player) < 10;
  }

  /** Called while the player holds interact near the box. */
  wind(dt) {
    if (this.distanceToBox() > 1.8) return false;
    this.wound = Math.min(1, this.wound + WIND_RATE * dt);
    if (Math.random() < dt * 3) cry(this, 'lullabyWind', 0.5);
    return true;
  }

  distanceToBox() {
    return between(this.game?.player ?? this, this.box);
  }

  update(dt, player, party = null) {
    const survivors = (party?.length ? party : [player]).filter(Boolean);
    const focus = survivors[0] || player;
    this.age += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.boxPrompt = between(focus, this.box) < 1.8;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter(this.wound > 0.05 ? 'wander' : 'hunt');
      this.animate(dt);
      return;
    }

    // A thrown music box keeps it calm even if the main box has wound down.
    if (this.calmFromBox > 0) {
      this.calmFromBox = Math.max(0, this.calmFromBox - dt);
      this.wound = Math.max(this.wound, 0.6);
    }

    // Music drains faster as the round goes on.
    const drain = DRAIN_BASE * (1 + this.age / 90) * (1 + this.anger * 0.4);
    if (this.age > OPENING && this.calmFromBox <= 0) this.wound = Math.max(0, this.wound - drain * dt);

    this.moveBoxIn -= dt;
    if (this.moveBoxIn <= 0) {
      this.box = this.pickBoxSpot(this.box);
      this.moveBoxIn = rand(...MOVE_BOX_EVERY);
      cry(this, 'lullabyTune', 0.35);
    }

    this.tuneIn -= dt;
    if (this.wound > 0.05 && this.tuneIn <= 0) {
      this.tuneIn = 1.8;
      // Play at the box so players can home in on it.
      const at = this.box;
      this.audio?.tone?.({ at, type: 'triangle', from: 660, to: 440, duration: 0.7, gain: 0.35, echo: 0.8 });
      cry(this, 'lullabyTune', 0.45);
    }

    const music = this.wound > 0.05;
    if (music) {
      if (this.state !== 'wander') this.enter('wander');
      if (!this.goal || this.walkTo(this.goal, SPEED.wander, dt)) {
        this.goal = this.wanderSpot(focus, true);
      }
    } else {
      if (this.state !== 'hunt') {
        this.enter('hunt');
        cry(this, 'alert');
      }
      for (const s of survivors) {
        if (s.downed || s.escaped) continue;
        if (this.distanceTo(s) < 1.2) {
          if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'chase');
          else this.onCatch('chase');
          return;
        }
      }
      this.walkTo(focus, SPEED.hunt * (1 + this.anger * 0.1), dt);
    }
    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.update?.(dt, {
      speed: this.speed,
      reach: this.state === 'hunt' ? 1 : 0,
      jaw: this.state === 'hunt' ? 0.6 : 0.1,
      stunned: this.state === 'stunned' ? 1 : 0,
      strings: this.wound,
    });
  }
}
