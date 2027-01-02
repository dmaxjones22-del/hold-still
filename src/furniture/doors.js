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
 */
export function planMapDoors(level) {
  const plans = new Map();
  const doors = [...(level.map?.doors ?? [])].sort((a, b) => a.row - b.row || a.col - b.col);
  if (!doors.length) return plans;

  const owner = roomOwnerMap(level);
  const usedSweeps = [];
  const usedLeafRects = [];

  for (const d of doors) {
    const key = `${d.row},${d.col}`;
    const doorCell = level.at(d.row, d.col);
    if (!doorCell || doorCell.phantom || doorCell.char !== '+') {
      plans.set(key, { door: d, kind: 'arch', swingSide: 1, hingeSide: 1, hasLeaf: false });
      continue;
    }

    const { xDir, zDir } = axisBasis(d.axis);
    const candidates = [];

    for (const swingSide of [-1, 1]) {
      const tRow = d.row + zDir[0] * swingSide;
      const tCol = d.col + zDir[1] * swingSide;
      const targetCell = level.at(tRow, tCol);
      if (!targetCell || targetCell.phantom || level.blocksMovement(targetCell)) continue;
      if (isProtectedObstacle(targetCell)) continue;

      const oRow = d.row - zDir[0] * swingSide;
      const oCol = d.col - zDir[1] * swingSide;
      const otherCell = level.at(oRow, oCol);

      for (const hingeSide of [-1, 1]) {
        const wRow = tRow + xDir[0] * hingeSide;
        const wCol = tCol + xDir[1] * hingeSide;
        const wallCell = level.at(wRow, wCol);
        // Never rest/swing a leaf across an adjacent doorway, stair, exit, or locker!
        if (isProtectedObstacle(wallCell)) continue;

        // Also check the cell directly beyond targetCell along the passage if the leaf reaches near it,
        // and the opposite side of targetCell for tight corner doorways.
        const oppWallCell = level.at(tRow - xDir[0] * hingeSide, tCol - xDir[1] * hingeSide);
        const jambCell = level.at(d.row + xDir[0] * hingeSide, d.col + xDir[1] * hingeSide);

        // Local resting leaf box (hugging hingeSide wall inside targetCell)
        const leafCenterX = hingeSide * 0.91;
        const lx0 = leafCenterX - LEAF_THICK / 2;
        const lx1 = leafCenterX + LEAF_THICK / 2;
        const zStart = swingSide * 0.96;
        const zEnd = swingSide * (0.96 + LEAF_LENGTH);
        const lz0 = Math.min(zStart, zEnd);
        const lz1 = Math.max(zStart, zEnd);
        const leafRect = localToWorldRect(doorCell, d.axis, lx0, lz0, lx1, lz1);

        // Local 90-degree sweep AABB (from closed across doorway to open against hingeSide wall)
        const sLx0 = hingeSide > 0 ? (0.91 - LEAF_LENGTH) : -0.95;
        const sLx1 = hingeSide > 0 ? 0.95 : (-0.91 + LEAF_LENGTH);
        const sweepRect = localToWorldRect(doorCell, d.axis, sLx0, lz0, sLx1, lz1);

        // Check sweep doesn't overlap any other doorway, exit, or stair cell
        let clashesOtherPortal = false;
        for (let dr = -2; dr <= 2 && !clashesOtherPortal; dr++) {
          for (let dc = -2; dc <= 2 && !clashesOtherPortal; dc++) {
            if (dr === 0 && dc === 0) continue;
            const near = level.at(d.row + dr, d.col + dc);
            if (!near || near.phantom || !isProtectedObstacle(near)) continue;
            const nearRect = [near.x - HALF, near.z - HALF, near.x + HALF, near.z + HALF];
            if (rectsOverlap(sweepRect, nearRect, 0.05)) clashesOtherPortal = true;
          }
        }
        if (clashesOtherPortal) continue;

        // Check sweep/leaf doesn't overlap any already-planned door's leaf or sweep
        if (usedLeafRects.some((r) => rectsOverlap(sweepRect, r, 0.02))) continue;
        if (usedSweeps.some((r) => rectsOverlap(leafRect, r, 0.02))) continue;

        // Score candidate
        let score = 0;
        const targetCorr = isCorridorCell(level, targetCell, owner);
        const otherCorr = otherCell ? isCorridorCell(level, otherCell, owner) : true;
        if (!targetCorr && otherCorr) score += 120; // swings into room, out of corridor
        else if (!targetCorr) score += 40;
        else score -= 50; // avoid swinging into a corridor

        if (wallCell?.char === '#') score += 65; // opens flat against a solid wall
        else if (wallCell && level.blocksMovement(wallCell)) score += 20;
        else score -= 35; // avoid freestanding leaf in open space

        if (jambCell?.char === '#') score += 15;
        if (oppWallCell && isProtectedObstacle(oppWallCell)) score -= 10;

        // Deterministic tie-breaker so doors don't all mirror identically
        const pref = ((d.row * 31 + d.col * 17) & 1) ? 1 : -1;
        if (hingeSide === pref) score += 2;

        candidates.push({
          score,
          swingSide,
          hingeSide,
          targetCell,
          wallCell,
          leafRect,
          sweepRect,
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score || a.swingSide - b.swingSide || a.hingeSide - b.hingeSide);
    const chosen = candidates[0];
    if (chosen) {
      usedLeafRects.push(chosen.leafRect);
      usedSweeps.push(chosen.sweepRect);
      plans.set(key, {
        door: d,
        doorCell,
        kind: 'swing',
        swingSide: chosen.swingSide,
        hingeSide: chosen.hingeSide,
        targetCell: chosen.targetCell,
        wallCell: chosen.wallCell,
        leafRect: chosen.leafRect,
        sweepRect: chosen.sweepRect,
        leafBox: worldRectToCellBox(chosen.targetCell, chosen.leafRect),
        hasLeaf: false,
      });
    } else {
      plans.set(key, {
        door: d,
        doorCell,
        kind: 'arch',
        swingSide: 1,
        hingeSide: 1,
        targetCell: null,
        wallCell: null,
        leafRect: null,
        sweepRect: null,
        leafBox: null,
        hasLeaf: false,
      });
    }
  }

  return plans;
}

/**
 * Registers thin-slab collision boxes for open door leaves (and doorway jambs) on level cells.
 * Safe to call once per storey after dressing.
 */
export function applyDoorColliders(level, doorPlans) {
  if (!doorPlans) return;
  for (const plan of doorPlans.values()) {
    const { door, doorCell } = plan;
    if (!doorCell || doorCell.phantom || doorCell.char !== '+') continue;

    // Register thin frame jambs on the doorway cell edges so players can't clip through the frame posts
    const jambBoxes = [];
    for (const side of [-1, 1]) {
      const lx0 = side > 0 ? (HALF - JAMB_THICK) : -HALF;
      const lx1 = side > 0 ? HALF : (-HALF + JAMB_THICK);
      const rect = localToWorldRect(doorCell, door.axis, lx0, -HALF, lx1, HALF);
      const box = worldRectToCellBox(doorCell, rect);
      if (box) jambBoxes.push(box);
    }
    if (jambBoxes.length) {
      doorCell.solidBoxes ??= [];
      for (const box of jambBoxes) doorCell.solidBoxes.push(box);
    }

    // Register the open door leaf as a thin slab where it rests inside targetCell
    if (plan.kind === 'swing' && plan.hasLeaf && plan.targetCell && plan.leafBox) {
      plan.targetCell.solidBoxes ??= [];
      plan.targetCell.solidBoxes.push(plan.leafBox);
    }
  }
}
