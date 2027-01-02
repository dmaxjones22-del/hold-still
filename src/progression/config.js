// All progression tuning — XP curve, payouts, prices, unlock gates.

/** Production: gates on. Dev: URL `?unlockAll` / `?unlock=all`, or `globalThis.HOLD_STILL_UNLOCK_ALL = true`. */
export const UNLOCK_ALL = false;

/**
 * Testing: treat every profile as level 50 with all unlocks and a large Marks balance.
 * MUST be set to `false` before launch. Overlay is applied at read time only — disk/cloud
 * saves stay real, so flipping this off restores actual progress.
 */
export const TEST_MAXED_PROFILE = true;
export const MAXED_PROFILE_MARKS = 100000;

export function maxedProfileEnabled() {
  if (!TEST_MAXED_PROFILE) return false;
  try {
    // node --test: keep unit tests on stored progress. Browser / smoke still overlay.
    if (typeof process !== 'undefined' && process.env?.NODE_TEST_CONTEXT) return false;
  } catch { /* ignore */ }
  return true;
}

export function unlockAllEnabled() {
  if (UNLOCK_ALL) return true;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.HOLD_STILL_UNLOCK_ALL) return true;
  } catch { /* ignore */ }
  try {
    if (typeof location !== 'undefined') {
      const p = new URLSearchParams(location.search);
      if (p.has('unlockAll') || p.get('unlock') === 'all') return true;
    }
  } catch { /* ignore */ }
  return false;
}

export const PROFILE_VERSION = 8;
export const PROFILE_STORAGE_KEY = 'holdStill.progression.profile.v1';
export const MAX_LEVEL = 50;
export const CHARM_SLOT_LEVEL = 15;
/** Solo perk slots unlock at these levels (max 3). Co-op stays one unique perk per player. */
export const PERK_SLOT_UNLOCK_LEVELS = [1, 25, 50];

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

/** Extra Marks granted when reaching a level. Levels 1–30 keep historical 0; 31–50 ramp smoothly. */
export function levelUpMarks(level) {
  const n = Math.floor(level);
  if (n < 31 || n > MAX_LEVEL) return 0;
  return 8 + (n - 31);
}

/** Perk unlock: marks cost and minimum level (after free list). */
export const PERK_UNLOCKS = {
  nightEyes: { marks: 90, level: 2 },
  deepLungs: { marks: 110, level: 3 },
  strongArm: { marks: 125, level: 4 },
  quickHands: { marks: 135, level: 5 },
  packRat: { marks: 150, level: 6 },
  featherweight: { marks: 150, level: 7 },
  fieldMedic: { marks: 175, level: 8 },
  scentless: { marks: 165, level: 9 },
  secondWind: { marks: 200, level: 10 },
  steadyHands: { marks: 180, level: 11 },
  sureSwing: { marks: 190, level: 12 },
  coldBlooded: { marks: 210, level: 14 },
  faintSoul: { marks: 230, level: 16 },
  lucky: { marks: 250, level: 18 },
  ironGut: { marks: 280, level: 22 },
};

/** Stash shop prices. New item ids are referenced even if the match item is not merged yet. */
export const SHOP_ITEMS = {
  bottle: { marks: 40, level: 1 },
  battery: { marks: 35, level: 1 },
  ducttape: { marks: 45, level: 2 },
  salts: { marks: 60, level: 2 },
  bandage: { marks: 40, level: 3 },
  flare: { marks: 55, level: 3 },
  adrenaline: { marks: 50, level: 3 },
  airfreshener: { marks: 40, level: 4 },
  soundgrenade: { marks: 70, level: 4 },
  worklamp: { marks: 50, level: 4 },
  handwarmer: { marks: 45, level: 5 },
  snare: { marks: 60, level: 5 },
  salt: { marks: 50, level: 6 },
  mirror: { marks: 65, level: 6 },
  sheet: { marks: 55, level: 7 },
  musicbox: { marks: 75, level: 7 },
  crowbar: { marks: 70, level: 8 },
  smokebomb: { marks: 75, level: 11 },
  soulcandle: { marks: 85, level: 12 },
  walkietalkie: { marks: 50, level: 8 },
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
  perSurvivalMinute: { xp: 8, marks: 3 },
  strayRemoved: { xp: 24, marks: 14 },
  strayPleased: { xp: 24, marks: 14 },
  firstEscapeThreat: { xp: 36, marks: 22 },
  firstClearChapter: { xp: 120, marks: 60 },
  identifyUnknown: { xp: 40, marks: 22 },
};

/** Harder mains pay more. Upcoming ids listed so later PRs inherit the table. */
export const MONSTER_DIFFICULTY = {
  watcher: 1,
  patientzero: 1.02,
  moth: 1.05,
  still: 1.08,
  lullaby: 1.1,
  anesthetist: 1.12,
  crawler: 1.12,
  taxidermist: 1.14,
  hollow: 1.16,
  lantern: 1.16,
  mimic: 1.2,
  tally: 1.22,
  grinner: 1.24,
  twins: 1.24,
  wraith: 1.18,
  mourner: 1.15,
  cold: 1.2,
  inquisitor: 1.22,
  sleeper: 1.16,
  rot: 1.14,
  echo: 1.13,
  wendigo: 1.26,
  shuck: 1.22,
  understudy: 1.22,
  gashadokuro: 1.18,
};

/** Multipliers applied to XP and Marks together. */
export const MULTIPLIERS = {
  perActiveWildcard: 0.12,
  wildcardMaxBonus: 0.08,
  wildcardChanceBaseline: 20,
  wildcardChanceBonusPerPoint: 0.002,
  /** Extra Marks on escapes from level 15. */
  escapeMarksLevel: 15,
  escapeMarksBonus: 0.1,
  /** Extra objective XP from level 20. */
  objectiveXpLevel: 20,
  objectiveXpBonus: 0.1,
};

export const LEVEL_UNLOCKS = {
  2: ['Night Eyes perk · Duct Tape in the shop'],
  3: ['Deep Lungs perk · Flare, Adrenaline, Bandage in the shop'],
  4: ['Strong Arm perk · Sound Grenade, Work Lamp, Air Freshener · Tan complexion'],
  5: ['Quick Hands perk · Snare, Hand Warmer'],
  6: ['Pack Rat perk · Circle Salt, Hand Mirror · Rust jacket'],
  7: ['Featherweight perk · Music Box, Sheet'],
  8: ['Field Medic perk · Crowbar · Walkie-Talkie'],
  9: ['Scentless perk'],
  10: ['Second Wind perk · second starting-loadout slot'],
  11: ['Smoke Bomb in the shop'],
  12: ['Steady Hands perk · Soul Candle'],
  14: ['Cold Blooded perk'],
  15: ['Second charm slot · 10% bonus Marks on escapes'],
  16: ['Faint Soul perk'],
  18: ['Lucky perk'],
  20: ['10% bonus XP from objectives'],
  22: ['Iron Gut perk'],
  25: ['Second perk slot'],
  30: ['Level 30 milestone'],
  50: ['Third perk slot · Maximum level'],
};

for (let level = 31; level <= 49; level += 1) {
  LEVEL_UNLOCKS[level] = [`+${levelUpMarks(level)} Marks`];
}
LEVEL_UNLOCKS[50] = ['Third perk slot · Maximum level', `+${levelUpMarks(50)} Marks`];
