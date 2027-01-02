// Shared bits for the new monsters: a body that walks the grid like the original, and the "is the player looking at it" test.
import * as THREE from 'three';
import { easePace } from '../monster.js';

const RADIUS = 0.35;
export const rand = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * True when the monster's body is on screen and nothing is in the way. Uses the camera's real field of view, so
 * "looking at it" means it is actually in the picture, give or take its own width.
 */
export function isWatched(camera, level, monster, { slack = 0.12, range = Infinity } = {}) {
  const dx = level.fold(monster, camera.position.x).x - camera.position.x;
  const dz = monster.z - camera.position.z;
  const flat = Math.hypot(dx, dz);
  if (flat > range) return false;
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const toIt = new THREE.Vector3(dx, level.heightAt(monster.x, monster.z) + (monster.centreHeight ?? 1.2) - camera.position.y, dz).normalize();
  const halfFov = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  const limit = Math.cos(Math.min(Math.PI / 2, halfFov + slack + Math.atan2(0.35, flat)));
  if (forward.dot(toIt) < limit) return false;
  // Checks both shoulders as well as the middle, so an arm showing round a corner still counts as seeing it.
  const sideX = (-dz / (flat || 1)) * 0.35;
  const sideZ = (dx / (flat || 1)) * 0.35;
  return [0, 1, -1].some((side) => level.canSee(camera.position.x, camera.position.z, monster.x + sideX * side, monster.z + sideZ * side));
}

/** States in which `goal` is only somewhere to stroll to, so a noise may replace it. */
const WANDERING = new Set(['drift', 'calm', 'roam', 'wander', 'drag']);

/** Position, heading and grid walking shared by the new monsters. Subclasses add the brain. */
export class Walker {
  blind = false;

  constructor({ level, model, audio, onCatch }) {
    Object.assign(this, { level, model, audio, onCatch });
  }

  placeAtStart() {
    this.anger = 0;
    this.lure = null;
    const [start] = this.level.find('M');
    this.x = start.x;
    this.z = start.z;
    this.heading = 0;
    this.speed = 0;
    this.pace = 0;
    this.stride = 0;
    this.path = [];
    this.repathIn = 0;
  }

  enter(state) {
    this.state = state;
    this.stateTime = 0;
    this.path = [];
    this.repathIn = 0;
  }

  distanceTo(place) {
    return this.level.gap(this, place);
  }

  /**
   * Close enough that the HUD asks you to hold still (mouse included). Sight-first kinds
   * do not hunt that way — they return false unless a subclass overrides.
   */
  isInEarshot() {
    return false;
  }

  /** True while it is charging at this survivor. Subclasses that chase override. */
  isComingFor() {
    return false;
  }

  /**
   * Hearing for kinds that don't hunt by sound. `radius` is how far this kind hears the noise (see hearing.js),
   * and `loudness` is how loud it was. Sound-hunters override this with a chase.
   */
  hear(x, z, radius) {
    const otherFloor = this.level.storeys && this.level.storeyOf(x) !== this.level.storeyOf(this.x);
    const distance = otherFloor && this.level.reach ? this.level.reach(this, { x, z }) : this.distanceTo({ x, z });
    if (this.banished || this.state === 'stunned' || distance > radius) return;
    this.onNoise(this.level.blocksMovement(this.level.cellAt(x, z)) ? this.level.nearestFloor(x, z) : { x, z });
  }

  /** Something made a noise in earshot. A wanderer goes to look; kinds that don't wander override this. */
  onNoise(spot) {
    if (!WANDERING.has(this.state)) return;
    this.goal = spot;
    this.repathIn = 0;
  }

  turnTowards({ x, z }, maxTurn) {
    if (this.distanceTo({ x, z }) < 0.1) return;
    const turn = wrapAngle(Math.atan2(x - this.x, z - this.z) - this.heading);
    this.heading += Math.min(Math.max(turn, -maxTurn), maxTurn);
  }

  /** Walks towards a point along the grid. Returns true on arrival. `through` lets it ignore walls (vents). */
  walkTo(target, speed, dt, arrive = 0.3) {
    if (this.distanceTo(target) < arrive) return true;
    // What goes through walls goes through floors too: straight up or down, then on its way.
    if (this.throughWalls && this.level.storeys) this.x = this.level.fold(this, target.x).x;
    const next = this.throughWalls ? target : this.nextWaypoint(target, dt);
    // Walk toward the stair landing on this storey, not the other storey's plan coordinates.
    const aim = this.level.toward(next, this);
    const distance = Math.hypot(aim.x - this.x, aim.z - this.z) || 1;
    const pace = easePace(this, next, speed * (this.handicapSpeedMul ?? 1) * (1 + this.anger * 0.12), dt);
    const step = Math.min(pace * dt, distance);
    this.turnTowards(aim, dt * 8);
    this.x += ((aim.x - this.x) / distance) * step;
    this.z += ((aim.z - this.z) / distance) * step;
    if (this.throughWalls) this.level.cross(this);
    else this.level.collide(this, 0.25);
    this.speed = pace;
    this.stride += step;
    if (this.stride > (speed > 3.5 ? 1.4 : 0.95)) {
      this.stride = 0;
      this.stepSound?.(speed > 3.5 ? 1 : 0.6);
    }
    return false;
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
    while (this.path.length > 1 && canWalkTo(this.path[1])) this.path.shift();
    return this.path[0] ?? target;
  }

  /** Somewhere to wander: near the lure if there is one, otherwise away from the player early on. */
  wanderSpot(player, farAway = false) {
    const { floor } = this.level;
    // Prey on another storey is a real place to walk to. The stairs are the way there.
    const reach = (cell, place) => (this.level.reach ? this.level.reach(cell, place) : between(cell, place));
    const prowled = this.level.prowl(player);
    const pool = prowled.length ? prowled : floor;
    if (this.lure && !farAway) {
      const nearLure = pool.filter((cell) => between(cell, this.lure) < 9);
      return pick(nearLure.length ? nearLure : pool);
    }
    if (farAway) {
      const distant = pool.filter((cell) => reach(cell, player) > 20);
      return pick(distant.length ? distant : pool);
    }
    return pick(pool);
  }
}
