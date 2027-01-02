// Shared sound occlusion for player WebAudio and host-authoritative monster hearing.
// Reuses Level.blocksSight / canSee (same opaque cells as vision: walls, lockers, crates, etc.).
// Open doorways (+) and floor gaps stay clear; blocked paths try a cheap portal diffraction first.

import { CELL } from './level.js';

/**
 * Tuning: transmission is 0..1 how much loudness / clarity gets through.
 * Monster hearing multiplies loudness by transmission (host + clients share Level geometry).
 * Player audio maps transmission to low-pass + gain (see AudioEngine.output / voice muffler).
 */
export const OCCLUSION = {
  /** What gets through the floor between two storeys; two floors let through this much of that. */
  FLOOR: 0.34,
  // Through a solid when no opening path is found (before per-kind pierce).
  THROUGH: {
    wall: 0.22,   // # and closed exit
    locker: 0.30, // closed locker faces
    prop: 0.48,   // crates, generator, tall props, trees
  },
  // Sound around a corner via an opening both ends can see (short portal hop).
  DIFFRACT_BASE: 0.78,
  DIFFRACT_EXTRA_M: 0.035, // loss per metre of path longer than the straight line
  DIFFRACT_MIN: 0.38,
  // Longer walks through doorways / corridors — milder than punching a wall.
  // Only used when the straight span is long (nearby walls stay "through solid").
  CORRIDOR_BASE: 0.94,
  CORRIDOR_EXTRA_M: 0.01,
  CORRIDOR_MIN: 0.42,
  CORRIDOR_MIN_SPAN: 14,
  // Shoulder rays that skim a doorway count almost clear.
  EDGE: 0.92,
  // How far from the segment to search for openings (metres).
  PORTAL_PAD: 5,
  MAX_PORTALS: 14,
  // Multiplies blocked transmission for hearing-focused kinds (capped below 1 through solids).
  PIERCE: {
    hollow: 1.55,
    watcher: 1.05,
    crawler: 1.08,
    gashadokuro: 1.12,
    banshee: 1.08,
  },
  PIERCE_CAP: 0.92,
  // Player-side mapping from transmission → filter / gain.
  AUDIO_LP_CLEAR: 14000,
  AUDIO_LP_BLOCKED: 480,
  AUDIO_GAIN_MIN: 0.22,
  AUDIO_ECHO_MIN: 0.35,
};

const BARRIER_RANK = { wall: 3, locker: 2, prop: 1 };

/** Opaque cell → barrier class used for through-wall attenuation. */
export function barrierOf(cell, level) {
  if (!cell) return 'wall';
  const char = cell.char;
  if (char === '#' || (char === 'X' && !level.exitOpen)) return 'wall';
  if ('^v<>'.includes(char)) return 'locker';
  if ('CP%T'.includes(char) || cell.furnitureOpaque) return 'prop';
  return level.blocksSight(cell) ? 'wall' : null;
}

function applyPierce(result, pierceKind) {
  if (!pierceKind || result.transmission >= 1) return result;
  const pierce = OCCLUSION.PIERCE[pierceKind] ?? 1;
  if (pierce === 1) return result;
  return {
    ...result,
    transmission: Math.min(OCCLUSION.PIERCE_CAP, result.transmission * pierce),
  };
}

/** Worst opaque barrier along the straight sample ray (same 0.25 m step as Level.#isClear). */
export function densestBarrier(level, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz) || 1;
  const steps = Math.ceil(length / 0.25);
  let worst = null;
  let worstRank = 0;
  for (let i = 0; i <= steps; i++) {
    const cell = level.cellAt(ax + (dx * i) / steps, az + (dz * i) / steps);
    if (!level.blocksSight(cell)) continue;
    const kind = barrierOf(cell, level);
    const rank = BARRIER_RANK[kind] ?? 0;
    if (rank > worstRank) {
      worst = kind;
      worstRank = rank;
    }
  }
  return worst ?? 'wall';
}

/** Floor / doorway cells that act as openings near the segment (gaps in walls). */
function portalsNear(level, ax, az, bx, bz) {
  const pad = OCCLUSION.PORTAL_PAD;
  const minX = Math.min(ax, bx) - pad;
  const maxX = Math.max(ax, bx) + pad;
  const minZ = Math.min(az, bz) - pad;
  const maxZ = Math.max(az, bz) + pad;
  const r0 = Math.max(0, Math.floor(minZ / CELL));
  const r1 = Math.min(level.rows - 1, Math.floor(maxZ / CELL));
  const c0 = Math.max(0, Math.floor(minX / CELL));
  const c1 = Math.min(level.cols - 1, Math.floor(maxX / CELL));
  const midX = (ax + bx) * 0.5;
  const midZ = (az + bz) * 0.5;
  const scored = [];

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const cell = level.at(r, c);
      if (!cell || level.blocksSight(cell)) continue;
      const isDoor = cell.char === '+';
      const n = level.blocksSight(level.at(r - 1, c));
      const s = level.blocksSight(level.at(r + 1, c));
      const w = level.blocksSight(level.at(r, c - 1));
      const e = level.blocksSight(level.at(r, c + 1));
      // A gap in a wall run, or an explicit doorway marker.
      if (!isDoor && !(n && s) && !(w && e)) continue;
      const dist = Math.hypot(cell.x - midX, cell.z - midZ);
      scored.push({ cell, dist, door: isDoor });
    }
  }

  scored.sort((a, b) => (a.door === b.door ? a.dist - b.dist : a.door ? -1 : 1));
  return scored.slice(0, OCCLUSION.MAX_PORTALS).map((entry) => entry.cell);
}

/** Lengths of the last few walks measured, because the monster's voice asks for the same one many times a second. */
const walks = new WeakMap();
function walkBetween(level, ax, az, bx, bz) {
  const from = level.cellAt(ax, az), to = level.cellAt(bx, bz);
  if (!from || !to) return 0;
  const measure = () => {
    // Monsters may plan through closed doors, but sound still meets them.
    const monsterDoors = level.monsterDoors;
    level.monsterDoors = false;
    let path;
    try {
      path = (level.route ?? level.findPath).call(level, from.x, from.z, to.x, to.z);
    } finally {
      level.monsterDoors = monsterDoors;
    }
    let length = 0, last = from;
    for (const cell of path) {
      // Changing storey is one step, however far apart the plan keeps them.
      length += level.storeys ? Math.hypot(level.fold(cell, last.x).x - last.x, cell.z - last.z) : Math.hypot(cell.x - last.x, cell.z - last.z);
      last = cell;
    }
    return length;
  };
  if (level.barred || level.sealed) return measure();
  if (!walks.has(level)) walks.set(level, new Map());
  const known = walks.get(level), key = `${from.row},${from.col},${to.row},${to.col}`;
  if (!known.has(key)) {
    if (known.size > 60) known.delete(known.keys().next().value);
    known.set(key, measure());
  }
  return known.get(key);
}

/** How much gets there along the halls and stairs. 0 if there is no way through. */
function alongHalls(level, ax, az, bx, bz, len) {
  const via = walkBetween(level, ax, az, bx, bz);
  if (!via) return 0;
  return Math.max(OCCLUSION.CORRIDOR_MIN, OCCLUSION.CORRIDOR_BASE - Math.max(0, via - len) * OCCLUSION.CORRIDOR_EXTRA_M);
}

/**
 * How much sound gets from (ax,az) to (bx,bz).
 * @param {object} [opts]
 * @param {string} [opts.pierceKind] monster kind — Hollow etc. hear better through barriers
 * @returns {{ transmission: number, path: 'direct'|'edge'|'diffract'|'wall' }}
 */
/**
 * Recent answers by grid cell pair. Blocked paths can run portal searches and pathfinding, and the same pair is
 * asked many times a second. Entries expire after OCCLUSION_CACHE_MS so opened doors and lockers are picked up.
 */
const occlusionCache = new WeakMap();
const OCCLUSION_CACHE_MS = 250;
const OCCLUSION_CACHE_MAX = 400;

function cellKey(level, x, z) {
  const cell = typeof level.cellAt === 'function' ? level.cellAt(x, z) : null;
  return cell && Number.isInteger(cell.row) && Number.isInteger(cell.col) ? cell.row * 4096 + cell.col : null;
}

export function soundOcclusion(level, ax, az, bx, bz, opts = {}) {
  if (!level?.canSee || typeof level.cellAt !== 'function') return computeSoundOcclusion(level, ax, az, bx, bz, opts);
  const a = cellKey(level, ax, az), b = cellKey(level, bx, bz);
  if (a == null || b == null) return computeSoundOcclusion(level, ax, az, bx, bz, opts);
  let cache = occlusionCache.get(level);
  if (!cache) occlusionCache.set(level, (cache = new Map()));
  const key = a + '|' + b + '|' + (opts.pierceKind ?? '') + '|' + (level.exitOpen ? 1 : 0) + '|' + (level.barred ? 1 : 0) + '|' + (level.sealed ? 1 : 0) + '|' + (level.doorVersion ?? 0);
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < OCCLUSION_CACHE_MS) return { ...hit.value };
  const value = computeSoundOcclusion(level, ax, az, bx, bz, opts);
  if (cache.size >= OCCLUSION_CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { at: now, value });
  return { ...value };
}

function computeSoundOcclusion(level, ax, az, bx, bz, { pierceKind = null } = {}) {
  if (!level?.canSee) return { transmission: 1, path: 'direct' };
  if (level.canSee(ax, az, bx, bz)) return { transmission: 1, path: 'direct' };
  const floors = level.storeys ? Math.abs(level.storeyOf(ax) - level.storeyOf(bx)) : 0;
  if (floors) {
    // Straight through the floor, or round by the stairs if that is easier.
    const there = level.fold({ x: bx, z: bz }, ax);
    const span = Math.hypot(there.x - ax, there.z - az, there.y - level.heightAt(ax, az));
    const t = Math.max(OCCLUSION.FLOOR ** floors, span >= OCCLUSION.CORRIDOR_MIN_SPAN ? alongHalls(level, ax, az, bx, bz, span) : 0);
    return applyPierce({ transmission: t, path: 'wall' }, pierceKind);
  }

  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  const px = -dz / len;
  const pz = dx / len;

  // Skim the opening: a slight lateral offset clears when the centre ray hits the jamb.
  for (const side of [0.55, -0.55, 1.1, -1.1]) {
    const ox = px * side;
    const oz = pz * side;
    if (
      level.canSee(ax + ox, az + oz, bx + ox, bz + oz)
      || level.canSee(ax, az, bx + ox, bz + oz)
      || level.canSee(ax + ox, az + oz, bx, bz)
    ) {
      return applyPierce({ transmission: OCCLUSION.EDGE, path: 'edge' }, pierceKind);
    }
  }

  // Around the corner through an opening both ends can see (cheap single portal).
  let best = 0;
  if (typeof level.blocksSight === 'function' && typeof level.at === 'function') {
    for (const portal of portalsNear(level, ax, az, bx, bz)) {
      if (!level.canSee(ax, az, portal.x, portal.z)) continue;
      if (!level.canSee(portal.x, portal.z, bx, bz)) continue;
      const via = Math.hypot(portal.x - ax, portal.z - az) + Math.hypot(bx - portal.x, bz - portal.z);
      const extra = Math.max(0, via - len);
      const t = Math.max(OCCLUSION.DIFFRACT_MIN, OCCLUSION.DIFFRACT_BASE - extra * OCCLUSION.DIFFRACT_EXTRA_M);
      if (t > best) best = t;
    }
  }
  if (best > 0) return applyPierce({ transmission: best, path: 'diffract' }, pierceKind);

  // Far sources: follow walkable openings so a car start / generator still carries down halls.
  // Nearby, a wall with no local doorway stays "through solid" so hiding behind it helps.
  if (
    len >= OCCLUSION.CORRIDOR_MIN_SPAN
    && typeof level.findPath === 'function'
    && typeof level.cellAt === 'function'
  ) {
    const t = alongHalls(level, ax, az, bx, bz, len);
    if (t) return applyPierce({ transmission: t, path: 'diffract' }, pierceKind);
  }

  // Straight through solid geometry — no open route around.
  const barrier = typeof level.cellAt === 'function' && typeof level.blocksSight === 'function'
    ? densestBarrier(level, ax, az, bx, bz)
    : 'wall';
  const base = OCCLUSION.THROUGH[barrier] ?? OCCLUSION.THROUGH.wall;
  return applyPierce({ transmission: base, path: 'wall' }, pierceKind);
}

/** Low-pass cutoff (Hz) for a given transmission. */
export function occlusionLowpass(transmission) {
  const t = Math.min(1, Math.max(0, transmission));
  return OCCLUSION.AUDIO_LP_BLOCKED
    + (OCCLUSION.AUDIO_LP_CLEAR - OCCLUSION.AUDIO_LP_BLOCKED) * (t ** 0.65);
}

/** Gain scale for occluded one-shots / continuous voice. */
export function occlusionGain(transmission) {
  const t = Math.min(1, Math.max(0, transmission));
  return OCCLUSION.AUDIO_GAIN_MIN + (1 - OCCLUSION.AUDIO_GAIN_MIN) * t;
}

/** Echo wetness scale when occluded. */
export function occlusionEcho(transmission) {
  const t = Math.min(1, Math.max(0, transmission));
  return OCCLUSION.AUDIO_ECHO_MIN + (1 - OCCLUSION.AUDIO_ECHO_MIN) * t;
}
