// The Still One. It can see, and it always knows where you are, but it can only move while nobody is looking at it.
// Watched, with the light on it or close enough to make out, it is a statue. Look away, blink the light off, or put a
// wall between you, and it comes. It ignores every sound, so bottles and crouching do nothing.
//
//   frozen (watched) <-> stalking (unwatched)      burst -> pinned (frozen for a few seconds, watched or not)
import { Walker, isWatched } from './common.js';
import { Sounds, cry } from './sounds.js';

const SPEED = 2.9;
/** How far away it can still be made out with the flashlight off. */
const DARK_SIGHT = 4.5;
/** Closer than this, it can reach you, but only while you aren't looking. */
const REACH = 1.35;
/** Seconds it must be unwatched and within reach before it takes you, so a glance away isn't instant death. */
const GRAB_SECONDS = 0.45;
const PIN_SECONDS = 4;
/** Standing this close to a ceiling lamp, it can be made out from across the room without the flashlight. */
const LAMP_RANGE = 4;
/** Seconds at the start of a run before it begins to follow, so nobody is hunted from the first step. */
const OPENING_SECONDS = 12;

export class StillOne extends Walker {
  /** Stone doesn't breathe: only its scraping gives it away. */
  silent = true;

  constructor(options) {
    super(options);
    this.lamps = this.level.find('*');
    this.deaths = {
      grabbed: ['It moved', 'It only moves when you aren’t looking. Keep your eyes, and your light, on it.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.pinned = 0;
    this.heldFor = 0;
    this.alive = 0;
    this.grabFor = 0;
    this.unwatchedFor = 0;
    this.watched = false;
    this.wanderGoal = null;
    this.lastPlayerDistance = Infinity;
    this.enter('stalking');
  }


  /** Flashlight burst pins it in place. */
  stun() {
    this.pinned = PIN_SECONDS;
    cry(this, 'stoneLock');
  }

  hitStun(seconds) {
    this.pinned = Math.max(this.pinned ?? 0, seconds);
    this.watched = true;
    cry(this, 'stoneLock');
  }

  /** Burning light holds it like a stare does. Called every frame it stands in a flare's glow. */
  hold(seconds) {
    this.heldFor = Math.max(this.heldFor, seconds);
  }

  /** Only turns its wandering; what it follows is what it can reach unseen. */
  onNoise(spot) {
    if (this.alive > OPENING_SECONDS) this.wanderGoal = spot;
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

    const held = this.heldFor > 0;
    this.heldFor = Math.max(0, this.heldFor - dt);
    const underLamp = this.level.exitOpen || this.lamps.some((lamp) => this.distanceTo(lamp) < LAMP_RANGE && this.level.canSee(lamp.x, lamp.z, this.x, this.z));
    // Watched if ANY living survivor is looking at it (co-op rule).
    // In a locker you can only watch through the slats, and your light is off.
    const seen = survivors.some((s) => {
      const lit = s.flashlightOn || s.burst > 0.2 || underLamp;
      return s.camera && isWatched(s.camera, this.level, { x: this.x, z: this.z, centreHeight: 1.6 }, { range: lit ? 26 : DARK_SIGHT });
    });
    // Hand Mirror lets you watch it while walking away.
    const mirrored = survivors.some((s) => s.mirrorFor > 0 && s.mirrorWatch === this);
    const watched = this.pinned > 0 || held || seen || mirrored;
    if (this.watched && !watched) this.unwatchedFor = 0;
    if (!this.watched && watched && this.stateTime > 0.5) cry(this, 'stoneLock');
    this.watched = watched;
    this.model.frozen = watched ? 1 : 0;

    const distance = this.distanceTo(focus);
    this.lastPlayerDistance = distance;
    if (watched) {
      if (this.state !== 'frozen') this.enter('frozen');
      this.grabFor = 0;
    } else {
      this.unwatchedFor += dt;
      if (this.state !== 'stalking') this.enter('stalking');
      this.stalk(dt, focus);
      const victim = survivors.find((s) => !s.locker && this.distanceTo(s) < REACH && this.level.canSee(this.x, this.z, s.x, s.z));
      this.grabFor = victim ? this.grabFor + dt : 0;
      if (this.grabFor > GRAB_SECONDS) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'grabbed');
        else this.onCatch('grabbed');
        return;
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
    // Salts frenzy amps the rush and weaves erratically while unseen.
    const frenzy = this._frenzyRush ?? 1;
    const rush = (1 + Math.min(0.35, this.unwatchedFor * 0.08) + this.anger * 0.1) * frenzy;
    const target = frenzy > 1
      ? { x: player.x + (Math.random() - 0.5) * 2.5, z: player.z + (Math.random() - 0.5) * 2.5 }
      : player;
    this.walkTo(target, SPEED * rush, dt, REACH * 0.7);
  }

  stepSound(weight) {
    Sounds.stoneScrape(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    // Watched, it holds whatever pose it was caught in. Only the burst makes it shudder.
    if (!this.watched || this.pinned > 0) model.update(dt, { speed: this.speed, reach: this.state === 'stalking' ? 0.6 : 0, stunned: this.pinned > 0 ? 1 : 0 });
    model.alignFace(null, 1);
  }
}
