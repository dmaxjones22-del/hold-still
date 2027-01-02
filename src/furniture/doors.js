// Deterministic door swing/hinge planning and thin-slab collision.
// Ensures every door swings into its room (not the corridor), opens flat against a wall where possible,
// and never sweeps over or covers another doorway, stairs, locker, or neighbouring door.
import { CELL, SIDES } from '../level.js';

export const CORRIDOR_TYPES = new Set([
  'hall', '$hall', 'tunnel', '$tunnel', 'stairs', 'service',
  'corridor', 'passage', 'paths', 'lanes', 'midway', 'street',
]);

const LEAF_LENGTH = 1.42;
const LEAF_THICK = 0.08;
const JAMB_THICK = 0.12;
const HALF = CELL / 2;

/** Maps each cell to its owning room (later rooms override earlier ones, matching Dresser). */
export function roomOwnerMap(level) {
  const owner = new Map();
  for (const room of level.map?.rooms ?? []) {
    const [r0, c0, r1, c1] = room.at;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = level.at(r, c);
        if (cell) owner.set(cell, room);
      }
    }
  }
  return owner;
}

/** True if a walkable cell is part of a corridor, hallway, stair, or narrow 1-cell passage. */
export function isCorridorCell(level, cell, owner = null) {
  if (!cell) return true;
  if (cell.char === '/' || cell.ramp) return true;
  const room = owner ? owner.get(cell) : null;
  if (room && CORRIDOR_TYPES.has(room.type)) return true;
  if (!room && (level.map?.rooms?.length ?? 0) > 0) return true;
  // Geometric 1-cell passage check: walls on opposite sides (N+S or W+E).
  const nWall = level.at(cell.row - 1, cell.col)?.char === '#';
  const sWall = level.at(cell.row + 1, cell.col)?.char === '#';
  const wWall = level.at(cell.row, cell.col - 1)?.char === '#';
  const eWall = level.at(cell.row, cell.col + 1)?.char === '#';
  if ((nWall && sWall) || (wWall && eWall)) return true;
  return false;
}

/** Local doorway coordinates (x, z) -> world (dr, dc) unit vectors for a doorway axis. */
function axisBasis(axis) {
  // kit.cell(row, col, axis === 'ns' ? 0 : Math.PI / 2)
  // Three.js rotation.y = θ: worldX = x*cos(θ) + z*sin(θ), worldZ = -x*sin(θ) + z*cos(θ)
  if (axis === 'ns') {
    // local +Z -> South (+dr), local +X -> East (+dc)
    return { zDir: [1, 0], xDir: [0, 1] };
  }
  // axis === 'ew' (θ = +PI/2): local +Z -> East (+dc), local +X -> North (-dr)
  return { zDir: [0, 1], xDir: [-1, 0] };
}

function rectsOverlap(a, b, eps = 0.02) {
  return a[0] < b[2] - eps && a[2] > b[0] + eps && a[1] < b[3] - eps && a[3] > b[1] + eps;
}

/** Converts a local doorway box [lx0, lz0, lx1, lz1] to a world AABB [minX, minZ, maxX, maxZ]. */
function localToWorldRect(doorCell, axis, lx0, lz0, lx1, lz1) {
  const { xDir, zDir } = axisBasis(axis);
  const corners = [
    [lx0, lz0], [lx0, lz1], [lx1, lz0], [lx1, lz1],
  ];
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [lx, lz] of corners) {
    const wx = doorCell.x + lx * xDir[1] + lz * zDir[1];
    const wz = doorCell.z + lx * xDir[0] + lz * zDir[0];
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  return [minX, minZ, maxX, maxZ];
}

/** Converts a world AABB into a cell-local [west, north, east, south] clamped to [-HALF, HALF]. */
function worldRectToCellBox(cell, rect) {
  const west = Math.max(-HALF, Math.min(HALF, rect[0] - cell.x));
  const north = Math.max(-HALF, Math.min(HALF, rect[1] - cell.z));
  const east = Math.max(-HALF, Math.min(HALF, rect[2] - cell.x));
  const south = Math.max(-HALF, Math.min(HALF, rect[3] - cell.z));
  if (east - west < 0.01 || south - north < 0.01) return null;
  return [west, north, east, south];
}

function isProtectedObstacle(cell) {
  if (!cell) return false;
  return '+/X^v<>'.includes(cell.char) || !!cell.ramp;
}

/**
 * Computes a deterministic, conflict-free door plan for every doorway in level.map.doors.
 * Returns a Map keyed by `${row},${col}`.
/** Rooms and corridors are nodes; doorways are the edges between them. */
export function doorRoomGraph(level) {
  const owner = roomOwnerMap(level);
  const doors = new Map();
  for (const d of level.map?.doors ?? []) doors.set(d.row + ',' + d.col, d);
  const rooms = new Map((level.map?.rooms ?? []).map((room) => [room, []]));
  const edges = new Map();
  const sorted = [...doors.values()].sort((a, b) => a.row - b.row || a.col - b.col);
  for (const d of sorted) {
    const key = d.row + ',' + d.col;
    const cell = level.at(d.row, d.col);
    if (!cell || cell.phantom || cell.char !== '+') continue;
    const { zDir } = axisBasis(d.axis);
    const sides = [-1, 1].map((swingSide) => {
      let dr = 1;
      let next = level.at(d.row + zDir[0] * swingSide, d.col + zDir[1] * swingSide);
      // A thick doorway may contain consecutive doorway cells along the same passage.
      while (next && !next.phantom && next.char === '+' && dr < 3) {
        const other = doors.get(next.row + ',' + next.col);
        if (!other || other.axis !== d.axis) break;
        dr++;
        next = level.at(d.row + zDir[0] * swingSide * dr, d.col + zDir[1] * swingSide * dr);
      }
      const room = next && !next.phantom ? owner.get(next) ?? null : null;
      return { swingSide, room, cell: next };
    });
    edges.set(key, { door: d, sides });
    for (const room of new Set(sides.map((s) => s.room))) {
      if (room && rooms.has(room)) rooms.get(room).push(key);
    }
  }
  return { owner, rooms, edges, doors: sorted };
}

function rect(a, b, c, d) {
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
}

/**
 * Computes a deterministic, conflict-free door plan for every doorway.
 * Only rooms with exactly one doorway get a leaf; every other doorway is an archway.
 */
export function planMapDoors(level) {
  const plans = new Map();
  const graph = doorRoomGraph(level);
  const { owner } = graph;
  const used = [];
  const seed = Number(level.map?.seed ?? 1) | 0;

  for (const d of graph.doors) {
    const key = d.row + ',' + d.col;
    const doorCell = level.at(d.row, d.col);
    const arch = () => plans.set(key, {
      door: d, doorCell, kind: 'arch', swingSide: 1, hingeSide: 1,
      targetCell: null, wallCell: null, leafRect: null, sweepRect: null, leafBox: null, hasLeaf: false,
    });
    const edge = graph.edges.get(key);
    if (!edge) { arch(); continue; }
    const ends = edge.sides.filter((s) => s.room && s.room.type !== '$hole' && !CORRIDOR_TYPES.has(s.room.type) && graph.rooms.get(s.room)?.length === 1);
    if (!ends.length) { arch(); continue; }

    const { xDir, zDir } = axisBasis(d.axis);
    let chosen = null;
    // Prefer a full-width leaf; shorter leaves fit unusually tight rooms.
    for (const length of [1.72, 1.42, 1.1, 0.8, 0.5]) {
      const candidates = [];
      for (const end of ends) {
        const { swingSide: s, room } = end;
        const inside = level.at(d.row + zDir[0] * s, d.col + zDir[1] * s);
        if (!inside || inside.phantom) continue;
        for (const hingeSide of [-1, 1]) {
          const h = hingeSide;
          for (const angle of [90, 180]) {
            const baseZ = s * 1.04;
            const hingeX = h * Math.min(0.88, 0.88);
            const endX = angle === 90 ? hingeX : hingeX + h * length;
            const endZ = angle === 90 ? baseZ + s * length : baseZ;
            const leafLocal = angle === 90
              ? rect(hingeX - LEAF_THICK / 2, Math.min(baseZ, endZ), hingeX + LEAF_THICK / 2, Math.max(baseZ, endZ))
              : rect(Math.min(hingeX, endX), s * 1.0, Math.max(hingeX, endX), s * 1.08);
            const sweepLocal = rect(
              Math.min(hingeX - h * length, hingeX, endX) - 0.04, s * 1.0,
              Math.max(hingeX - h * length, hingeX, endX) + 0.04, s * Math.max(1.08, angle === 90 ? 1.04 + length : 1.04 + length),
            );
            sweepLocal[1] = Math.min(s * 1.0, s * (1.04 + length));
            sweepLocal[3] = Math.max(s * 1.0, s * (1.04 + length));
            const toWorld = (r) => localToWorldRect(doorCell, d.axis, r[0], r[1], r[2], r[3]);
            const leafRect = toWorld(leafLocal), sweepRect = toWorld(sweepLocal);

            const sideInside = level.at(inside.row + xDir[0] * h, inside.col + xDir[1] * h);
            const jamb = level.at(d.row + xDir[0] * h, d.col + xDir[1] * h);
            const wallCell = angle === 90 ? sideInside : jamb;
            const targetCell = angle === 90 ? inside : sideInside;
            if (!targetCell || targetCell.phantom || owner.get(targetCell) !== room) continue;
            const solidWall = (c) => !!c && (c.char === '#' || '^v<>'.includes(c.char));

            let clashes = false;
            for (let dr = -2; dr <= 2 && !clashes; dr++) for (let dc = -2; dc <= 2; dc++) {
              const near = level.at(d.row + dr, d.col + dc);
              if (!near || near === doorCell) continue;
              const nearRect = [near.x - HALF, near.z - HALF, near.x + HALF, near.z + HALF];
              if (!rectsOverlap(sweepRect, nearRect, 0.05)) continue;
              if (near.phantom || isProtectedObstacle(near) || near.twin) { clashes = true; break; }
              if (owner.get(near) !== room) { clashes = true; break; }
              if (level.blocksMovement(near)) { clashes = true; break; }
            }
            if (clashes) continue;
            if (used.some((p) => rectsOverlap(sweepRect, p.sweepRect, 0.02))) continue;
            const leafBox = worldRectToCellBox(targetCell, leafRect);
            if (!leafBox) continue;

            let score = solidWall(wallCell) ? 200 : 0;
            // A locker front should remain usable.
            if (wallCell && '^v<>'.includes(wallCell.char)) score -= 250;
            if (angle === 90) score += 20;
            if (jamb?.char === '#') score += 10;
            const pref = ((d.row * 31 + d.col * 17 + seed) & 1) ? 1 : -1;
            if (h === pref) score += 2;
            candidates.push({
              score, door: d, doorCell, kind: 'swing', room, swingSide: s, hingeSide: h,
              angle, length, hingeX, hingeZ: baseZ, targetCell, wallCell,
              leafRect, sweepRect, leafBox, hasLeaf: false,
            });
          }
        }
      }
      candidates.sort((a, b) => b.score - a.score);
      if (candidates.length && candidates[0].score >= 100) { chosen = candidates[0]; break; }
      if (!chosen && candidates.length) chosen = candidates[0];
    }

    if (!chosen) {
      // Unusual geometry: still give the dead-end room its inward-opening door.
      const end = ends[0];
      const inside = level.at(d.row + zDir[0] * end.swingSide, d.col + zDir[1] * end.swingSide) ?? doorCell;
      const s = end.swingSide;
      const leafRect = localToWorldRect(doorCell, d.axis, 0.84, Math.min(s * 1.04, s * 1.54), 0.92, Math.max(s * 1.04, s * 1.54));
      chosen = {
        door: d, doorCell, kind: 'swing', room: end.room, swingSide: s, hingeSide: 1,
        angle: 90, length: 0.5, hingeX: 0.88, hingeZ: s * 1.04,
        targetCell: inside, wallCell: level.at(inside.row + xDir[0], inside.col + xDir[1]),
        leafRect, sweepRect: leafRect, leafBox: worldRectToCellBox(inside, leafRect), hasLeaf: false, fallback: true,
      };
    }
    delete chosen.score;
    plans.set(key, chosen);
    used.push(chosen);
  }
  return plans;
}

/** Registers doorway jambs and the thin slab of each open door leaf. */
export function applyDoorColliders(level, doorPlans) {
  if (!doorPlans) return;
  for (const plan of doorPlans.values()) {
    const { door, doorCell } = plan;
    if (!doorCell || doorCell.phantom || doorCell.char !== '+') continue;
    for (const side of [-1, 1]) {
      const lx0 = side > 0 ? HALF - JAMB_THICK : -HALF;
      const lx1 = side > 0 ? HALF : -HALF + JAMB_THICK;
      const box = worldRectToCellBox(doorCell, localToWorldRect(doorCell, door.axis, lx0, -HALF, lx1, HALF));
      if (box) (doorCell.solidBoxes ??= []).push(box);
    }
    if (plan.kind === 'swing' && plan.hasLeaf && plan.targetCell && plan.leafBox) {
      (plan.targetCell.solidBoxes ??= []).push(plan.leafBox);
    }
    // Keep the whole swept area for prop placement, whether the interactive door is open or closed.
    if (plan.kind === 'swing' && plan.hasLeaf) {
      doorCell.doorSweeps = [plan.sweepRect, plan.leafRect].filter(Boolean).map((r) => [r[0] - doorCell.x, r[1] - doorCell.z, r[2] - doorCell.x, r[3] - doorCell.z]);
    }
  }
}

export { axisBasis as doorAxisBasis };
