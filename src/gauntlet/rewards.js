// Gauntlet rewards: escalating night pay, milestone charms/cosmetics, Conqueror, badges.
import { GAUNTLET_LEVELS } from './config.js';
import { gauntletWinCount } from '../cosmetics.js';

export const GAUNTLET_CHARMS = Object.freeze({
  5: {
    id: 'emberKeeper',
    name: 'Ember Keeper',
    blurb: 'Flashlight drains 20% slower, and the low-battery flicker lasts twice as long. Same in every mode.',
  },
  10: {
    id: 'slipFree',
    name: 'Slip Free',
    blurb: 'Once per round, break a catch that nothing else stopped, then sprint for 3 seconds with no stamina drain. Same in every mode.',
  },
  15: {
    id: 'ghostTread',
    name: 'Ghost Tread',
    blurb: 'Sprinting is 40% quieter and crouching is nearly silent. Sound-hunters struggle to track you. Same in every mode.',
  },
});

export const GAUNTLET_COSMETICS = Object.freeze({
  5: { id: 'gauntlet_mask_ward', name: 'Ward Mask', slot: 'face', placeholder: true },
  10: { id: 'gauntlet_jacket_night', name: 'Nightwatch Jacket', slot: 'jacket', placeholder: true },
  15: { id: 'gauntlet_lens_ember', name: 'Ember Lens', slot: 'glasses', placeholder: true },
});

export const UNBROKEN_SET_ID = 'unbrokenSet';

export const CONQUEROR_COSMETICS = Object.freeze([
  { id: 'unbroken_half_mask_win1', name: 'Unbroken — Half Mask', slot: 'face', file: 'unbroken/unbroken_half_mask_win1.glb' },
  { id: 'unbroken_field_coat_win1', name: 'Unbroken — Field Coat', slot: 'jacket', file: 'unbroken/unbroken_field_coat_win1.glb' },
  { id: 'unbroken_gloves_win1', name: 'Unbroken — Gloves', slot: 'gloves', file: 'unbroken/unbroken_gloves_win1.glb' },
  { id: 'unbroken_cargo_trousers_win1', name: 'Unbroken — Trousers', slot: 'pants', file: 'unbroken/unbroken_cargo_trousers_win1.glb' },
  { id: 'unbroken_boots_win1', name: 'Unbroken — Boots', slot: 'shoes', file: 'unbroken/unbroken_boots_win1.glb' },
  { id: 'unbroken_bronze_lantern_win1', name: 'Unbroken — Bronze Lantern', slot: 'torch', file: 'unbroken/unbroken_bronze_lantern_win1.glb' },
]);

export const UNBROKEN_COSMETIC_IDS = Object.freeze([
  'unbroken_half_mask_win1', 'unbroken_half_mask_win2', 'unbroken_half_mask_win3', 'unbroken_half_mask_win4', 'unbroken_half_mask_win5',
  'unbroken_field_coat_win1', 'unbroken_field_coat_win2', 'unbroken_field_coat_win3', 'unbroken_field_coat_win4', 'unbroken_field_coat_win5',
  'unbroken_gloves_win1', 'unbroken_gloves_win3',
  'unbroken_cargo_trousers_win1',
  'unbroken_boots_win1', 'unbroken_boots_win4',
  'unbroken_bronze_lantern_win1', 'unbroken_bronze_lantern_win2', 'unbroken_bronze_lantern_win3', 'unbroken_bronze_lantern_win4', 'unbroken_bronze_lantern_win5',
]);

export const CONQUEROR_PERK = Object.freeze({
  id: 'unbroken',
  name: 'Unbroken',
  upside: '+20% max stamina, faster stamina regen, slower fear, and longer breath-holding',
  downside: 'Gauntlet night 20 only',
});

/** Old branch ids from the first reward pass. Migrated on profile load. */
export const LEGACY_GAUNTLET_IDS = Object.freeze({
  nightwatchBead: 'emberKeeper',
  saltKnot: 'slipFree',
  stillwaterToken: 'ghostTread',
  nightbound: 'unbroken',
  gauntlet_conqueror_mask: 'unbroken_half_mask_win1',
  gauntlet_conqueror_jacket: 'unbroken_field_coat_win1',
  gauntlet_conqueror_hat: 'unbroken_half_mask_win1',
  lastLightMask: 'unbroken_half_mask_win1',
  lastLightCoat: 'unbroken_field_coat_win1',
  lastLightGloves: 'unbroken_gloves_win1',
  lastLightTrousers: 'unbroken_cargo_trousers_win1',
  lastLightBoots: 'unbroken_boots_win1',
  lastLightTorch: 'unbroken_bronze_lantern_win1',
  unbrokenMask: 'unbroken_half_mask_win1',
  unbrokenCoat: 'unbroken_field_coat_win1',
  unbrokenGloves: 'unbroken_gloves_win1',
  unbrokenTrousers: 'unbroken_cargo_trousers_win1',
  unbrokenBoots: 'unbroken_boots_win1',
  unbrokenTorch: 'unbroken_bronze_lantern_win1',
  party_conqueror: 'unbrokenParty',
});

export const GAUNTLET_BADGES = Object.freeze({
  depth_5: { id: 'depth_5', name: 'Fifth Night' },
  depth_10: { id: 'depth_10', name: 'Tenth Night' },
  depth_15: { id: 'depth_15', name: 'Fifteenth Night' },
  depth_20: { id: 'depth_20', name: 'Twentieth Night' },
  deathless_clear: { id: 'deathless_clear', name: 'Deathless Clear' },
  solo_clear: { id: 'solo_clear', name: 'Solo Clear' },
  unbrokenParty: { id: 'unbrokenParty', name: 'Unbroken Party' },
});

export const WEEKLY_DEPTH_COSMETICS = Object.freeze([
  { id: 'weekly_depth_pin', name: 'Week Depth Pin', slot: 'neck', placeholder: true },
  { id: 'weekly_depth_wrap', name: 'Week Depth Wrap', slot: 'arm', placeholder: true },
  { id: 'weekly_depth_cap', name: 'Week Depth Cap', slot: 'hat', placeholder: true },
  { id: 'weekly_depth_scarf', name: 'Week Depth Scarf', slot: 'neck', placeholder: true },
]);

export const GAUNTLET_EXCLUSIVE_CHARM_IDS = Object.freeze(Object.values(GAUNTLET_CHARMS).map((c) => c.id));
export const GAUNTLET_EXCLUSIVE_COSMETIC_IDS = Object.freeze([
  ...Object.values(GAUNTLET_COSMETICS).map((c) => c.id),
  ...UNBROKEN_COSMETIC_IDS,
  ...WEEKLY_DEPTH_COSMETICS.map((c) => c.id),
]);

export function nightClearPayout(night) {
  const n = Math.max(1, Math.min(GAUNTLET_LEVELS, Math.floor(Number(night) || 1)));
  return {
    night: n,
    xp: 40 + n * 18 + n * n * 2,
    marks: 12 + n * 6 + Math.floor(n * n * 0.6),
  };
}

export function bestGauntletDepth(stats) {
  return Math.max(
    stats?.bestDepth?.solo || 0,
    stats?.bestDepth?.duo || 0,
    stats?.bestDepth?.squad || 0,
  );
}

export function weeklyDepthCosmetic(week) {
  const n = Math.max(1, Math.floor(Number(week) || 1));
  return WEEKLY_DEPTH_COSMETICS[(n - 1) % WEEKLY_DEPTH_COSMETICS.length];
}

export function emptyGauntletRewardState() {
  return {
    badges: [],
    title: '',
    rewardedDepth: 0,
    weeklyCosmetics: [],
  };
}

export function cleanGauntletRewardState(raw) {
  const base = emptyGauntletRewardState();
  const allowed = new Set(Object.keys(GAUNTLET_BADGES));
  const badges = [];
  for (const rawId of Array.isArray(raw?.badges) ? raw.badges : []) {
    const id = LEGACY_GAUNTLET_IDS[rawId] ?? rawId;
    if (allowed.has(id) && !badges.includes(id)) badges.push(id);
  }
  base.badges = badges;
  base.title = raw?.title === 'Unbroken' || raw?.title === 'Conqueror' || raw?.title === 'Gauntlet Conqueror' ? 'Unbroken' : '';
  base.rewardedDepth = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(raw?.rewardedDepth) || 0)));
  const weekly = [];
  const weeklyIds = new Set(WEEKLY_DEPTH_COSMETICS.map((c) => c.id));
  for (const id of Array.isArray(raw?.weeklyCosmetics) ? raw.weeklyCosmetics : []) {
    if (weeklyIds.has(id) && !weekly.includes(id)) weekly.push(id);
  }
  base.weeklyCosmetics = weekly;
  return base;
}

function addUnique(list, id) {
  if (!id || list.includes(id)) return false;
  list.push(id);
  return true;
}

/** Unlock milestone charms, cosmetics, perk, title and badges from best depth. Does not pay XP. */
export function reconcileGauntletUnlocks(profile) {
  const stats = profile.gauntlet ?? {};
  const rewards = cleanGauntletRewardState(stats);
  const depth = bestGauntletDepth(stats);
  const charms = [...(profile.unlockedCharms ?? [])];
  const cosmetics = [...(profile.unlockedCosmetics ?? [])];
  const perks = [...(profile.unlockedPerks ?? [])];
  for (const mark of [5, 10, 15]) {
    if (depth < mark) continue;
    addUnique(rewards.badges, `depth_${mark}`);
    addUnique(charms, GAUNTLET_CHARMS[mark].id);
    addUnique(cosmetics, GAUNTLET_COSMETICS[mark].id);
  }
  if (depth >= 20 || stats.conqueror) {
    addUnique(rewards.badges, 'depth_20');
    const wins = Math.min(5, Math.max(1, gauntletWinCount(profile)));
    for (const id of UNBROKEN_COSMETIC_IDS) {
      const from = Number(String(id).match(/_win(\d+)$/)?.[1] || 1);
      if (from <= wins) addUnique(cosmetics, id);
    }
    rewards.winCount = gauntletWinCount({ gauntlet: stats });
    rewards.unbrokenWin = wins;
    addUnique(perks, CONQUEROR_PERK.id);
    rewards.title = 'Unbroken';
    if ((stats.fullClears?.solo || 0) > 0 || (stats.bestDepth?.solo || 0) >= 20) {
      addUnique(rewards.badges, 'solo_clear');
    }
  }
  profile.unlockedCharms = charms;
  profile.unlockedCosmetics = cosmetics;
  profile.unlockedPerks = perks;
  profile.gauntlet = { ...stats, ...rewards };
  return profile;
}

/**
 * Grant one cleared night. Safe to call again for the same depth: currency pays once.
 * Death does not claw back nights already banked.
 */
export function grantGauntletNightRewards(store, {
  depth, players = 1, died = false, won = false, paidThrough = 0,
} = {}) {
  const night = Math.max(0, Math.floor(Number(depth) || 0));
  if (!store || night < 1) return { paid: null, unlocks: [] };
  const d = store.stored();
  const rewards = cleanGauntletRewardState(d.gauntlet);
  const unlocks = [];
  let paid = null;
  paidThrough = Math.max(0, Math.floor(Number(paidThrough) || 0));
  if (night > paidThrough) {
    paid = nightClearPayout(night);
    d.xp += paid.xp;
    d.marks += paid.marks;
    rewards.rewardedDepth = Math.max(rewards.rewardedDepth, night);
  }
  const beforeCharms = new Set(d.unlockedCharms ?? []);
  const beforeCosmetics = new Set(d.unlockedCosmetics ?? []);
  d.gauntlet = { ...(d.gauntlet ?? {}), ...rewards };
  reconcileGauntletUnlocks(d);
  if (won) {
    const badges = [...(d.gauntlet.badges ?? [])];
    if (!died) addUnique(badges, 'deathless_clear');
    if ((players || 1) <= 1) addUnique(badges, 'solo_clear');
    if ((players || 1) > 1) addUnique(badges, 'unbrokenParty');
    d.gauntlet.badges = badges;
    d.gauntlet.title = 'Unbroken';
  }
  for (const id of d.unlockedCharms ?? []) {
    if (!beforeCharms.has(id)) unlocks.push({ kind: 'charm', id });
  }
  for (const id of d.unlockedCosmetics ?? []) {
    if (!beforeCosmetics.has(id)) unlocks.push({ kind: 'cosmetic', id });
  }
  store.save(d, { asStored: true });
  return { paid, unlocks, badges: d.gauntlet.badges, title: d.gauntlet.title };
}

export function grantWeeklyDepthCosmetic(profile, week) {
  const piece = weeklyDepthCosmetic(week);
  const cosmetics = [...(profile.unlockedCosmetics ?? [])];
  addUnique(cosmetics, piece.id);
  const rewards = cleanGauntletRewardState(profile.gauntlet);
  addUnique(rewards.weeklyCosmetics, piece.id);
  profile.unlockedCosmetics = cosmetics;
  profile.gauntlet = { ...(profile.gauntlet ?? {}), ...rewards };
  return piece;
}

/** Drop exclusive unlocks the stored depth cannot justify, unless the cloud save already had them. */
export function sanitizeGauntletRewards(incoming, existing = null) {
  const next = incoming;
  const had = existing ?? { unlockedCharms: [], unlockedCosmetics: [], unlockedPerks: [], gauntlet: {} };
  const depth = Math.max(bestGauntletDepth(next.gauntlet), bestGauntletDepth(had.gauntlet));
  const conquered = !!(next.gauntlet?.conqueror || had.gauntlet?.conqueror || depth >= 20);
  const keepCharm = (id) => {
    if (!GAUNTLET_EXCLUSIVE_CHARM_IDS.includes(id)) return true;
    if ((had.unlockedCharms ?? []).includes(id)) return true;
    if (id === GAUNTLET_CHARMS[5].id) return depth >= 5;
    if (id === GAUNTLET_CHARMS[10].id) return depth >= 10;
    if (id === GAUNTLET_CHARMS[15].id) return depth >= 15;
    return false;
  };
  const weeklyOwned = new Set([
    ...(had.gauntlet?.weeklyCosmetics ?? []),
    ...(had.unlockedCosmetics ?? []).filter((id) => WEEKLY_DEPTH_COSMETICS.some((c) => c.id === id)),
  ]);
  const keepCosmetic = (id) => {
    if (!GAUNTLET_EXCLUSIVE_COSMETIC_IDS.includes(id)) return true;
    if ((had.unlockedCosmetics ?? []).includes(id)) return true;
    if (WEEKLY_DEPTH_COSMETICS.some((c) => c.id === id)) {
      return existing ? weeklyOwned.has(id) : true;
    }
    if (id === GAUNTLET_COSMETICS[5].id) return depth >= 5;
    if (id === GAUNTLET_COSMETICS[10].id) return depth >= 10;
    if (id === GAUNTLET_COSMETICS[15].id) return depth >= 15;
    if (UNBROKEN_COSMETIC_IDS.includes(id)) return conquered;
    return false;
  };
  next.unlockedCharms = (next.unlockedCharms ?? []).filter(keepCharm);
  next.unlockedCosmetics = (next.unlockedCosmetics ?? []).filter(keepCosmetic);
  if (!conquered && !(had.unlockedPerks ?? []).includes(CONQUEROR_PERK.id)) {
    next.unlockedPerks = (next.unlockedPerks ?? []).filter((id) => id !== CONQUEROR_PERK.id);
  }
  const rewards = cleanGauntletRewardState(next.gauntlet);
  if (!conquered && had.gauntlet?.title !== 'Unbroken' && had.gauntlet?.title !== 'Conqueror') rewards.title = '';
  next.gauntlet = { ...(next.gauntlet ?? {}), ...rewards };
  return next;
}

export function listGauntletRewardCatalog() {
  return {
    nights: Array.from({ length: GAUNTLET_LEVELS }, (_, i) => nightClearPayout(i + 1)),
    charms: GAUNTLET_CHARMS,
    cosmetics: GAUNTLET_COSMETICS,
    conqueror: {
      cosmetics: CONQUEROR_COSMETICS,
      perk: CONQUEROR_PERK,
      title: 'Unbroken',
      setId: UNBROKEN_SET_ID,
      partyBadge: GAUNTLET_BADGES.unbrokenParty,
    },
    badges: GAUNTLET_BADGES,
    weekly: WEEKLY_DEPTH_COSMETICS,
  };
}
