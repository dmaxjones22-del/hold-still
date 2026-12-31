import { CHAPTERS, CHAPTER_PLACEHOLDER_MAPS } from '../campaign/chapters.js';

export const GAUNTLET_LEVELS = 100;
export const SAFE_ROOM_SECONDS = 60;
export const EARLY_MAIN_COUNT = 8;

export const MAIN_IDS = CHAPTERS.map((ch) => ch.monster);
export const MISSION_IDS = [...new Set(CHAPTERS.map((ch) => ch.mission))];
export const MAP_IDS = [...new Set(Object.values(CHAPTER_PLACEHOLDER_MAPS))];

export const GAUNTLET_CONQUEROR = {
  badgeId: 'gauntlet_conqueror',
  // TODO: owner picks the real exclusive cosmetic and charm slot.
  cosmeticSlot: 'gauntlet_exclusive',
  charmSlot: 'gauntlet_charm',
  title: 'Gauntlet Conqueror',
};

/** Plan bands for levels 1–20, then owner ramp after 20. */
export function strayCapForLevel(level) {
  const n = Math.floor(Number(level)) || 1;
  if (n <= 12) return 1;
  if (n <= 20) return 2;
  if (n <= 30) return 5;
  if (n <= 40) return 7;
  if (n <= 50) return 9;
  const tens = Math.floor((n - 51) / 10);
  return 9 + 2 * (tens + 1);
}

export function strayChanceForLevel(level) {
  const n = Math.floor(Number(level)) || 1;
  if (n <= 4) return 0.2;
  if (n <= 8) return 0.35;
  if (n <= 12) return 0.5;
  if (n <= 16) return 0.6;
  if (n <= 20) return 0.7;
  return Math.min(1, 0.7 + 0.012 * (n - 20));
}

/**
 * Extra main-monster slots besides the primary.
 * 25+: second, 50+: third, 75+: fourth, 100: fifth. Chance ramps inside each band.
 */
export function extraMainSlotsForLevel(level) {
  const n = Math.floor(Number(level)) || 1;
  if (n < 25) return { slots: 0, chance: 0 };
  if (n < 50) return { slots: 1, chance: 0.18 + 0.64 * ((n - 25) / 24) };
  if (n < 75) return { slots: 2, chance: 0.22 + 0.63 * ((n - 50) / 24) };
  if (n < 100) return { slots: 3, chance: 0.25 + 0.65 * ((n - 75) / 24) };
  return { slots: 4, chance: 1 };
}

/** How many extra mains to actually add, given a 0–1 roll per slot (newest slot uses `chance`). */
export function rollExtraMainCount(level, rolls) {
  const { slots, chance } = extraMainSlotsForLevel(level);
  let count = 0;
  for (let i = 0; i < slots; i++) {
    const need = i < slots - 1 ? Math.min(1, chance + 0.25) : chance;
    const r = rolls[i] ?? 1;
    if (r < need) count += 1;
    else break;
  }
  if (level >= 100) return 4;
  return count;
}

export function gauntletDifficulty(level) {
  const n = Math.floor(Number(level)) || 1;
  let speed = 0;
  let sense = 0;
  let loot = 1;
  if (n <= 4) { /* base */ }
  else if (n <= 8) { speed = 0.02; sense = 0.03; loot = 0.95; }
  else if (n <= 12) { speed = 0.04; sense = 0.06; loot = 0.9; }
  else if (n <= 16) { speed = 0.06; sense = 0.09; loot = 0.85; }
  else if (n <= 20) { speed = 0.08; sense = 0.12; loot = 0.8; }
  else {
    const extra = n - 20;
    speed = Math.min(0.25, 0.08 + 0.004 * extra);
    sense = Math.min(0.35, 0.12 + 0.006 * extra);
    loot = Math.max(0.45, 0.8 - 0.008 * extra);
  }
  return { speedMul: 1 + speed, senseMul: 1 + sense, lootMul: loot };
}

export function boardForPlayers(n) {
  const p = Math.min(4, Math.max(1, Math.floor(Number(n)) || 1));
  if (p <= 1) return 'solo';
  if (p === 2) return 'duo';
  return 'squad';
}
