// Wall / ceiling hop points for The Crawler, built from floor cells that touch solid walls.
import { CELL, SIDES, WALL_HEIGHT } from '../level.js';

const WALL_Y = [1.4, 2.4];
const CEIL_Y = WALL_HEIGHT - 0.35;

/**
 * Build a sparse graph of floor, wall and ceiling points the Crawler can hop between.
 * Each point: { x, y, z, surface, nx, ny, nz, links: number[] }
 */
export function buildCrawlerSurfaces(level) {
  const points = [];
  const keyOf = (x, y, z) => `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
  const index = new Map();

  const add = (p) => {
    const key = keyOf(p.x, p.y, p.z);
    if (index.has(key)) return index.get(key);
    const id = points.length;
    points.push({ ...p, links: [] });
    index.set(key, id);
    return id;
  };

  // Floor anchors.
  for (const cell of level.floor) {
    add({ x: cell.x, y: 0, z: cell.z, surface: 'floor', nx: 0, ny: 1, nz: 0, cell });
  }

  // Wall faces: floor cell next to a solid — perch mid-wall facing into the room.
  for (const cell of level.floor) {
    for (const [dr, dc] of SIDES) {
      const wall = level.at(cell.row + dr, cell.col + dc);
      if (!level.blocksMovement(wall)) continue;
      const nx = -dc;
      const nz = -dr;
      // Sit slightly out from the wall into the room.
      const x = cell.x + nx * (CELL * 0.42);
      const z = cell.z + nz * (CELL * 0.42);
      for (const y of WALL_Y) {
        add({
          x, y, z,
          surface: 'wall',
          nx, ny: 0, nz,
          cell,
          // Above-doorway / corner preference when two walls meet.
          corner: SIDES.filter(([r, c]) => level.blocksMovement(level.at(cell.row + r, cell.col + c))).length >= 2,
        });
      }
      // Ceiling above this wall-adjacent floor.
      add({
        x: cell.x, y: CEIL_Y, z: cell.z,
        surface: 'ceiling',
        nx: 0, ny: -1, nz: 0,
        cell,
      });
    }
  }

  // Link nearby points: floor↔wall, wall↔wall, wall↔ceiling, ceiling↔ceiling, floor↔ceiling (drop).
  const link = (a, b) => {
    if (a === b) return;
    // Points on two sides of a wall can be close together, and it crawls over walls, not through them.
    if (!level.canWalk(points[a].x, points[a].z, points[b].x, points[b].z, 0)) return;
    if (!points[a].links.includes(b)) points[a].links.push(b);
    if (!points[b].links.includes(a)) points[b].links.push(a);
  };

  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i];
      const b = points[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const flat = Math.hypot(dx, dz);
      const dist = Math.hypot(flat, dy);

      if (a.surface === 'floor' && b.surface === 'floor') {
        if (flat < CELL * 1.6) link(i, j);
        continue;
      }
      if (a.surface === 'floor' && b.surface === 'wall') {
        if (flat < CELL * 1.1 && Math.abs(dy) < 2.8) link(i, j);
        continue;
      }
      if (a.surface === 'wall' && b.surface === 'wall') {
        if (dist < CELL * 1.8) link(i, j);
        continue;
      }
      if ((a.surface === 'wall' && b.surface === 'ceiling') || (a.surface === 'ceiling' && b.surface === 'wall')) {
        if (flat < CELL * 1.4 && Math.abs(dy) < 2.2) link(i, j);
        continue;
      }
      if (a.surface === 'ceiling' && b.surface === 'ceiling') {
        if (flat < CELL * 1.8) link(i, j);
        continue;
      }
      if ((a.surface === 'floor' && b.surface === 'ceiling') || (a.surface === 'ceiling' && b.surface === 'floor')) {
        // Vertical drop / climb only when nearly aligned.
        if (flat < CELL * 0.7) link(i, j);
      }
    }
  }

  return points;
}

/** BFS over surface points. Returns point indices from start toward a goal point index. */
export function findSurfacePath(points, fromIndex, toIndex) {
  if (fromIndex == null || toIndex == null || fromIndex === toIndex) return [];
  const came = new Map([[fromIndex, null]]);
  const queue = [fromIndex];
  for (const cur of queue) {
    if (cur === toIndex) break;
    for (const next of points[cur].links) {
      if (came.has(next)) continue;
      came.set(next, cur);
      queue.push(next);
    }
  }
  if (!came.has(toIndex)) return [];
  const path = [];
  for (let c = toIndex; c !== fromIndex; c = came.get(c)) path.unshift(c);
  return path;
}

export function nearestSurfaceIndex(points, x, y, z, prefer = null) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (prefer && p.surface !== prefer) continue;
    const d = Math.hypot(p.x - x, (p.y - y) * 0.6, p.z - z);
    if (d < bestD) { bestD = d; best = i; }
  }
  // Fallback if prefer filtered everything.
  if (bestD === Infinity) return nearestSurfaceIndex(points, x, y, z, null);
  return best;
}

/** A high wall perch near the player — above a doorway / corner when possible. */
export function ambushPerchIndex(points, player) {
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.surface !== 'wall' && p.surface !== 'ceiling') continue;
    const dist = Math.hypot(p.x - player.x, p.z - player.z);
    if (dist < 3 || dist > 14) continue;
    let score = 20 - Math.abs(dist - 7);
    if (p.corner) score += 4;
    if (p.surface === 'ceiling') score += 2;
    if (p.y > 2) score += 2;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best ?? nearestSurfaceIndex(points, player.x, 2.2, player.z, 'wall');
}
