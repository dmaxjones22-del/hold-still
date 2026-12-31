// The Crawler lives in the vents, then hunts on floors, walls and ceilings.
// Extremely long limbs; scrapes and taps overhead so you hear it above you.
// Bottles lure it; snares at vent exits hold it; a direct thrown hit on a wall knocks it down harder.
//
//   vent -> emerge -> prowl / climb / chase / drop -> vent
//   prowl / chase / climb -> stunned (snare or knock-down) -> vent
import { Walker, between, pick, rand } from './common.js';
import { Sounds, cry } from './sounds.js';
import {
  ambushPerchIndex, buildCrawlerSurfaces, findSurfacePath, nearestSurfaceIndex,
} from './crawlerSurfaces.js';
import { STUN_WALL_KNOCK } from './hits.js';

const VENT_SPEED = 2.3;
const VENT_RUSH = 9;
const WARNING_SECONDS = 2.5;
const PROWL_SPEED = 2.0;
const INVESTIGATE_SPEED = 2.8;
const CHASE_SPEED = 4.3;
const CLIMB_SPEED = 3.4;
const CATCH_DISTANCE = 1.2;
const VENT_SECONDS = [11, 17];
const OUT_SECONDS = [14, 20];
const LURE_SECONDS = 12;
const SIGHT_RANGE = 13;
const OPENING_SECONDS = 10;

export class Crawler extends Walker {
  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['It caught you', 'It came out of the vents — and off the walls. Break a bottle somewhere else, or snare a grate.'],
      drop: ['It dropped on you', 'Listen for scraping overhead. A direct hit while it clings knocks it down.'],
    };
    this.surfaces = buildCrawlerSurfaces(this.level);
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.lureSpot = null;
    this.lureLeft = 0;
    this.chaseGoal = null;
    this.prowlGoal = null;
    this.investigating = false;
    this.away = null;
    this.lastPlayer = null;
    this.rattleIn = 2;
    this.retreat = false;
    this.surface = 'floor';
    this.height = 0;
    this.normal = { x: 0, y: 1, z: 0 };
    this.surfacePath = [];
    this.surfaceIndex = nearestSurfaceIndex(this.surfaces, this.x, 0, this.z, 'floor');
    this.clingFor = 0;
    this.dropTarget = null;
    this.scrapeIn = 1.2;
    this.hitCooldownUntil = 0;
    this.enterVent(rand(OPENING_SECONDS, OPENING_SECONDS + 4));
  }

  enterVent(seconds) {
    this.enter('vent');
    this.ventLeft = seconds;
    this.grate = null;
    this.throughWalls = true;
    this.surface = 'floor';
    this.height = -1.2;
    this.normal = { x: 0, y: 1, z: 0 };
    this.surfacePath = [];
    if (this.model) this.model.vent = 1;
  }

  hear(x, z, radius, loudness = radius) {
    const phys = this.lastPlayer ? (this.lastPlayer.perkMods?.sense?.physical ?? 1) * (this.lastPlayer.charmMods?.sense?.physical ?? 1) : 1;
    const reach = radius * Math.max(0.4, Math.min(1.4, phys));
    if (this.state === 'stunned' || this.distanceTo({ x, z }) > reach) return;
    if (loudness < 40) {
      if (!['prowl', 'climb', 'chase'].includes(this.state)) return;
      const open = !this.level.blocksMovement(this.level.cellAt(x, z));
      this.prowlGoal = open ? { x, z } : this.level.nearestFloor(x, z);
      this.investigating = true;
      if (this.surface !== 'floor') this.descendToFloor();
      return;
    }
    const player = this.lastPlayer;
    if (player && Math.hypot(player.x - x, player.z - z) < 1.5) return;
    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    this.lureSpot = reachable ? { x, z } : this.level.nearestFloor(x, z);
    this.lureLeft = LURE_SECONDS + 4;
    this.retreat = false;
    if (this.surface !== 'floor') this.descendToFloor();
    if (this.state === 'vent') {
      this.ventLeft = Math.min(this.ventLeft, 1.5);
      this.grate = null;
    } else if (this.distanceTo(this.lureSpot) > 14) this.enterVent(0);
  }

  /** Flashlight squeal / scare — ducks back into the vents. */
  stun() {
    if (this.state === 'vent' || this.state === 'stunned') return;
    cry(this, 'grateBurst');
    this.retreat = true;
    this.away = null;
    this.descendToFloor();
    this.enterVent(rand(5, 7));
  }

  hitStun(seconds) {
    if (this.surface !== 'floor') {
      this.knockToFloor(seconds);
      return;
    }
    const left = this.state === 'stunned' ? this.stunFor - this.stateTime : 0;
    this.stunFor = Math.max(seconds, left);
    this.lureSpot = null;
    this.retreat = false;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  /** Thrown-item hit while clinging — longer stun on the floor. */
  knockToFloor(seconds = STUN_WALL_KNOCK) {
    this.descendToFloor();
    this.stunFor = seconds;
    this.lureSpot = null;
    this.enter('stunned');
    cry(this, 'wallFall', 1.2);
    cry(this, 'hurt');
  }

  snare(seconds) {
    // Snares only catch it on the floor (vent exits / crawlspace).
    if (this.surface !== 'floor') return false;
    if (!['prowl', 'chase', 'lured', 'emerge'].includes(this.state)) return false;
    this.stunFor = seconds;
    this.lureSpot = null;
    this.enter('stunned');
    cry(this, 'hurt');
    return true;
  }

  snared() {
    if (this.stateTime < this.stunFor) return;
    this.retreat = true;
    this.away = null;
    this.leave();
  }

  isInEarshot() { return false; }

  isComingFor(player) {
    return (this.state === 'chase' || this.state === 'drop') && this.distanceTo(player) < 14;
  }

  descendToFloor() {
    // Straight down where there is floor below, rather than snapping to the middle of the cell.
    if (this.level.blocksMovement(this.level.cellAt(this.x, this.z))) {
      const floor = this.level.nearestFloor(this.x, this.z);
      this.x = floor.x;
      this.z = floor.z;
    } else this.level.collide(this, 0.25);
    this.height = 0;
    this.surface = 'floor';
    this.normal = { x: 0, y: 1, z: 0 };
    this.surfacePath = [];
    this.surfaceIndex = nearestSurfaceIndex(this.surfaces, this.x, 0, this.z, 'floor');
    this.throughWalls = false;
    if (this.model) this.model.vent = 0;
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = this.pickFocus?.(survivors) || survivors[0] || player;
    this.lastPlayer = focus;
    this.stateTime += dt;
    this.alive += dt;
    this.speed = 0;
    this.lureLeft = Math.max(0, this.lureLeft - dt);
    if (this.lureLeft === 0) this.lureSpot = null;
    this.clingFor = Math.max(0, this.clingFor - dt);
    this.burnGlow = Math.max(0, (this.burnGlow ?? 0) - dt);

    switch (this.state) {
      case 'vent': this.inVent(dt, focus); break;
      case 'emerge': this.emerge(dt, focus); break;
      case 'prowl': this.prowl(dt, focus, survivors); break;
      case 'climb': this.climb(dt, focus, survivors); break;
      case 'chase': this.chase(dt, focus, survivors); break;
      case 'drop': this.drop(dt, focus, survivors); break;
      case 'lured': this.lured(dt, focus); break;
      case 'stunned': this.snared(); break;
    }
    this.animate(dt);
  }

  pickFocus(survivors) {
    if (!survivors?.length) return null;
    let best = survivors[0];
    let bestScore = -Infinity;
    for (const s of survivors) {
      const dist = this.distanceTo(s);
      let score = 80 - dist;
      if (!s.isStill) score += 35;
      if (s.flashlightOn) score += 20;
      if (s.locker) score -= 20;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    return best;
  }

  inVent(dt, player) {
    this.ventLeft -= dt;
    this.height = -1.2;
    const goal = this.retreat ? this.awaySpot(player) : (this.lureSpot ?? player);
    const opening = this.alive < OPENING_SECONDS && !this.lureSpot;
    if (!this.retreat && !opening && this.ventLeft < WARNING_SECONDS) {
      if (!this.grate || between(this.grate, goal) > 12) {
        this.grate = this.chooseGrate(goal);
        this.rattleIn = 0;
      }
      this.atGrate = this.walkTo(this.grate, VENT_RUSH, dt, 0.5);
    } else if (this.distanceTo(goal) > 5) {
      this.walkTo(goal, VENT_SPEED, dt, 1);
    }

    this.rattleIn -= dt;
    if (this.rattleIn <= 0) {
      this.rattleIn = this.grate ? rand(0.7, 1.1) : rand(1.6, 3.2);
      cry(this, 'ventRattle', this.distanceTo(player) < 10 ? 1 : 0.6);
    }
    if (this.ventLeft > 0) return;
    if (this.retreat) {
      this.retreat = false;
      this.ventLeft = rand(4, 7);
      return;
    }
    if (opening) this.ventLeft = 3;
    else if (this.grate && this.atGrate) this.comeOut();
  }

  awaySpot(player) {
    if (!this.away || this.distanceTo(this.away) < 1) this.away = this.wanderSpot(player, true);
    return this.away;
  }

  chooseGrate(near) {
    const vents = this.level.map?.vents;
    const fromVents = vents?.length
      ? vents.map((v) => this.level.at(v.row, v.col)).filter(Boolean)
      : null;
    const pool = fromVents ?? this.level.floor;
    const spots = pool.filter((cell) => between(cell, near) > 4 && between(cell, near) < 9
      && !this.game?.worldEffects?.ventSealedAt(cell));
    for (let i = 0; i < 12 && spots.length; i++) {
      const spot = pick(spots);
      if (this.level.findPath(spot.x, spot.z, near.x, near.z).length <= 8) return spot;
    }
    return spots.length ? pick(spots) : this.level.nearestFloor(near.x, near.z);
  }

  comeOut() {
    this.x = this.grate.x;
    this.z = this.grate.z;
    this.height = 0;
    this.surface = 'floor';
    this.normal = { x: 0, y: 1, z: 0 };
    this.prowlGoal = null;
    this.investigating = false;
    this.throughWalls = false;
    this.model.vent = 0;
    this.surfaceIndex = nearestSurfaceIndex(this.surfaces, this.x, 0, this.z, 'floor');
    this.enter('emerge');
    cry(this, 'grateBurst');
  }

  emerge(dt, player) {
    if (this.stateTime < 1.3) return;
    this.outLeft = rand(...OUT_SECONDS) * (1 + this.anger * 0.3);
    this.enter(this.lureSpot ? 'lured' : 'prowl');
  }

  sees(player) {
    if (player.locker) return false;
    const distance = this.distanceTo(player);
    if (distance > SIGHT_RANGE) return false;
    // From walls/ceilings, line of sight is more generous (peeking over).
    const canSee = this.surface === 'floor'
      ? this.level.canSee(this.x, this.z, player.x, player.z)
      : distance < SIGHT_RANGE;
    if (!canSee) return false;
    return distance < (player.flashlightOn ? SIGHT_RANGE : 5) || (!player.isStill && distance < 8);
  }

  prowl(dt, player, survivors = null) {
    this.outLeft -= dt;
    if (this.lureSpot) return this.enter('lured');
    const party = survivors || [player];
    if (party.some((s) => this.sees(s))) {
      this.enter('chase');
      cry(this, 'ventRattle', 1.2);
      return;
    }
    // Sometimes climb to wait above a doorway.
    if (this.surface === 'floor' && Math.random() < dt * 0.12) {
      this.beginClimb(player);
      return;
    }
    if (!this.prowlGoal || this.walkTo(this.prowlGoal, this.investigating ? INVESTIGATE_SPEED : PROWL_SPEED, dt)) {
      this.investigating = false;
      const near = this.level.floor.filter((cell) => between(cell, player) < 12);
      this.prowlGoal = pick(near.length ? near : this.level.floor);
    }
    if (this.outLeft <= 0) this.leave();
  }

  beginClimb(player) {
    const perch = ambushPerchIndex(this.surfaces, player);
    this.surfaceIndex = nearestSurfaceIndex(this.surfaces, this.x, this.height, this.z);
    this.surfacePath = findSurfacePath(this.surfaces, this.surfaceIndex, perch);
    if (!this.surfacePath.length) return;
    this.surfacePath.unshift(this.surfaceIndex);
    this.clingFor = rand(3, 7);
    this.enter('climb');
    cry(this, 'wallScrape', 0.8);
  }

  climb(dt, player, survivors = null) {
    this.outLeft -= dt;
    this.followSurface(dt, CLIMB_SPEED);
    this.scrape(dt, player);

    const party = survivors || [player];
    const prey = party.find((s) => this.sees(s) && this.distanceTo(s) < 10 && this.canDropOn(s));
    if (prey) {
      // Skitter across walls toward them, then drop.
      if (this.surface === 'ceiling' || this.height > 1.6) {
        this.dropTarget = prey;
        this.enter('drop');
        cry(this, 'wallScrape', 1.1);
        return;
      }
      this.enter('chase');
      return;
    }

    if (!this.surfacePath.length && this.clingFor <= 0) {
      // Drop back to floor and resume prowl.
      this.descendToFloor();
      this.enter('prowl');
    }
    if (this.outLeft <= 0) {
      this.descendToFloor();
      this.leave();
    }
  }

  chase(dt, player, survivors = null) {
    this.outLeft -= dt;
    if (this.lureSpot) {
      this.descendToFloor();
      return this.enter('lured');
    }
    const party = (survivors || [player]).filter((s) => s && !s.locker);
    if (!party.length) {
      this.enter('prowl');
      return;
    }
    const seen = party.find((s) => this.sees(s)) || player;
    if (this.sees(seen)) this.chaseGoal = { x: seen.x, z: seen.z };

    // During chase: sometimes hop onto walls and cut across.
    if (this.surface === 'floor' && Math.random() < dt * 0.25 && this.distanceTo(seen) > 4) {
      const perch = ambushPerchIndex(this.surfaces, seen);
      this.surfaceIndex = nearestSurfaceIndex(this.surfaces, this.x, 0, this.z, 'floor');
      this.surfacePath = findSurfacePath(this.surfaces, this.surfaceIndex, perch);
      if (this.surfacePath.length) {
        this.surfacePath.unshift(this.surfaceIndex);
        this.enter('climb');
        cry(this, 'wallScrape', 0.9);
        return;
      }
    }

    if (this.surface !== 'floor') {
      this.followSurface(dt, CHASE_SPEED);
      this.scrape(dt, seen);
      if (this.distanceTo(seen) < 5 && this.height > 1.2 && this.canDropOn(seen)) {
        this.dropTarget = seen;
        this.enter('drop');
        return;
      }
    } else {
      for (const s of party) {
        if (this.distanceTo(s) < CATCH_DISTANCE && this.level.canSee(this.x, this.z, s.x, s.z)) {
          if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'chase');
          else this.onCatch('chase');
          return;
        }
      }
      if (this.chaseGoal && this.walkTo(this.chaseGoal, CHASE_SPEED, dt, 0.5)) {
        this.chaseGoal = null;
        this.enter('prowl');
      }
    }
    if (this.outLeft <= 0 && this.distanceTo(player) > 4) {
      this.descendToFloor();
      this.leave();
    }
  }

  /** It senses people through walls from up high, but can only fall on someone on its own side. */
  canDropOn({ x, z }) {
    return this.level.canSee(this.x, this.z, x, z);
  }

  drop(dt, player, survivors = null) {
    const target = this.dropTarget || player;
    // Skitter above, then fall.
    if (this.height > 0.15) {
      const x = this.x + (target.x - this.x) * Math.min(1, dt * 3);
      const z = this.z + (target.z - this.z) * Math.min(1, dt * 3);
      // They may have got round a corner since.
      if (this.level.canWalk(this.x, this.z, x, z, 0)) {
        this.x = x;
        this.z = z;
      }
      this.height = Math.max(0, this.height - dt * 9);
      this.speed = 4;
      this.scrape(dt, target);
      return;
    }
    this.surface = 'floor';
    this.normal = { x: 0, y: 1, z: 0 };
    this.height = 0;
    cry(this, 'wallFall', 1);
    const party = (survivors || [player]).filter((s) => s && !s.locker);
    for (const s of party) {
      if (this.distanceTo(s) < CATCH_DISTANCE + 0.35) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'drop');
        else this.onCatch('drop');
        return;
      }
    }
    this.enter('chase');
  }

  followSurface(dt, speed) {
    if (!this.surfacePath.length) {
      this.speed = 0;
      return;
    }
    const nextId = this.surfacePath[0];
    const next = this.surfaces[nextId];
    if (!next) {
      this.surfacePath.shift();
      return;
    }
    const dx = next.x - this.x;
    const dy = next.y - this.height;
    const dz = next.z - this.z;
    const dist = Math.hypot(dx, dy, dz);
    const share = Math.min(1, (speed * dt) / (dist || 1));
    this.x += dx * share;
    this.height += dy * share;
    this.z += dz * share;
    this.speed = speed;
    this.surface = next.surface;
    this.normal = { x: next.nx, y: next.ny, z: next.nz };
    this.turnTowards(next, dt * 10);
    if (dist < 0.35) {
      this.surfacePath.shift();
      this.surfaceIndex = nextId;
      this.x = next.x;
      this.z = next.z;
      this.height = next.y;
    }
  }

  scrape(dt, player) {
    this.scrapeIn -= dt;
    if (this.scrapeIn > 0) return;
    this.scrapeIn = rand(0.45, 0.9);
    const overhead = this.height > 1.2 || this.surface === 'ceiling';
    cry(this, overhead ? 'ceilingTap' : 'wallScrape', this.distanceTo(player) < 12 ? 1 : 0.55);
  }

  lured(dt, player) {
    if (!this.lureSpot) {
      this.enter('prowl');
      return;
    }
    if (this.surface !== 'floor') this.descendToFloor();
    if (this.walkTo(this.lureSpot, CHASE_SPEED * 0.8, dt, 0.8)) {
      this.heading += Math.sin(this.stateTime * 3) * dt * 2;
      if (this.lureLeft < LURE_SECONDS - 5) {
        this.lureSpot = null;
        this.lureLeft = 0;
        this.leave();
      }
    }
  }

  leave() {
    cry(this, 'ventRattle', 0.8);
    this.enterVent(rand(...VENT_SECONDS) * (1 - this.anger * 0.35));
  }

  stepSound(weight) {
    if (this.state === 'vent') return;
    if (this.surface === 'floor') Sounds.skitter(this.audio, this, weight);
    else cry(this, 'wallScrape', weight * 0.7);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    const hidden = this.state === 'vent' && this.alive > 0;
    model.root.visible = !hidden;

    // Orient to the surface: floor upright, wall splayed, ceiling inverted.
    const n = this.normal || { x: 0, y: 1, z: 0 };
    if (this.surface === 'wall') {
      // Face out from the wall; head twists toward the player.
      const yaw = Math.atan2(n.x, n.z);
      model.root.rotation.set(0, yaw, 0);
      model.root.rotateX(-Math.PI / 2 + 0.15);
    } else if (this.surface === 'ceiling') {
      model.root.rotation.set(Math.PI, this.heading, 0);
    } else {
      model.root.rotation.set(0, this.heading, 0);
    }

    // Head twist toward the focus while clinging.
    const focus = this.lastPlayer;
    if (focus && this.surface !== 'floor' && model.headTwist != null) {
      const desired = Math.atan2(focus.x - this.x, focus.z - this.z) - this.heading;
      model.headTwist = desired;
    } else if (model.headTwist != null) {
      model.headTwist = 0;
    }

    model.surface = this.surface;
    model.update(dt, {
      speed: this.speed,
      reach: this.state === 'chase' || this.state === 'drop' ? 1 : this.state === 'emerge' ? 0.6 : 0,
      jaw: this.state === 'chase' || this.state === 'stunned' || this.state === 'drop' ? 1 : 0.2,
      stunned: this.state === 'stunned' ? 1 : 0,
      surface: this.surface === 'wall' ? 1 : this.surface === 'ceiling' ? 2 : 0,
      unfold: this.state === 'emerge' ? Math.min(1, this.stateTime / 1.3) : 1,
    });

    const targetY = hidden ? -1.5 : this.height;
    model.root.position.y += (targetY - model.root.position.y) * (1 - Math.exp(-8 * dt));
  }
}
