import { UNLOCK_ALL, FREE_PERKS, PERK_UNLOCKS, SHOP_ITEMS, LOADOUT_SLOTS_AT_LEVEL } from './config.js';
import { PERKS } from '../perks.js';
import { SHOP_ITEM_IDS } from './profile.js';

export const ALL_PERK_IDS = Object.keys(PERKS);

export function selectablePerkIds(profile) {
  if (UNLOCK_ALL) return [...ALL_PERK_IDS];
  return profile?.unlockedPerks ?? [...FREE_PERKS];
}

export function isPerkSelectable(profile, id) {
  return selectablePerkIds(profile).includes(id);
}

export function loadoutSlotsForLevel(level) {
  if (UNLOCK_ALL) return 2;
  return level >= LOADOUT_SLOTS_AT_LEVEL ? 2 : 1;
}

export function shopItemAvailable(kind, level) {
  if (UNLOCK_ALL) return SHOP_ITEM_IDS.has(kind);
  const spec = SHOP_ITEMS[kind];
  return !!spec && level >= spec.level;
}

export { UNLOCK_ALL };