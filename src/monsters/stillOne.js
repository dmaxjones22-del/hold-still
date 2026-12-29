// The Still One. It can see, and it always knows where you are, but it can only move while nobody is looking at it.
// Watched, with the light on it or close enough to make out, it is a statue. Look away, blink the light off, or put a
// wall between you, and it comes. It ignores every sound, so bottles and crouching do nothing.
//
//   frozen (watched) <-> stalking (unwatched)      burst -> pinned (frozen for a few seconds, watched or not)
import { Walker, isWatched } from './common.js';
import { Sounds } from './sounds.js';

const SPEED = 2.9;
/** How far away it can still be made out with the flashlight off. */
const DARK_SIGHT = 4.5;
/** Closer than this, it can reach you, but only while you aren't looking. */
const REACH = 1.35;
/** Seconds it must be unwatched and within reach before it takes you, so a glance away isn't instant death. */
const GRAB_SECONDS = 0.45;
const PIN_SECONDS = 4;
/** Seconds at the start of a run before it begins to follow, so nobody is hunted from the first step. */
const OPENING_SECONDS = 12;

export class StillOne extends Walker {
  constructor(options) {
    super(options);
    this.deaths = {
      grabbed: ['It moved', 'It only moves when you aren’t looking. Keep your eyes, and your light, on it.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.pinned = 0;
    this.alive = 0;
    this.grabFor = 0;
    this.unwatchedFor = 0;
    this.watched = false;
    this.wanderGoal = null;
    this.lastPlayerDistance = Infinity;
    this.enter('stalking');
  }

  hear() {}

  stun() {
    this.pinned = PIN_SECONDS;
    Sounds.stoneLock(this.audio, this);
  }

  isInEarshot() {
    return false;
  }

  /** Never "coming for" you in the HUD's sense: the HOLD STILL prompt would be the wrong advice for this one. */
  isComingFor() {
    return false;
  }

  /** Chase music while it is moving unseen and close. Read by the audio hook in index.js. */
  get chasing() {
    return !this.watched && this.lastPlayerDistance < 10;
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.pinned = Math.max(0, this.pinned - dt);

    // Watched if ANY living survivor is looking at it (co-op rule).
    let seen = false;
    for (const s of survivors) {
      const cam = s.camera;
      if (!cam) continue;
      const lit = s.flashlightOn || s.burst > 0.2;
      if (isWatched(cam, this.level, { x: this.x, z: this.z, centreHeight: 1.6 }, { range: lit ? 26 : DARK_SIGHT })) {
        seen = true;
        break;
      }
    }
    const watched = this.pinned > 0 || seen;
    if (this.watched && !watched) this.unwatchedFor = 0;
    if (!this.watched && watched && this.stateTime > 0.5) Sounds.stoneLock(this.audio, this);
    this.watched = watched;
    this.model.frozen = watched ? 1 : 0;

    const distance = this.distanceTo(focus);
    this.lastPlayerDistance = distance;
    if (watched) {
      if (this.state !== 'frozen') this.enter('frozen');
      this.grabFor = 0;
      this.turnTowards(focus, dt * 0.6);
    } else {
      this.unwatchedFor += dt;
      if (this.state !== 'stalking') this.enter('stalking');
      this.stalk(dt, focus);
      for (const s of survivors) {
        const d = this.distanceTo(s);
        const canGrab = !s.locker && d < REACH && this.level.canSee(this.x, this.z, s.x, s.z);
        if (!canGrab) continue;
        this.grabFor += dt;
        if (this.grabFor > GRAB_SECONDS) {
          if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'grabbed');
          else this.onCatch('grabbed');
          return;
        }
        break;
      }
    }
    this.animate(dt);
  }

  stalk(dt, player) {
    const run = this.alive;
    if (run < OPENING_SECONDS || player.locker) {
      // Wanders elsewhere instead of following.
      if (!this.wanderGoal || this.walkTo(this.wanderGoal, SPEED * 0.6, dt)) this.wanderGoal = this.wanderSpot(player, true);
      return;
    }
    // Comes straight for you, a little faster the longer it has gone unseen.
    const rush = 1 + Math.min(0.35, this.unwatchedFor * 0.08) + this.anger * 0.1;
    this.walkTo(player, SPEED * rush, dt, REACH * 0.7);
  }

  stepSound(weight) {
    Sounds.stoneScrape(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, { speed: this.speed, reach: this.state === 'stalking' ? 0.6 : 0, stunned: this.pinned > 0 ? 1 : 0 });
    model.alignFace(null, 1);
  }
}
