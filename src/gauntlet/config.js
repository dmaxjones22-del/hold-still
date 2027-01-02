import { CHAPTERS, CAMPAIGN_FINALE } from '../campaign/chapters.js';

export const GAUNTLET_LEVELS = 20;
export const SAFE_ROOM_SECONDS = 60;
export const EARLY_MAIN_COUNT = 8;

const MAIN_CAMPAIGN = CHAPTERS.filter((ch) => ch.id <= CAMPAIGN_FINALE);
export const MAIN_IDS = [...new Set([...MAIN_CAMPAIGN.map((ch) => ch.monster), 'lullaby'])];
export const MISSION_IDS = [...new Set(MAIN_CAMPAIGN.map((ch) => ch.mission))];
export const MAP_IDS = [...new Set(MAIN_CAMPAIGN.map((ch) => ch.mapId))];

export const GAUNTLET_CONQUEROR = {
  badgeId: 'gauntlet_conqueror',
  title: 'Unbroken',
  perkId: 'unbroken',
  setId: 'unbrokenSet',
  cosmetics: ['unbroken_half_mask_win1', 'unbroken_field_coat_win1', 'unbroken_gloves_win1', 'unbroken_cargo_trousers_win1', 'unbroken_boots_win1', 'unbroken_bronze_lantern_win1'],
  partyBadge: 'unbrokenParty',
};

/** 1–5: no Strays. Cap then rises toward the end. */
export function strayCapForLevel(level) {
  const n = Math.floor(Number(level)) || 1;
  if (n <= 5) return 0;
  if (n <= 9) return 1;
  if (n <= 12) return 2;
  if (n <= 15) return 3;
  if (n <= 18) return 4;
  return 5;
}

export function strayChanceForLevel(level) {
  const n = Math.floor(Number(level)) || 1;
  if (n <= 5) return 0;
  if (n <= 9) return 0.45 + 0.08 * (n - 6);
  if (n <= 15) return 0.62 + 0.04 * (n - 10);
  return Math.min(0.92, 0.78 + 0.03 * (n - 16));
}

/** Extra mains besides the primary. 2nd from 10, 3rd from 16. */
export function extraMainSlotsForLevel(level) {
  const n = Math.floor(Number(level)) || 1;
  if (n < 10) return { slots: 0, chance: 0 };
  if (n < 16) return { slots: 1, chance: 0.28 + 0.42 * ((n - 10) / 5) };
  return { slots: 2, chance: 0.32 + 0.38 * Math.min(1, (n - 16) / 4) };
}

export function rollExtraMainCount(level, rolls) {
  const { slots, chance } = extraMainSlotsForLevel(level);
  let count = 0;
  for (let i = 0; i < slots; i++) {
    const need = i < slots - 1 ? Math.min(1, chance + 0.22) : chance;
    const r = rolls[i] ?? 1;
    if (r < need) count += 1;
    else break;
  }
  return count;
}

export function gauntletDifficulty(level) {
  const n = Math.floor(Number(level)) || 1;
  const t = Math.max(0, (n - 1) / Math.max(1, GAUNTLET_LEVELS - 1));
  const speed = 0.14 * t;
  const sense = 0.18 * t;
  const loot = 1 - 0.28 * t;
  return { speedMul: 1 + speed, senseMul: 1 + sense, lootMul: loot };
}

export function boardForPlayers(n) {
  const p = Math.min(4, Math.max(1, Math.floor(Number(n)) || 1));
  if (p <= 1) return 'solo';
  if (p === 2) return 'duo';
  return 'squad';
}
