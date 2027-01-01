// Unknown monster mode: hide identity, identify from tells, optional loot phase.

import { MAIN_MONSTER_IDS } from './progression/challenges.js';
import { freePlayUnlocks } from './campaign/progress.js';
import { DISABLED_MAINS } from './monsters/disabledRoster.js';

const LIVE_MAIN_IDS = MAIN_MONSTER_IDS.filter((id) => !DISABLED_MAINS.includes(id));

export const UNKNOWN_IDENTIFY_BONUS = { xp: 40, marks: 22 };
export const UNKNOWN_WRONG_NOISE = 42;
export const UNKNOWN_LOOT_COUNT = 4;
export const UNKNOWN_LOOT_SPEED = 1.18;
export const UNKNOWN_LOOT_SENSE = 1.12;

export function unknownModeEnabled(selection, settings = null) {
  if (settings?.unknown) return true;
  if (selection?.unknown) return true;
  try {
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('unknown')) return true;
  } catch { /* ignore */ }
  return false;
}

export function unknownPool(profile, opts = {}) {
  const unlocked = freePlayUnlocks(profile ?? {}, opts);
  const pool = LIVE_MAIN_IDS.filter((id) => unlocked.monsters.has(id));
  return pool.length ? pool : ['hollow'];
}

export function rollUnknownMonster(profile, rng = Math.random, opts = {}) {
  const pool = unknownPool(profile, opts);
  const i = Math.max(0, Math.min(pool.length - 1, Math.floor(rng() * pool.length)));
  return pool[i];
}

export function identifyGuess(game, guessId) {
  const actual = game?.monster?.kind;
  const guess = String(guessId || '');
  if (!game?.unknownMode) return { ok: false, reason: 'inactive' };
  if (game.monsterIdentified) return { ok: false, reason: 'already', correct: true };
  if (!LIVE_MAIN_IDS.includes(guess)) return { ok: false, reason: 'invalid' };
  const correct = guess === actual;
  game.identifyAttempts = (game.identifyAttempts ?? 0) + 1;
  if (correct) {
    game.monsterIdentified = true;
    game.identifyCorrect = true;
    return { ok: true, correct: true, kind: actual };
  }
  game.identifyCorrect = false;
  return { ok: true, correct: false, kind: actual };
}

export function applyWrongIdentifyPenalty(game, victim = null) {
  const player = victim ?? game?.player;
  if (!game || !player) return;
  const x = player.x ?? player.at?.x;
  const z = player.z ?? player.at?.z;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  game.makeNoise?.(x, z, UNKNOWN_WRONG_NOISE);
  const monster = game.monster;
  if (monster && typeof monster.hear === 'function') {
    try { monster.hear(x, z, UNKNOWN_WRONG_NOISE); } catch { /* some threats have no hear */ }
  }
  if (monster) {
    monster.alerted = true;
    if (monster.state === 'patrol' || monster.state === 'search') monster.state = 'hunt';
  }
}

export function objectiveReadyForLoot(game) {
  const o = game?.objectives;
  if (!o) return false;
  if (typeof o.canEscape === 'function' && o.canEscape()) return true;
  return !!o.exitUnlocked;
}

export function startLootPhase(game, revealLoot = null) {
  if (!game?.unknownMode || game.lootPhase) return false;
  if (!objectiveReadyForLoot(game)) return false;
  game.lootPhase = true;
  revealLoot?.(game);
  const handicap = game.handicap ?? { speedMul: 1, senseMul: 1 };
  game.handicap = {
    ...handicap,
    speedMul: Math.min(1.35, (handicap.speedMul ?? 1) * UNKNOWN_LOOT_SPEED),
    senseMul: (handicap.senseMul ?? 1) * UNKNOWN_LOOT_SENSE,
  };
  if (game.monster) {
    game.monster.handicapSpeedMul = game.handicap.speedMul;
  }
  game.hud?.say?.('The way out is open. Extra loot is out — and it is hunting harder.', 5);
  game.announce?.('The way out is open. Extra loot is out — and it is hunting harder.', 5);
  return true;
}

export function tickUnknownMode(game, revealLoot = null) {
  if (!game?.unknownMode || game.mode !== 'playing') return;
  if (!game.lootPhase && objectiveReadyForLoot(game)) startLootPhase(game, revealLoot);
}

export function publicMonsterName(game, fallback = 'Unknown') {
  if (game?.unknownMode && !game?.monsterIdentified) return '?';
  return fallback;
}
