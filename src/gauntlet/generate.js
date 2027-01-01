import {
  GAUNTLET_LEVELS, MAIN_IDS, MAP_IDS, MISSION_IDS,
  extraMainSlotsForLevel, gauntletDifficulty, rollExtraMainCount,
  strayCapForLevel, strayChanceForLevel,
} from './config.js';
import { isFairCombo } from './fairness.js';
import { hashSeed, mulberry32, pickAvoiding, shuffleInPlace } from './rng.js';
import { WILDCARD_POOL, compatibleWildcards } from '../monsters/wildcard.js';
import { VARIANT_UNLOCKS, parentOf } from '../monsters/families.js';

function shippedVariantIds(role) {
  return VARIANT_UNLOCKS.filter((spec) => spec.role === role).map((spec) => spec.id);
}

function gauntletMainIds(extraMains = []) {
  const extras = extraMains.filter((id) => id && !MAIN_IDS.includes(id));
  return extras.length ? [...MAIN_IDS, ...extras] : MAIN_IDS;
}

function shuffleNoAdjacent(ids, rand, count) {
  if (!ids.length) return [];
  const out = [];
  const bag = shuffleInPlace([...ids], rand);
  while (out.length < count) {
    const avoid = out[out.length - 1];
    let next = bag.find((id) => id !== avoid);
    if (!next) {
      shuffleInPlace(bag, rand);
      next = bag.find((id) => id !== avoid) ?? bag[0];
    }
    const i = bag.indexOf(next);
    if (i >= 0) bag.splice(i, 1);
    out.push(next);
    if (!bag.length) bag.push(...shuffleInPlace([...ids], rand));
  }
  return out;
}

function uniqueThenCycle(ids, rand, count) {
  const shuffled = shuffleInPlace([...ids], rand);
  if (shuffled.length >= count) return shuffled.slice(0, count);
  return [...shuffled, ...shuffleNoAdjacent(ids, rand, count - shuffled.length)];
}

function pickStrays(mainId, extras, { max, chance, rand, after80, mission, allowedPool = null }) {
  const ids = [];
  const mains = [mainId, ...extras];
  while (ids.length < max) {
    if (rand() >= chance) break;
    const pool = compatibleWildcards(mainId, [...extras, ...ids], allowedPool);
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

function pickExtraMains(primary, level, rand, previousMains, after80, mission, rollExtra = rollExtraMainCount, mainIds = MAIN_IDS) {
  const extraCount = rollExtra(level, [rand(), rand(), rand(), rand()]);
  const extras = [];
  const avoid = new Set([primary, ...(previousMains ?? [])]);
  for (let i = 0; i < extraCount; i++) {
    const pool = mainIds.filter((id) => !avoid.has(id));
    shuffleInPlace(pool, rand);
    let picked = null;
    for (const id of pool) {
      if (isFairCombo([primary, ...extras, id], [], mission, { after80 })) {
        picked = id;
        break;
      }
    }
    if (!picked && after80) picked = pool[0] ?? pickAvoiding(mainIds, rand, [...avoid]);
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
 * Deterministic 20-level Gauntlet (or weekly) plan from a seed.
 * Unique mains; unique maps while the pool lasts; modes never back-to-back.
 * Pairings stay fair for the whole run.
 */
export function generateGauntletRun(seed, { weekly = false, modifiers = [], tables = null, levelCount = GAUNTLET_LEVELS, unlockedStrays = [], unlockedMains = [] } = {}) {
  const strayExtras = weekly ? shippedVariantIds('stray') : unlockedStrays;
  const mainExtras = weekly ? shippedVariantIds('main') : unlockedMains;
  const strayPool = [...WILDCARD_POOL.filter((id) => !parentOf(id)), ...strayExtras.filter((id) => parentOf(id))];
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
  const mainIds = gauntletMainIds(mainExtras);
  const firstMains = uniqueThenCycle(mainIds, rand, total);
  const firstMaps = uniqueThenCycle(MAP_IDS, rand, total);
  const firstModes = shuffleNoAdjacent(MISSION_IDS, rand, total);
  const levels = [];
  for (let n = 1; n <= total; n++) {
    const prev = levels[n - 2];
    const after80 = n > (tables?.fairAfterLevel ?? GAUNTLET_LEVELS);
    let mission = firstModes[n - 1] ?? pickMission(rand, prev?.mission);
    const mapId = firstMaps[n - 1] ?? pickMap(rand, prev?.mapId);
    const primary = firstMains[n - 1] ?? pickAvoiding(mainIds, rand, prev?.mains?.[0]);
    if (!after80 && !isFairCombo([primary], [], mission, { after80 })) {
      const avoid = new Set([mission, prev?.mission].filter(Boolean));
      const fair = MISSION_IDS.filter((id) => !avoid.has(id) && isFairCombo([primary], [], id, { after80 }));
      if (fair.length) mission = fair[Math.floor(rand() * fair.length)];
    }
    const extras = pickExtraMains(primary, n, rand, prev?.mains, after80, mission, rollExtra, mainIds);
    const chance = strayChance(n);
    const max = strayCap(n);
    let strays = pickStrays(primary, extras, { max, chance, rand, after80, mission, allowedPool: strayPool });
    if ((modifiers ?? []).includes('crowded') && max >= 2) {
      const need = Math.min(2, max);
      while (strays.length < need) {
        const pool = compatibleWildcards(primary, [...extras, ...strays], strayPool);
        shuffleInPlace(pool, rand);
        let picked = null;
        for (const id of pool) {
          if (after80 || isFairCombo([primary, ...extras], [...strays, id], mission, { after80 })) {
            picked = id;
            break;
          }
        }
        if (!picked) break;
        strays.push(picked);
      }
    }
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
