// Placement helpers with no Three.js dependency (safe for node unit tests).
import { CELL, SIDES } from '../level.js';

export const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clock = (seconds) => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;

/** Walking distance in cells from one cell to every reachable cell. */
export function walkDistances(level, from) {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (!next || dist.has(next) || level.blocksMovement(next)) continue;
      dist.set(next, dist.get(cell) + 1);
      queue.push(next);
    }
  }
  return dist;
}

/**
 * Picks `count` floor cells spread around the map: each next spot is the one furthest (by walking) from the start,
 * the exit and every spot already chosen. Deterministic, and only uses cells the player can stand on.
 */
export function spreadSpots(level, count, { avoid = [], minFromStart = 4 } = {}) {
  const [start] = level.find('S');
  const [exit] = level.find('X');
  const exitSide = level.nearestFloor(exit.x, exit.z);
  const fromStart = walkDistances(level, start);
  const fromExit = walkDistances(level, exitSide);
  const candidates = level.floor.filter((cell) => cell.char === '.' && fromStart.has(cell) && (fromStart.get(cell) ?? 0) >= minFromStart
    && !avoid.some((spot) => between(spot, cell) < CELL * 1.5));
  const pool = candidates.length >= count ? candidates : level.floor.filter((cell) => fromStart.has(cell) && cell !== start);
  const chosen = [];
  const maps = [fromStart, fromExit];
  while (chosen.length < count && pool.length) {
    let best = null;
    let bestScore = -1;
    for (const cell of pool) {
      if (chosen.includes(cell)) continue;
      let score = Infinity;
      for (const map of maps) score = Math.min(score, map.get(cell) ?? 0);
      for (const spot of chosen) score = Math.min(score, walkDistances(level, spot).get(cell) ?? 0);
      if (score > bestScore) { best = cell; bestScore = score; }
    }
    if (!best) break;
    chosen.push(best);
  }
  return chosen;
}

/** The floor cell next to the exit door, where someone would stand to use it. */
export function exitApproach(level) {
  const [exit] = level.find('X');
  return level.nearestFloor(exit.x, exit.z);
}

/** The floor someone can walk to from the start. */
function reachableFloor(level) {
  return walkDistances(level, level.find('S')[0]);
}

/** True if closing these cells off would leave part of the building cut off from the rest. */
export function splitsFloor(level, cells) {
  const open = [...reachableFloor(level).keys()].filter((cell) => !cells.has(cell));
  if (!open.length) return true;
  const seen = new Set([open[0]]);
  for (const cell of seen) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (next && !cells.has(next) && !level.blocksMovement(next)) seen.add(next);
    }
  }
  return open.some((cell) => !seen.has(cell));
}

/** Floor within `radius` metres of a cell that joins up with it, so a room never leaks through a wall. */
export function cellsAround(level, centre, radius) {
  const cells = new Set([centre]);
  for (const cell of cells) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (next && !level.blocksMovement(next) && between(next, centre) <= radius) cells.add(next);
    }
  }
  return cells;
}

/** A cell by the exit for something big: a few steps away, and out of the only way through if there is such a place. */
export function besideExit(level) {
  const approach = exitApproach(level);
  const open = (cell) => SIDES.filter(([dr, dc]) => !level.blocksMovement(level.at(cell.row + dr, cell.col + dc))).length;
  const score = ([cell, steps]) => (splitsFloor(level, new Set([cell])) ? 0 : 10) + open(cell) - steps;
  const near = [...walkDistances(level, approach)].filter(([cell, steps]) => steps >= 1 && steps <= 5 && cell.char === '.');
  if (!near.length) return approach;
  return near.reduce((best, option) => (score(option) > score(best) ? option : best))[0];
}
