import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyRunRewards } from '../src/progression/apply.js';
import { ProfileStore } from '../src/progression/profile.js';
import { rollWildcards } from '../src/monsters/wildcard.js';
import {
  applyDifficultyToHandicap, cleanFreePlaySettings, gauntletLockReason,
  freePlayStraysFromSettings, isFreePlayRun, loadFreePlaySettings, saveFreePlaySettings,
  straySpawnFromFreePlay, straySpawnFromSettings,
} from '../src/playFlow.js';
import { DEFAULTS, Settings } from '../ui/settings.js';
import { startGauntletRun, currentGauntletLevel } from '../src/gauntlet/run.js';
import { MemoryScoreStore } from '../src/weekly/boardStore.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

describe('free play rewards', () => {
  it('awards Marks and XP and withholds charms, chapters, challenges, and first-escape flags', () => {
    const store = new ProfileStore();
    store.useMemory();
    const player = {
      runFoundCharms: ['emberStone'], heldCharmIds: ['emberStone'], charmIds: ['emberStone'],
      inventory: { slots: [null, null, null], selected: 0 },
    };
    const game = {
      playMode: 'freeplay',
      freePlay: true,
      campaignChapter: 0,
      player,
      monster: { kind: 'watcher' },
      wildcardIds: [],
      runStats: { monstersStunned: 0, revivesByPlayer: new Map(), straysRemoved: 0, straysPleased: 0 },
      seconds: 40,
    };
    const before = store.get();
    const out = applyRunRewards(store, game, { escaped: true, seconds: 40 });
    const after = store.get();
    assert.equal(isFreePlayRun(game), true);
    assert.ok(out.payout.xp > 0);
    assert.ok(out.payout.marks > 0);
    assert.ok(after.xp > before.xp);
    assert.ok(after.marks > before.marks);
    assert.equal(after.unlockedCharms.includes('emberStone'), false);
    assert.deepEqual(after.completedChapters, []);
    assert.deepEqual(after.completedChallenges ?? [], []);
    assert.equal(!!after.firstEscapes?.watcher, false);
    assert.equal(out.charmsKept.length, 0);
  });

  it('uses the same free-play rule for a co-op guest whose settings say freeplay', () => {
    const store = new ProfileStore();
    store.useMemory();
    const game = {
      coop: { settings: { playMode: 'freeplay', freePlay: true }, roster: [{ id: 1 }, { id: 2 }] },
      player: { runFoundCharms: ['owlFeather'], heldCharmIds: ['owlFeather'], charmIds: ['owlFeather'] },
      monster: { kind: 'watcher' },
      wildcardIds: [],
    };
    applyRunRewards(store, game, { escaped: true, seconds: 25, coop: true });
    assert.equal(store.get().unlockedCharms.includes('owlFeather'), false);
    assert.ok(store.get().xp > 0);
  });
});

describe('free play stray settings', () => {
  it('turns strays off, caps the max, and respects spawn chance', () => {
    assert.deepEqual(straySpawnFromFreePlay({ straysOn: false, strayMax: 3, strayChance: 100 }), { wildcardMax: 0, wildcardChance: 0 });
    assert.deepEqual(straySpawnFromFreePlay({ straysOn: true, strayMax: 2, strayChance: 80 }), { wildcardMax: 2, wildcardChance: 80 });

    const none = rollWildcards({ mainId: 'watcher', mapId: 'original', missionId: 'fuses', max: 0, chance: 1, seed: 11 });
    assert.equal(none.ids.length, 0);

    let spawned = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const roll = rollWildcards({ mainId: 'watcher', mapId: 'mine', missionId: 'fuses', max: 1, chance: 0, seed });
      spawned += roll.ids.length;
      assert.ok(roll.ids.length <= 1);
    }
    // Home affinities can still fire at 0% general chance, but a max of 1 still caps the count.
    assert.ok(spawned < 40);

    const capped = rollWildcards({ mainId: 'watcher', mapId: 'original', missionId: 'fuses', max: 2, chance: 1, seed: 99 });
    assert.ok(capped.ids.length <= 2);

    const always = [];
    for (let seed = 1; seed <= 30; seed++) {
      always.push(rollWildcards({ mainId: 'hollow', mapId: 'original', missionId: 'fuses', max: 3, chance: 1, seed }).ids.length);
    }
    const never = [];
    for (let seed = 1; seed <= 30; seed++) {
      never.push(rollWildcards({ mainId: 'hollow', mapId: 'original', missionId: 'fuses', max: 3, chance: 0, seed }).ids.length);
    }
    const avg = (xs) => xs.reduce((s, n) => s + n, 0) / xs.length;
    assert.ok(avg(always) > avg(never));
  });

  it('remembers the last free play settings', () => {
    const storage = memoryStorage();
    saveFreePlaySettings({ map: 'mine', monster: 'crawler', mission: 'radio', straysOn: false, strayMax: 2, strayChance: 10 }, storage);
    const loaded = loadFreePlaySettings(storage);
    assert.equal(loaded.map, 'mine');
    assert.equal(loaded.monster, 'crawler');
    assert.equal(loaded.straysOn, false);
    assert.equal(cleanFreePlaySettings({ strayMax: 9 }).strayMax, 3);
  });

  it('turns Settings Strays off without forgetting the sliders', () => {
    assert.equal(DEFAULTS.wildcardOn, true);
    assert.deepEqual(straySpawnFromSettings({ wildcardOn: false, wildcardMax: 3, wildcardChance: 80 }), { wildcardMax: 0, wildcardChance: 80 });
    assert.deepEqual(straySpawnFromSettings({ wildcardOn: true, wildcardMax: 3, wildcardChance: 80 }), { wildcardMax: 3, wildcardChance: 80 });
    assert.deepEqual(freePlayStraysFromSettings({ wildcardOn: false, wildcardMax: 2, wildcardChance: 40 }), {
      straysOn: false, strayMax: 2, strayChance: 40,
    });
    assert.deepEqual(freePlayStraysFromSettings({ wildcardOn: true, wildcardMax: 2, wildcardChance: 40 }), {
      straysOn: true, strayMax: 2, strayChance: 40,
    });
  });

  it('saves the Strays switch with the other settings and migrates an old Max of 0', () => {
    const data = {};
    globalThis.localStorage = {
      getItem: (k) => (k in data ? data[k] : null),
      setItem: (k, v) => { data[k] = String(v); },
      removeItem: (k) => { delete data[k]; },
    };
    const settings = new Settings({ storageKey: 'holdStill.ui.settings.test.strays-on' });
    assert.equal(settings.values.wildcardOn, true);
    settings.set('wildcardMax', 2);
    settings.set('wildcardChance', 70);
    settings.set('wildcardOn', false);
    const again = new Settings({ storageKey: 'holdStill.ui.settings.test.strays-on' });
    assert.equal(again.values.wildcardOn, false);
    assert.equal(again.values.wildcardMax, 2);
    assert.equal(again.values.wildcardChance, 70);
    data['holdStill.ui.settings.test.strays-legacy'] = JSON.stringify({ wildcardMax: 0, wildcardChance: 55 });
    const legacy = new Settings({ storageKey: 'holdStill.ui.settings.test.strays-legacy' });
    assert.equal(legacy.values.wildcardOn, false);
    assert.equal(legacy.values.wildcardMax, 1);
    assert.equal(legacy.values.wildcardChance, 55);
  });
});

describe('mode locks, difficulty, and preview maps', () => {
  it('explains why Gauntlet is locked on a fresh profile', () => {
    assert.match(gauntletLockReason({ completedChapters: [] }), /chapter 20/);
    assert.equal(gauntletLockReason({ completedChapters: [20] }), '');
  });

  it('scales existing handicap values from the difficulty preset', () => {
    const base = { speedMul: 1, senseMul: 1, lootMul: 1 };
    assert.ok(applyDifficultyToHandicap(base, 'hard').speedMul > 1);
    assert.ok(applyDifficultyToHandicap(base, 'easy').speedMul < 1);
    assert.ok(applyDifficultyToHandicap(base, 'story').speedMul < 1);
    assert.equal(applyDifficultyToHandicap(base, 'normal').speedMul, 1);
    assert.equal(applyDifficultyToHandicap(base, 'standard').speedMul, 1);
  });

  it('keeps a generated gauntlet preview on the same map the run will load', () => {
    const run = startGauntletRun({ seed: 42, players: 1 });
    const level = currentGauntletLevel(run);
    assert.ok(level.mapId);
    assert.equal(currentGauntletLevel(run).mapId, level.mapId);
    assert.notEqual(level.mapId, undefined);
  });
});

describe('campaign and weekly boards', () => {
  it('stores and lists campaign scores', async () => {
    const store = new MemoryScoreStore();
    await store.submitCampaignScore({ accountId: 1, username: 'Ada', board: 'solo', chapters: 3, bestSeconds: 90 });
    await store.submitCampaignScore({ accountId: 2, username: 'Ben', board: 'solo', chapters: 5, bestSeconds: 120 });
    const rows = await store.listCampaign('solo');
    assert.equal(rows[0].username, 'Ben');
    assert.equal(rows[0].chapters, 5);
  });
});
