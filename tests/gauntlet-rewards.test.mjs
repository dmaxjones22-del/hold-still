import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProfileStore } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { startGauntletRun, clearGauntletLevel, markGauntletCheckpoint } from '../src/gauntlet/run.js';
import {
  nightClearPayout, grantGauntletNightRewards, GAUNTLET_CHARMS, CONQUEROR_PERK,
  CONQUEROR_COSMETICS, sanitizeGauntletRewards,
} from '../src/gauntlet/rewards.js';
import { buildCharmModifiers, applyCharmsToPlayer, pickCharmForSpot, trySlipFree } from '../src/charms.js';
import { buildPerkModifiers } from '../src/perks.js';
import { BASE_MAX_STAMINA, maxStaminaOf, RECOVERY_SECONDS } from '../src/stamina.js';
import { COSMETICS } from '../src/cosmetics.js';
import { migrateProfile } from '../src/progression/profile.js';

function store() {
  const s = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
  s.useMemory();
  return s;
}

function nightGame(run) {
  return {
    gauntletRun: run,
    monster: { kind: run.levels[run.index]?.monster ?? 'watcher' },
    player: { inventory: { slots: ['bottle'] }, battery: 0.7 },
    wildcardIds: [],
  };
}

describe('gauntlet night payouts', () => {
  it('pays more at night 15 than night 2', () => {
    const early = nightClearPayout(2);
    const late = nightClearPayout(15);
    assert.ok(late.xp > early.xp * 3);
    assert.ok(late.marks > early.marks * 3);
  });
});

describe('gauntlet milestone rewards', () => {
  it('grants charms, cosmetics and badges at nights 5, 10 and 15', () => {
    const s = store();
    for (const night of [5, 10, 15]) {
      s.recordGauntletDepth('solo', night, false);
      grantGauntletNightRewards(s, { depth: night, players: 1, paidThrough: night - 1 });
      const p = s.stored();
      assert.ok(p.unlockedCharms.includes(GAUNTLET_CHARMS[night].id), 'charm ' + night);
      assert.ok(p.gauntlet.badges.includes('depth_' + night), 'badge ' + night);
      assert.equal(COSMETICS[{ 5: 'gauntlet_mask_ward', 10: 'gauntlet_jacket_night', 15: 'gauntlet_lens_ember' }[night]].placeholder, true);
    }
    assert.ok(s.stored().unlockedCosmetics.includes('gauntlet_mask_ward'));
    assert.ok(s.stored().unlockedCosmetics.includes('gauntlet_jacket_night'));
    assert.ok(s.stored().unlockedCosmetics.includes('gauntlet_lens_ember'));
  });

  it('banks night pay and keeps it after a later death', () => {
    const s = store();
    let run = startGauntletRun({ seed: 3, players: 1 });
    applyRunRewards(s, nightGame(run), { escaped: true, seconds: 30 });
    const afterClear = s.stored();
    const paid = nightClearPayout(1);
    assert.ok(afterClear.xp >= paid.xp);
    assert.ok(afterClear.marks >= paid.marks);
    const bankedXp = afterClear.xp;
    const bankedMarks = afterClear.marks;
    run = s.stored().gauntletRun ?? markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true }));
    applyRunRewards(s, nightGame({ ...run, rewardedDepth: 1 }), { escaped: false, seconds: 12 });
    const afterDeath = s.stored();
    assert.ok(afterDeath.xp >= bankedXp);
    assert.ok(afterDeath.marks >= bankedMarks);
    assert.equal(afterDeath.gauntletRun, null);
  });
});

describe('gauntlet charms stay equal across modes', () => {
  it('uses the same modifiers with no mode argument', () => {
    const ids = ['emberKeeper', 'slipFree', 'ghostTread'];
    const a = buildCharmModifiers(ids);
    const b = buildCharmModifiers(ids);
    assert.deepEqual(a, b);
    const player = { perkMods: { batteryDrainMul: 1 } };
    applyCharmsToPlayer(player, ids);
    assert.equal(player.charmMods.batteryDrainMul, 0.8);
    assert.equal(player.charmMods.lowBatteryWarnMul, 2);
    assert.equal(player.charmMods.sprintNoiseMul, 0.6);
    assert.ok(player.charmMods.crouchNoiseMul < 0.2);
    assert.equal(player.charmMods.sense.hearing, 0.5);
    assert.equal(player.slipFreeLeft, 1);
    for (let i = 0; i < 40; i++) {
      const id = pickCharmForSpot({ difficulty: 1, risk: 1, rng: () => i / 40 });
      assert.equal(['emberKeeper', 'slipFree', 'ghostTread'].includes(id), false);
    }
  });

  it('Slip Free fires once and does not limp like Second Wind', () => {
    const player = { slipFreeLeft: 1, stamina: 0, exhausted: true };
    assert.equal(trySlipFree(player, null), true);
    assert.equal(player.slipFreeFor, 3);
    assert.equal(player.limp, undefined);
    assert.equal(trySlipFree(player, null), false);
  });
});

describe('unbroken conqueror perk', () => {
  it('raises stamina, regen, fear delay and breath without a revive token', () => {
    const mods = buildPerkModifiers(['unbroken']);
    assert.equal(mods.maxStaminaMul, 1.2);
    assert.equal(mods.staminaRegenMul, 1.3);
    assert.equal(mods.hiddenStaminaRegenMul, 1.5);
    assert.equal(mods.fearBuildMul, 0.7);
    assert.ok(Math.abs(mods.lungDrainMul - (1 / 1.5)) < 1e-9);
    assert.equal(mods.secondWind, false);
    const who = { perkMods: mods, charmMods: { maxStaminaMul: 1 } };
    assert.ok(Math.abs(maxStaminaOf(who) - BASE_MAX_STAMINA * 1.2) < 1e-9);
    const openRegen = (1 / RECOVERY_SECONDS) * mods.staminaRegenMul;
    const hiddenRegen = (1 / RECOVERY_SECONDS) * mods.hiddenStaminaRegenMul;
    assert.ok(hiddenRegen > openRegen);
    assert.ok(mods.lungDrainMul < 1);
  });
});

describe('gauntlet conqueror', () => {
  it('grants the cosmetic set, title, perk, solo badge and party badge', () => {
    const solo = store();
    solo.recordGauntletDepth('solo', 20, true);
    grantGauntletNightRewards(solo, { depth: 20, players: 1, won: true, died: false, paidThrough: 19 });
    const p = solo.stored();
    for (const piece of CONQUEROR_COSMETICS) {
      assert.ok(p.unlockedCosmetics.includes(piece.id), piece.id);
      assert.ok(COSMETICS[piece.id].file);
    }
    assert.equal(p.gauntlet.title, 'Unbroken');
    assert.ok(p.unlockedPerks.includes(CONQUEROR_PERK.id));
    assert.ok(p.gauntlet.badges.includes('depth_20'));
    assert.ok(p.gauntlet.badges.includes('solo_clear'));
    assert.ok(p.gauntlet.badges.includes('deathless_clear'));

    const coop = store();
    coop.recordGauntletDepth('duo', 20, true);
    grantGauntletNightRewards(coop, { depth: 20, players: 2, won: true, died: false, paidThrough: 19 });
    assert.ok(coop.stored().gauntlet.badges.includes('unbrokenParty'));
    assert.equal(solo.stored().gauntlet.winCount, 1);
    solo.recordGauntletDepth('solo', 20, true);
    const again = solo.stored();
    assert.equal(again.gauntlet.winCount, 2);
    assert.equal(again.gauntlet.unbrokenWin, 2);
    assert.ok(again.unlockedCosmetics.includes('unbroken_half_mask_win2'));
  });

  it('strips conqueror unlocks a cloud save cannot justify', () => {
    const incoming = {
      unlockedCharms: ['emberKeeper'],
      unlockedCosmetics: ['unbroken_half_mask_win1'],
      unlockedPerks: ['unbroken'],
      gauntlet: { bestDepth: { solo: 1, duo: 0, squad: 0 }, conqueror: false, badges: [], title: 'Unbroken' },
    };
    const clean = sanitizeGauntletRewards(incoming, {
      unlockedCharms: [], unlockedCosmetics: [], unlockedPerks: [],
      gauntlet: { bestDepth: { solo: 1, duo: 0, squad: 0 } },
    });
    assert.equal(clean.unlockedCharms.includes('emberKeeper'), false);
    assert.equal(clean.unlockedCosmetics.includes('unbroken_half_mask_win1'), false);
    assert.equal(clean.unlockedPerks.includes('unbroken'), false);
  });

  it('migrates the earlier reward ids onto the owner ids', () => {
    const migrated = migrateProfile({
      unlockedCharms: ['nightwatchBead', 'saltKnot', 'stillwaterToken'],
      unlockedPerks: ['nightbound'],
      unlockedCosmetics: ['gauntlet_conqueror_mask', 'gauntlet_conqueror_jacket', 'lastLightCoat'],
      gauntlet: { bestDepth: { solo: 20, duo: 0, squad: 0 }, conqueror: true },
    });
    assert.ok(migrated.unlockedCharms.includes('emberKeeper'));
    assert.ok(migrated.unlockedCharms.includes('slipFree'));
    assert.ok(migrated.unlockedCharms.includes('ghostTread'));
    assert.ok(migrated.unlockedPerks.includes('unbroken'));
    assert.ok(migrated.unlockedCosmetics.includes('unbroken_half_mask_win1'));
    assert.ok(migrated.unlockedCosmetics.includes('unbroken_field_coat_win1'));
    assert.equal(migrated.gauntlet.winCount, 1);
    assert.equal(migrated.gauntlet.unbrokenWin, 1);
    assert.equal(migrated.gauntlet.title, 'Unbroken');
  });
});
