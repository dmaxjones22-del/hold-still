import { computePayout, unlocksBetweenLevels } from './payouts.js';
import { buildRunSummary } from './runStats.js';
import { consumeEquippedForRun } from './purchases.js';
import { isInventoryItem } from '../inventory.js';

export function applyRunRewards(store, game, result, { coopPlayerId } = {}) {
  const summary = buildRunSummary(game, {
    escaped: result.escaped,
    seconds: result.seconds,
    coopPlayerId,
  });
  const payout = computePayout(summary);
  const levelMeta = store.addRewards({ xp: payout.xp, marks: payout.marks }, {
    escaped: summary.escaped,
    seconds: summary.seconds,
    monstersStunned: summary.monstersStunned,
    teammatesRevived: summary.teammatesRevived,
  });
  const unlocks = levelMeta.leveledUp
    ? unlocksBetweenLevels(levelMeta.beforeLevel, levelMeta.afterLevel)
    : [];
  return { summary, payout, levelMeta, unlocks };
}

/** Place equipped stash items into inventory slots after perks adjusted slot count. */
export function applyStartingLoadout(game, itemKinds) {
  if (!itemKinds?.length || !game?.player?.inventory) return;
  const { inventory } = game.player;
  for (const kind of itemKinds) {
    if (!isInventoryItem(kind)) continue;
    const i = inventory.slots.findIndex((s) => s === null);
    if (i < 0) break;
    inventory.slots[i] = kind;
    if (inventory.charges) inventory.charges[i] = null;
  }
  if (inventory.slots[inventory.selected] === null) {
    const first = inventory.slots.findIndex((s) => s !== null);
    if (first >= 0) inventory.select(first);
  }
}

export function prepareRunLoadout(store, equippedOverride = null) {
  const profile = store.get();
  const equipped = equippedOverride ?? profile.equippedLoadout ?? [];
  const consumed = consumeEquippedForRun(store, equipped, store.level);
  return consumed;
}

export function applyRemoteLoadout(remote, kinds) {
  if (!remote || !kinds?.length) return;
  for (const kind of kinds) {
    if (!isInventoryItem(kind)) continue;
    const i = remote.inventory.findIndex((s) => s === null);
    if (i < 0) break;
    remote.inventory[i] = kind;
  }
}