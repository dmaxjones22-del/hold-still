// The Watcher — half-blind and sound-hunting: patrol → alert → hunt → listen → search → peek; stunned when deafened.
// Poor eyes in a narrow cone; hold still in the dark and it may walk past. Co-op party focus, cry sync, stun/deafen.
import { cry } from './sounds.js';
import { slideImmune } from '../slide.js';
import { watcherSeesPlayer } from './watcherSight.js';

const RADIUS = 0.35;
const SPEED = { patrol: 1.7, creep: 0.9, search: 2.2, hunt: 4.6 };
const CATCH_DISTANCE = 1.25;
const EARSHOT = 3;
const FACE_TO_FACE = 1.3;
const ELBOW_ROOM = 0.72;

const ALERT_SECONDS = 0.55;
const STARTLED_SECONDS = 0.2;
const LISTEN_SECONDS = 3.4;
const PEEK_SECONDS = 3.6;
const STUN_SECONDS = 5.5;
export const GRACE_SECONDS = 0.8;
export const FIDGET_LIMIT = 70;

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Watcher {
  /** Poor sight (see watcherSight.js); sound is still the main hunt. */
  blind = false;
  weakSight = true;

  constructor({ level, model, audio, onCatch }) {
    Object.assign(this, { level, model, audio, onCatch });
    this.deaths = {
      chase: ['It caught you', 'It hears poorly at a distance — but up close, hold still in the dark.'],
      moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
    };
    this.reset();
  }

  reset() {
    const [start] = this.level.find('M');
    this.x = start.x;
    this.z = start.z;
    this.heading = 0;
    this.speed = 0;
    this.stride = 0;
    this.stunFor = STUN_SECONDS;
    this.anger = 0;
    this.lure = null;
    this.goal = null;
    this.plan = [];
    this.inspecting = null;
    this.obstacle = null;
    this.faceHeight = null;
    this.closeFor = 0;
    this._closeBy = new WeakMap();
    this.reactionTime = 0;
    this.settled = false;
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

  isInEarshot(player) {
    if (this.state === 'stunned') return false;
    if (player.locker) return this.state === 'peek' && this.inspecting === player.locker;
    return this.distanceTo(player) < EARSHOT && this.level.canSee(this.x, this.z, player.x, player.z);
  }

  isComingFor(player) {
    return ['alert', 'hunt'].includes(this.state) && !!this.goal && between(this.goal, player) < 8;
  }

  seesPlayer(player) {
    return watcherSeesPlayer(this, player, this.level);
  }

  update(dt, player, party = null) {
    this.stateTime += dt;
    this.speed = 0;
    this.faceHeight = null;
    const survivors = (party && party.length ? party : [player]).filter(Boolean);
    const focus = this.pickFocus(survivors) || player;
    this.obstacle = survivors.find((s) => s.isStill && !s.locker && (this.isInEarshot(s) || this.seesPlayer(s))) || null;
    for (const survivor of survivors) {
      if (this.catches(dt, survivor)) return;
    }

    if (this.state !== 'stunned' && !['alert', 'hunt'].includes(this.state)) {
      const seen = survivors.find((s) => this.seesPlayer(s));
      if (seen) this.spotted(seen);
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

  spotted(player) {
    this.goal = { x: player.x, z: player.z };
    this.repathIn = 0;
    if (this.state === 'alert' || this.state === 'hunt') return;
    this.reactionTime = this.state === 'patrol' ? ALERT_SECONDS : STARTLED_SECONDS;
    this.enter('alert');
    cry(this, 'alert');
  }

  hear(x, z, radius) {
    const otherFloor = this.level.storeys && this.level.storeyOf(x) !== this.level.storeyOf(this.x);
    const distance = otherFloor && this.level.reach ? this.level.reach(this, { x, z }) : this.distanceTo({ x, z });
    if (this.state === 'stunned' || distance > radius * (1 + this.anger * 0.25)) return;

    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    this.goal = reachable ? { x, z } : this.level.nearestFloor(x, z);
    this.repathIn = 0;
    if (this.state === 'alert' || this.state === 'hunt') return;

    this.reactionTime = this.state === 'patrol' ? ALERT_SECONDS : STARTLED_SECONDS;
    this.enter('alert');
    if (distance < 12) cry(this, 'alert');
    else cry(this, 'growl');
  }

  catches(dt, player) {
    if (!player || player.downed || player.escaped) return false;
    if (!this.isInEarshot(player)) {
      this._closeBy.set(player, 0);
      return false;
    }
    const closeFor = (this._closeBy.get(player) || 0) + dt;
    this._closeBy.set(player, closeFor);
    if (closeFor < GRACE_SECONDS) player.fidget = 0;
    if (slideImmune(player)) {
      player.fidget = 0;
      return false;
    }
    const ranIntoIt = !player.locker && !player.isStill && this.distanceTo(player) < CATCH_DISTANCE;
    if (!ranIntoIt && (player.fidget || 0) <= FIDGET_LIMIT) return false;
    if (player.id != null && this.onCatchRemote) {
      this.onCatchRemote(player.id, ranIntoIt && this.state === 'hunt' ? 'chase' : 'moved');
      return true;
    }
    this.onCatch(ranIntoIt && this.state === 'hunt' ? 'chase' : 'moved');
    return true;
  }

  stun(seconds = STUN_SECONDS) {
    const left = this.state === 'stunned' ? this.stunFor - this.stateTime : 0;
    this.stunFor = Math.max(seconds, left);
    this.plan = [];
    this.inspecting = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  /** Thrown items and grenades — not the flashlight squeal path. */
  hitStun(seconds = STUN_SECONDS) {
    this.stun(seconds);
  }

  deafen(seconds) {
    this.stun(seconds);
  }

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

  wander(player, leaveThemAlone = false) {
    const { floor } = this.level;
    const here = floor.filter((cell) => this.level.storeyOf(cell.x) === this.level.storeyOf(this.x));
    const reach = (cell, place) => (this.level.reach ? this.level.reach(cell, place) : between(cell, place));
    const pool = here.length ? here : floor;
    if (this.lure) {
      const nearLure = pool.filter((cell) => between(cell, this.lure) < 9);
      this.goal = pick(nearLure.length ? nearLure : pool);
    } else if (leaveThemAlone) {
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
    const wentQuiet = this.obstacle && this.distanceTo(player) < FACE_TO_FACE && between(this.goal, player) < 3;
    if (wentQuiet || this.walkTo(this.goal, SPEED.hunt, dt)) this.startSearch(this.goal, player);
  }

  startSearch({ x, z }, player) {
    const spot = { x, z };
    const lockers = this.level.lockers
      .filter((locker) => between(locker.front, spot) < 5 && (locker === player.locker || Math.random() < 0.4))
      .sort((a, b) => (b === player.locker) - (a === player.locker) || between(a.front, spot) - between(b.front, spot))
      .slice(0, 1);
    const nearby = this.level.floor.filter((cell) => between(cell, spot) > 2 && between(cell, spot) < 6);
    this.plan = [...lockers.map((locker) => ({ x: locker.front.x, z: locker.front.z, locker })), pick(nearby)];
    this.enter(player.locker && player.locker === lockers[0] ? 'search' : 'listen');
  }

  listen(dt, player) {
    if (this.obstacle && this.isInEarshot(player)) {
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

  walkTo(target, speed, dt) {
    const taken = this.obstacle && between(target, this.obstacle) < 1;
    if (this.distanceTo(target) < (taken ? FACE_TO_FACE : 0.3)) return true;

    const next = this.stepAround(this.nextWaypoint(target, dt));
    // Walk toward the stair landing on this storey, not the other storey's plan coordinates.
    const aim = this.level.toward(next, this);
    const distance = Math.hypot(aim.x - this.x, aim.z - this.z) || 1;
    const pace = speed * (1 + this.anger * 0.12);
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
    const taken = (cell) => this.obstacle && between(cell, this.obstacle) < ELBOW_ROOM;
    while (this.path.length > 1 && (taken(this.path[0]) || canWalkTo(this.path[1]))) this.path.shift();
    return this.path[0] ?? target;
  }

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
    for (const side of aside > 0 ? [-1, 1] : [1, -1]) {
      const beside = { x: obstacle.x - dirZ * side * ELBOW_ROOM, z: obstacle.z + dirX * side * ELBOW_ROOM };
      if (this.level.canWalk(this.x, this.z, beside.x, beside.z, 0.25)) return beside;
    }
    return next;
  }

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
