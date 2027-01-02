// Building layout plus the grid queries everything else relies on: collision, sight lines and pathfinding.

import { DEFAULT_MAP, MAPS, selectedMap } from './maps.js';

export const CELL = 2;
export const WALL_HEIGHT = 3;

// Grid legend (used by generated maps in maps/gen):
//   # wall   . floor   S player start   M monster start   X exit door
//   ^ v < >  locker set into a wall, with its door facing that way
//   C crates   H hospital bed   P generator with the fuse panel
//   F wall cabinet that may hold a fuse   B battery   O bottle   * ceiling lamp
//   + doorway   / stairs   , floor that items and objectives never spawn on
//   = low prop you can see over   % tall prop   T tree   - and | fences and railings, running east-west and north-south
//   ~ hole in the floor of an upper storey, open to the one below
//   N music box   A adrenaline   (if a map has neither for one kind, items.js places that kind on empty floor)

/** Neighbour offsets as [row, col]: north, south, west, east. */
export const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

const LOCKER_FACING = { '^': SIDES[0], v: SIDES[1], '<': SIDES[2], '>': SIDES[3] };
const SOLID = '#^v<>CHP=%T-|~';
const OPAQUE = '#^v<>CP%T';
/** Headroom under a doorway, and the ceiling given to places under the open sky. */
const DOOR_HEIGHT = 2.4;
const SKY = 40;

// Half extents [x, z] for things that don't fill their whole cell.
const COLLIDER = { C: [0.8, 0.8], H: [0.5, 0.95], P: [0.8, 0.8], T: [0.8, 0.8], '-': [1, 0.5], '|': [0.5, 1] };
const FULL_CELL = [CELL / 2, CELL / 2];

/** How much of its cell something solid takes up: [west, north, east, south] from the middle. See hitboxes.js. */
function boxOf(cell) {
  if (cell?.box) return cell.box;
  const [halfX, halfZ] = COLLIDER[cell?.char] ?? FULL_CELL;
  return [-halfX, -halfZ, halfX, halfZ];
}

export class Level {
  constructor(map = selectedMap) {
    this.map = map ?? MAPS[DEFAULT_MAP];
    const layout = this.map.grid;
    this.rows = layout.length;
    this.cols = layout[0].length;
    // Warehouse / lodge themes raise the ceiling; outdoor maps still use the default for props that need a height.
    this.wallHeight = Number(this.map.theme?.wallHeight) > 0 ? Number(this.map.theme.wallHeight) : WALL_HEIGHT;
    this.outdoor = !!this.map.theme?.outdoor;
    this.exitOpen = false;
    /** Cells closed to the monster (a safe room). Only set while the monster moves, see Objectives.beforeMonster. */
    this.sealed = null;
    /** Doorways taped or wedged shut, and smoke nothing sees through. Also only set while the monster moves, see worldEffects.js. */
    this.barred = null;
    /** Stair doors and section gates held shut by an unfinished mini game. */
    this.gated = null;
    /** Doors explicitly closed (blocks movement, sight, sound and monster pathing). */
    this.closedDoors = null;
    this.smoke = null;

    this.cells = layout.flatMap((line, row) => {
      if (line.length !== this.cols) throw new Error(`Map row ${row} is ${line.length} wide, expected ${this.cols}`);
      return [...line].map((char, col) => ({ row, col, char, x: (col + 0.5) * CELL, z: (row + 0.5) * CELL }));
    });
    this.shapeRooms();
    this.linkStoreys();
    for (const marker of this.map.part ? '' : 'SMXP') {
      if (this.find(marker).length !== 1) throw new Error(`The map needs exactly one ${marker}`);
    }
    this.floor = this.cells.filter((cell) => !cell.phantom && !this.blocksMovement(cell));

    this.lockers = this.find('^v<>').map((cell) => {
      const [dr, dc] = LOCKER_FACING[cell.char];
      const front = this.at(cell.row + dr, cell.col + dc);
      if (this.blocksMovement(front)) throw new Error(`Locker at row ${cell.row}, col ${cell.col} opens into something solid`);
      return {
        front,
        // Centre of the door, where the locker meets the room.
        x: cell.x + (dc * CELL) / 2,
        z: cell.z + (dr * CELL) / 2,
        dirX: dc,
        dirZ: dr,
        yaw: Math.atan2(dc, dr),
      };
    });
  }

  /**
   * Gives every cell a floor height `y`, a ceiling height `top` and the zone it belongs to. A map without `zones` is one
   * flat storey. Zones are listed from general to specific as { at: [row, col, row, col], y, top, ...surfaces }, both
   * corners included; no `top` means open sky. Ramps slope from `from` at their first row or column to `to` at their last.
   */
  shapeRooms() {
    const { zones, ramps = [] } = this.map ?? {};
    const covers = ({ at: [top, left, bottom, right] }, { row, col }) => row >= top && row <= bottom && col >= left && col <= right;
    for (const cell of this.cells) {
      const zone = zones?.findLast((entry) => covers(entry, cell)) ?? null;
      cell.zone = zone;
      cell.ramp = ramps.find((entry) => covers(entry, cell)) ?? null;
      cell.y = zone?.y ?? 0;
      if (cell.ramp) cell.y = Math.min(this.rampHeight(cell.ramp, cell.x - 1, cell.z - 1), this.rampHeight(cell.ramp, cell.x + 1, cell.z + 1));
      cell.sky = zone ? zone.top === undefined : this.outdoor;
      cell.top = cell.sky ? SKY : zone ? zone.top : this.wallHeight;
      if (cell.char === '+' && !cell.sky) cell.top = Math.min(cell.top, cell.y + (zone?.door ?? DOOR_HEIGHT));
    }
  }

  rampHeight({ at: [top, left, bottom, right], axis, from, to }, x, z) {
    const [start, end, place] = axis === 'row' ? [top, bottom + 1, z / CELL] : [left, right + 1, x / CELL];
    return from + (to - from) * Math.min(1, Math.max(0, (place - start) / (end - start)));
  }

  // ---------------------------------------------------------------- storeys
  //
  // Storeys stand on top of each other when they are drawn and heard, but the plan keeps them side by side with solid
  // rock between, `map.stride` columns apart. So one x and z is always exactly one place, and nothing that only knows
  // about x and z can see, reach or catch anybody through a ceiling. The top half of every staircase belongs to the upper
  // storey and the bottom half to the lower one. Each also has a phantom copy of the other's half to look at; stepping
  // onto a phantom cell carries you over to the real one, which is in exactly the same place in the building.

  linkStoreys() {
    this.storeys = this.map.storeys ?? null;
    this.stride = this.storeys ? this.map.stride * CELL : Infinity;
    for (const [row, col] of this.map.phantoms ?? []) this.at(row, col).phantom = true;
    // `open` lists cells with a hole above them, or with a ceiling of their own higher up (`lid`), as over a staircase.
    for (const [row, col, top, lid] of this.map.open ?? []) Object.assign(this.at(row, col), { open: !lid, sky: false, top });
    for (const [row, phantomCol, realCol] of this.map.twins ?? []) {
      const phantom = this.at(row, phantomCol), real = this.at(row, realCol);
      Object.assign(phantom, { phantom: true, twin: real });
      real.twin = phantom;
    }
  }

  /** Which storey a point on the plan belongs to, from the bottom up. */
  storeyOf(x) {
    return this.storeys ? Math.min(this.storeys.length - 1, Math.max(0, Math.floor(x / this.stride))) : 0;
  }

  /** Where a place really is, seen from `viewX`: straight above or below if it is on another storey. */
  fold(place, viewX) {
    const { x, z } = place;
    if (!this.storeys) return { x, z, y: this.heightAt(x, z), storeys: 0 };
    const storeys = this.storeyOf(x) - this.storeyOf(viewX);
    return { x: x - storeys * this.stride, z, y: this.heightAt(x, z), storeys };
  }

  /** `place` as it looks from the storey `from` is on, if it is on a staircase they share. Otherwise null. */
  #shared(place, from) {
    const { twin } = this.cellAt(place.x, place.z) ?? {};
    if (!twin || this.storeyOf(twin.x) !== this.storeyOf(from.x)) return null;
    return { x: place.x + (this.storeyOf(from.x) - this.storeyOf(place.x)) * this.stride, z: place.z };
  }

  /** Distance through the building, including height, even when the plan keeps the storeys side by side. */
  reach(a, b) {
    if (!a || !b) return Infinity;
    if (!this.storeys) return Math.hypot(a.x - b.x, a.z - b.z);
    const there = this.fold(b, a.x);
    return Math.hypot(there.x - a.x, there.z - a.z, there.y - this.heightAt(a.x, a.z));
  }

  /** Distance between two places. Across a staircase it is the real one, otherwise another storey is far away. */
  gap(a, b) {
    if (!a || !b) return Infinity;
    if (this.storeys && this.storeyOf(a.x) !== this.storeyOf(b.x)) {
      const nearB = this.#shared(b, a);
      if (nearB) return Math.hypot(a.x - nearB.x, a.z - nearB.z);
      const nearA = this.#shared(a, b);
      if (nearA) return Math.hypot(nearA.x - b.x, nearA.z - b.z);
    }
    return Math.hypot(a.x - b.x, a.z - b.z);
  }

  /** `place` in the same stretch of plan as `from`, if a staircase joins them; otherwise unchanged. */
  toward(place, from) {
    if (!this.storeys || this.storeyOf(place.x) === this.storeyOf(from.x)) return place;
    return this.#shared(place, from) ?? place;
  }

  /** Carries a body that has walked past the middle of a staircase over to its next storey. Returns how far x moved. */
  cross(body) {
    const cell = this.storeys && this.cellAt(body.x, body.z);
    if (!cell?.phantom || !cell.twin) return 0;
    const shift = cell.twin.x - cell.x;
    body.x += shift;
    if (Array.isArray(body.path)) body.path = [];
    if ('repathIn' in body) body.repathIn = 0;
    return shift;
  }

  /** The cell you get to by walking off one side of a cell. Follows the stairs, which `at` does not. */
  step(cell, dr, dc) {
    const next = this.at(cell.row + dr, cell.col + dc);
    return next?.phantom && next.twin ? next.twin : next;
  }

  /** Somewhere to prowl: mostly the storey its prey is on, so upstairs is a place to hide but not for long. */
  prowl(prey) {
    if (!this.storeys || !prey || Math.random() > 0.6) return this.floor;
    const storey = this.storeyOf(prey.x);
    return this.floor.filter((cell) => this.storeyOf(cell.x) === storey);
  }

  /** True if the line between two storeys goes through a hole in the floor rather than the floor itself. */
  #seesThroughHole(ax, az, bx, bz) {
    const from = this.storeyOf(ax), to = this.storeyOf(bx);
    if (!this.map.holes || Math.abs(from - to) !== 1) return false;
    const upper = Math.max(from, to), lower = upper - 1, slab = this.storeys[upper].base;
    const farX = bx - (to - from) * this.stride, y0 = this.heightAt(ax, az) + 1.55, y1 = this.heightAt(bx, bz) + 1.2;
    const steps = Math.max(1, Math.ceil(Math.hypot(farX - ax, bz - az, y1 - y0) / 0.25));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = ax + (farX - ax) * t, z = az + (bz - az) * t, y = y0 + (y1 - y0) * t;
      const above = this.cellAt(x + (upper - from) * this.stride, z), below = this.cellAt(x + (lower - from) * this.stride, z);
      const at = y >= slab ? above : below, side = (y >= slab ? upper : lower) - from;
      if (!at || this.hidesPoint(x + side * this.stride, z)) return false;
      if (y < slab && y > slab - 1 && above?.char !== '~') return false;
    }
    return true;
  }

  /** Height of the floor at a point: 0 everywhere, except on maps with raised or sunken places. */
  heightAt(x, z) {
    const cell = this.cellAt(x, z);
    return cell?.ramp ? this.rampHeight(cell.ramp, x, z) : cell?.y ?? 0;
  }

  /**
   * Height of the surface feet stand on. Flat floors match heightAt. Stairs are drawn as steps
   * (mapShell STEPS_PER_CELL = 5) whose flat tops sit up to half a step above the ramp line,
   * so a body placed at heightAt sinks into the step by up to ~16 cm.
   */
  standHeightAt(x, z) {
    const cell = this.cellAt(x, z);
    if (!cell?.ramp) return this.heightAt(x, z);
    const ramp = cell.ramp;
    const steps = 5;
    const depth = CELL / steps;
    const rowwise = ramp.axis === 'row';
    const along = rowwise ? z : x;
    const cellStart = (rowwise ? cell.row : cell.col) * CELL;
    const i = Math.min(steps - 1, Math.max(0, Math.floor((along - cellStart) / depth)));
    const centre = cellStart + (i + 0.5) * depth;
    const cx = rowwise ? x : centre;
    const cz = rowwise ? centre : z;
    const rise = Math.abs(this.rampHeight(ramp, cell.x + 1, cell.z + 1) - this.rampHeight(ramp, cell.x - 1, cell.z - 1));
    return this.rampHeight(ramp, cx, cz) + rise / steps / 2;
  }

  /** Height of the ceiling at a point. */
  topAt(x, z) {
    return this.cellAt(x, z)?.top ?? this.wallHeight;
  }

  at(row, col) {
    if (col < 0 || col >= this.cols) return undefined; // or it would carry on in the next row
    return this.cells[row * this.cols + col];
  }

  cellAt(x, z) {
    return this.at(Math.floor(z / CELL), Math.floor(x / CELL));
  }

  find(chars) {
    return this.cells.filter((cell) => chars.includes(cell.char));
  }

  /** The walkable cell closest to a point, for points inside furniture or walls. */
  nearestFloor(x, z) {
    const distance = (cell) => Math.hypot(cell.x - x, cell.z - z);
    const floor = this.sealed || this.barred ? this.floor.filter((cell) => !this.blocksMovement(cell)) : this.floor;
    return floor.reduce((best, cell) => (distance(cell) < distance(best) ? cell : best));
  }

  /** Rebuilds the cached walkable floor list after furniture or doors change solidity. */
  refreshFloor() {
    this.floor = this.cells.filter((cell) => !cell.phantom && !this.blocksMovement(cell));
  }

  /** Closes or opens a doorway cell for collision, sight, sound occlusion and pathfinding. */
  setDoorClosed(cell, closed) {
    if (!cell) return;
    if (closed) (this.closedDoors ??= new Set()).add(cell);
    else this.closedDoors?.delete(cell);
    this.doorVersion = (this.doorVersion ?? 0) + 1;
  }

  /** Movement as seen by pathfinding: monsters can plan through doors they are able to push open. */
  blocksPath(cell) {
    if (this.monsterDoors && cell?.roomDoor && this.closedDoors?.has(cell)) {
      const closed = this.closedDoors;
      closed.delete(cell);
      const blocked = this.blocksMovement(cell);
      closed.add(cell);
      return blocked;
    }
    return this.blocksMovement(cell);
  }

  blocksMovement(cell) {
    if (!cell || this.sealed?.has(cell) || this.barred?.has(cell) || this.gated?.has(cell) || this.closedDoors?.has(cell)) return true;
    if (cell.furnitureSolid) return true;
    return cell.char === 'X' ? !this.exitOpen : SOLID.includes(cell.char);
  }

  blocksSight(cell) {
    if (!cell) return true;
    if (this.gated?.has(cell) || this.closedDoors?.has(cell)) return true;
    if (cell.furnitureOpaque) return true;
    return cell.char === 'X' ? !this.exitOpen : OPAQUE.includes(cell.char);
  }

  /** True if a point is inside something, as opposed to beside it in the same cell. */
  isInsideSolid(x, z) {
    const cell = this.cellAt(x, z);
    if (!cell) return true;
    if (this.blocksMovement(cell)) {
      const [west, north, east, south] = boxOf(cell);
      if (x - cell.x > west && x - cell.x < east && z - cell.z > north && z - cell.z < south) return true;
    }
    if (cell.solidBoxes?.length) {
      for (const [west, north, east, south] of cell.solidBoxes) {
        if (x - cell.x > west && x - cell.x < east && z - cell.z > north && z - cell.z < south) return true;
      }
    }
    return false;
  }

  /** True if something stands at this very point that nobody can see through. */
  hidesPoint(x, z) {
    const cell = this.cellAt(x, z);
    return this.blocksSight(cell) && (!cell?.box || this.isInsideSolid(x, z));
  }

  /** The floor beside a prop from which someone squeezed in next to it can be reached. */
  #floorBeside(cell, x, z) {
    const near = [];
    for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
      const next = this.at(cell.row + dr, cell.col + dc);
      if (next && !next.phantom && !this.blocksMovement(next)) near.push([Math.hypot(next.x - x, next.z - z), next]);
    }
    near.sort((a, b) => a[0] - b[0]);
    return near.find(([far, next]) => {
      for (let step = 0.15; step < far; step += 0.15) if (this.isInsideSolid(next.x + ((x - next.x) * step) / far, next.z + ((z - next.z) * step) / far)) return false;
      return true;
    })?.[1];
  }

  /** Pushes a circle at `body.x`, `body.z` out of anything solid it overlaps. Returns how far x jumped if it changed storey. */
  collide(body, radius) {
    const crossed = this.cross(body);
    if (this.monsterDoors && body === this.doorThreat && this.closedDoors?.size) {
      for (const cell of [...this.closedDoors]) {
        const door = cell.roomDoor;
        if (!door) continue;
        const dx = Math.max(0, Math.abs(body.x - cell.x) - CELL / 2);
        const dz = Math.max(0, Math.abs(body.z - cell.z) - CELL / 2);
        if (Math.hypot(dx, dz) < radius) door.control?.set(door, false, { cause: 'monster' });
      }
    }
    const here = this.cellAt(body.x, body.z);
    const row = here?.row ?? Math.floor(body.z / CELL);
    const col = here?.col ?? Math.floor(body.x / CELL);
    // Flat faces first, so sliding along a wall never catches on the corner of the next cell.
    const pushOut = (cellX, cellZ, [west, north, east, south]) => {
      const dx = body.x - Math.min(Math.max(body.x, cellX + west), cellX + east);
      const dz = body.z - Math.min(Math.max(body.z, cellZ + north), cellZ + south);
      const distance = Math.hypot(dx, dz);
      if (distance === 0 || distance >= radius) return;
      body.x += (dx / distance) * (radius - distance);
      body.z += (dz / distance) * (radius - distance);
    };
    for (const [dr, dc] of [[0, 0], ...SIDES, ...DIAGONALS]) {
      // Off the map counts as solid, which stops you walking out through the back of the exit.
      const cell = this.at(row + dr, col + dc);
      const cellX = (col + dc + 0.5) * CELL;
      const cellZ = (row + dr + 0.5) * CELL;
      if (this.blocksMovement(cell)) pushOut(cellX, cellZ, boxOf(cell));
      if (cell?.solidBoxes?.length) {
        for (const box of cell.solidBoxes) pushOut(cellX, cellZ, box);
      }
    }
    return crossed;
  }

  /** True if a thin ray gets from a to b. */
  canSee(ax, az, bx, bz) {
    if (this.storeys && this.storeyOf(ax) !== this.storeyOf(bx)) {
      const a = { x: ax, z: az }, b = { x: bx, z: bz }, nearB = this.#shared(b, a), nearA = nearB ? null : this.#shared(a, b);
      if (nearB) return this.canSee(ax, az, nearB.x, nearB.z);
      if (nearA) return this.canSee(nearA.x, nearA.z, bx, bz);
      return this.#seesThroughHole(ax, az, bx, bz);
    }
    return !this.#isSmoky(ax, az, bx, bz) && this.#isClear(ax, az, bx, bz, 0, (cell, x, z) => this.blocksSight(cell) && (!cell?.box || this.isInsideSolid(x, z)));
  }

  /** Smoke hides whatever is in it or behind it, except at arm's length. */
  #isSmoky(ax, az, bx, bz) {
    if (!this.smoke?.length || Math.hypot(bx - ax, bz - az) < 1.3) return false;
    const dx = bx - ax;
    const dz = bz - az;
    return this.smoke.some(({ x, z, r }) => {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < r;
    });
  }

  /** True if a body of the given radius can go straight from a to b. */
  canWalk(ax, az, bx, bz, radius) {
    const blocked = (cell) => this.blocksPath(cell);
    return this.#isClear(ax, az, bx, bz, radius, blocked) && this.#isClear(ax, az, bx, bz, -radius, blocked);
  }

  #isClear(ax, az, bx, bz, sideOffset, blocked) {
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz) || 1;
    const steps = Math.ceil(length / 0.25);
    const offsetX = (-dz / length) * sideOffset;
    const offsetZ = (dx / length) * sideOffset;
    for (let i = 0; i <= steps; i++) {
      const x = ax + (dx * i) / steps + offsetX, z = az + (dz * i) / steps + offsetZ;
      if (blocked(this.cellAt(x, z), x, z)) return false;
    }
    return true;
  }

  /**
   * Breadth-first search. Returns the cells to walk through, ending at the goal; empty if already there or unreachable.
   * Beds are narrower than their cell, so someone can stand in a cell that counts as solid; the path then ends next to it.
   */
  findPath(fromX, fromZ, toX, toZ) {
    const path = this.route(fromX, fromZ, toX, toZ);
    if (!this.storeys || !path.length) return path;
    // Up to the first change of storey, and over it on the phantom half of the stairs. Whoever is walking looks again there.
    const here = this.storeyOf(fromX), leg = [];
    for (const cell of path) {
      if (this.storeyOf(cell.x) === here) leg.push(cell);
      else if (cell.twin && this.storeyOf(cell.twin.x) === here) leg.push(cell.twin);
      else break;
    }
    return leg;
  }

  /** The whole way there, every storey included. To walk it, use findPath. */
  route(fromX, fromZ, toX, toZ) {
    const path = this.#search(fromX, fromZ, toX, toZ);
    if (path || !this.barred) return path ?? [];
    // Shut in: heads for the barrier in the way, to lean on it.
    const { barred } = this;
    this.barred = null;
    const through = this.#search(fromX, fromZ, toX, toZ) ?? [];
    this.barred = barred;
    const stop = through.findIndex((cell) => barred.has(cell));
    return stop < 0 ? through : through.slice(0, stop);
  }

  #search(fromX, fromZ, toX, toZ) {
    const real = (cell) => (cell?.phantom && cell.twin ? cell.twin : cell);
    const start = real(this.cellAt(fromX, fromZ)) ?? this.nearestFloor(fromX, fromZ);
    const target = real(this.cellAt(toX, toZ));
    const goal = this.blocksPath(target) ? (target?.box && this.#floorBeside(target, toX, toZ)) || this.nearestFloor(toX, toZ) : target;
    const cameFrom = new Map([[start, null]]);
    const queue = [start];
    for (const cell of queue) {
      if (cell === goal) break;
      for (const [dr, dc] of SIDES) {
        const next = this.step(cell, dr, dc);
        if (this.blocksPath(next) || cameFrom.has(next)) continue;
        cameFrom.set(next, cell);
        queue.push(next);
      }
    }
    if (!cameFrom.has(goal)) return null;
    const path = [];
    for (let cell = goal; cell !== start; cell = cameFrom.get(cell)) path.unshift(cell);
    return path;
  }
}
