// Tunable container loot: type → weighted item ids (strings). Unknown ids are skipped at roll time.
// Lucky perk / Rabbit's Foot charm feed qualityMul and countMul (see lootModifiers).

import { ITEMS, isMissionItem, itemInPlay } from '../inventory.js';

/** Keep in sync with COUNTER_WEIGHT in items.js. table.js cannot import items.js (cycle). */
const COUNTER_WEIGHT = 1.5;

/** Every carryable id the design names, including ones PR #29 may register later. */
export const LOOT_ITEM_IDS = [
  'bottle', 'battery', 'adrenaline', 'soundgrenade', 'musicbox', 'flare', 'snare', 'salts',
  'mirror', 'worklamp', 'salt', 'crowbar', 'soulcandle', 'handwarmer', 'airfreshener',
  'walkietalkie', 'sheet', 'ducttape', 'smokebomb', 'bandage',
];

const COMMON = new Set(['bottle', 'battery', 'bandage', 'salt', 'airfreshener', 'handwarmer', 'flare']);
const RARE = new Set([
  'adrenaline', 'soundgrenade', 'crowbar', 'soulcandle', 'walkietalkie', 'mirror', 'musicbox', 'smokebomb',
]);

function rarity(kind) {
  if (RARE.has(kind)) return 3;
  if (COMMON.has(kind)) return 1;
  return 2;
}

/** Is this id a registered carryable (not a mission pickup). */
export function isLootKind(kind) {
  return typeof kind === 'string' && Object.hasOwn(ITEMS, kind) && !isMissionItem(kind) && itemInPlay(kind);
}

export const CONTAINER_TYPES = {
  drawer: {
    label: 'Drawer',
    empty: 0.28,
    slots: 1,
    charmEligible: false,
    weights: { bandage: 2, battery: 3, bottle: 2, salts: 1, handwarmer: 2, sheet: 1, ducttape: 1, flare: 1, walkietalkie: 1 },
  },
  locker: {
    label: 'Storage locker',
    empty: 0.22,
    slots: 2,
    charmEligible: true,
    weights: {
      battery: 3, bottle: 2, flare: 2, snare: 1, walkietalkie: 1, smokebomb: 1, bandage: 1, worklamp: 1,
    },
  },
  cabinet: {
    label: 'Cabinet',
    empty: 0.24,
    slots: 2,
    charmEligible: false,
    weights: { bottle: 2, battery: 2, bandage: 2, flare: 1, salts: 1, airfreshener: 1, sheet: 1, musicbox: 1, walkietalkie: 1 },
  },
  medicineCabinet: {
    label: 'Medicine cabinet',
    empty: 0.18,
    slots: 2,
    charmEligible: false,
    weights: { bandage: 5, salts: 4, adrenaline: 2, bottle: 1, airfreshener: 1 },
  },
  firstAid: {
    label: 'First aid kit',
    empty: 0.15,
    slots: 2,
    charmEligible: false,
    weights: { bandage: 6, salts: 3, adrenaline: 3, flare: 1 },
  },
  toolbox: {
    label: 'Toolbox',
    empty: 0.2,
    slots: 2,
    charmEligible: false,
    weights: { crowbar: 3, ducttape: 4, battery: 4, worklamp: 2, snare: 2, flare: 2, smokebomb: 1 },
  },
  crate: {
    label: 'Crate',
    empty: 0.3,
    slots: 2,
    charmEligible: true,
    weights: {
      bottle: 3, flare: 2, snare: 2, battery: 2, smokebomb: 1, soundgrenade: 1, ducttape: 1, worklamp: 1,
    },
  },
  fridge: {
    label: 'Fridge',
    empty: 0.35,
    slots: 2,
    charmEligible: false,
    weights: { bottle: 4, salts: 2, adrenaline: 1, salt: 2 },
  },
  pantry: {
    label: 'Pantry',
    empty: 0.22,
    slots: 2,
    charmEligible: false,
    weights: { salt: 5, bottle: 3, bandage: 1, airfreshener: 2, handwarmer: 1 },
  },
  linenCloset: {
    label: 'Linen closet',
    empty: 0.25,
    slots: 2,
    charmEligible: false,
    weights: { sheet: 6, bandage: 2, airfreshener: 2, handwarmer: 1, salts: 1 },
  },
  shrine: {
    label: 'Shrine',
    empty: 0.32,
    slots: 1,
    charmEligible: true,
    weights: { soulcandle: 6, musicbox: 2, salts: 2, mirror: 2, sheet: 1 },
  },
  chapel: {
    label: 'Chapel cabinet',
    empty: 0.28,
    slots: 1,
    charmEligible: true,
    weights: { soulcandle: 5, musicbox: 3, salts: 2, mirror: 2 },
  },
  kitchen: {
    label: 'Kitchen cupboard',
    empty: 0.22,
    slots: 2,
    charmEligible: false,
    weights: { salt: 5, bottle: 3, airfreshener: 2, handwarmer: 1, bandage: 1 },
  },
  garage: {
    label: 'Garage cabinet',
    empty: 0.2,
    slots: 2,
    charmEligible: false,
    weights: { crowbar: 3, battery: 3, worklamp: 2, ducttape: 3, flare: 2, snare: 1 },
  },
  workshop: {
    label: 'Workbench chest',
    empty: 0.18,
    slots: 2,
    charmEligible: false,
    weights: { worklamp: 4, battery: 3, ducttape: 3, crowbar: 2, snare: 1, flare: 1 },
  },
  bedroom: {
    label: 'Nightstand',
    empty: 0.26,
    slots: 1,
    charmEligible: false,
    weights: { sheet: 3, battery: 2, bottle: 2, handwarmer: 2, musicbox: 1, salts: 1 },
  },
};

/** Contextual types that must be able to roll these kinds (when the kind is registered). */
export const CONTEXT_RULES = [
  { kinds: ['bandage', 'salts'], types: ['medicineCabinet', 'firstAid'] },
  { kinds: ['salt'], types: ['kitchen', 'pantry'] },
  { kinds: ['crowbar', 'ducttape', 'battery'], types: ['toolbox', 'garage', 'workshop'] },
  { kinds: ['soulcandle'], types: ['shrine', 'chapel'] },
  { kinds: ['sheet'], types: ['bedroom', 'linenCloset'] },
];

/** Items allowed sitting out on furniture (never on bare floor). */
export const DISPLAY_SURFACES = {
  bottle: 'table',
  battery: 'workbench',
  worklamp: 'workbench',
  salt: 'table',
  musicbox: 'table',
  adrenaline: 'table',
};

export const SEARCH_SECONDS = 1.05;
export const SEARCH_NOISE = 11;

export function containerSpec(type) {
  return CONTAINER_TYPES[type] ?? CONTAINER_TYPES.cabinet;
}

/**
 * qualityMul > 1 favours rarer ids; countMul > 1 can fill an extra slot.
 * `registered` defaults to ITEMS keys.
 */
export function rollContainerLoot(type, rand = Math.random, { qualityMul = 1, countMul = 1, registered, weightBoosts, weightMul = null } = {}) {
  const spec = containerSpec(type);
  const known = (kind) => itemInPlay(kind) && (registered ? registered.has(kind) : isLootKind(kind));
  const boosts = weightBoosts instanceof Set ? weightBoosts : new Set(weightBoosts ?? []);
  const entries = Object.entries(spec.weights)
    .filter(([kind]) => known(kind))
    .map(([kind, weight]) => {
      const boost = Number(weightMul?.[kind]);
      const mul = Number.isFinite(boost) && boost > 0 ? boost : 1;
      return [kind, weight * (qualityMul ** (rarity(kind) - 1)) * (boosts.has(kind) ? COUNTER_WEIGHT : 1) * mul];
    });
  const slots = Math.min(3, Math.max(1, Math.round(spec.slots * countMul)));
  if (!entries.length) return [];
  if (rand() < spec.empty) return [];
  const pick = () => {
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let n = rand() * total;
    for (const [kind, weight] of entries) {
      n -= weight;
      if (n <= 0) return kind;
    }
    return entries.at(-1)[0];
  };
  const loot = [pick()];
  if (slots > 1 && rand() < 0.55 * countMul) loot.push(pick());
  if (slots > 2 && rand() < 0.25 * (countMul - 1)) loot.push(pick());
  return loot;
}

/** Lucky perk + Rabbit's Foot charm. perkMods already includes Lucky; charmMods or charm id lists add the Foot. */
export function lootModifiers(perkMods = {}, charms = []) {
  let qualityMul = Number(perkMods.lootQualityMul) > 0 ? perkMods.lootQualityMul : 1;
  let countMul = Number(perkMods.lootCountMul) > 0 ? perkMods.lootCountMul : 1;
  const spawnMul = Number(perkMods.containerSpawnMul) > 0 ? perkMods.containerSpawnMul : 1;
  const salvageMul = Number(perkMods.salvageMul) > 0 ? perkMods.salvageMul : 1;
  const charmMods = charms && typeof charms === 'object' && !Array.isArray(charms) ? charms : null;
  const ids = new Set([
    ...(Array.isArray(charms) ? charms : []),
    ...(perkMods.charmIds ?? []),
  ]);
  if (charmMods?.lootQualityMul > 0) qualityMul *= charmMods.lootQualityMul;
  else if (ids.has('rabbitsFoot') || ids.has('rabbitFoot') || perkMods.rabbitsFoot) qualityMul *= 1.25;
  return { qualityMul, countMul, containerSpawnMul: spawnMul, salvageMul };
}

export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
