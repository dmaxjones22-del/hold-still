// The Mourner. It doesn't look or listen; it follows the scent each survivor leaves along the way they walked.
//
//   wander -> sniff -> track -> chase, and back to sniff when the trail breaks
//
// Trails fade with time. Retracing your steps lays nothing new, so it is led to the dead end and has to cast about. Water,
// Air Freshener and smoke break the trail too.
import { between } from './common.js';
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const SAMPLE_EVERY = 0.8; // metres
const TRAIL_SECONDS = 75;
/** Moving faster than this counts as running, in m/s. */
const RUNNING = 3.8;
/** Standing water everywhere, so nothing lingers. */
const FLOODED_TRAIL_SECONDS = 22;
/** Walking back over scent at least this old lays nothing new. */
const RETRACE_AGE = 5;
const RETRACE_RANGE = 1.1;
/** The widest hole in a trail it can follow across. */
const GAP = 3.2;
const PICK_UP_RANGE = 5;
const WANDER_SPEED = 1.5;
const TRACK_SPEED = 2.6;
const CHASE_SPEED = 4.4;
const CHASE_RANGE = 5;
const LOSE_RANGE = 8;
const LOSE_SECONDS = 1.5;
const GRAB = 1.1;
const SNIFF_SECONDS = 1.5;
/** It opens a locker only if you went in this recently. */
const LOCKER_FRESH = 20;
const LOCKER_SECONDS = 2.5;
const CALM_START = 15;

export function isWater(level, { x, z }) {
  const y = level.heightAt(x, z);
  if (level.map?.theme?.floodedTrack) return y < 0.3;
  return level.map?.theme?.style === 'forest' && y < -0.3;
}

export class Mourner extends PartyWalker {
  constructor(options) {
    super(options);
    this.chaseHint = 'It has your scent. Double back, cross water, or spray the air to break the trail.';
    this.deaths = {
      found: ['It found you', 'It follows the way you walked. Double back on yourself, cross water, or wipe your scent.'],
      locker: ['It followed you in', 'It can smell a fresh trail up to a locker door. Break the trail before you hide.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.trails = new Map();
    this.trail = null;
    this.lostFor = 0;
  }

  // ---------------------------------------------------------------- scent

  /** Seconds that scent laid now will last: perks and charms fade it, and some make running worse. */
  lifeOf(s, running) {
    const base = this.level.map?.theme?.style === 'flooded' ? FLOODED_TRAIL_SECONDS : TRAIL_SECONDS;
    const fade = (s.perkMods?.walkTrailFadeMul ?? 1) * (s.charmMods?.trailFadeMul ?? 1);
    const blood = s.bloodTrail ? 1.25 : 1;
    return base * getSenseMul(s, 'scent') * (running ? s.perkMods?.sprintTrailMul ?? 1 : 1 / fade) * blood;
  }

  layScent(party) {
    const { alive, level, game } = this;
    const wiped = (spot) => game?.worldEffects?.scentWipedAt(spot);
    for (const s of party) {
      const key = s.id ?? 'self';
      if (!this.trails.has(key)) this.trails.set(key, []);
      const trail = this.trails.get(key);
      for (let i = trail.length - 1; i >= 0; i--) if (alive - trail[i].t > trail[i].life) trail.splice(i, 1);
      const last = trail.at(-1);
      const step = s.lastScentSpot ? between(s, s.lastScentSpot) : Infinity;
      if (step < SAMPLE_EVERY) continue;
      const heading = s.lastScentSpot ? { x: s.x - s.lastScentSpot.x, z: s.z - s.lastScentSpot.z } : null;
      const running = step / Math.max(0.01, alive - (s.lastScentSpot?.t ?? -Infinity)) > RUNNING;
      s.lastScentSpot = { x: s.x, z: s.z, t: alive };
      if (s.locker || isWater(level, s) || wiped(s)) continue;
      const retracing = heading && trail.some((old, i) => {
        const next = trail[i + 1];
        return next && alive - old.t > RETRACE_AGE && between(old, s) < RETRACE_RANGE
          && (next.x - old.x) * heading.x + (next.z - old.z) * heading.z < 0;
      });
      if (retracing && last) continue;
      trail.push({ x: s.x, z: s.z, t: alive, life: this.lifeOf(s, running) });
    }
    this.wipeIn = (this.wipeIn ?? 0) - 1;
    if (this.wipeIn > 0 || !game?.worldEffects) return;
    this.wipeIn = 10;
    for (const trail of this.trails.values()) {
      for (let i = trail.length - 1; i >= 0; i--) if (wiped(trail[i])) trail.splice(i, 1);
    }
  }

  ownerOf(trail, party) {
    return party.find((s) => this.trails.get(s.id ?? 'self') === trail) ?? null;
  }

  /** The freshest scent it can smell from here. */
  pickUp(party) {
    let best = null;
    for (const s of party) {
      const trail = this.trails.get(s.id ?? 'self') ?? [];
      for (const spot of trail) {
        if (this.distanceTo(spot) < PICK_UP_RANGE && (!best || spot.t > best.spot.t) && this.sees(spot)) best = { trail, spot };
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- the hunt

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.layScent(party);
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    if (this.prey && !party.includes(this.prey)) this.lose();
    switch (this.state) {
      case 'sniff': this.sniff(party); break;
      case 'track': this.track(dt, party); break;
      case 'chase': this.chase(dt); break;
      case 'search': this.waitAtLocker(); break;
      default: {
        this.go('wander');
        this.wander(dt, WANDER_SPEED, party);
        if (this.alive > CALM_START && this.pickUp(party)) this.beginSniff();
      }
    }
    if (!['chase', 'search'].includes(this.state) && this.alive > CALM_START) {
      const close = this.nearest(party.filter((s) => !s.locker && this.distanceTo(s) < CHASE_RANGE && this.sees(s)));
      if (close && this.state !== 'wander') this.beginChase(close);
    }
  }

  beginSniff() {
    this.enter('sniff');
    cry(this, 'mournerSniff');
  }

  sniff(party) {
    if (this.stateTime < SNIFF_SECONDS) return;
    const found = this.pickUp(party);
    if (!found) {
      this.lose();
      return;
    }
    this.trail = found.trail;
    this.at = found.spot;
    this.enter('track');
  }

  track(dt, party) {
    const { trail } = this;
    // The spot it is on may have been wiped, or have faded.
    const ahead = trail.filter((spot) => spot.t >= this.at.t);
    const [here, next] = ahead[0] === this.at ? ahead : [this.at, ahead[0]];
    if (!this.walkTo(here, TRACK_SPEED, dt, 0.5) && !this.blockedFor(dt)) return;
    if (next && between(here, next) < GAP) {
      this.at = next;
      return;
    }
    const owner = this.ownerOf(trail, party);
    if (owner?.locker && between(owner.locker.front, here) < GAP && this.alive - here.t < LOCKER_FRESH) {
      this.prey = owner;
      this.enter('search');
      cry(this, 'mournerSniff', 1.2);
      this.tell(owner, 'It is smelling the locker door. Get out, or stay and hope.', 2.5);
      return;
    }
    // Nothing more this way. It won't be fooled by the same stretch twice.
    trail.splice(0, trail.findIndex((spot) => spot.t > here.t) < 0 ? trail.length : trail.findIndex((spot) => spot.t > here.t));
    cry(this, 'mournerSob');
    this.beginSniff();
  }

  waitAtLocker() {
    const { prey } = this;
    this.turnTowards(prey.locker ?? prey, 0.1);
    if (!prey.locker) {
      this.beginChase(prey);
      return;
    }
    if (this.stateTime < LOCKER_SECONDS) return;
    this.catchOne(prey, 'locker');
    this.lose();
  }

  beginChase(s) {
    this.prey = s;
    this.lostFor = 0;
    this.enter('chase');
    cry(this, 'mournerSob', 1.2);
  }

  chase(dt) {
    const { prey } = this;
    const seen = !prey.locker && this.sees(prey);
    this.lostFor = seen ? 0 : this.lostFor + dt;
    if (this.lostFor > LOSE_SECONDS || this.distanceTo(prey) > LOSE_RANGE) {
      this.prey = null;
      this.beginSniff();
      return;
    }
    if (this.canGrab(prey, GRAB)) {
      this.catchOne(prey, 'found');
      this.lose();
      return;
    }
    this.walkTo(prey.locker?.front ?? prey, CHASE_SPEED, dt, GRAB * 0.6);
  }

  lose() {
    this.prey = null;
    this.trail = null;
    this.goal = null;
    this.enter('wander');
  }
}
