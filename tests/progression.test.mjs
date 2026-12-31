import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  levelFromTotalXp, totalXpForLevel, MAX_LEVEL, MAXED_PROFILE_MARKS,
  levelUpMarks, PERK_SLOT_UNLOCK_LEVELS,
} from '../src/progression/config.js';
import { computePayout, xpProgress } from '../src/progression/payouts.js';
import { ProfileStore, applyMaxedProfile, keepStoredProgress } from '../src/progression/profile.js';
import { UNLOCK_ALL, unlockAllEnabled } from '../src/progression/config.js';
import {
  canBuyItem, canUnlockPerk, consumeEquippedForRun, loadoutSlotCount, purchaseItem, purchasePerk,
} from '../src/progression/purchases.js';
import { perkEquipSlots, charmEquipSlots } from '../src/progression/unlocks.js';
import { CHARMS } from '../src/charms.js';
import { PERKS } from '../src/perks.js';

describe('progression math', () => {
  it('maps XP to levels 1–50 and keeps old totals valid', () => {
    assert.equal(MAX_LEVEL, 50);
    assert.equal(levelFromTotalXp(0), 1);
    assert.equal(levelFromTotalXp(totalXpForLevel(2) - 1), 1);
    assert.equal(levelFromTotalXp(totalXpForLevel(2)), 2);
    assert.equal(levelFromTotalXp(totalXpForLevel(30)), 30);
    assert.equal(levelFromTotalXp(totalXpForLevel(31)), 31);
    assert.equal(levelFromTotalXp(totalXpForLevel(MAX_LEVEL)), MAX_LEVEL);
  });

  it('grants extra Marks only for levels 31–50', () => {
    assert.equal(levelUpMarks(30), 0);
    assert.equal(levelUpMarks(31), 8);
    assert.equal(levelUpMarks(50), 8 + 19);
  });

  it('unlocks perk slots at 1, 25, and 50', () => {
    assert.deepEqual(PERK_SLOT_UNLOCK_LEVELS, [1, 25, 50]);
    if (!(UNLOCK_ALL || unlockAllEnabled())) {
      assert.equal(perkEquipSlots(1), 1);
      assert.equal(perkEquipSlots(24), 1);
      assert.equal(perkEquipSlots(25), 2);
      assert.equal(perkEquipSlots(49), 2);
      assert.equal(perkEquipSlots(50), 3);
    }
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

  it('maxed-profile overlay unlocks everything without keeping it on disk', () => {
    const stored = {
      xp: 10,
      marks: 4,
      unlockedPerks: ['lightFeet'],
      unlockedCharms: [],
      unlockedCosmetics: [],
    };
    const view = applyMaxedProfile(stored);
    assert.equal(levelFromTotalXp(view.xp), MAX_LEVEL);
    assert.ok(view.marks >= MAXED_PROFILE_MARKS);
    assert.equal(view.unlockedPerks.length, Object.keys(PERKS).length);
    assert.equal(view.unlockedCharms.length, Object.keys(CHARMS).length);
    assert.ok(view.unlockedCosmetics.includes('jacket_olive'));
    assert.ok(view.unlockedCosmetics.includes('hat_cap'));
    assert.equal(perkEquipSlots(levelFromTotalXp(view.xp)), 3);
    assert.equal(charmEquipSlots(levelFromTotalXp(view.xp)), 2);
    const written = keepStoredProgress(view, stored);
    assert.equal(written.xp, 10);
    assert.equal(written.marks, 4);
    assert.deepEqual(written.unlockedPerks.sort(), ['keenEars', 'lightFeet'].sort());
  });

  it('lets a former max-30 save keep earning and pays Marks at 31', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.save({ ...store.get(), xp: totalXpForLevel(30), marks: 0 });
    assert.equal(store.level, 30);
    const need = totalXpForLevel(31) - totalXpForLevel(30);
    store.addRewards({ xp: need, marks: 0 });
    assert.equal(store.level, 31);
    assert.equal(store.get().marks, levelUpMarks(31));
  });
});