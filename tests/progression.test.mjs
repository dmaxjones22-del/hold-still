import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  levelFromTotalXp, totalXpForLevel, MAX_LEVEL,
} from '../src/progression/config.js';
import { computePayout, xpProgress } from '../src/progression/payouts.js';
import { ProfileStore } from '../src/progression/profile.js';
import { UNLOCK_ALL, unlockAllEnabled } from '../src/progression/config.js';
import {
  canBuyItem, canUnlockPerk, consumeEquippedForRun, loadoutSlotCount, purchaseItem, purchasePerk,
} from '../src/progression/purchases.js';

describe('progression math', () => {
  it('maps XP to levels 1–30', () => {
    assert.equal(levelFromTotalXp(0), 1);
    assert.equal(levelFromTotalXp(totalXpForLevel(2) - 1), 1);
    assert.equal(levelFromTotalXp(totalXpForLevel(2)), 2);
    assert.equal(levelFromTotalXp(totalXpForLevel(MAX_LEVEL)), MAX_LEVEL);
  });

  it('computes escape payouts with objective and multiplier', () => {
    const payout = computePayout({
      escaped: true,
      seconds: 180,
      objectiveSteps: 3,
      monstersStunned: 2,
      teammatesRevived: 1,
      wildcardCount: 1,
      wildcardMax: 1,
      wildcardChance: 35,
    });
    assert.ok(payout.xp > 0);
    assert.ok(payout.marks > 0);
    assert.ok(payout.lines.some((l) => l.key === 'escape'));
    assert.ok(payout.multiplier > 1);
  });

  it('death still grants consolation XP', () => {
    const payout = computePayout({ escaped: false, seconds: 40, objectiveSteps: 1 });
    assert.ok(payout.xp > 0);
    assert.ok(payout.lines.some((l) => l.key === 'death'));
  });
});

describe('purchases', () => {
  it('refuses overspend and level gates when locks are enabled', { skip: UNLOCK_ALL || unlockAllEnabled() }, () => {
    const store = new ProfileStore();
    store.useMemory();
    store.save({ ...store.get(), marks: 50, xp: 0 });
    const low = canUnlockPerk({ ...store.get(), level: store.level }, 'fieldMedic');
    assert.equal(low.ok, false);
    assert.equal(low.reason, 'level');
    const broke = canBuyItem({ ...store.get(), level: 10 }, 'musicbox');
    assert.equal(broke.ok, false);
  });

  it('allows unlocks without gates when UNLOCK_ALL is on', { skip: !(UNLOCK_ALL || unlockAllEnabled()) }, () => {
    const store = new ProfileStore();
    store.useMemory();
    store.save({ ...store.get(), marks: 0, xp: 0 });
    assert.equal(canUnlockPerk({ ...store.get(), level: 1 }, 'fieldMedic').ok, true);
    assert.equal(canBuyItem({ ...store.get(), level: 1 }, 'musicbox').ok, true);
    assert.ok(purchasePerk(store, 'fieldMedic').ok);
    assert.ok(purchaseItem(store, 'musicbox').ok);
  });

  it('buys perks and items and consumes loadout', () => {
    const store = new ProfileStore();
    store.useMemory();
    const xp = totalXpForLevel(10);
    store.save({ ...store.get(), marks: 500, xp, unlockedPerks: ['lightFeet', 'keenEars'] });
    assert.ok(purchasePerk(store, 'nightEyes').ok);
    assert.ok(store.isPerkUnlocked('nightEyes'));
    assert.ok(purchaseItem(store, 'bottle').ok);
    assert.equal(store.get().stash.bottle, 1);
    store.setEquippedLoadout(['bottle']);
    const items = consumeEquippedForRun(store, ['bottle'], store.level);
    assert.deepEqual(items, ['bottle']);
    assert.equal(store.get().stash.bottle, undefined);
  });

  it('dedupes duplicate equipped loadout ids before consuming stash', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.save({ ...store.get(), stash: { flare: 1 } });
    store.setEquippedLoadout(['flare', 'flare']);
    assert.deepEqual(store.get().equippedLoadout, ['flare']);
    const items = consumeEquippedForRun(store, store.get().equippedLoadout, store.level);
    assert.deepEqual(items, ['flare']);
    assert.equal(store.get().stash.flare, undefined);
  });

  it('grants second loadout slot at level 10', () => {
    if (UNLOCK_ALL || unlockAllEnabled()) {
      assert.equal(loadoutSlotCount(9), 2);
      assert.equal(loadoutSlotCount(10), 2);
    } else {
      assert.equal(loadoutSlotCount(9), 1);
      assert.equal(loadoutSlotCount(10), 2);
    }
  });
});

describe('profile xp progress', () => {
  it('reports progress within level', () => {
    const p = xpProgress(totalXpForLevel(5) + 25);
    assert.equal(p.level, 5);
    assert.ok(p.current >= 0);
  });
});