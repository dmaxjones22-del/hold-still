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

export function recordGauntletDepth(stats, { board, depth, escapedLevel100, escapedFinal } = {}) {
  const next = cleanGauntletStats(stats);
  const b = ['solo', 'duo', 'squad'].includes(board) ? board : 'solo';
  const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(depth) || 0)));
  if (d > next.bestDepth[b]) next.bestDepth[b] = d;
  if (escapedFinal || escapedLevel100 || d >= GAUNTLET_LEVELS) {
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
  return { ...run, ended: true, won: false, abandoned: true };
}
