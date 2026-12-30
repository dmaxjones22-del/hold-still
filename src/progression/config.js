// All progression tuning — XP curve, payouts, prices, unlock gates.

/** Testing: all perks and shop items available, no level/Marks gates. Set false for production locks. */
export const UNLOCK_ALL = true;

export const PROFILE_VERSION = 1;
export const PROFILE_STORAGE_KEY = 'holdStill.progression.profile.v1';
export const MAX_LEVEL = 30;

/** Cumulative XP required to reach this level (level 1 = 0). */
export function totalXpForLevel(level) {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 50 * n * (n - 1);
}

export function xpToNextLevel(totalXp) {
  const level = levelFromTotalXp(totalXp);
  if (level >= MAX_LEVEL) return 0;
  return totalXpForLevel(level + 1) - totalXp;
}

export function levelFromTotalXp(totalXp) {
  let level = 1;
  while (level < MAX_LEVEL && totalXp >= totalXpForLevel(level + 1)) level += 1;
  return level;
}

/** Perks selectable without purchase. */
export const FREE_PERKS = ['lightFeet', 'keenEars'];

/** Perk unlock: marks cost and minimum level (after free list). */
export const PERK_UNLOCKS = {
  deepLungs: { marks: 120, level: 3 },
  strongArm: { marks: 140, level: 4 },
  nightEyes: { marks: 100, level: 2 },
  quickHands: { marks: 130, level: 5 },
  fieldMedic: { marks: 180, level: 8 },
  secondWind: { marks: 200, level: 10 },
};

/** Stash shop prices (existing inventory item ids). */
export const SHOP_ITEMS = {
  bottle: { marks: 40, level: 1 },
  battery: { marks: 35, level: 1 },
  flare: { marks: 55, level: 3 },
  soundgrenade: { marks: 70, level: 4 },
  snare: { marks: 60, level: 5 },
  salts: { marks: 45, level: 2 },
  adrenaline: { marks: 50, level: 3 },
  mirror: { marks: 65, level: 6 },
  musicbox: { marks: 75, level: 7 },
  worklamp: { marks: 50, level: 4 },
};

export const LOADOUT_SLOTS_AT_LEVEL = 10;

/** XP / Marks award keys and base amounts (before multipliers). */
export const PAYOUTS = {
  basePlay: { xp: 18, marks: 5 },
  escapeBonus: { xp: 110, marks: 48 },
  deathConsolation: { xp: 22, marks: 7 },
  perObjectiveStep: { xp: 16, marks: 6 },
  perTeammateRevived: { xp: 28, marks: 10 },
  perMonsterStunned: { xp: 10, marks: 4 },
  /** Per full minute survived (fractional). */
  perSurvivalMinute: { xp: 8, marks: 3 },
};

/** Multipliers applied to XP and Marks together. */
export const MULTIPLIERS = {
  perActiveWildcard: 0.12,
  /** Host wildcard settings: +8% per extra max slot above 0, +0.2% per wildcard chance point above 20. */
  wildcardMaxBonus: 0.08,
  wildcardChanceBaseline: 20,
  wildcardChanceBonusPerPoint: 0.002,
};

/** Level-up unlock blurbs (shown on results). */
export const LEVEL_UNLOCKS = {
  2: ['Night Eyes perk available in the shop'],
  3: ['Flare and Adrenaline in the shop'],
  4: ['Sound Grenade and Work Lamp in the shop'],
  5: ['Quick Hands perk · Snare traps in the shop'],
  6: ['Hand Mirror in the shop'],
  7: ['Music Box in the shop'],
  8: ['Field Medic perk'],
  10: ['Second Wind perk · second loadout slot'],
  15: ['10% bonus Marks on escapes'],
  20: ['10% bonus XP from objectives'],
};