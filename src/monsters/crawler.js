// The Crawler lives in the vents. Most of the time it is out of sight under the floor, travelling in straight lines
// through walls towards you, and you can only follow it by the rattling overhead. Now and then it drops out of a vent
// nearby and hunts on foot, fast, by sight and sound. Holding still doesn't save you once it is out and close.
// Bottles are the answer: breaking glass pulls it into the vents and sends it to the glass, where it stays a while.
// The flashlight burst drives it back into the vents for a few seconds.
//
// A snare left on the floor holds it for a while, and it goes off to lick its wounds afterwards.
//
//   vent (hidden, travelling) -> emerge -> prowl / chase -> vent ...        burst -> vent (retreat)
//   prowl / chase / lured -> stunned (snared) -> vent (retreat)
import { Walker, between, pick, rand } from './common.js';
import { Sounds } from './sounds.js';

const VENT_SPEED = 2.3;
/** Racing through the ducts to the grate it is about to come out of, or to breaking glass. */
const VENT_RUSH = 9;
/** It settles on a grate this many seconds before coming out, and rattles there as a warning. */
const WARNING_SECONDS = 2.5;
const PROWL_SPEED = 2.0;
const INVESTIGATE_SPEED = 2.8;
const CHASE_SPEED = 4.3;
const CATCH_DISTANCE = 1.2;
/** Seconds hidden in the vents between visits, before anger. */
const VENT_SECONDS = [11, 17];
/** Seconds it stays out, hunting, before going back up. */
const OUT_SECONDS = [14, 20];
/** How long it stays at broken glass. */
const LURE_SECONDS = 12;
const SIGHT_RANGE = 13;
const OPENING_SECONDS = 10;

export class Crawler extends Walker {
  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['It caught you', 'It came out of the vents. Break a bottle somewhere else and it will follow the glass.'],
    };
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
    this.enterVent(rand(OPENING_SECONDS, OPENING_SECONDS + 4));
  }

  enterVent(seconds) {
    this.enter('vent');
    this.ventLeft = seconds;
    this.grate = null;
    this.throughWalls = true;
    this.model.vent = 1;
  }

  /** Glass breaks. It drops whatever it was doing and goes to the sound. Smaller noises only matter while it is out. */
  hear(x, z, radius) {
    if (this.state === 'stunned') return;
    if (radius < 40) {
      if (this.state !== 'prowl' || this.distanceTo({ x, z }) > radius * 0.6) return;
      const open = !this.level.blocksMovement(this.level.cellAt(x, z));
      this.prowlGoal = open ? { x, z } : this.level.nearestFloor(x, z);
      this.investigating = true;
      return;
    }
    // A squeal from a far-off flashlight burst is just as loud as glass, but it comes from the player. Only glass
    // breaking somewhere else pulls it away.
    const player = this.lastPlayer;
    if (player && Math.hypot(player.x - x, player.z - z) < 1.5) return;
    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    this.lureSpot = reachable ? { x, z } : this.level.nearestFloor(x, z);
    this.lureLeft = LURE_SECONDS + 4;
    this.retreat = false;
    if (this.state === 'vent') {
      this.ventLeft = Math.min(this.ventLeft, 1.5);
      this.grate = null;
    } else if (this.distanceTo(this.lureSpot) > 14) this.enterVent(0);
    // Otherwise it is close enough to go on foot, so a ringing alarm doesn't bounce it in and out of the vents.
  }

  /** The burst drives it back into the vents, away from you. */
  stun() {
    if (this.state === 'vent' || this.state === 'stunned') return;
    Sounds.grateBurst(this.audio, this);
    this.retreat = true;
    this.away = null;
    this.enterVent(rand(5, 7));
  }

  /** Steps into a snare. Returns false if there is nothing on the floor to catch. */
  snare(seconds) {
    if (!['prowl', 'chase', 'lured'].includes(this.state)) return false;
    this.stunFor = seconds;
    this.lureSpot = null;
    this.enter('stunned');
    this.audio.hurt(this);
    return true;
  }

  snared() {
    if (this.stateTime < this.stunFor) return;
    this.retreat = true;
    this.away = null;
    this.leave();
  }

  isInEarshot() {
    return false;
  }

  isComingFor(player) {
    return this.state === 'chase' && this.distanceTo(player) < 14;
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

    switch (this.state) {
      case 'vent': this.inVent(dt, focus); break;
      case 'emerge': this.emerge(dt, focus); break;
      case 'prowl': this.prowl(dt, focus, survivors); break;
      case 'chase': this.chase(dt, focus, survivors); break;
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
    const goal = this.retreat ? this.awaySpot(player) : (this.lureSpot ?? player);
    const opening = this.alive < OPENING_SECONDS && !this.lureSpot;
    if (!this.retreat && !opening && this.ventLeft < WARNING_SECONDS) {
      if (!this.grate || between(this.grate, goal) > 12) {
        this.grate = this.chooseGrate(goal);
        this.rattleIn = 0;
      }
      this.atGrate = this.walkTo(this.grate, VENT_RUSH, dt, 0.5);
    } else if (this.distanceTo(goal) > 5) {
      // Stays a little way off its target while hidden, so it comes out nearby rather than on top of you.
      this.walkTo(goal, VENT_SPEED, dt, 1);
    }

    this.rattleIn -= dt;
    if (this.rattleIn <= 0) {
      this.rattleIn = this.grate ? rand(0.7, 1.1) : rand(1.6, 3.2);
      Sounds.ventRattle(this.audio, this, this.distanceTo(player) < 10 ? 1 : 0.6);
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

  /** A spot a few metres from `near` that also joins up with it on foot, not one sealed off behind a long wall. */
  chooseGrate(near) {
    const spots = this.level.floor.filter((cell) => between(cell, near) > 4 && between(cell, near) < 9);
    for (let i = 0; i < 12 && spots.length; i++) {
      const spot = pick(spots);
      if (this.level.findPath(spot.x, spot.z, near.x, near.z).length <= 8) return spot;
    }
    return spots.length ? pick(spots) : this.level.nearestFloor(near.x, near.z);
  }

  comeOut() {
    this.x = this.grate.x;
    this.z = this.grate.z;
    this.prowlGoal = null;
    this.investigating = false;
    this.throughWalls = false;
    this.model.vent = 0;
    this.enter('emerge');
    Sounds.grateBurst(this.audio, this);
  }

  emerge(dt, player) {
    // A moment of rearing up out of the grate, which gives you time to react.
    if (this.stateTime < 1.3) return;
    this.outLeft = rand(...OUT_SECONDS) * (1 + this.anger * 0.3);
    this.enter(this.lureSpot ? 'lured' : 'prowl');
  }

  sees(player) {
    if (player.locker) return false;
    const distance = this.distanceTo(player);
    if (distance > SIGHT_RANGE || !this.level.canSee(this.x, this.z, player.x, player.z)) return false;
    // In the dark it only notices you close up, unless your light is on, or you are moving.
    return distance < (player.flashlightOn ? SIGHT_RANGE : 5) || (!player.isStill && distance < 8);
  }

  prowl(dt, player, survivors = null) {
    this.outLeft -= dt;
    if (this.lureSpot) return this.enter('lured');
    const party = survivors || [player];
    if (party.some((s) => this.sees(s))) {
      this.enter('chase');
      Sounds.ventRattle(this.audio, this, 1.2);
      return;
    }
    if (!this.prowlGoal || this.walkTo(this.prowlGoal, this.investigating ? INVESTIGATE_SPEED : PROWL_SPEED, dt)) {
      this.investigating = false;
      const near = this.level.floor.filter((cell) => between(cell, player) < 12);
      this.prowlGoal = pick(near.length ? near : this.level.floor);
    }
    if (this.outLeft <= 0) this.leave();
  }

  chase(dt, player, survivors = null) {
    this.outLeft -= dt;
    if (this.lureSpot) return this.enter('lured');
    const party = (survivors || [player]).filter((s) => s && !s.locker);
    if (!party.length) {
      this.enter('prowl');
      return;
    }
    const seen = party.find((s) => this.sees(s)) || player;
    if (this.sees(seen)) this.chaseGoal = { x: seen.x, z: seen.z };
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
    if (this.outLeft <= 0 && this.distanceTo(player) > 4) this.leave();
  }

  lured(dt, player) {
    if (!this.lureSpot) {
      this.enter('prowl');
      return;
    }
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
    Sounds.ventRattle(this.audio, this, 0.8);
    this.enterVent(rand(...VENT_SECONDS) * (1 - this.anger * 0.35));
  }

  stepSound(weight) {
    if (this.state !== 'vent') Sounds.skitter(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    const hidden = this.state === 'vent' && this.alive > 0; // shown on the title screen
    model.root.visible = !hidden;
    model.update(dt, {
      speed: this.speed,
      reach: this.state === 'chase' ? 1 : this.state === 'emerge' ? 0.6 : 0,
      jaw: this.state === 'chase' || this.state === 'stunned' ? 1 : 0.2,
      stunned: this.state === 'stunned' ? 1 : 0,
    });
    // Sinks through the floor while it is in the vents.
    const target = hidden ? -1.5 : 0;
    model.root.position.y += (target - model.root.position.y) * (1 - Math.exp(-6 * dt));
  }
}
