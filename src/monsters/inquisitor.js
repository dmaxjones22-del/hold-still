// The Inquisitor. Blind and deaf to voices, it feels iron and feels it move. There is a little in everyone's blood and a lot
// more in their pockets.
//
//   walk <-> pause -> sprint (to where you are going to be) -> grab
//   co-op, after a catch: interrogate -> sprint (after the one who was given up)
//
// It walks in bursts and stops to feel for movement. Someone holding still can stand a couple of metres from it.
import { between, pick } from './common.js';
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

/** How much more iron than a bare body each thing adds. */
const METAL = {
  crowbar: 2.5, snare: 2, fuel: 1.5, worklamp: 1.5, soundgrenade: 1, musicbox: 1, walkietalkie: 1, carkeys: 0.8,
  battery: 0.8, camera: 0.8, airfreshener: 0.6, smokebomb: 0.6, mirror: 0.4, flare: 0.3,
};
const FUSE_METAL = 0.6;
const MOVING_RANGE = 9;
const RANGE_PER_METAL = 3;
const FARTHEST = 24;
const CROUCHED = 0.5;
/** Iron through a wall is fainter. */
const THROUGH_WALLS = 0.65;
const STILL_RANGE = 1.1;
const STILL_FARTHEST = 2;
const WALK_SPEED = 2.2;
const WALK_SECONDS = 1.8;
const PAUSE_SECONDS = 1.1;
const SPRINT_SPEED = 4.6;
const MOST_LEAD = 9; // metres
/** Holding still for this long while it runs at you loses it. */
const LOSES_STILL = 1.2;
const GRAB = 1.2;
const DECOY_SECONDS = 4;
const DECOY_RANGE = 12;
const INTERROGATE_SECONDS = 5;
const INFORMED_SECONDS = 6;
const CALM_START = 14;

export class Inquisitor extends PartyWalker {
  constructor(options) {
    super(options);
    this.blind = true;
    this.chaseHint = 'It felt you move. It is running to where you were going. Stop dead, and hold still.';
    this.deaths = {
      chase: ['It got there first', 'It feels iron move, and runs to where you will be. Hold still, change direction, or carry less metal.'],
      still: ['It found you standing there', 'Holding still hides you, but not at arm’s length, and not with pockets full of iron.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.tracks = new Map(); // survivor -> where they were and how they are moving
    this.informedFor = 0;
    this.stillFor = 0;
    this.decoys = new Set();
    this.enter('walk');
    this.afterStun = 'pause';
  }

  // ---------------------------------------------------------------- iron

  static metalOn(s) {
    const slots = Array.isArray(s.inventory) ? s.inventory : s.inventory?.slots ?? [];
    return slots.reduce((sum, kind) => sum + (METAL[kind] ?? 0), 1 + (s.fuses ?? 0) * FUSE_METAL);
  }

  /** How far off it can feel this person, in metres. */
  rangeFor(s) {
    const metal = Inquisitor.metalOn(s);
    const felt = getSenseMul(s, 'physical');
    if (s.isStill || s.locker) return Math.min(STILL_FARTHEST, STILL_RANGE + (metal - 1) * 0.15) * felt;
    const range = Math.min(FARTHEST, MOVING_RANGE + RANGE_PER_METAL * (metal - 1)) * (s.eye < 1.3 ? CROUCHED : 1) * felt;
    return this.sees(s) ? range : range * THROUGH_WALLS;
  }

  feels(s) {
    return this.distanceTo(s) < this.rangeFor(s);
  }

  follow(dt, party) {
    for (const s of party) {
      const track = this.tracks.get(s) ?? { x: s.x, z: s.z, vx: 0, vz: 0 };
      const blend = 1 - Math.exp(-6 * dt);
      const vx = (s.x - track.x) / dt;
      const vz = (s.z - track.z) / dt;
      // Being sent somewhere else isn't running.
      if (Math.hypot(vx, vz) < 12) {
        track.vx += (vx - track.vx) * blend;
        track.vz += (vz - track.vz) * blend;
      }
      Object.assign(track, { x: s.x, z: s.z });
      this.tracks.set(s, track);
    }
  }

  /** Where they will be when it can get there, going by how they are moving now. */
  meetingPoint(s) {
    const { vx, vz } = this.tracks.get(s) ?? { vx: 0, vz: 0 };
    const pace = Math.hypot(vx, vz);
    if (pace < 0.3) return { x: s.x, z: s.z };
    let lead = 0;
    for (let i = 0; i < 3; i++) lead = between(this, { x: s.x + vx * lead, z: s.z + vz * lead }) / SPRINT_SPEED;
    lead = Math.min(lead, MOST_LEAD / pace);
    // No further than they could actually get in that direction.
    let spot = { x: s.x, z: s.z };
    for (let t = 0.2; t <= lead; t += 0.2) {
      const next = { x: s.x + vx * t, z: s.z + vz * t };
      if (this.level.blocksMovement(this.level.cellAt(next.x, next.z))) break;
      spot = next;
    }
    return spot;
  }

  // ---------------------------------------------------------------- the hunt

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.follow(dt, party);
    if (this.state === 'interrogate') {
      this.alive += dt;
      this.stateTime += dt;
      this.speed = 0;
      this.interrogate(party);
    } else if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    this.informedFor = Math.max(0, this.informedFor - dt);
    if (this.prey && !party.includes(this.prey)) this.lose();
    if (this.state === 'sprint') {
      this.sprint(dt);
      return;
    }
    const felt = this.alive > CALM_START ? this.nearest(party.filter((s) => this.feels(s))) : null;
    if (felt) {
      this.lockOn(felt);
      return;
    }
    this.noticeDecoys();
    if (this.state === 'pause') {
      if (this.stateTime > PAUSE_SECONDS) this.enter('walk');
      return;
    }
    this.go('walk');
    const { goal } = this;
    this.wander(dt, WALK_SPEED, party, [0.1, 0.3]);
    if (this.stateTime > WALK_SECONDS || (goal && !this.goal)) {
      this.speed = 0;
      this.enter('pause');
      cry(this, 'chainSettle', 0.7);
    }
  }

  /** Iron thrown past it is worth a look, once. */
  noticeDecoys() {
    for (const item of this.game?.activeItems?.active ?? []) {
      if (!METAL[item.kind] || this.decoys.has(item.id) || !item.landed || item.elapsed > DECOY_SECONDS) continue;
      if (this.distanceTo(item.mesh.position) > DECOY_RANGE) continue;
      this.decoys.add(item.id);
      this.goal = { x: item.mesh.position.x, z: item.mesh.position.z };
      this.idleFor = 0;
      this.enter('walk');
    }
  }

  lockOn(s) {
    this.prey = s;
    this.stillFor = 0;
    this.aimIn = 0;
    this.enter('sprint');
    cry(this, 'chainPull');
  }

  sprint(dt) {
    const { prey } = this;
    if (this.canGrab(prey, GRAB) || (prey.locker && this.distanceTo(prey) < 0.9)) {
      this.takeOne(prey);
      return;
    }
    const hidden = (prey.isStill || prey.locker) && this.distanceTo(prey) > this.rangeFor(prey);
    this.stillFor = hidden && this.informedFor <= 0 ? this.stillFor + dt : 0;
    if (this.stillFor > LOSES_STILL || this.stateTime > 14) {
      this.loseNear(prey);
      return;
    }
    this.aimIn -= dt;
    if (!this.goal || (this.stillFor === 0 && this.aimIn <= 0)) {
      this.aimIn = 0.25;
      this.goal = this.distanceTo(prey) < 3 ? { x: prey.x, z: prey.z } : this.meetingPoint(prey);
    }
    if (this.walkTo(this.goal, SPRINT_SPEED, dt, 0.4)) {
      this.speed = 0;
      if (this.stillFor > 0) this.loseNear(prey);
    }
  }

  /** It knows it was close, but not how close. */
  loseNear(prey) {
    const spots = this.level.floor.filter((cell) => between(cell, prey) > 4 && between(cell, prey) < 8);
    this.lose();
    this.goal = spots.length ? pick(spots) : null;
    this.enter('pause');
    cry(this, 'chainSettle');
  }

  lose() {
    this.prey = null;
    this.goal = null;
    this.idleFor = 0;
    this.informedFor = 0;
    this.stillFor = 0;
    this.enter('walk');
  }

  takeOne(prey) {
    const moving = !prey.isStill;
    this.lose();
    this.catchOne(prey, moving ? 'chase' : 'still');
    // Only if they are really down, and there is someone left for them to give up.
    const { coop } = this.game ?? {};
    const down = coop?.active && (prey.id != null ? coop.remotes.get(prey.id)?.downed : coop.downed);
    if (!down || !coop.livingSurvivors().length) return;
    const angle = Math.atan2(prey.x - this.x, prey.z - this.z);
    this.heading = angle;
    // Its hands meet about 0.8 m in front of it, where the head is.
    const spot = { x: prey.x - Math.sin(angle) * 0.8, z: prey.z - Math.cos(angle) * 0.8 };
    if (!this.level.isInsideSolid(spot.x, spot.z)) Object.assign(this, spot);
    this.restFor = 0;
    this.enter('interrogate');
    cry(this, 'interrogate');
    coop.stageInterrogateVictim?.(this, prey);
  }

  /** The revealed teammate hears a loud sting and is told it is coming. */
  interrogate(party) {
    if (this.stateTime < INTERROGATE_SECONDS) return;
    if (!party.length) {
      this.lose();
      return;
    }
    const given = pick(party);
    this.lockOn(given);
    this.informedFor = INFORMED_SECONDS;
    this.tell(given, "It knows where you are. It's coming.", 4);
    cry(this, 'inquisitorReveal', 1.5);
  }

  hitStun(seconds) {
    this.prey = null;
    this.informedFor = 0;
    super.hitStun(seconds);
  }

  /** Close enough that only holding still keeps you hidden. */
  isInEarshot(player) {
    return !player.locker && this.stunFor <= 0 && this.state !== 'interrogate' && this.distanceTo(player) < 3.2 && this.sees(player);
  }

  isComingFor(player) {
    return this.state === 'sprint' && this.prey === player && this.informedFor <= 0;
  }
}
