import {
  EARLY_MAIN_COUNT, GAUNTLET_LEVELS, MAIN_IDS, MAP_IDS, MISSION_IDS,
  extraMainSlotsForLevel, gauntletDifficulty, rollExtraMainCount,
  strayCapForLevel, strayChanceForLevel,
} from './config.js';
import { isFairCombo } from './fairness.js';
import { hashSeed, mulberry32, pickAvoiding, shuffleInPlace } from './rng.js';
import { WILDCARD_POOL, compatibleWildcards } from '../monsters/wildcard.js';

function modesForFirstTwenty(rand) {
  const a = shuffleInPlace([...MISSION_IDS], rand);
  const b = shuffleInPlace([...MISSION_IDS], rand);
  if (a[a.length - 1] === b[0]) {
    const swap = b.findIndex((id) => id !== a[a.length - 1]);
    if (swap > 0) [b[0], b[swap]] = [b[swap], b[0]];
  }
  return [...a, ...b];
}

function mainsForFirstTwenty(rand) {
  const early = shuffleInPlace(MAIN_IDS.slice(0, EARLY_MAIN_COUNT), rand);
  const rest = shuffleInPlace(MAIN_IDS.slice(EARLY_MAIN_COUNT), rand);
  const firstThree = early.slice(0, 3);
  const leftoverEarly = early.slice(3);
  const restOfRun = shuffleInPlace([...leftoverEarly, ...rest], rand);
  return [...firstThree, ...restOfRun];
}

function pickStrays(mainId, extras, { max, chance, rand, after80, mission }) {
  const ids = [];
  const mains = [mainId, ...extras];
  while (ids.length < max) {
    if (rand() >= chance) break;
    const pool = compatibleWildcards(mainId, [...extras, ...ids]);
    shuffleInPlace(pool, rand);
    let picked = null;
    for (const id of pool) {
      if (isFairCombo(mains, [...ids, id], mission, { after80 })) {
        picked = id;
        break;
      }
    }
    if (!picked && after80 && pool[0]) picked = pool[0];
    if (!picked) break;
    ids.push(picked);
  }
  return ids;
}

function pickExtraMains(primary, level, rand, previousMains, after80, mission, rollExtra = rollExtraMainCount) {
  const extraCount = rollExtra(level, [rand(), rand(), rand(), rand()]);
  const extras = [];
  const avoid = new Set([primary, ...(previousMains ?? [])]);
  for (let i = 0; i < extraCount; i++) {
    const pool = MAIN_IDS.filter((id) => !avoid.has(id));
    shuffleInPlace(pool, rand);
    let picked = null;
    for (const id of pool) {
      if (isFairCombo([primary, ...extras, id], [], mission, { after80 })) {
        picked = id;
        break;
      }
    }
    if (!picked && after80) picked = pool[0] ?? pickAvoiding(MAIN_IDS, rand, [...avoid]);
    if (!picked) break;
    extras.push(picked);
    avoid.add(picked);
  }
  return extras;
}

function pickMission(rand, previous) {
  return pickAvoiding(MISSION_IDS, rand, previous);
}

function pickMap(rand, previous) {
  return pickAvoiding(MAP_IDS, rand, previous);
}

function rollExtraMainCountFromSlots(level, rolls, slotsFn) {
  const { slots, chance } = slotsFn(level);
  let count = 0;
  for (let i = 0; i < slots; i++) {
    const need = i < slots - 1 ? Math.min(1, chance + 0.25) : chance;
    if ((rolls[i] ?? 1) < need) count += 1;
    else break;
  }
  return count;
}

/**
 * Deterministic 50-level Gauntlet (or weekly) plan from a seed.
 */
export function generateGauntletRun(seed, { weekly = false, modifiers = [], tables = null, levelCount = GAUNTLET_LEVELS } = {}) {
  const strayCap = tables?.strayCapForLevel ?? strayCapForLevel;
  const strayChance = tables?.strayChanceForLevel ?? strayChanceForLevel;
  const extraSlots = tables?.extraMainSlotsForLevel ?? extraMainSlotsForLevel;
  const rollExtra = tables?.rollExtraMainCount
    ?? (tables?.extraMainSlotsForLevel
      ? (level, rolls) => rollExtraMainCountFromSlots(level, rolls, extraSlots)
      : rollExtraMainCount);
  const difficultyOf = tables?.gauntletDifficulty ?? gauntletDifficulty;
  const total = Math.max(1, Math.floor(Number(levelCount) || GAUNTLET_LEVELS));
  const numeric = typeof seed === 'number' ? seed >>> 0 : hashSeed(String(seed));
  const rand = mulberry32(numeric);
  const firstMains = mainsForFirstTwenty(rand);
  const firstModes = modesForFirstTwenty(rand);
  const levels = [];
  for (let n = 1; n <= total; n++) {
    const prev = levels[n - 2];
    const after80 = n > (tables?.fairAfterLevel ?? GAUNTLET_LEVELS);
    let mission = n <= 20 ? firstModes[n - 1] : pickMission(rand, prev?.mission);
    const mapId = pickMap(rand, prev?.mapId);
    const primary = n <= 20 ? firstMains[n - 1] : pickAvoiding(MAIN_IDS, rand, prev?.mains?.[0]);
    if (!after80 && !isFairCombo([primary], [], mission, { after80 })) {
      const avoid = new Set([mission, prev?.mission].filter(Boolean));
      const fair = MISSION_IDS.filter((id) => !avoid.has(id) && isFairCombo([primary], [], id, { after80 }));
      if (fair.length) mission = fair[Math.floor(rand() * fair.length)];
    }
    const extras = pickExtraMains(primary, n, rand, prev?.mains, after80, mission, rollExtra);
    const chance = strayChance(n);
    const max = strayCap(n);
    let strays = pickStrays(primary, extras, { max, chance, rand, after80, mission });
    if (!after80 && !isFairCombo([primary, ...extras], strays, mission, { after80 })) {
      strays = [];
    }
    levels.push({
      level: n,
      mains: [primary, ...extras],
      monster: primary,
      extraMains: extras,
      strays,
      mapId,
      mission,
      strayChance: chance,
      strayCap: max,
      difficulty: difficultyOf(n),
    });
  }
  return {
    seed: numeric,
    weekly: !!weekly,
    modifiers: [...modifiers],
    levels,
  };
}

export function extraMainChanceByLevel(level) {
  return extraMainSlotsForLevel(level);
}

export { WILDCARD_POOL };
