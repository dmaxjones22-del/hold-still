// Legacy Monster brain (listener alias uses Hollow; roster uses watcher.js). Blind sound-hunter. Body in monsterModel.js.
//
//   patrol -> alert (heard something) -> hunt (charges at the sound) -> listen -> search -> patrol
//   search -> peek (listens at a locker)        any -> stunned (deafened)
//
// Someone holding still makes no sound, so it can stand right in front of them and not know. It squeezes past them
// rather than walking into them, and only ever catches someone who moves.

import { cry } from './monsters/sounds.js';
import { slideImmune } from './slide.js';

const RADIUS = 0.35;
const SPEED = { patrol: 1.7, creep: 0.9, search: 2.2, hunt: 4.6 };
/** Anyone moving this close (metres) is caught. */
const CATCH_DISTANCE = 1.25;
/** This close, even moving the mouse makes enough noise to be found. */
const EARSHOT = 3;
/** Where it stops when whatever it heard has gone quiet right in front of it. */
const FACE_TO_FACE = 1.3;
/** Space it leaves when squeezing past someone. */
const ELBOW_ROOM = 0.72;

const ALERT_SECONDS = 0.55;
/** Once it is already listening for someone, it reacts almost at once. */
const STARTLED_SECONDS = 0.2;
const LISTEN_SECONDS = 3.4;
const PEEK_SECONDS = 3.6;
const STUN_SECONDS = 5.5;
/** Time to notice how close it is and freeze, before mouse movement starts to count. */
export const GRACE_SECONDS = 0.8;
/** Mouse travel (pixels, draining over time) that gives you away within earshot. */
export const FIDGET_LIMIT = 70;

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Eases into and out of a run, and slows for sharp turns, so a body never snaps to full speed or slides sideways.
 * `body.pace` is the speed it was moving at last frame.
 */
export function easePace(body, next, wanted, dt) {
  const turn = Math.abs(wrapAngle(Math.atan2(next.x - body.x, next.z - body.z) - body.heading));
  const target = turn > 1 ? wanted * 0.5 : wanted;
  return body.pace + (target - body.pace) * (1 - Math.exp(-8 * dt));
}

export class Monster {
  /** Holding still hides you from it. The HUD only gives that advice for monsters that say so. */
  blind = true;

  /** `onCatch(reason)` fires with 'chase' or 'moved'. */
  constructor({ level, model, audio, onCatch }) {
    Object.assign(this, { level, model, audio, onCatch });
    this.reset();
  }

  reset() {
    const [start] = this.level.find('M');
    this.x = start.x;
    this.z = start.z;
    this.heading = 0;
    this.speed = 0;
    this.pace = 0;
    this.stride = 0;
    this.stunFor = STUN_SECONDS;
    this.trail = null; // which way the last few sounds were heading
    this.anger = 0; // 0..1, rises as fuses go in; it gets faster and hears further
    this.lure = null; // somewhere noisy that it keeps drifting back to
    this.goal = null;
    this.plan = [];
    this.inspecting = null;
    this.obstacle = null; // someone holding still in the open, to be walked around
    this.faceHeight = null; // where it holds its face while listening up close
    this.closeFor = 0;
    this.reactionTime = 0;
    this.settled = false; // its first walk stays away from the player, so a run never opens with a chase
    this.enter('patrol');
  }

  enter(state) {
    this.state = state;
    this.stateTime = 0;
    this.wait = 0;
    this.path = [];
    this.repathIn = 0;
  }

  distanceTo(place) {
    return this.level.gap(this, place);
  }

  /** Close enough that the player has to hold completely still, mouse included. */
  isInEarshot(player) {
    if (this.state === 'stunned') return false;
    // A locker muffles everything unless it is right up against the door.
    if (player.locker) return this.state === 'peek' && this.inspecting === player.locker;
    return this.distanceTo(player) < EARSHOT && this.level.canSee(this.x, this.z, player.x, player.z);
  }

  /** True while it is charging at a sound that came from about where the player is. */
  isComingFor(player) {
    return ['alert', 'hunt'].includes(this.state) && !!this.goal && between(this.goal, player) < 8;
  }

  /**
   * `player` is the focus survivor. Optional `party` is every living survivor — used to catch
   * whoever is closest when several people are in the building.
   */
  update(dt, player, party = null) {
    this.stateTime += dt;
    this.speed = 0;
    this.faceHeight = null;
    const survivors = (party && party.length ? party : [player]).filter(Boolean);
    const focus = this.pickFocus(survivors) || player;
    this.obstacle = survivors.find((s) => s.isStill && !s.locker) || null;
    for (const survivor of survivors) {
      if (this.catches(dt, survivor)) return;
    }

    switch (this.state) {
      case 'patrol': this.patrol(dt, focus); break;
      case 'alert': this.alert(dt); break;
      case 'hunt': this.hunt(dt, focus); break;
      case 'listen': this.listen(dt, focus); break;
      case 'search': this.search(dt, focus); break;
      case 'peek': this.peek(dt, focus); break;
      case 'stunned': if (this.stateTime > this.stunFor) this.startSearch(this, focus); break;
    }
    this.animate(dt);
  }

  /** Prefer noisy / close survivors so co-op hunts feel fair. */
  pickFocus(survivors) {
    if (!survivors?.length) return null;
    let best = survivors[0];
    let bestScore = -Infinity;
    for (const s of survivors) {
      const dist = this.distanceTo(s);
      let score = 80 - dist;
      if (!s.isStill) score += 35;
      if ((s.fidget || 0) > 30) score += 15;
      if (s.locker) score -= 20;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  animate(dt) {
    const { state, model } = this;
    const listening = state === 'listen' || state === 'peek';
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, {
      speed: this.speed,
      reach: state === 'hunt' ? 1 : 0,
      jaw: { alert: 1, hunt: 0.8, stunned: 1, listen: 0.3, peek: 0.3 }[state] ?? 0.08,
      stunned: state === 'stunned' ? 1 : 0,
      crouch: this.faceHeight === null ? 0 : 1,
      listen: listening || state === 'alert' ? 1 : 0,
    });
    model.alignFace(this.faceHeight, 1 - Math.exp(-7 * dt));
  }

  // ---------------------------------------------------------------- hearing

  /** `radius` is how far this kind hears the sound after occlusion (see monsters/hearing.js). */
  hear(x, z, radius) {
    const otherFloor = this.level.storeys && this.level.storeyOf(x) !== this.level.storeyOf(this.x);
    const distance = otherFloor && this.level.reach ? this.level.reach(this, { x, z }) : this.distanceTo({ x, z });
    if (this.state === 'stunned' || distance > radius * (1 + this.anger * 0.25)) return;

    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    const heard = reachable ? { x, z } : this.level.nearestFloor(x, z);
    const chasing = this.goal && (this.state === 'alert' || this.state === 'hunt');
    const moved = chasing ? between(this.goal, heard) : 0;
    if (!chasing) this.trail = null;
    else if (moved > 0.5) this.trail = { x: (heard.x - this.goal.x) / moved, z: (heard.z - this.goal.z) / moved };
    this.goal = heard;
    this.repathIn = 0;
    if (chasing) return; // already on its way, so it just changes course

    this.reactionTime = this.state === 'patrol' ? ALERT_SECONDS : STARTLED_SECONDS;
    this.enter('alert');
    if (distance < 12) cry(this, 'alert');
    else cry(this, 'growl');
  }

  /** Catches the player if they give themselves away up close. Returns true if it did. */
  catches(dt, player) {
    if (!player || player.downed || player.escaped) return false;
    if (!this.isInEarshot(player)) {
      if (!this._closeBy) this._closeBy = new WeakMap();
      this._closeBy.set(player, 0);
      return false;
    }
    if (!this._closeBy) this._closeBy = new WeakMap();
    const closeFor = (this._closeBy.get(player) || 0) + dt;
    this._closeBy.set(player, closeFor);
    if (closeFor < GRACE_SECONDS) player.fidget = 0;
    if (slideImmune(player)) {
      player.fidget = 0;
      return false;
    }
    const ranIntoIt = !player.locker && !player.isStill && this.distanceTo(player) < CATCH_DISTANCE;
    if (!ranIntoIt && (player.fidget || 0) <= FIDGET_LIMIT) return false;
    // Co-op remotes: notify via id when present.
    if (player.id != null && this.onCatchRemote) {
      this.onCatchRemote(player.id, ranIntoIt && this.state === 'hunt' ? 'chase' : 'moved');
      return true;
    }
    this.onCatch(ranIntoIt && this.state === 'hunt' ? 'chase' : 'moved');
    return true;
  }

  /** Thrown items and sound grenades — not the flashlight squeal (monsters may override `stun` for that). */
  hitStun(seconds = STUN_SECONDS) {
    this.stun(seconds);
  }

  /** Deafened: it can't hear anything at all until this wears off. */
  stun(seconds = STUN_SECONDS) {
    // A second, weaker blast never cuts a longer one short.
    const left = this.state === 'stunned' ? this.stunFor - this.stateTime : 0;
    this.stunFor = Math.max(seconds, left);
    this.plan = [];
    this.inspecting = null;
    this.trail = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  /** A sound grenade went off close by. */
  deafen(seconds) {
    this.stun(seconds);
  }

  // ---------------------------------------------------------------- behaviour

  patrol(dt, player) {
    if (this.lookAround(dt)) return;
    if (!this.goal) {
      this.wander(player, !this.settled);
      this.settled = true;
    }
    if (!this.walkTo(this.goal, SPEED.patrol, dt)) return;
    this.goal = null;
    this.wait = rand(0.8, 2.2);
  }

  /** Picks somewhere to go. Drifts towards the player's part of the building, more so as it gets angrier. */
  wander(player, leaveThemAlone = false) {
    const { floor } = this.level;
    const here = floor.filter((cell) => this.level.storeyOf(cell.x) === this.level.storeyOf(this.x));
    const reach = (cell, place) => (this.level.reach ? this.level.reach(cell, place) : between(cell, place));
    const pool = here.length ? here : floor;
    if (this.lure) {
      const nearLure = pool.filter((cell) => between(cell, this.lure) < 9);
      this.goal = pick(nearLure.length ? nearLure : pool);
    } else if (leaveThemAlone) {
      // Of a few distant places, takes the one whose route keeps furthest from the player.
      const distant = pool.filter((cell) => reach(cell, player) > 22);
      const closestPass = (cell) => Math.min(...this.level.findPath(this.x, this.z, cell.x, cell.z).slice(4).map((step) => reach(step, player)));
      this.goal = Array.from({ length: 8 }, () => pick(distant.length ? distant : pool))
        .map((cell) => ({ cell, pass: closestPass(cell) }))
        .reduce((best, option) => (option.pass > best.pass ? option : best)).cell;
    } else {
      const near = Math.random() < 0.35 + this.anger * 0.35;
      const prowled = this.level.prowl(player);
      const choices = (near ? prowled : (prowled.length ? prowled : pool)).filter((cell) => !near || (reach(cell, player) > 5 && reach(cell, player) < 15));
      this.goal = pick(choices.length ? choices : pool);
    }
    this.enter('patrol');
  }

  alert(dt) {
    this.turnTowards(this.goal, dt * 10);
    if (this.stateTime > this.reactionTime) this.enter('hunt');
  }

  hunt(dt, player) {
    // Whatever made the noise has gone quiet, and it is right on top of it.
    const wentQuiet = this.obstacle && this.distanceTo(player) < FACE_TO_FACE && between(this.goal, player) < 3;
    if (wentQuiet || this.walkTo(this.goal, SPEED.hunt, dt)) this.startSearch(this.goal, player);
  }

  /** Listens where the sound came from, checks a locker and somewhere nearby (more places when angry), then gives up. */
  startSearch({ x, z }, player) {
    const spot = { x, z };
    const lockers = this.level.lockers
      .filter((locker) => between(locker.front, spot) < 5 && (locker === player.locker || Math.random() < 0.4))
      .sort((a, b) => (b === player.locker) - (a === player.locker) || between(a.front, spot) - between(b.front, spot))
      .slice(0, 1);
    const nearby = this.level.floor.filter((cell) => between(cell, spot) > 2 && between(cell, spot) < 6);
    // Carries on the way the sounds were heading before trying anywhere else.
    const { trail } = this;
    const onward = trail ? nearby.filter((cell) => (cell.x - spot.x) * trail.x + (cell.z - spot.z) * trail.z > between(cell, spot) * 0.5) : [];
    const extra = Array.from({ length: Math.round(this.anger * 2) }, () => pick(nearby));
    this.plan = [
      ...lockers.map((locker) => ({ x: locker.front.x, z: locker.front.z, locker })),
      pick(onward.length ? onward : nearby),
      ...extra,
    ];
    // Climbing into a locker is loud enough to lead it straight to the door.
    this.enter(player.locker && player.locker === lockers[0] ? 'search' : 'listen');
  }

  listen(dt, player) {
    if (this.obstacle && this.isInEarshot(player)) {
      // Creeps up until it is nose to nose with someone it doesn't know is there.
      this.walkTo(player, SPEED.creep, dt);
      this.turnTowards(player, dt * 5);
      if (this.distanceTo(player) < FACE_TO_FACE + 0.2) this.faceHeight = player.eye;
    }
    if (this.stateTime > LISTEN_SECONDS) this.enter('search');
  }

  search(dt, player) {
    if (this.lookAround(dt)) return;
    const [stop] = this.plan;
    if (!stop) {
      // Gives up and goes elsewhere, so every close call is followed by a quiet spell.
      this.wander(player, true);
      return;
    }
    if (!this.walkTo(stop, SPEED.search, dt)) return;
    this.plan.shift();
    if (stop.locker) {
      this.inspecting = stop.locker;
      this.enter('peek');
    } else {
      this.wait = rand(0.6, 1.4);
    }
  }

  /** Leans right up to the slats of a locker to listen. */
  peek(dt, player) {
    const { inspecting } = this;
    const { x, z, dirX, dirZ } = inspecting;
    const blend = 1 - Math.exp(-3 * dt);
    this.x += (x + dirX * 0.95 - this.x) * blend;
    this.z += (z + dirZ * 0.95 - this.z) * blend;
    this.turnTowards(inspecting, dt * 6);
    this.faceHeight = 1.54;

    const occupied = player.locker === inspecting;
    if (this.stateTime < (occupied ? PEEK_SECONDS : 1.7)) return;
    this.inspecting = null;
    if (occupied) this.wander(player, true);
    else this.enter('search');
  }

  // ---------------------------------------------------------------- movement

  /** While waiting, sweeps its head from side to side. Returns true if it is still waiting. */
  lookAround(dt) {
    if (this.wait <= 0) return false;
    this.wait -= dt;
    this.heading += Math.sin(this.stateTime * 2.2) * dt * 1.3;
    return true;
  }

  turnTowards({ x, z }, maxTurn) {
    if (this.distanceTo({ x, z }) < 0.1) return;
    const turn = wrapAngle(Math.atan2(x - this.x, z - this.z) - this.heading);
    this.heading += Math.min(Math.max(turn, -maxTurn), maxTurn);
  }

  /** Takes one step towards a point, routing around walls and people. Returns true on arrival. */
  walkTo(target, speed, dt) {
    const taken = this.obstacle && between(target, this.obstacle) < 1;
    if (this.distanceTo(target) < (taken ? FACE_TO_FACE : 0.3)) return true;

    const next = this.stepAround(this.nextWaypoint(target, dt));
    // Walk toward the stair landing on this storey, not the other storey's plan coordinates.
    const aim = this.level.toward(next, this);
    const distance = Math.hypot(aim.x - this.x, aim.z - this.z) || 1;
    const pace = easePace(this, next, speed * (this.handicapSpeedMul ?? 1) * (1 + this.anger * 0.12), dt);
    const step = Math.min(pace * dt, distance);
    this.turnTowards(aim, dt * 8);
    this.x += ((aim.x - this.x) / distance) * step;
    this.z += ((aim.z - this.z) / distance) * step;
    this.level.collide(this, 0.25);
    this.keepClear();
    this.speed = pace;

    this.stride += step;
    const running = speed > 4;
    if (this.stride > (running ? 1.5 : 0.95)) {
      this.stride = 0;
      this.stepSound(running ? 1 : 0.6);
    }
    return false;
  }

  stepSound(weight) {
    this.audio.monsterStep(this, weight);
  }

  nextWaypoint(target, dt) {
    const canWalkTo = (place) => this.level.canWalk(this.x, this.z, place.x, place.z, RADIUS);
    if (canWalkTo(target)) {
      this.path = [];
      return target;
    }
    this.repathIn -= dt;
    if (this.repathIn <= 0 || this.path.length === 0) {
      this.path = this.level.findPath(this.x, this.z, target.x, target.z);
      this.repathIn = 0.4;
    }
    if (this.path[0] && this.distanceTo(this.path[0]) < 0.2) this.path.shift();
    // Cuts corners wherever its body fits, and never aims for a spot someone is standing on.
    const taken = (cell) => this.obstacle && between(cell, this.obstacle) < ELBOW_ROOM;
    while (this.path.length > 1 && (taken(this.path[0]) || canWalkTo(this.path[1]))) this.path.shift();
    return this.path[0] ?? target;
  }

  /** Bends a step around someone standing in the way, so it brushes past instead of walking into them. */
  stepAround(next) {
    const { obstacle } = this;
    if (!obstacle) return next;
    const length = this.distanceTo(next) || 1;
    const dirX = (next.x - this.x) / length;
    const dirZ = (next.z - this.z) / length;
    const ahead = (obstacle.x - this.x) * dirX + (obstacle.z - this.z) * dirZ;
    const aside = (obstacle.z - this.z) * dirX - (obstacle.x - this.x) * dirZ;
    const inTheWay = ahead > 0.05 && ahead < Math.min(2.2, length + ELBOW_ROOM) && Math.abs(aside) < ELBOW_ROOM - 0.02;
    if (!inTheWay) return next;
    // Takes the side it is already on, unless there is a wall there.
    for (const side of aside > 0 ? [-1, 1] : [1, -1]) {
      const beside = { x: obstacle.x - dirZ * side * ELBOW_ROOM, z: obstacle.z + dirX * side * ELBOW_ROOM };
      if (this.level.canWalk(this.x, this.z, beside.x, beside.z, 0.25)) return beside;
    }
    return next;
  }

  /** Keeps from overlapping someone holding still, wherever there is room to. */
  keepClear() {
    const { obstacle } = this;
    const distance = obstacle ? this.distanceTo(obstacle) || 1 : Infinity;
    const gap = ELBOW_ROOM - 0.1;
    if (distance >= gap) return;
    const x = obstacle.x + ((this.x - obstacle.x) / distance) * gap;
    const z = obstacle.z + ((this.z - obstacle.z) / distance) * gap;
    if (this.level.blocksMovement(this.level.cellAt(x, z))) return; // brushing past beats being shoved into a wall
    this.x = x;
    this.z = z;
    this.level.collide(this, 0.25);
  }
}
