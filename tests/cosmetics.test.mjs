import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COSMETICS, DEFAULT_COSMETICS, cleanEquippedCosmetics, clampEquippedCosmetics,
  mergeCosmetics, cosmeticUnlockOk, jacketVariantKey, cleanAppearanceColors,
  defaultColorForSlot, CHARM_MODELS,
} from '../src/cosmetics.js';
import { ProfileStore, mergeProfiles } from '../src/progression/profile.js';
import { purchaseCosmetic, canUnlockCosmetic } from '../src/progression/purchases.js';
import { totalXpForLevel } from '../src/progression/config.js';

describe('cosmetics', () => {
  it('fills defaults and drops unknown ids', () => {
    const eq = cleanEquippedCosmetics({ jacket: 'jacket_olive', hat: 'nope', extra: 1 });
    assert.equal(eq.jacket, 'jacket_olive');
    assert.equal(eq.hat, DEFAULT_COSMETICS.hat);
    assert.equal(eq.head, DEFAULT_COSMETICS.head);
  });

  it('maps jacket to a survivor GLB variant', () => {
    assert.equal(jacketVariantKey({ jacket: 'jacket_rust' }), 'survivor-rust');
    assert.equal(jacketVariantKey({}), 'survivor');
  });

  it('gates paid cosmetics until purchased', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.save({ ...store.get(), marks: 200, xp: totalXpForLevel(10) });
    const id = 'hat_cap';
    assert.equal(COSMETICS[id].unlock.type, 'marks');
    assert.equal(canUnlockCosmetic({ ...store.get(), level: store.level }, id).ok, true);
    const before = store.get().marks;
    assert.ok(purchaseCosmetic(store, id).ok);
    assert.ok(store.get().unlockedCosmetics.includes(id));
    assert.equal(store.get().marks, before - COSMETICS[id].unlock.marks);
    store.setEquippedCosmetics({ ...DEFAULT_COSMETICS, hat: id });
    assert.equal(store.get().equippedCosmetics.hat, id);
  });

  it('uses cosmetics.json dye defaults for jacket and pants ids', () => {
    assert.equal(defaultColorForSlot({ jacket: 'jacket_navy' }, 'jacket'), 0x778da8);
    assert.equal(defaultColorForSlot({ jacket: 'jacket_grey' }, 'jacket'), 0x95948e);
    assert.equal(defaultColorForSlot({ pants: 'pants_dark' }, 'pants'), 0x616674);
    assert.equal(COSMETICS.jacket_navy.file, COSMETICS.jacket_rust.file);
    assert.equal(COSMETICS.shoes_boot.file, 'clothes/boots_work.glb');
    assert.ok(CHARM_MODELS.duskCloak.overPack);
  });

  it('dyes clothing without changing equipped item ids', () => {
    const equipped = cleanEquippedCosmetics({ jacket: 'jacket_navy' });
    const colors = cleanAppearanceColors({ jacket: '#ff0000' }, equipped);
    assert.equal(equipped.jacket, 'jacket_navy');
    assert.equal(colors.jacket, 0xff0000);
  });

  it('clamps unequippable cosmetics', () => {
    const locked = clampEquippedCosmetics({ level: 1, marks: 0, unlockedCosmetics: [], completedChallenges: [] }, {
      ...DEFAULT_COSMETICS,
      hat: 'hat_cap',
    });
    assert.equal(locked.hat, DEFAULT_COSMETICS.hat);
  });

  it('merges unlocked cosmetics in guest/cloud profiles', () => {
    const a = { unlockedCosmetics: ['jacket_olive'], equippedCosmetics: { ...DEFAULT_COSMETICS, jacket: 'jacket_olive' } };
    const b = { unlockedCosmetics: ['hat_cap'], equippedCosmetics: DEFAULT_COSMETICS };
    const m = mergeCosmetics(a, b);
    assert.ok(m.unlockedCosmetics.includes('jacket_olive'));
    assert.ok(m.unlockedCosmetics.includes('hat_cap'));
    assert.equal(m.equippedCosmetics.jacket, 'jacket_olive');
    const storeA = new ProfileStore();
    storeA.useMemory();
    storeA.save({ ...storeA.get(), unlockedCosmetics: ['jacket_olive'], equippedCosmetics: a.equippedCosmetics, xp: 10 });
    const storeB = new ProfileStore();
    storeB.useMemory();
    storeB.save({ ...storeB.get(), unlockedCosmetics: ['hat_cap'], xp: 5 });
    const merged = mergeProfiles(storeA.get(), storeB.get());
    assert.ok(merged.unlockedCosmetics.includes('jacket_olive'));
    assert.ok(merged.unlockedCosmetics.includes('hat_cap'));
  });

  it('challenge cosmetics stay locked without the challenge', () => {
    const r = cosmeticUnlockOk({ level: 20, completedChallenges: [] }, 'shoes_worn');
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'challenge');
    assert.equal(cosmeticUnlockOk({ level: 20, completedChallenges: ['escapeWatcher'] }, 'shoes_worn').ok, true);
  });
});

describe('coop cosmetics payload', () => {
  it('round-trips equipped cosmetics for lobby sync', () => {
    const payload = cleanEquippedCosmetics({
      jacket: 'jacket_grey',
      hair: 'hair_bun',
      backpack: 'pack_small',
    });
    assert.equal(payload.jacket, 'jacket_grey');
    assert.equal(payload.hair, 'hair_bun');
    const again = cleanEquippedCosmetics(JSON.parse(JSON.stringify(payload)));
    assert.deepEqual(again, payload);
  });
});
