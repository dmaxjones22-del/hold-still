import { PERK_UNLOCKS, SHOP_ITEMS, FREE_PERKS, maxedProfileEnabled, unlockAllEnabled } from './config.js';
import { itemInPlay } from '../inventory.js';
import { PERKS as PERK_DEFS } from '../perks.js';
import { SHOP_ITEM_IDS } from './profile.js';
import { loadoutSlotsForLevel } from './unlocks.js';
import { COSMETICS, cosmeticUnlockOk } from '../cosmetics.js';

export function loadoutSlotCount(level) {
  return loadoutSlotsForLevel(level);
}

export function perkUnlockSpec(id) {
  if (unlockAllEnabled()) return { marks: 0, level: 1, free: true };
  if (FREE_PERKS.includes(id)) return { marks: 0, level: 1, free: true };
  return PERK_UNLOCKS[id] ?? null;
}

export function canUnlockPerk(profile, id) {
  if (!PERK_DEFS[id]) return { ok: false, reason: 'unknown' };
  if (profile.unlockedPerks.includes(id)) return { ok: false, reason: 'owned' };
  const spec = perkUnlockSpec(id);
  if (!spec) return { ok: false, reason: 'locked' };
  if (id === 'nightbound') return { ok: false, reason: 'gauntlet' };
  if (unlockAllEnabled()) return { ok: true, cost: 0 };
  const level = profile.level ?? 1;
  if (level < spec.level) return { ok: false, reason: 'level', need: spec.level };
  if (profile.marks < spec.marks) return { ok: false, reason: 'marks', need: spec.marks };
  return { ok: true, cost: spec.marks };
}

export function purchasePerk(store, id) {
  const profile = store.get();
  const check = canUnlockPerk({ ...profile, level: store.level }, id);
  if (!check.ok) return check;
  if (!unlockAllEnabled() && check.cost > 0 && !store.spendMarks(check.cost)) return { ok: false, reason: 'marks' };
  store.unlockPerk(id);
  return { ok: true };
}

export function canBuyItem(profile, kind) {
  const spec = SHOP_ITEMS[kind];
  if (!spec || !SHOP_ITEM_IDS.has(kind) || !itemInPlay(kind)) return { ok: false, reason: 'unknown' };
  if (unlockAllEnabled()) return { ok: true, cost: 0 };
  const level = profile.level ?? 1;
  if (level < spec.level) return { ok: false, reason: 'level', need: spec.level };
  if (profile.marks < spec.marks) return { ok: false, reason: 'marks', need: spec.marks };
  return { ok: true, cost: spec.marks };
}

export function purchaseItem(store, kind) {
  const profile = store.get();
  const check = canBuyItem({ ...profile, level: store.level }, kind);
  if (!check.ok) return check;
  if (!unlockAllEnabled() && !store.spendMarks(check.cost)) return { ok: false, reason: 'marks' };
  store.addStash(kind, 1);
  return { ok: true };
}

export function validateEquippedLoadout(profile, ids, level) {
  const slots = loadoutSlotCount(level);
  const clean = ids.filter((id) => SHOP_ITEM_IDS.has(id) && itemInPlay(id)).slice(0, slots);
  const stash = profile.stash || {};
  for (const id of clean) {
    if (!stash[id]) return { ok: false, reason: 'stash' };
  }
  return { ok: true, equipped: clean };
}

/** Remove stash entries and return kinds to place in inventory at run start. */
export function consumeEquippedForRun(store, equipped, level) {
  const slots = loadoutSlotCount(level);
  const ids = equipped.filter((id) => SHOP_ITEM_IDS.has(id) && itemInPlay(id)).slice(0, slots);
  if (!ids.length) return [];
  if (!store.consumeLoadout(ids)) return [];
  return ids;
}

export function canUnlockCosmetic(profile, id) {
  return cosmeticUnlockOk(profile, id, { unlockAll: unlockAllEnabled() || maxedProfileEnabled() });
}

export function purchaseCosmetic(store, id) {
  if (!COSMETICS[id]) return { ok: false, reason: 'unknown' };
  const profile = { ...store.get(), level: store.level };
  const check = canUnlockCosmetic(profile, id);
  if (!check.ok) return check;
  if (check.owned) return { ok: true };
  if (!unlockAllEnabled() && check.cost > 0 && !store.spendMarks(check.cost)) return { ok: false, reason: 'marks' };
  store.unlockCosmetic(id);
  return { ok: true };
}

export function filterSelectablePerks(unlockedIds, allIds = Object.keys(PERK_DEFS)) {
  const set = new Set(unlockedIds);
  return allIds.filter((id) => set.has(id));
}
