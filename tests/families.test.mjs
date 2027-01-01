import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import {
  MAIN_FAMILIES, STRAY_FAMILIES, MONSTER_MEMBERS, VARIANT_UNLOCKS,
  familyOf, inheritKind, lookupInherited, parentOf, registerTestMember, unregisterTestMember,
  unlockedVariantIds, variantUnlockChapter,
} from '../src/monsters/families.js';
import {
  MAIN_FAMILIES as CATALOG_MAIN, STRAY_FAMILIES as CATALOG_STRAY, MONSTER_FAMILY, MONSTERS, STRAYS,
} from '../ui/catalog.js';
import { DUMMY_MAIN_VARIANT, DUMMY_STRAY_VARIANT } from './fixtures/dummy-variant.mjs';
import { freePlayUnlocks } from '../src/campaign/progress.js';
import { unlockedStrayVariants } from '../src/campaign/strays.js';
import { subclassVariant } from '../src/monsters/variant.js';
import { generateGauntletRun } from '../src/gauntlet/generate.js';
import { startGauntletRun } from '../src/gauntlet/run.js';

const LIVE_MAINS = MONSTERS.map((m) => m.id);
const LIVE_STRAYS = STRAYS.map((m) => m.id);

afterEach(() => {
  unregisterTestMember(DUMMY_MAIN_VARIANT.id);
  unregisterTestMember(DUMMY_STRAY_VARIANT.id);
});

describe('monster families', () => {
  it('puts every live monster in exactly one family and never mixes mains with Strays', () => {
    const seen = new Map();
    for (const id of [...LIVE_MAINS, ...LIVE_STRAYS]) {
      const spec = MONSTER_MEMBERS[id];
      assert.ok(spec, `missing family for ${id}`);
      assert.equal(seen.has(id), false, `${id} listed twice`);
      seen.set(id, spec.family);
      const family = familyOf(id);
      assert.ok(family, `unknown family ${spec.family} for ${id}`);
      if (LIVE_MAINS.includes(id)) {
        assert.equal(spec.role, 'main');
        assert.equal(family.role, 'main');
        assert.ok(MAIN_FAMILIES.some((row) => row.id === family.id));
      } else {
        assert.equal(spec.role, 'stray');
        assert.equal(family.role, 'stray');
        assert.ok(STRAY_FAMILIES.some((row) => row.id === family.id));
      }
    }
    const mainIds = new Set(MAIN_FAMILIES.map((f) => f.id));
    const strayIds = new Set(STRAY_FAMILIES.map((f) => f.id));
    for (const id of mainIds) assert.equal(strayIds.has(id), false, `family ${id} mixed`);
    for (const [id, spec] of Object.entries(MONSTER_MEMBERS)) {
      if (spec.role === 'main') assert.ok(mainIds.has(spec.family), `${id} in stray family`);
      if (spec.role === 'stray') assert.ok(strayIds.has(spec.family), `${id} in main family`);
    }
  });

  it('mirrors family data into the UI catalog', () => {
    assert.deepEqual(CATALOG_MAIN.map((f) => f.id), MAIN_FAMILIES.map((f) => f.id));
    assert.deepEqual(CATALOG_STRAY.map((f) => f.id), STRAY_FAMILIES.map((f) => f.id));
    for (const family of [...MAIN_FAMILIES, ...STRAY_FAMILIES]) {
      const mirrored = [...CATALOG_MAIN, ...CATALOG_STRAY].find((row) => row.id === family.id);
      assert.equal(mirrored.rule, family.rule);
      assert.equal(mirrored.tell, family.tell);
      assert.equal(mirrored.counter, family.counter);
      assert.equal(mirrored.icon, family.icon);
    }
    for (const [id, spec] of Object.entries(MONSTER_MEMBERS)) {
      assert.equal(MONSTER_FAMILY[id]?.family, spec.family, `catalog family mismatch for ${id}`);
      assert.equal(MONSTER_FAMILY[id]?.parent ?? null, spec.parent ?? null);
    }
  });

  it('lets a dummy variant inherit parent lookups and unlock after the parent', () => {
    registerTestMember(DUMMY_MAIN_VARIANT.id, { ...DUMMY_MAIN_VARIANT, unlock: true });
    registerTestMember(DUMMY_STRAY_VARIANT.id, { ...DUMMY_STRAY_VARIANT, unlock: true });
    assert.equal(parentOf(DUMMY_MAIN_VARIANT.id), 'patientzero');
    assert.equal(inheritKind(DUMMY_MAIN_VARIANT.id), 'patientzero');
    const table = { patientzero: { mul: 1 }, faceless: { mul: 0.35 } };
    assert.deepEqual(lookupInherited(table, DUMMY_MAIN_VARIANT.id), { mul: 1 });
    assert.deepEqual(lookupInherited(table, DUMMY_STRAY_VARIANT.id), { mul: 0.35 });

    class Parent {
      constructor() { this.kind = 'patientzero'; this.rule = 'freeze'; }
      detect() { return this.rule; }
    }
    const Variant = subclassVariant(Parent, { id: DUMMY_MAIN_VARIANT.id, twist: DUMMY_MAIN_VARIANT.twist });
    const spawned = new Variant();
    assert.equal(spawned.kind, DUMMY_MAIN_VARIANT.id);
    assert.equal(spawned.detect(), 'freeze');
    assert.equal(spawned.variantTwist, DUMMY_MAIN_VARIANT.twist);

    const patientZeroChapter = 1;
    assert.equal(variantUnlockChapter({ role: 'main', afterChapters: 3 }, patientZeroChapter), 4);
    const locked = freePlayUnlocks({ completedChapters: [1] }, { unlockAll: false, maxed: false });
    assert.equal(locked.monsters.has(DUMMY_MAIN_VARIANT.id), false);
    const open = freePlayUnlocks({ completedChapters: [1, 4] }, { unlockAll: false, maxed: false });
    assert.equal(open.monsters.has(DUMMY_MAIN_VARIANT.id), true);
    assert.deepEqual(unlockedStrayVariants([]), []);
    assert.ok(unlockedVariantIds([8], { role: 'stray' }).includes(DUMMY_STRAY_VARIANT.id));
    assert.equal(VARIANT_UNLOCKS.some((row) => row.id === DUMMY_MAIN_VARIANT.id), true);

    const lockedPlan = generateGauntletRun('variant-lock', { levelCount: 40 });
    assert.equal(lockedPlan.levels.some((lv) => lv.mains.includes(DUMMY_MAIN_VARIANT.id)), false);
    const openPlan = generateGauntletRun('variant-lock', { levelCount: 40, unlockedMains: [DUMMY_MAIN_VARIANT.id] });
    assert.equal(openPlan.levels.some((lv) => lv.mains.includes(DUMMY_MAIN_VARIANT.id)), true);
    const weeklyPlan = generateGauntletRun('variant-lock', { weekly: true, levelCount: 40 });
    assert.equal(weeklyPlan.levels.some((lv) => lv.mains.includes(DUMMY_MAIN_VARIANT.id)), true);

    const lockedRun = startGauntletRun({ seed: 'variant-lock', profile: { completedChapters: [1] } });
    assert.equal(lockedRun.levels.some((lv) => lv.mains.includes(DUMMY_MAIN_VARIANT.id)), false);
    const openRun = startGauntletRun({ seed: 'variant-lock', profile: { completedChapters: [1, 4] } });
    assert.equal(openRun.levels.some((lv) => lv.mains.includes(DUMMY_MAIN_VARIANT.id)), true);
  });
});
