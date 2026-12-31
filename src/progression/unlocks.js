import {
  CHARM_SLOT_LEVEL, FREE_PERKS, LOADOUT_SLOTS_AT_LEVEL, PERK_SLOT_UNLOCK_LEVELS, PERK_UNLOCKS, SHOP_ITEMS, maxedProfileEnabled, unlockAllEnabled,
} from './config.js';
import { PERKS } from '../perks.js';
import { SHOP_ITEM_IDS } from './profile.js';
import { charmSlotsForLevel } from '../charms.js';

export const ALL_PERK_IDS = Object.keys(PERKS);

export function selectablePerkIds(profile) {
  if (unlockAllEnabled() || maxedProfileEnabled()) return [...ALL_PERK_IDS];
  return profile?.unlockedPerks ?? [...FREE_PERKS];
}

export function isPerkSelectable(profile, id) {
  return selectablePerkIds(profile).includes(id);
}

export function loadoutSlotsForLevel(level) {
  if (unlockAllEnabled() || maxedProfileEnabled()) return 2;
  return level >= LOADOUT_SLOTS_AT_LEVEL ? 2 : 1;
}

export function shopItemAvailable(kind, level) {
  if (unlockAllEnabled()) return SHOP_ITEM_IDS.has(kind);
  const spec = SHOP_ITEMS[kind];
  return !!spec && level >= spec.level;
}

export function charmEquipSlots(level) {
  return charmSlotsForLevel(level, unlockAllEnabled() || maxedProfileEnabled());
}

export function perkEquipSlots(level) {
  const unlocks = PERK_SLOT_UNLOCK_LEVELS;
  if (unlockAllEnabled() || maxedProfileEnabled()) return unlocks.length;
  const n = Number(level) || 1;
  let slots = 0;
  for (const need of unlocks) {
    if (n >= need) slots += 1;
  }
  return Math.max(1, slots);
}

export { CHARM_SLOT_LEVEL, PERK_SLOT_UNLOCK_LEVELS, unlockAllEnabled };
