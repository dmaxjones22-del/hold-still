// Stray second threats (internal id: wildcards). Never offered in the picker — only rolled at round start.
// Player-facing group label: see labels.js (WILDCARD_GROUP_LABEL).
//
// Settings: wildcardMax (0–3, default 1) and wildcardChance (0–100%, default 35).
// Order: home affinity rolls first (each counts toward max), then fill remaining slots
// with the general chance against a weighted pool. No duplicates; INCOMPATIBLE still applies.
//
// Testing: ?wildcard=<id>|off  and  ?wildcards=<n>&wildcardChance=<0-100>
import { lookupInherited, parentOf } from './families.js';

export const WILDCARD_POOL = [
  'hunger', 'faceless', 'warden', 'collector', 'hostess',
  'hush', 'shadow', 'puppeteer', 'swarm',
  'caller', 'reflection', 'illusioner',
  'llorona', 'kuchisake', 'domovoi', 'hungryghost', 'banshee', 'krasue', 'jorogumo', 'kappa',
];

/** Future Stray variants join the live pool permanently. */
export function registerStrayVariant(id) {
  if (id && !WILDCARD_POOL.includes(id)) WILDCARD_POOL.push(id);
}

export function unregisterStrayVariant(id) {
  const i = WILDCARD_POOL.indexOf(id);
  if (i >= 0 && parentOf(id)) WILDCARD_POOL.splice(i, 1);
}

/** Pairs that are confusing or unfair together. Main id → wildcards to skip. */
export const INCOMPATIBLE = {
  echo: new Set(['mimic', 'faceless', 'twins']),
  faceless: new Set(['mimic', 'echo']),
  hostess: new Set(['hostess']),
  collector: new Set(['collector']),
  tenant: new Set(['tenant']),
  hunger: new Set(['hunger']),
  hush: new Set(['hush']),
  shadow: new Set(['shadow']),
  puppeteer: new Set(['puppeteer', 'faceless']),
  swarm: new Set(['swarm']),
  moth: new Set(['swarm', 'lantern']),
  lantern: new Set(['moth', 'shadow', 'hush']),
  twins: new Set(['still', 'mimic', 'echo']),
  understudy: new Set(['mimic']),
  mimic: new Set(['faceless', 'echo', 'caller', 'illusioner', 'understudy', 'twins']),
  warden: new Set(['rot', 'hostess', 'tenant']),
  rot: new Set(['hunger', 'warden']),
  sleeper: new Set(['swarm']),
  grinner: new Set(['shuck']),
  shuck: new Set(['grinner']),
  lullaby: new Set(['llorona']),
  llorona: new Set(['lullaby']),
};

/**
 * Easy-to-edit affinity table.
 * `homes`: independent spawn chances when the current map/mission matches (rolled before the general pool).
 * `weight`: relative pick weight in the general fill pool.
 * Upcoming maps/modes (forest, warehouse, hospital, farm, subway, lodge, dawn, …) are listed
 * as string ids so they work once those branches merge; unknown ids are simply ignored.
 */
export const AFFINITY = {
  tenant: {
    weight: 0,
    homes: [],
  },
  warden: {
    weight: 1,
    homes: [
      { maps: ['school', 'hospital', 'original', 'lodge'], chance: 0.34 },
    ],
  },
  hunger: {
    weight: 1,
    homes: [
      { maps: ['flooded', 'mine', 'farm'], chance: 0.38 },
    ],
  },
  collector: {
    weight: 1,
    homes: [
      { missions: ['keycard', 'fuses'], chance: 0.32 },
      { maps: ['warehouse'], chance: 0.36 },
    ],
  },
  faceless: {
    weight: 1,
    homes: [
      { missions: ['rescue'], chance: 0.5 },
      { maps: ['forest'], chance: 0.35 },
    ],
  },
  hostess: {
    weight: 1,
    homes: [
      { missions: ['fuses', 'radio'], chance: 0.3 },
    ],
  },
  hush: {
    weight: 1,
    homes: [
      { maps: ['lodge', 'warehouse'], chance: 0.4 },
    ],
  },
  shadow: {
    weight: 1,
    homes: [
      { maps: ['mine', 'forest'], chance: 0.4 },
    ],
  },
  puppeteer: {
    weight: 1,
    homes: [
      { missions: ['rescue'], chance: 0.45 },
    ],
  },
  swarm: {
    weight: 1,
    homes: [
      { maps: ['farm', 'forest'], chance: 0.38 },
    ],
  },
  caller: {
    weight: 1,
    homes: [
      { missions: ['radio'], chance: 0.4 },
    ],
  },
  reflection: {
    weight: 1,
    homes: [
      { maps: ['lodge', 'hospital'], chance: 0.35 },
    ],
  },
  illusioner: {
    weight: 1,
    homes: [
      { maps: ['subway', 'school'], chance: 0.35 },
    ],
  },
  llorona: {
    weight: 1,
    homes: [
      { maps: ['flooded'], chance: 0.4 },
    ],
  },
  kuchisake: {
    weight: 1,
    homes: [
      { maps: ['school', 'hospital'], chance: 0.36 },
    ],
  },
  domovoi: {
    weight: 1,
    homes: [
      { maps: ['lodge', 'original'], chance: 0.38 },
    ],
  },
  hungryghost: {
    weight: 1,
    homes: [
      { maps: ['hospital', 'mine'], chance: 0.35 },
    ],
  },
  banshee: {
    weight: 1,
    homes: [
      { maps: ['forest', 'lodge'], chance: 0.38 },
    ],
  },
  krasue: {
    weight: 1,
    homes: [
      { maps: ['hospital', 'farm'], chance: 0.35 },
    ],
  },
  jorogumo: {
    weight: 1,
    homes: [
      { maps: ['school', 'mine'], chance: 0.36 },
    ],
  },
  kappa: {
    weight: 1,
    homes: [
      { maps: ['flooded', 'forest'], chance: 0.4 },
    ],
  },
};

/** Reduced strength when spawned as a wildcard. */
export function wildcardScale(id) {
  const base = { speed: 0.62, anger: 0, noticeDelay: 12 };
  if (id === 'hunger') return { ...base, seeds: 2, tickChance: 0.35, reach: 0.5 };
  if (id === 'echo') return { ...base, delayBonus: 2.5, speed: 0.7 };
  if (id === 'faceless') return { ...base, speed: 0.7, charge: 0.75 };
  if (id === 'tenant') return { ...base, lockRate: 0.55 };
  if (id === 'warden') return { ...base, lockRate: 0.55, speed: 0.68 };
  if (id === 'collector') return { ...base, linger: 1.35, speed: 0.7 };
  if (id === 'hostess') return { ...base, undoRate: 0.6 };
  if (id === 'hush') return { ...base, speed: 0.7 };
  if (id === 'shadow') return { ...base, speed: 0.72 };
  if (id === 'puppeteer') return { ...base, speed: 0.72 };
  if (id === 'swarm') return { ...base, speed: 0.75 };
  return base;
}

export function compatibleWildcards(mainId, taken = [], allowedPool = null) {
  const blocked = new Set(lookupInherited(INCOMPATIBLE, mainId, []) ?? []);
  for (const id of taken) {
    blocked.add(id);
    for (const other of lookupInherited(INCOMPATIBLE, id, []) ?? []) blocked.add(other);
  }
  const source = Array.isArray(allowedPool) && allowedPool.length ? allowedPool : WILDCARD_POOL.filter((id) => !parentOf(id));
  return source.filter((id) => WILDCARD_POOL.includes(id) && id !== mainId && !blocked.has(id));
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function homeMatches(home, mapId, missionId) {
  if (home.maps?.includes(mapId)) return true;
  if (home.missions?.includes(missionId)) return true;
  return false;
}

/** Best matching home chance for this wildcard on the current map/mission, or null. */
export function homeChance(id, mapId, missionId) {
  const entry = lookupInherited(AFFINITY, id, null);
  if (!entry?.homes?.length) return null;
  let best = null;
  for (const home of entry.homes) {
    if (!homeMatches(home, mapId, missionId)) continue;
    if (best == null || home.chance > best) best = home.chance;
  }
  return best;
}

function pickWeighted(pool, rand) {
  let total = 0;
  const weights = pool.map((id) => {
    const w = Math.max(0, lookupInherited(AFFINITY, id, null)?.weight ?? 1);
    total += w;
    return w;
  });
  if (total <= 0) return pool[Math.floor(rand() * pool.length)] ?? null;
  let roll = rand() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1] ?? null;
}

/**
 * @param {{
 *   mainId: string,
 *   mapId?: string,
 *   missionId?: string,
 *   max?: number,
 *   chance?: number,
 *   urlOverride?: string|null,
 *   urlMax?: number|null,
 *   urlChance?: number|null,
 *   seed: number,
 * }} opts
 * @returns {{ ids: string[], seed: number }}
 */
export function rollWildcards({
  mainId,
  mapId = 'original',
  missionId = 'fuses',
  max = 1,
  chance = 0.35,
  urlOverride = null,
  urlMax = null,
  urlChance = null,
  seed,
  allowedPool = null,
  chanceMul = 1,
  maxCap = 3,
}) {
  const cap = clampInt(maxCap, 1, 24, 3);
  const maxSlots = clampInt(urlMax ?? max, 0, cap, 1);
  // `chance` is a 0–1 probability. URL `wildcardChance` is 0–100.
  const generalChance = (() => {
    if (urlChance != null && Number.isFinite(Number(urlChance))) {
      return Math.min(1, Math.max(0, Number(urlChance) / 100));
    }
    const c = Number(chance);
    if (!Number.isFinite(c)) return 0.35;
    const mul = Number(chanceMul);
    const scaled = c * (Number.isFinite(mul) && mul > 0 ? mul : 1);
    return Math.min(1, Math.max(0, scaled));
  })();

  if (urlOverride === 'off' || urlOverride === '0' || urlOverride === 'false') return { ids: [], seed };
  // Forced id for tests — ignores max (including 0). Cut strays still resolve via ?wildcard=.
  if (urlOverride && (WILDCARD_POOL.includes(urlOverride) || Object.hasOwn(AFFINITY, urlOverride))) {
    const ok = compatibleWildcards(mainId).includes(urlOverride) || Object.hasOwn(AFFINITY, urlOverride);
    return { ids: ok ? [urlOverride] : [], seed };
  }
  if (maxSlots <= 0) return { ids: [], seed };

  const rand = mulberry32(seed >>> 0);
  const ids = [];

  // 1. Home affinity rolls (independent; each counts toward max).
  const homeOrder = [...WILDCARD_POOL];
  for (let i = homeOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [homeOrder[i], homeOrder[j]] = [homeOrder[j], homeOrder[i]];
  }
  for (const id of homeOrder) {
    if (ids.length >= maxSlots) break;
    if (!compatibleWildcards(mainId, ids, allowedPool).includes(id)) continue;
    const chanceHome = homeChance(id, mapId, missionId);
    if (chanceHome == null) continue;
    const mul = Number(chanceMul);
    const scaledHome = chanceHome * (Number.isFinite(mul) && mul > 0 ? mul : 1);
    if (rand() < Math.min(1, scaledHome)) ids.push(id);
  }

  // 2. Fill remaining slots with the general spawn-chance roll.
  while (ids.length < maxSlots) {
    if (rand() >= generalChance) break;
    const pool = compatibleWildcards(mainId, ids, allowedPool);
    if (!pool.length) break;
    const pick = pickWeighted(pool, rand);
    if (!pick) break;
    ids.push(pick);
  }

  return { ids, seed };
}

/** @deprecated Prefer rollWildcards. Returns the first id for older call sites. */
export function rollWildcard(opts) {
  const { ids, seed } = rollWildcards(opts);
  return { id: ids[0] ?? null, seed, ids };
}
