// Hidden charm placement. The containers PR may replace getCharmSpawnSpots /
// spawnCharm with richer spots (hardest containers + hidey-holes). Until then
// this fallback tucks pickups off the open floor: under beds, behind crates,
// against walls, in dark corners, near the monster start, raised at cabinets.
import { CELL, SIDES } from './level.js';

const HIDE_CHARS = new Set(['H', 'C', '%', '=', 'T']);

function walkDist(level, from) {
  const walked = new Map([[from, 0]]);
  const queue = [from];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (!next || level.blocksMovement(next) || walked.has(next)) continue;
      walked.set(next, walked.get(cell) + 1);
      queue.push(next);
    }
  }
  return walked;
}

function wallCount(level, cell) {
  let n = 0;
  for (const [dr, dc] of SIDES) {
    const ncell = level.at(cell.row + dr, cell.col + dc);
    if (!ncell || ncell.char === '#' || ncell.char === '%') n += 1;
  }
  return n;
}

function offsetTowardWall(level, cell, along = 0.55) {
  for (const [dr, dc] of SIDES) {
    const n = level.at(cell.row + dr, cell.col + dc);
    if (n && (n.char === '#' || n.char === '%' || n.char === 'C' || n.char === 'H')) {
      return {
        x: cell.x + dc * CELL * along * 0.42,
        z: cell.z + dr * CELL * along * 0.42,
      };
    }
  }
  return { x: cell.x, z: cell.z };
}

function lampNear(level, cell, max = CELL * 2.2) {
  const lamps = level.find?.('*') ?? [];
  return lamps.some((l) => Math.hypot(l.x - cell.x, l.z - cell.z) < max);
}

/**
 * Spots with a difficulty score 0..1 (higher = deeper / riskier / better for rare charms).
 * @returns {{ x: number, z: number, y?: number, difficulty: number, kind: string, hidden: true }[]}
 */
export function getCharmSpawnSpots(level) {
  if (!level?.cells) return [];
  const starts = level.find?.('S') ?? [];
  const start = starts[0] ?? level.floor?.[0];
  if (!start) return [];
  const walked = walkDist(level, start);
  const maxWalk = Math.max(1, ...walked.values());
  const monsters = level.find?.('M') ?? [];
  const spots = [];

  const push = (cell, kind, extra = 0, yOff = 0.12, along = 0.62) => {
    if (!cell || level.blocksMovement?.(cell) === true && kind !== 'vent') {
      // floor-adjacent hide still ok
    }
    const floor = level.blocksMovement?.(cell) ? (level.nearestFloor?.(cell.x, cell.z) ?? cell) : cell;
    const dist = walked.get(floor) ?? walked.get(cell) ?? 0;
    const walls = wallCount(level, floor);
    const dark = lampNear(level, floor) ? 0 : 0.12;
    const nearM = monsters.some((m) => Math.hypot(m.x - floor.x, m.z - floor.z) < CELL * 3) ? 0.1 : 0;
    const pos = offsetTowardWall(level, floor, along);
    const ground = level.heightAt?.(pos.x, pos.z) ?? 0;
    spots.push({
      x: pos.x,
      z: pos.z,
      y: ground + yOff,
      difficulty: Math.min(1, dist / maxWalk * 0.72 + walls * 0.08 + extra + dark + nearM),
      kind,
      hidden: true,
    });
  };

  for (const bed of level.find?.('H') ?? []) {
    const front = SIDES.map(([dr, dc]) => level.at(bed.row + dr, bed.col + dc))
      .find((c) => c && !level.blocksMovement(c));
    if (front) push(front, 'bed', 0.08, 0.08, 0.7);
  }
  for (const crate of level.find?.('C') ?? []) {
    const side = SIDES.map(([dr, dc]) => level.at(crate.row + dr, crate.col + dc))
      .find((c) => c && !level.blocksMovement(c));
    if (side) push(side, 'furniture', 0.06, 0.1, 0.68);
  }
  for (const cab of level.find?.('F') ?? []) {
    const front = SIDES.map(([dr, dc]) => level.at(cab.row + dr, cab.col + dc))
      .find((c) => c && !level.blocksMovement(c));
    if (front) push(front, 'shelf', 0.14, 1.35, 0.5);
  }
  for (const m of monsters) {
    const corner = SIDES.map(([dr, dc]) => level.at(m.row + dr, m.col + dc))
      .find((c) => c && !level.blocksMovement(c) && wallCount(level, c) >= 1);
    if (corner) push(corner, 'lair', 0.18, 0.1, 0.72);
  }

  // Dark corners and wall-hugs (not open floor).
  for (const cell of level.floor ?? []) {
    if (HIDE_CHARS.has(cell.char)) continue;
    if (cell.char === 'S' || cell.char === 'X' || cell.char === 'P') continue;
    const walls = wallCount(level, cell);
    if (walls < 2) continue;
    const dist = walked.get(cell) ?? 0;
    if (dist < 4) continue;
    push(cell, lampNear(level, cell) ? 'corner' : 'dark', walls >= 3 ? 0.12 : 0.04, 0.09, 0.74);
  }

  // Dedup nearby
  const kept = [];
  for (const s of spots.sort((a, b) => b.difficulty - a.difficulty)) {
    if (kept.some((k) => Math.hypot(k.x - s.x, k.z - s.z) < 1.2)) continue;
    kept.push(s);
    if (kept.length >= 28) break;
  }
  return kept;
}

/** Stub the containers PR can override: turn a spot into a world position. */
export function spawnCharm(spot) {
  if (!spot) return null;
  return {
    x: spot.x,
    y: spot.y ?? 0.12,
    z: spot.z,
    difficulty: spot.difficulty ?? 0.4,
    kind: spot.kind ?? 'hidden',
    hidden: true,
    container: spot.container ?? null,
  };
}

/** Tests / containers PR: swap the spot lister without rewriting callers. */
export function setCharmSpotProvider(fn) {
  setCharmSpotProvider.fn = typeof fn === 'function' ? fn : null;
}

export function listCharmSpots(level) {
  if (typeof setCharmSpotProvider.fn === 'function') return setCharmSpotProvider.fn(level);
  if (typeof globalThis.getCharmSpawnSpots === 'function') return globalThis.getCharmSpawnSpots(level);
  return getCharmSpawnSpots(level);
}
