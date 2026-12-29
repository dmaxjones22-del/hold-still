// Building layout plus the grid queries everything else relies on: collision, sight lines and pathfinding.

import { selectedMap } from './maps.js';

export const CELL = 2;
export const WALL_HEIGHT = 3;

// Edit this to change the building. Every row must be the same width, with a solid border. Wall writing and blood
// trails are placed by hand in world.js, and the title screen camera in game.js, so move those to match.
//   # wall   . floor   S player start   M monster start   X exit door
//   ^ v < >  locker set into a wall, with its door facing that way
//   C crates   H hospital bed   P generator with the fuse panel
//   F wall cabinet that may hold a fuse   B battery   O bottle   * ceiling lamp
//   N music box   A adrenaline   (if a map has neither for one kind, items.js places that kind on empty floor)
const MAP = [
  '###########v###############v###',
  '#H.H.H.#.#.....M....F#.#.....F#',
  '>......#.<..CC...CC..#.#.CC...#',
  '#...*....#O.........O#......*.#',
  '#F...B.#.###.#####.###.#B.....#',
  '###.####..*............####.###',
  '#O.....#.##^###.######.#.....B#',
  '#........##....*....#>.#......#',
  '#..CC..###>.#.....#.##....CC..#',
  '>......#.......P.......#..*...<',
  '#......#.##.#.....#.####......#',
  '#........##B.......O##........#',
  '#F.....#.###v####.####.#.....F#',
  '####.###.......*.......###.####',
  '#B.....#.###.#####.###.#.....O#',
  '#..CC..#.#....C.C....>.#..CC..<',
  '#....*...>.....*.....#........#',
  '>......#.......S.......#......#',
  '#F.....#O#O.........B#B#.....F#',
  '###############X###############',
];

/** Neighbour offsets as [row, col]: north, south, west, east. */
export const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

const LOCKER_FACING = { '^': SIDES[0], v: SIDES[1], '<': SIDES[2], '>': SIDES[3] };
const SOLID = '#^v<>CHP';
const OPAQUE = '#^v<>CP';

// Half extents [x, z] for things that don't fill their whole cell.
const COLLIDER = { C: [0.8, 0.8], H: [0.5, 0.95], P: [0.8, 0.8] };
const FULL_CELL = [CELL / 2, CELL / 2];

export class Level {
  constructor(map = selectedMap) {
    this.map = map;
    const layout = map ? map.grid : MAP;
    this.rows = layout.length;
    this.cols = layout[0].length;
    this.exitOpen = false;

    this.cells = layout.flatMap((line, row) => {
      if (line.length !== this.cols) throw new Error(`Map row ${row} is ${line.length} wide, expected ${this.cols}`);
      return [...line].map((char, col) => ({ row, col, char, x: (col + 0.5) * CELL, z: (row + 0.5) * CELL }));
    });
    for (const marker of 'SMXP') {
      if (this.find(marker).length !== 1) throw new Error(`The map needs exactly one ${marker}`);
    }
    this.floor = this.cells.filter((cell) => !this.blocksMovement(cell));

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

  at(row, col) {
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
    return this.floor.reduce((best, cell) => (distance(cell) < distance(best) ? cell : best));
  }

  blocksMovement(cell) {
    if (!cell) return true;
    return cell.char === 'X' ? !this.exitOpen : SOLID.includes(cell.char);
  }

  blocksSight(cell) {
    if (!cell) return true;
    return cell.char === 'X' ? !this.exitOpen : OPAQUE.includes(cell.char);
  }

  /** True if a point is inside something, as opposed to beside it in the same cell. */
  isInsideSolid(x, z) {
    const cell = this.cellAt(x, z);
    if (!this.blocksMovement(cell)) return false;
    const [halfX, halfZ] = COLLIDER[cell?.char] ?? FULL_CELL;
    return !cell || (Math.abs(x - cell.x) < halfX && Math.abs(z - cell.z) < halfZ);
  }

  /** Pushes a circle at `body.x`, `body.z` out of anything solid it overlaps. */
  collide(body, radius) {
    const { row, col } = this.cellAt(body.x, body.z);
    // Flat faces first, so sliding along a wall never catches on the corner of the next cell.
    for (const [dr, dc] of [[0, 0], ...SIDES, ...DIAGONALS]) {
      // Off the map counts as solid, which stops you walking out through the back of the exit.
      const cell = this.at(row + dr, col + dc);
      if (!this.blocksMovement(cell)) continue;
      const [halfX, halfZ] = COLLIDER[cell?.char] ?? FULL_CELL;
      const cellX = (col + dc + 0.5) * CELL;
      const cellZ = (row + dr + 0.5) * CELL;
      const dx = body.x - Math.min(Math.max(body.x, cellX - halfX), cellX + halfX);
      const dz = body.z - Math.min(Math.max(body.z, cellZ - halfZ), cellZ + halfZ);
      const distance = Math.hypot(dx, dz);
      if (distance === 0 || distance >= radius) continue;
      body.x += (dx / distance) * (radius - distance);
      body.z += (dz / distance) * (radius - distance);
    }
  }

  /** True if a thin ray gets from a to b. */
  canSee(ax, az, bx, bz) {
    return this.#isClear(ax, az, bx, bz, 0, (cell) => this.blocksSight(cell));
  }

  /** True if a body of the given radius can go straight from a to b. */
  canWalk(ax, az, bx, bz, radius) {
    const blocked = (cell) => this.blocksMovement(cell);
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
      if (blocked(this.cellAt(ax + (dx * i) / steps + offsetX, az + (dz * i) / steps + offsetZ))) return false;
    }
    return true;
  }

  /**
   * Breadth-first search. Returns the cells to walk through, ending at the goal; empty if already there or unreachable.
   * Beds are narrower than their cell, so someone can stand in a cell that counts as solid; the path then ends next to it.
   */
  findPath(fromX, fromZ, toX, toZ) {
    const start = this.cellAt(fromX, fromZ);
    const target = this.cellAt(toX, toZ);
    const goal = this.blocksMovement(target) ? this.nearestFloor(toX, toZ) : target;
    const cameFrom = new Map([[start, null]]);
    const queue = [start];
    for (const cell of queue) {
      if (cell === goal) break;
      for (const [dr, dc] of SIDES) {
        const next = this.at(cell.row + dr, cell.col + dc);
        if (this.blocksMovement(next) || cameFrom.has(next)) continue;
        cameFrom.set(next, cell);
        queue.push(next);
      }
    }
    if (!cameFrom.has(goal)) return [];
    const path = [];
    for (let cell = goal; cell !== start; cell = cameFrom.get(cell)) path.unshift(cell);
    return path;
  }
}
