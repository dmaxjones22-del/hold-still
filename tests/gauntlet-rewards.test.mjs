import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProfileStore } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { startGauntletRun, clearGauntletLevel, markGauntletCheckpoint } from '../src/gauntlet/run.js';
import {
  nightClearPayout, grantGauntletNightRewards, GAUNTLET_CHARMS, CONQUEROR_PERK,
  CONQUEROR_COSMETICS, sanitizeGauntletRewards,
} from '../src/gauntlet/rewards.js';
import { buildCharmModifiers, applyCharmsToPlayer, pickCharmForSpot } from '../src/charms.js';
import { COSMETICS } from '../src/cosmetics.js';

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
      assert.equal(COSMETICS[Object.values({ 5: 'gauntlet_mask_ward', 10: 'gauntlet_jacket_night', 15: 'gauntlet_lens_ember' })[ [5, 10, 15].indexOf(night) ]].placeholder, true);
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
    const ids = ['nightwatchBead', 'saltKnot', 'stillwaterToken'];
    const a = buildCharmModifiers(ids);
    const b = buildCharmModifiers(ids);
    assert.deepEqual(a, b);
    const player = {};
    applyCharmsToPlayer(player, ids);
    assert.equal(player.charmMods.sense.hearing, a.sense.hearing);
    assert.ok(a.sense.hearing < 1 && a.sense.soul < 1 && a.sense.deception < 1);
    for (let i = 0; i < 40; i++) {
      const id = pickCharmForSpot({ difficulty: 1, risk: 1, rng: () => i / 40 });
      assert.equal(['nightwatchBead', 'saltKnot', 'stillwaterToken'].includes(id), false);
    }
  });
});

describe('gauntlet conqueror', () => {
  it('grants the cosmetic set, title, perk, solo badge and party badge', () => {
    const solo = store();
    solo.recordGauntletDepth('solo', 20, true);
    grantGauntletNightRewards(solo, { depth: 20, players: 1, won: true, died: false, paidThrough: 19 });
    const p = solo.stored();
    for (const piece of CONQUEROR_COSMETICS) assert.ok(p.unlockedCosmetics.includes(piece.id), piece.id);
    assert.equal(p.gauntlet.title, 'Conqueror');
    assert.ok(p.unlockedPerks.includes(CONQUEROR_PERK.id));
    assert.ok(p.gauntlet.badges.includes('depth_20'));
    assert.ok(p.gauntlet.badges.includes('solo_clear'));
    assert.ok(p.gauntlet.badges.includes('deathless_clear'));

    const coop = store();
    coop.recordGauntletDepth('duo', 20, true);
    grantGauntletNightRewards(coop, { depth: 20, players: 2, won: true, died: false, paidThrough: 19 });
    assert.ok(coop.stored().gauntlet.badges.includes('party_conqueror'));
  });

  it('strips conqueror unlocks a cloud save cannot justify', () => {
    const incoming = {
      unlockedCharms: ['nightwatchBead'],
      unlockedCosmetics: ['gauntlet_conqueror_mask'],
      unlockedPerks: ['nightbound'],
      gauntlet: { bestDepth: { solo: 1, duo: 0, squad: 0 }, conqueror: false, badges: [], title: 'Conqueror' },
    };
    const clean = sanitizeGauntletRewards(incoming, {
      unlockedCharms: [], unlockedCosmetics: [], unlockedPerks: [],
      gauntlet: { bestDepth: { solo: 1, duo: 0, squad: 0 } },
    });
    assert.equal(clean.unlockedCharms.includes('nightwatchBead'), false);
    assert.equal(clean.unlockedCosmetics.includes('gauntlet_conqueror_mask'), false);
    assert.equal(clean.unlockedPerks.includes('nightbound'), false);
  });
});
