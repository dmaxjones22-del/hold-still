// Play-flow rules, kept apart from menu styling so a later restyle can reuse them.
import { CHAPTER_COUNT } from './campaign/chapters.js';
import { isGauntletUnlocked, canResumeGauntlet, currentGauntletLevel } from './gauntlet/run.js';
import { isMonsterUnlocked, isMissionUnlocked } from './campaign/progress.js';
import { DEFAULT_MAP } from './maps.js';

export const PLAY_MODES = Object.freeze(['campaign', 'gauntlet', 'challenges', 'freeplay']);

export const FREE_PLAY_KEY = 'holdStill.freePlay.v1';

export const FREE_PLAY_DEFAULTS = Object.freeze({
  map: DEFAULT_MAP,
  monster: 'watcher',
  mission: 'fuses',
  straysOn: true,
  strayMax: 1,
  strayChance: 35,
});

export function clampStrayMax(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return FREE_PLAY_DEFAULTS.strayMax;
  return Math.min(3, Math.max(0, n));
}

export function clampStrayChance(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return FREE_PLAY_DEFAULTS.strayChance;
  return Math.min(100, Math.max(0, n));
}

export function cleanFreePlaySettings(raw = {}, profile = null) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const next = {
    map: typeof src.map === 'string' && src.map ? src.map : FREE_PLAY_DEFAULTS.map,
    monster: typeof src.monster === 'string' && src.monster ? src.monster : FREE_PLAY_DEFAULTS.monster,
    mission: typeof src.mission === 'string' && src.mission ? src.mission : FREE_PLAY_DEFAULTS.mission,
    straysOn: src.straysOn !== false && src.straysOn !== 0 && src.straysOn !== '0',
    strayMax: clampStrayMax(src.strayMax ?? FREE_PLAY_DEFAULTS.strayMax),
    strayChance: clampStrayChance(src.strayChance ?? FREE_PLAY_DEFAULTS.strayChance),
  };
  if (profile) {
    if (!isMonsterUnlocked(profile, next.monster)) next.monster = FREE_PLAY_DEFAULTS.monster;
    if (!isMissionUnlocked(profile, next.mission)) next.mission = FREE_PLAY_DEFAULTS.mission;
  }
  return next;
}

export function straySpawnFromFreePlay(settings) {
  const clean = cleanFreePlaySettings(settings);
  if (!clean.straysOn || clean.strayMax <= 0) return { wildcardMax: 0, wildcardChance: 0 };
  return { wildcardMax: clean.strayMax, wildcardChance: clean.strayChance };
}

/** Effective Stray spawn from the saved Settings values. Off keeps the slider values. */
export function straySpawnFromSettings(values = {}) {
  const max = clampStrayMax(values.wildcardMax ?? 1);
  const chance = clampStrayChance(values.wildcardChance ?? 35);
  if (values.wildcardOn === false || max <= 0) return { wildcardMax: 0, wildcardChance: chance };
  return { wildcardMax: max, wildcardChance: chance };
}

/** Free Play Strays start from the Settings toggle and sliders. */
export function freePlayStraysFromSettings(values = {}) {
  const spawn = straySpawnFromSettings(values);
  const storedMax = clampStrayMax(values.wildcardMax ?? FREE_PLAY_DEFAULTS.strayMax);
  return {
    straysOn: values.wildcardOn !== false && storedMax > 0,
    strayMax: storedMax > 0 ? storedMax : FREE_PLAY_DEFAULTS.strayMax,
    strayChance: spawn.wildcardChance,
  };
}

export function loadFreePlaySettings(storage = globalThis.localStorage, profile = null) {
  try {
    const raw = storage?.getItem?.(FREE_PLAY_KEY);
    return cleanFreePlaySettings(raw ? JSON.parse(raw) : FREE_PLAY_DEFAULTS, profile);
  } catch {
    return cleanFreePlaySettings(FREE_PLAY_DEFAULTS, profile);
  }
}

export function saveFreePlaySettings(settings, storage = globalThis.localStorage) {
  const clean = cleanFreePlaySettings(settings);
  try { storage?.setItem?.(FREE_PLAY_KEY, JSON.stringify(clean)); } catch { /* storage can be blocked */ }
  return clean;
}

export function gauntletLockReason(profile, opts = {}) {
  if (isGauntletUnlocked(profile, opts)) return '';
  return `Unlocks after you clear campaign chapter ${CHAPTER_COUNT}.`;
}

export function weeklySave(profile) {
  const run = profile?.gauntletRun;
  return canResumeGauntlet(run) && run.weekly ? run : null;
}

export function gauntletSave(profile) {
  const run = profile?.gauntletRun;
  return canResumeGauntlet(run) && !run.weekly ? run : null;
}

/** Continue a matching save when one exists; otherwise start night 1. */
export function gauntletLaunchPlan(profile, { weekly = false, fresh = false } = {}) {
  const saved = weekly ? weeklySave(profile) : gauntletSave(profile);
  const resume = !fresh && !!saved;
  const run = resume ? saved : null;
  const level = run ? currentGauntletLevel(run) : null;
  return {
    weekly: !!weekly,
    resume,
    fresh: !resume,
    run,
    level,
    party: resume ? (saved.party ?? []) : [],
    coopContinue: resume && (saved.party?.length || 0) > 1,
  };
}

export function playModeOf({ campaignChapter = 0, gauntlet = false, weekly = false, freePlay = false, playMode = '' } = {}) {
  if (playMode && PLAY_MODES.includes(playMode)) return playMode;
  if (weekly) return 'challenges';
  if (gauntlet) return 'gauntlet';
  if (Number(campaignChapter) > 0) return 'campaign';
  if (freePlay) return 'freeplay';
  return '';
}

export function isFreePlayRun(game) {
  if (!game) return false;
  if (game.playMode === 'freeplay' || game.freePlay === true) return true;
  const settings = game.coop?.settings;
  if (settings?.playMode === 'freeplay' || settings?.freePlay === true) return true;
  return false;
}

export const DIFFICULTY_KEY = 'holdStill.difficulty.v1';
export const DIFFICULTY_PRESETS = Object.freeze({
  easy: Object.freeze({ id: 'easy', label: 'Easy', speedMul: 0.9, senseMul: 0.9, lootMul: 1.1 }),
  normal: Object.freeze({ id: 'normal', label: 'Normal', speedMul: 1, senseMul: 1, lootMul: 1 }),
  hard: Object.freeze({ id: 'hard', label: 'Hard', speedMul: 1.12, senseMul: 1.12, lootMul: 0.88 }),
});

export function cleanDifficulty(value) {
  if (value === 'story' || value === 'easy') return 'easy';
  if (value === 'hard') return 'hard';
  return 'normal';
}

export function loadDifficulty(storage = globalThis.localStorage) {
  try { return cleanDifficulty(storage?.getItem?.(DIFFICULTY_KEY)); } catch { return 'normal'; }
}

export function saveDifficulty(value, storage = globalThis.localStorage) {
  const clean = cleanDifficulty(value);
  try { storage?.setItem?.(DIFFICULTY_KEY, clean); } catch { /* storage can be blocked */ }
  return clean;
}

export function applyDifficultyToHandicap(handicap, difficulty = 'normal') {
  const preset = DIFFICULTY_PRESETS[cleanDifficulty(difficulty)];
  const base = handicap && typeof handicap === 'object' ? handicap : {};
  return {
    ...base,
    speedMul: Math.min(1.25, (Number(base.speedMul) || 1) * preset.speedMul),
    senseMul: (Number(base.senseMul) || 1) * preset.senseMul,
    lootMul: (Number(base.lootMul) || 1) * preset.lootMul,
    difficulty: preset.id,
  };
}

export function modeBadges(profile, mode) {
  const p = profile ?? {};
  if (mode === 'campaign') {
    const done = Array.isArray(p.completedChapters) ? p.completedChapters : [];
    return done.map((id) => ({ id: `chapter_${id}`, label: `Chapter ${id} cleared` }));
  }
  if (mode === 'gauntlet') {
    const badges = [];
    if (p.gauntlet?.conqueror) badges.push({ id: 'gauntlet_conqueror', label: 'Gauntlet Conqueror' });
    const best = p.gauntlet?.bestDepth ?? {};
    for (const board of ['solo', 'duo', 'squad']) {
      if (best[board]) badges.push({ id: `gauntlet_${board}`, label: `${board} best night ${best[board]}` });
    }
    return badges;
  }
  if (mode === 'challenges') {
    const badges = (p.weeklyBadges ?? []).map((id) => ({ id, label: id.replaceAll('_', ' ') }));
    const trophies = (p.weeklyTrophies ?? []).map((id) => ({ id, label: id.replaceAll('_', ' ') }));
    return [...badges, ...trophies];
  }
  return [];
}

export function shouldBindGauntlet(selection = {}) {
  const mode = playModeOf(selection);
  return mode === 'gauntlet' || mode === 'challenges' || !!selection.gauntlet || !!selection.weekly;
}

export function lobbyNeedsGauntletParty(selection = {}, lobbySettings = {}) {
  const mode = lobbySettings?.playMode || playModeOf(selection);
  return mode === 'gauntlet' || mode === 'challenges';
}

/** Map that must be loaded for this launch. Gauntlet/Weekly use the generated night, never the default Hospital Basement unless that night is actually `original`. */
export function mapForLaunch({ selection = {}, chapter = null, gauntletLevel = null } = {}) {
  if (gauntletLevel?.mapId) return gauntletLevel.mapId;
  if (chapter?.mapId) return chapter.mapId;
  return selection.map || DEFAULT_MAP;
}

export function selectionForMode(mode, extra = {}) {
  const base = {
    campaignChapter: 0,
    gauntlet: false,
    weekly: false,
    freePlay: false,
    playMode: mode,
    freshGauntlet: false,
  };
  if (mode === 'campaign') return { ...base, campaignChapter: extra.campaignChapter || 0, ...extra, playMode: 'campaign' };
  if (mode === 'gauntlet') return { ...base, gauntlet: true, ...extra, playMode: 'gauntlet', weekly: false };
  if (mode === 'challenges') return { ...base, gauntlet: true, weekly: true, ...extra, playMode: 'challenges' };
  return { ...base, freePlay: true, ...extra, playMode: 'freeplay', campaignChapter: 0, gauntlet: false, weekly: false };
}
