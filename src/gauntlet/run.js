import { CHAPTER_COUNT } from '../campaign/chapters.js';
import { cleanCompletedChapters } from '../campaign/progress.js';
import { maxedProfileEnabled, unlockAllEnabled } from '../progression/config.js';
import { boardForPlayers, GAUNTLET_CONQUEROR, GAUNTLET_LEVELS } from './config.js';
import { generateGauntletRun } from './generate.js';

export function isGauntletUnlocked(profile, opts = {}) {
  const unlockAll = opts.unlockAll ?? unlockAllEnabled();
  const maxed = opts.maxed ?? maxedProfileEnabled();
  if (unlockAll || maxed) return true;
  const done = new Set(cleanCompletedChapters(profile?.completedChapters));
  return done.has(CHAPTER_COUNT);
}

export function emptyGauntletStats() {
  return {
    bestDepth: { solo: 0, duo: 0, squad: 0 },
    fullClears: { solo: 0, duo: 0, squad: 0 },
    conqueror: false,
  };
}

export function cleanGauntletStats(raw) {
  const base = emptyGauntletStats();
  if (!raw || typeof raw !== 'object') return base;
  for (const board of ['solo', 'duo', 'squad']) {
    const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(raw.bestDepth?.[board]) || 0)));
    const c = Math.max(0, Math.floor(Number(raw.fullClears?.[board]) || 0));
    base.bestDepth[board] = d;
    base.fullClears[board] = c;
  }
  base.conqueror = raw.conqueror === true;
  return base;
}

export function recordGauntletDepth(stats, { board, depth, escapedLevel100 }) {
  const next = cleanGauntletStats(stats);
  const b = ['solo', 'duo', 'squad'].includes(board) ? board : 'solo';
  const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(depth) || 0)));
  if (d > next.bestDepth[b]) next.bestDepth[b] = d;
  if (escapedLevel100 || d >= GAUNTLET_LEVELS) {
    next.fullClears[b] += 1;
    next.conqueror = true;
  }
  return next;
}

export function startGauntletRun({ seed, players = 1, weekly = false, modifiers = [] } = {}) {
  const plan = generateGauntletRun(seed, { weekly, modifiers });
  return {
    seed: plan.seed,
    weekly: plan.weekly,
    modifiers: plan.modifiers,
    board: boardForPlayers(players),
    players,
    index: 0,
    depth: 0,
    cleanEscapes: 0,
    activeMs: 0,
    alive: Array.from({ length: players }, (_, i) => i),
    inventory: [],
    battery: 1,
    ended: false,
    won: false,
    levels: plan.levels,
  };
}

export function currentGauntletLevel(run) {
  if (!run || run.ended) return null;
  return run.levels[run.index] ?? null;
}

/** Clearing a level (anyone escaped). Dead co-op players stay out of `alive`. */
export function clearGauntletLevel(run, { escaped = true, clean = false, deadIds = [], activeMs = 0 } = {}) {
  const next = { ...run, alive: [...(run.alive ?? [])], inventory: [...(run.inventory ?? [])] };
  next.activeMs = (next.activeMs || 0) + Math.max(0, activeMs);
  if (deadIds.length) next.alive = next.alive.filter((id) => !deadIds.includes(id));
  if (!escaped || next.alive.length === 0) {
    next.ended = true;
    next.won = false;
    return next;
  }
  next.depth = (next.depth || 0) + 1;
  if (clean) next.cleanEscapes = (next.cleanEscapes || 0) + 1;
  next.index = (next.index || 0) + 1;
  if (next.depth >= GAUNTLET_LEVELS) {
    next.ended = true;
    next.won = true;
    next.conqueror = GAUNTLET_CONQUEROR;
  }
  return next;
}

export function abandonGauntlet(run) {
  return { ...run, ended: true, won: false, abandoned: true, savedBetweenLevels: false };
}

/** Remaining nights in the seeded no-repeat plan (from the next index onward). */
export function remainingGauntletPool(run) {
  if (!run?.levels) return [];
  return run.levels.slice(Math.max(0, run.index || 0));
}

export function markGauntletCheckpoint(run) {
  if (!run || run.ended) return run;
  return { ...run, savedBetweenLevels: true };
}

/** One slot per profile. Only valid after a cleared night, never mid-level. */
export function persistableGauntletSave(run) {
  if (!run || run.ended || !run.savedBetweenLevels) return null;
  if ((run.index || 0) <= 0 || (run.depth || 0) <= 0) return null;
  return {
    seed: run.seed,
    weekly: !!run.weekly,
    modifiers: [...(run.modifiers ?? [])],
    board: run.board,
    players: run.players,
    index: run.index,
    depth: run.depth,
    cleanEscapes: run.cleanEscapes || 0,
    activeMs: run.activeMs || 0,
    alive: [...(run.alive ?? [])],
    inventory: [...(run.inventory ?? [])],
    battery: Number.isFinite(run.battery) ? run.battery : 1,
    ended: false,
    won: false,
    savedBetweenLevels: true,
    hostOwned: true,
    levels: run.levels,
  };
}

export function canResumeGauntlet(run) {
  return persistableGauntletSave(run) != null;
}

/** Mid-level quit or a wipe: the save is gone so a reload cannot undo the death. */
export function wipeGauntletOnDeath(run) {
  if (!run) return { ended: true, won: false, midLevelQuit: true, savedBetweenLevels: false };
  return { ...run, ended: true, won: false, midLevelQuit: true, savedBetweenLevels: false };
}
