// Safe-room restock: spend Marks (existing shop prices) to fill carried Gauntlet inventory.
import { INVENTORY_SIZE, MAX_GENERAL_SLOTS, isFlashlight, itemInPlay, stripFlashlightFromList } from '../inventory.js';
import { SHOP_ITEMS, unlockAllEnabled } from '../progression/config.js';
import { canBuyItem } from '../progression/purchases.js';
import { persistableGauntletSave } from './run.js';

export const SAFE_ROOM_URGENCY_SECONDS = 10;

export function restockSlotCount(run, fallback = INVENTORY_SIZE) {
  const n = Math.floor(Number(run?.inventorySlots) || 0);
  if (n > 0) return Math.min(MAX_GENERAL_SLOTS, Math.max(INVENTORY_SIZE, n));
  const carried = stripFlashlightFromList(run?.inventory ?? []).length;
  return Math.min(MAX_GENERAL_SLOTS, Math.max(INVENTORY_SIZE, fallback, carried));
}

export function carriedInventory(run) {
  return stripFlashlightFromList(run?.inventory ?? []).filter((kind) => itemInPlay(kind) && !isFlashlight(kind));
}

export function restockOpenForRun(run) {
  if (!run || run.ended) return { ok: false, reason: 'ended' };
  if (run.weekly) return { ok: false, reason: 'weekly' };
  const mods = run.modifiers ?? [];
  if (mods.includes('coldStop') && (Number(run.depth) || 0) % 2 === 1) {
    return { ok: false, reason: 'coldStop' };
  }
  return { ok: true };
}

export function canRestockItem(profile, run, kind) {
  const open = restockOpenForRun(run);
  if (!open.ok) return open;
  const spec = SHOP_ITEMS[kind];
  if (!spec || !itemInPlay(kind) || isFlashlight(kind)) return { ok: false, reason: 'unknown' };
  const slots = restockSlotCount(run);
  const inv = carriedInventory(run);
  if (inv.length >= slots) return { ok: false, reason: 'full', slots };
  const buy = canBuyItem(profile, kind);
  if (!buy.ok) return buy;
  return { ok: true, cost: buy.cost, slots, carried: inv.length };
}

export function canRefillBattery(profile, run) {
  const open = restockOpenForRun(run);
  if (!open.ok) return open;
  const battery = Number.isFinite(run?.battery) ? run.battery : 1;
  if (battery >= 0.999) return { ok: false, reason: 'full' };
  const spec = SHOP_ITEMS.battery;
  if (unlockAllEnabled()) return { ok: true, cost: 0 };
  const level = profile?.level ?? 1;
  if (level < spec.level) return { ok: false, reason: 'level', need: spec.level };
  if ((profile?.marks ?? 0) < spec.marks) return { ok: false, reason: 'marks', need: spec.marks };
  return { ok: true, cost: spec.marks };
}

function saveRun(store, run) {
  const saved = persistableGauntletSave(run);
  store.saveGauntletRun(saved);
  return saved;
}

/** Buy one shop item into the carried Gauntlet inventory. */
export function restockBuyItem(store, run, kind) {
  const profile = { ...store.get(), level: store.level };
  const check = canRestockItem(profile, run, kind);
  if (!check.ok) return check;
  if (!unlockAllEnabled() && check.cost > 0 && !store.spendMarks(check.cost)) return { ok: false, reason: 'marks' };
  const next = {
    ...run,
    inventory: [...carriedInventory(run), kind],
    inventorySlots: restockSlotCount(run),
  };
  const saved = saveRun(store, next);
  return { ok: true, run: saved ?? next, cost: check.cost, kind };
}

/** Refill the carried flashlight using the existing battery shop price. */
export function restockRefillBattery(store, run) {
  const profile = { ...store.get(), level: store.level };
  const check = canRefillBattery(profile, run);
  if (!check.ok) return check;
  if (!unlockAllEnabled() && check.cost > 0 && !store.spendMarks(check.cost)) return { ok: false, reason: 'marks' };
  const next = { ...run, battery: 1, inventorySlots: restockSlotCount(run) };
  const saved = saveRun(store, next);
  return { ok: true, run: saved ?? next, cost: check.cost };
}
