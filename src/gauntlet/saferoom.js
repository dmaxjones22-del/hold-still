// Gauntlet safe room: 60s restock window between nights. Inventory carries; restock refills the kit.
import { SAFE_ROOM_SECONDS } from './config.js';

export const RESTOCK_OFFERS = Object.freeze(['battery', 'bottle']);
export const RESTOCK_SLOT_CAP = 3;

/** Cold Stop skips restock on even cleared nights (2, 4, …). Night 1 always restocks. */
export function restockAllowed({ depth = 0, modifiers = [] } = {}) {
  const n = Math.max(0, Math.floor(Number(depth) || 0));
  if ((modifiers ?? []).includes('coldStop') && n > 0 && n % 2 === 0) return false;
  return true;
}

export function saferoomState({
  depth = 0, weekly = false, modifiers = [], inventory = [], battery = 1, secondsLeft = SAFE_ROOM_SECONDS,
} = {}) {
  const restock = restockAllowed({ depth, modifiers });
  const left = Math.max(0, Math.floor(Number(secondsLeft) || 0));
  return {
    depth: Math.max(0, Math.floor(Number(depth) || 0)),
    next: Math.max(1, Math.floor(Number(depth) || 0) + 1),
    seconds: SAFE_ROOM_SECONDS,
    secondsLeft: left,
    weekly: !!weekly,
    modifiers: [...(modifiers ?? [])],
    restock: restock && left > 0,
    restockOpen: restock,
    battery: Number.isFinite(battery) ? Math.max(0, Math.min(1, battery)) : 1,
    inventory: [...(inventory ?? [])].filter(Boolean),
    offers: restock ? [...RESTOCK_OFFERS] : [],
  };
}

export function tickSaferoom(state, dt = 1) {
  if (!state) return saferoomState();
  const nextLeft = Math.max(0, (Number(state.secondsLeft) || 0) - Math.max(0, dt));
  return saferoomState({ ...state, secondsLeft: nextLeft });
}

export function restockBattery(run) {
  if (!run) return run;
  return { ...run, battery: 1 };
}

export function restockTake(run, kind, slotCount = RESTOCK_SLOT_CAP) {
  if (!run || !RESTOCK_OFFERS.includes(kind)) return run;
  const inventory = [...(run.inventory ?? [])].filter(Boolean);
  const cap = Math.max(1, Math.floor(Number(slotCount) || RESTOCK_SLOT_CAP));
  if (inventory.length >= cap) return run;
  inventory.push(kind);
  return { ...run, inventory };
}
