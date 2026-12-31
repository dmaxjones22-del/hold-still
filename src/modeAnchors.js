// Per-mode placement anchors. Map authors declare spots under `map.anchors[modeId]`;
// when a map omits them (or a key), we fall back to walking-distance spread from the
// start / exit so every current map still gets sensible placements.
//
// Anchor values are either:
//   - a floor cell `{ row, col }` or `[row, col]`
//   - a world point `{ x, z }` (used as-is after snapping to nearest floor)
//   - an array of the above for multi-spot keys
//
// Declared schema (every key optional; missing keys use automatic fallbacks):
//   keycard:  { keycard, notes[3] }
//   radio:    { radio, cradle }
//   rescue:   { survivor }
//   dawn:     {}                          // timer-only; no world anchors
//   getaway:  { fuel[1..2], keys, vehicle }
//   evidence: { camera, anomalies[5] }
//   beacons:  { beacons[3], extract }
//   supply:   { safeRoom, medicine[4] }   // safeRoom may be { cell, radius } or a cell
//   lockdown: { breakers[2], blastDoor }
//
// Example on a map object in maps.js:
//   anchors: {
//     getaway: { vehicle: [18, 15], keys: [4, 8], fuel: [[2, 3], [12, 20]] },
//     supply:  { safeRoom: { cell: [17, 15], radius: 3.5 }, medicine: [[3, 4], ...] },
//   }

import { CELL } from './level.js';
import { between, besideExit, cellsAround, exitApproach, splitsFloor, spreadSpots, walkDistances } from './modes/placement.js';

// Re-export helpers map authors / modes already expect from this module.
export { walkDistances, exitApproach, spreadSpots } from './modes/placement.js';

export function startCell(level) {
  return level.find('S')[0];
}

function asPair(value) {
  if (!value) return null;
  if (Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number') {
    return { row: value[0], col: value[1] };
  }
  if (typeof value.row === 'number' && typeof value.col === 'number') {
    return { row: value.row, col: value.col };
  }
  return null;
}

/** Resolve one declared anchor to a standable floor cell, or null. */
export function resolveCell(level, value) {
  if (!value) return null;
  if (typeof value.x === 'number' && typeof value.z === 'number') {
    return level.nearestFloor(value.x, value.z);
  }
  const pair = asPair(value);
  if (pair) {
    const cell = level.at(pair.row, pair.col);
    if (!cell) return null;
    if (!level.blocksMovement(cell)) return cell;
    return level.nearestFloor(cell.x, cell.z);
  }
  if (value.cell) return resolveCell(level, value.cell);
  return null;
}

function declaredList(raw) {
  if (!raw) return [];
  // A bare [row, col] pair is one spot, not two numbers.
  if (Array.isArray(raw) && raw.length >= 2 && typeof raw[0] === 'number') return [raw];
  return Array.isArray(raw) ? raw : [raw];
}

/** Fallback when a map has no `anchors` block. Hospital Basement (`original`) now ships its own. */
export const ORIGINAL_ANCHORS = {};

function mapAnchors(level, modeId) {
  return (level.map?.anchors ?? ORIGINAL_ANCHORS)?.[modeId] ?? {};
}

/** Whether the map says anything about where this mode's things go. */
export function hasAnchors(level, modeId) {
  return Object.keys(mapAnchors(level, modeId)).length > 0;
}

/**
 * Collect `count` cells for a mode key: prefer declared anchors, then fill with
 * spreadSpots so every map works even with no declarations.
 */
export function anchorSpots(level, modeId, key, count, { avoid = [], minFromStart = 4 } = {}) {
  const declared = declaredList(mapAnchors(level, modeId)[key])
    .map((value) => resolveCell(level, value))
    .filter(Boolean);
  const unique = [];
  for (const cell of declared) {
    if (unique.some((other) => between(other, cell) < CELL * 0.5)) continue;
    unique.push(cell);
    if (unique.length >= count) return unique.slice(0, count);
  }
  const need = count - unique.length;
  if (need <= 0) return unique;
  const more = spreadSpots(level, need, { avoid: [...avoid, ...unique], minFromStart });
  return [...unique, ...more].slice(0, count);
}

const SAFE_RADIUS = 3.2;

/**
 * Picks the safe room when the map doesn't: as close to the start as possible, and never somewhere the monster has to
 * pass through, or shutting it out would trap it in one half of the building.
 */
function automaticSafeRoom(level) {
  const near = [...walkDistances(level, startCell(level))].filter(([cell, steps]) => steps <= 10 && cell.char !== 'M').map(([cell]) => cell);
  for (const radius of [SAFE_RADIUS, 2.2, 1]) {
    const cell = near.find((centre) => !splitsFloor(level, cellsAround(level, centre, radius)));
    if (cell) return { cell, radius };
  }
  return { cell: startCell(level), radius: 1 };
}

/**
 * Safe room for Supply Run, as `{ cell, radius, cells, contains(x, z) }`. Declared as a cell or `{ cell, radius }`.
 * It covers the floor within `radius` metres that joins up with `cell`.
 */
export function resolveSafeRoom(level) {
  const raw = mapAnchors(level, 'supply').safeRoom;
  const declared = resolveCell(level, raw);
  const { cell, radius } = declared ? { cell: declared, radius: raw.radius ?? SAFE_RADIUS } : automaticSafeRoom(level);
  const cells = cellsAround(level, cell, radius);
  return { cell, radius, cells, contains: (x, z) => cells.has(level.cellAt(x, z)) };
}

/**
 * What each mode asks the map for. Useful for docs, tests and map-author tooling.
 * `count` is how many spots. Every key is optional on the map: missing ones come from `fallback(level)` if there is
 * one, and are otherwise spread around the building.
 */
export const MODE_ANCHOR_NEEDS = {
  fuses: [],
  keycard: [
    { key: 'keycard', count: 1 },
    { key: 'notes', count: 3 },
  ],
  radio: [
    { key: 'radio', count: 1 },
    { key: 'cradle', count: 1 },
  ],
  rescue: [{ key: 'survivor', count: 1 }],
  dawn: [],
  getaway: [
    { key: 'fuel', count: 2 },
    { key: 'keys', count: 1 },
    { key: 'vehicle', count: 1, fallback: besideExit },
  ],
  evidence: [
    { key: 'camera', count: 1 },
    { key: 'anomalies', count: 5 },
  ],
  beacons: [
    { key: 'beacons', count: 3 },
    { key: 'extract', count: 1, fallback: exitApproach },
  ],
  supply: [
    { key: 'safeRoom', count: 1 },
    { key: 'medicine', count: 4 },
  ],
  lockdown: [
    { key: 'breakers', count: 2 },
    { key: 'blastDoor', count: 1, fallback: exitApproach },
  ],
};

/** Resolve every needed spot for a mode into `{ [key]: cell | cell[] | safeRoom }`. */
export function resolveModeAnchors(level, modeId, { avoid = [], extraCounts = {}, minFromStart } = {}) {
  const needs = MODE_ANCHOR_NEEDS[modeId] ?? [];
  const out = {};
  const used = [...avoid];
  for (const need of needs) {
    const count = Number.isInteger(extraCounts[need.key]) ? extraCounts[need.key] : need.count;
    if (need.key === 'safeRoom') {
      out.safeRoom = resolveSafeRoom(level);
      used.push(...out.safeRoom.cells);
      continue;
    }
    if (need.fallback && !mapAnchors(level, modeId)[need.key]) {
      out[need.key] = need.fallback(level);
      used.push(out[need.key]);
      continue;
    }
    const spots = anchorSpots(level, modeId, need.key, count, {
      avoid: used,
      minFromStart: minFromStart ?? 4,
    });
    out[need.key] = need.count === 1 ? spots[0] : spots;
    used.push(...spots);
  }
  return out;
}
