import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extraMainSlotsForLevel, GAUNTLET_LEVELS, MAIN_IDS, rollExtraMainCount, strayCapForLevel,
} from '../src/gauntlet/config.js';
import { isFairCombo, unfairReasons } from '../src/gauntlet/fairness.js';
import { generateGauntletRun } from '../src/gauntlet/generate.js';
import {
  isGauntletUnlocked, startGauntletRun, clearGauntletLevel,
  canResumeGauntlet, persistableGauntletSave, remainingGauntletPool,
  markGauntletCheckpoint, wipeGauntletOnDeath, gauntletPartyCheck,
  beginGauntletNight, gauntletRoomSettings, runFromGauntletSettings,
} from '../src/gauntlet/run.js';
import { restockAllowed, restockBattery, restockTake, saferoomState, tickSaferoom } from '../src/gauntlet/saferoom.js';
import { applyWeeklyHandicap, applyWeeklyPlayerMods } from '../src/weekly/apply.js';
import { startingPlayerCount } from '../src/campaign/handicaps.js';
import { weeklyFixedLoadout, weekNumber, weeklyRunPlan, weeklySeed, modifiersForWeek, WEEKLY_LOADOUT } from '../src/weekly/week.js';
import { awardTop10, compareWeeklyScores, weeklyBadgeId, weeklyTrophyId } from '../src/weekly/leaderboard.js';
import { MemoryScoreStore } from '../src/weekly/boardStore.js';
import { applyMaxedProfile, ProfileStore } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { PROFILE_VERSION, SHOP_ITEMS } from '../src/progression/config.js';
import { restockBuyItem, restockOpenForRun, restockRefillBattery } from '../src/gauntlet/restock.js';

describe('gauntlet stray band caps', () => {
  it('has no strays 1–5, then a rising cap', () => {
    assert.equal(GAUNTLET_LEVELS, 20);
    assert.equal(strayCapForLevel(1), 0);
    assert.equal(strayCapForLevel(5), 0);
    assert.equal(strayCapForLevel(6), 1);
    assert.equal(strayCapForLevel(9), 1);
    assert.equal(strayCapForLevel(10), 2);
    assert.equal(strayCapForLevel(15), 3);
    assert.equal(strayCapForLevel(16), 4);
    assert.equal(strayCapForLevel(20), 5);
  });
});

describe('extra main count chances', () => {
  it('unlocks a 2nd main from 10 and a 3rd from 16', () => {
    assert.equal(extraMainSlotsForLevel(9).slots, 0);
    assert.equal(extraMainSlotsForLevel(10).slots, 1);
    assert.ok(extraMainSlotsForLevel(10).chance < extraMainSlotsForLevel(15).chance);
    assert.equal(extraMainSlotsForLevel(16).slots, 2);
    assert.equal(extraMainSlotsForLevel(20).slots, 2);
    assert.equal(rollExtraMainCount(9, [0, 0, 0, 0]), 0);
    assert.equal(rollExtraMainCount(10, [0, 0, 0, 0]), 1);
    assert.equal(rollExtraMainCount(16, [0, 0, 0, 0]), 2);
  });
});

describe('fairness table', () => {
  it('blocks contradicting sight rules, moth+darkness, and sole-counter strays before 80', () => {
    assert.ok(unfairReasons(['still', 'grinner'], []).includes('sight-conflict'));
    assert.equal(isFairCombo(['still', 'grinner'], [], 'fuses', { after80: false }), false);
    assert.ok(unfairReasons(['moth'], ['sleeper']).includes('moth-darkness'));
    assert.ok(unfairReasons(['still'], ['collector']).includes('stray-counters-sole-item'));
    assert.equal(isFairCombo(['still', 'grinner', 'shuck'], ['collector'], 'fuses', { after80: true }), true);
    assert.equal(isFairCombo(['echo', 'sleeper', 'wraith'], [], 'supply', { after80: true }), true);
  });

  it('generated 20-night runs stay fair throughout', () => {
    const plan = generateGauntletRun('fair-check-seed');
    assert.equal(plan.levels.length, 20);
    for (const lv of plan.levels) {
      assert.equal(isFairCombo(lv.mains, lv.strays, lv.mission, { after80: false }), true, 'level ' + lv.level);
      assert.ok(lv.strays.length <= lv.strayCap);
      if (lv.level <= 5) assert.equal(lv.strays.length, 0);
    }
  });
});

describe('gauntlet generation', () => {
  it('is deterministic with unique mains and no adjacent map/mode repeats', () => {
    const a = generateGauntletRun('same-seed');
    const b = generateGauntletRun('same-seed');
    assert.deepEqual(a.levels, b.levels);
    assert.equal(a.levels.length, GAUNTLET_LEVELS);
    const first = a.levels.map((l) => l.monster);
    assert.equal(new Set(first).size, Math.min(MAIN_IDS.length, GAUNTLET_LEVELS));
    for (const id of first) assert.ok(MAIN_IDS.includes(id), id);
    for (let i = 1; i < a.levels.length; i++) {
      assert.notEqual(a.levels[i].monster, a.levels[i - 1].monster);
      assert.notEqual(a.levels[i].mapId, a.levels[i - 1].mapId);
      assert.notEqual(a.levels[i].mission, a.levels[i - 1].mission);
    }
    assert.ok(a.levels[9].mains.length <= 2);
    assert.ok(a.levels[19].mains.length <= 3);
  });

  it('unlocks only after campaign 20', () => {
    assert.equal(isGauntletUnlocked({ completedChapters: [] }, { unlockAll: false, maxed: false }), false);
    assert.equal(isGauntletUnlocked({ completedChapters: [20] }, { unlockAll: false, maxed: false }), true);
    const done = Array.from({ length: 20 }, (_, i) => i + 1);
    assert.equal(isGauntletUnlocked({ completedChapters: done }, { unlockAll: false, maxed: false }), true);
  });
});

describe('weekly loadout and seed', () => {
  it('ignores profile and TEST_MAXED overlay', () => {
    const maxed = applyMaxedProfile({ version: PROFILE_VERSION, xp: 0, equippedLoadout: ['salt', 'flare'], equippedCharms: ['rabbit'] });
    assert.ok(maxed.equippedLoadout.length >= 0);
    const load = weeklyFixedLoadout(maxed);
    assert.deepEqual(load.items, [...WEEKLY_LOADOUT.items]);
    assert.deepEqual(load.perks, []);
    assert.deepEqual(load.charms, []);
  });

  it('same week seed and modifiers for everyone', () => {
    assert.equal(weeklySeed(3), weeklySeed(3));
    assert.notEqual(weeklySeed(3), weeklySeed(4));
    const p = weeklyRunPlan(12);
    const q = weeklyRunPlan(12);
    assert.deepEqual(p.levels[0], q.levels[0]);
    assert.deepEqual(modifiersForWeek(12).map((m) => m.id), modifiersForWeek(12).map((m) => m.id));
    assert.ok(weekNumber(Date.UTC(2027, 0, 4)) >= 1);
  });
});

describe('weekly leaderboard top 10', () => {
  it('awards badge plus week/rank trophy and no charms', () => {
    const entries = Array.from({ length: 12 }, (_, i) => ({
      accountId: 'a' + i,
      username: 'u' + i,
      depth: 12 - i,
      cleanEscapes: 0,
      activeMs: 1000 + i,
      board: 'solo',
    }));
    const top = awardTop10(7, entries);
    assert.equal(top.length, 10);
    assert.equal(top[0].rank, 1);
    assert.equal(top[0].badgeId, weeklyBadgeId(7));
    assert.equal(top[0].trophyId, weeklyTrophyId(7, 1));
    assert.equal(top[9].trophyId, weeklyTrophyId(7, 10));
    assert.ok(!JSON.stringify(top).includes('charm'));
    const sorted = [...entries].sort(compareWeeklyScores);
    assert.equal(sorted[0].accountId, 'a0');
  });

  it('stores best depth only', async () => {
    const store = new MemoryScoreStore();
    await store.submitWeekly({ accountId: 1, username: 'x', week: 1, board: 'solo', depth: 4 });
    await store.submitWeekly({ accountId: 1, username: 'x', week: 1, board: 'solo', depth: 3 });
    const rows = await store.listWeekly(1, 'solo');
    assert.equal(rows[0].depth, 4);
  });
});

describe('gauntlet run rewards', () => {
  it('records depth and conqueror placeholder on level 20 escape', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    let run = startGauntletRun({ seed: 1, players: 1 });
    run.index = 19;
    run.depth = 19;
    const game = {
      gauntletRun: run,
      monster: { kind: 'watcher' },
      player: { inventory: { slots: ['bottle'] } },
      wildcardIds: [],
    };
    const out = applyRunRewards(store, game, { escaped: true, seconds: 20 });
    assert.equal(out.summary.gauntlet.depth, 20);
    assert.equal(out.summary.gauntlet.won, true);
    assert.equal(out.summary.gauntlet.conqueror.badgeId, 'gauntlet_conqueror');
    assert.equal(store.stored().gauntlet.conqueror, true);
  });

  it('permadeath ends the run on a catch', () => {
    let run = startGauntletRun({ seed: 2, players: 1 });
    run = clearGauntletLevel(run, { escaped: false });
    assert.equal(run.ended, true);
    assert.equal(run.won, false);
  });
});

describe('gauntlet save and quit', () => {
  it('saves only between levels and resumes the same seed and remaining pool', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    let run = startGauntletRun({ seed: 7, players: 1 });
    assert.equal(canResumeGauntlet(run), false);
    assert.equal(persistableGauntletSave(run), null);

    const game = {
      gauntletRun: run,
      monster: { kind: run.levels[0].monster },
      player: { inventory: { slots: ['salt', 'flare'] }, battery: 0.6 },
      wildcardIds: [],
    };
    applyRunRewards(store, game, { escaped: true, seconds: 40 });
    const saved = store.stored().gauntletRun;
    assert.equal(canResumeGauntlet(saved), true);
    assert.equal(saved.seed, run.seed);
    assert.equal(saved.index, 1);
    assert.equal(saved.depth, 1);
    assert.deepEqual(saved.inventory, ['salt', 'flare']);
    assert.equal(saved.battery, 0.6);
    const pool = remainingGauntletPool(saved);
    assert.equal(pool.length, GAUNTLET_LEVELS - 1);
    assert.equal(pool[0].monster, run.levels[1].monster);
    assert.notEqual(pool[0].monster, run.levels[0].monster);
  });

  it('deletes the save on a wipe and a mid-level quit cannot be reloaded', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    let run = startGauntletRun({ seed: 8, players: 1 });
    run = markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true }));
    store.saveGauntletRun(persistableGauntletSave(run));
    assert.equal(canResumeGauntlet(store.stored().gauntletRun), true);

    const game = {
      gauntletRun: store.stored().gauntletRun,
      monster: { kind: 'watcher' },
      player: { inventory: { slots: ['salt'] } },
      wildcardIds: [],
    };
    applyRunRewards(store, game, { escaped: false, seconds: 12 });
    assert.equal(store.stored().gauntletRun, null);

    store.saveGauntletRun(persistableGauntletSave(run));
    store.saveGauntletRun(null);
    assert.equal(canResumeGauntlet(store.stored().gauntletRun), false);
    const quit = wipeGauntletOnDeath(run);
    assert.equal(quit.ended, true);
    assert.equal(canResumeGauntlet(quit), false);
  });

  it('stores the party and blocks Continue until that exact lobby is back', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    let run = startGauntletRun({
      seed: 9,
      players: 2,
      party: [{ id: 11, name: 'Ada' }, { id: 22, name: 'Bo' }],
    });
    run = markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true }));
    const saved = persistableGauntletSave(run);
    assert.deepEqual(saved.party.map((p) => p.name), ['Ada', 'Bo']);
    store.saveGauntletRun(saved);

    const solo = gauntletPartyCheck({ party: [{ id: 0, name: 'solo' }] }, []);
    assert.equal(solo.ok, true);
    assert.equal(solo.solo, true);

    const incomplete = gauntletPartyCheck(saved, [{ id: 11, name: 'Ada' }]);
    assert.equal(incomplete.ok, false);
    assert.equal(incomplete.missing.map((p) => p.name).join(), 'Bo');

    const stranger = gauntletPartyCheck(saved, [
      { id: 11, name: 'Ada' },
      { id: 99, name: 'Cy' },
    ]);
    assert.equal(stranger.ok, false);
    assert.ok(stranger.missing.some((p) => p.name === 'Bo'));
    assert.ok(stranger.extra.some((p) => p.name === 'Cy'));

    const sameIds = gauntletPartyCheck(saved, [
      { id: 11, name: 'Ada' },
      { id: 22, name: 'Bo' },
    ]);
    assert.equal(sameIds.ok, true);

    const newIdsSameNames = gauntletPartyCheck(saved, [
      { id: 101, name: 'Ada' },
      { id: 202, name: 'Bo' },
    ]);
    assert.equal(newIdsSameNames.ok, true);
  });

  it('starting a night drops the checkpoint so a reload cannot resume', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    let run = startGauntletRun({ seed: 11, players: 1 });
    run = markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true }));
    store.saveGauntletRun(persistableGauntletSave(run));
    assert.equal(canResumeGauntlet(store.stored().gauntletRun), true);
    const started = beginGauntletNight(store.stored().gauntletRun);
    store.saveGauntletRun(null);
    assert.equal(started.savedBetweenLevels, false);
    assert.equal(persistableGauntletSave(started), null);
    assert.equal(canResumeGauntlet(store.stored().gauntletRun), false);
    store.saveGauntletRun(started);
    assert.equal(store.stored().gauntletRun, null);
  });
});

describe('gauntlet safe room restock', () => {
  it('counts down 60s and offers restock controls', () => {
    let room = saferoomState({ depth: 1, inventory: ['salt'], battery: 0.4 });
    assert.equal(room.seconds, 60);
    assert.equal(room.secondsLeft, 60);
    assert.equal(room.restock, true);
    assert.deepEqual(room.offers, ['battery', 'bottle']);
    room = tickSaferoom(room, 15);
    assert.equal(room.secondsLeft, 45);
    room = tickSaferoom(room, 45);
    assert.equal(room.secondsLeft, 0);
    assert.equal(room.restock, false);
    assert.equal(room.restockOpen, true);
  });

  it('refills battery and lets the player take a restock item', () => {
    let run = { inventory: ['salt'], battery: 0.2 };
    run = restockBattery(run);
    assert.equal(run.battery, 1);
    run = restockTake(run, 'bottle');
    assert.deepEqual(run.inventory, ['salt', 'bottle']);
    run = restockTake(run, 'flare');
    assert.deepEqual(run.inventory, ['salt', 'bottle']);
  });

  it('Cold Stop skips restock on even nights', () => {
    assert.equal(restockAllowed({ depth: 1, modifiers: ['coldStop'] }), true);
    assert.equal(restockAllowed({ depth: 2, modifiers: ['coldStop'] }), false);
    const room = saferoomState({ depth: 2, modifiers: ['coldStop'] });
    assert.equal(room.restockOpen, false);
    assert.deepEqual(room.offers, []);
  });
});

describe('weekly modifiers and co-op gauntlet settings', () => {
  it('Crowded Night forces at least two strays when the cap allows', () => {
    const plan = generateGauntletRun(21, { weekly: true, modifiers: ['crowded'] });
    for (const lv of plan.levels) {
      if (lv.strayCap >= 2) assert.ok(lv.strays.length >= 2, 'level ' + lv.level);
    }
  });

  it('applies Thin Shelves, Restless, Fading Light and Blackout', () => {
    const game = {
      gauntletRun: { modifiers: ['thinShelves', 'restless', 'fadingLight', 'blackout', 'sharpEars'] },
      handicap: { players: 1, speedMul: 1, senseMul: 1, lootMul: 1, reviveSeconds: 3.2 },
      perkMods: {},
      player: { batteryDrainMul: 1, flashlightOn: true, flashlightLocked: false },
    };
    applyWeeklyHandicap(game);
    applyWeeklyPlayerMods(game);
    assert.equal(game.handicap.lootMul, 0.8);
    assert.ok(game.handicap.speedMul > 1);
    assert.equal(game.player.batteryDrainMul, 1.3);
    assert.equal(game.player.flashlightLocked, true);
    assert.equal(game.player.flashlightOn, false);
    assert.equal(game.perkMods.hearingMul, 1.15);
  });

  it('rebuilds a guest run from room settings and keeps party-size handicap', () => {
    let run = startGauntletRun({
      seed: 4, players: 2, party: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }],
    });
    run = markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true, deadIds: [2] }));
    const packed = gauntletRoomSettings(run);
    const guest = runFromGauntletSettings(packed);
    assert.equal(guest.seed, run.seed);
    assert.equal(guest.index, 1);
    assert.equal(guest.levels[1].monster, run.levels[1].monster);
    assert.equal(startingPlayerCount({ gauntletRun: guest, coop: { active: true, roster: [{ id: 1 }] } }), 2);
    assert.deepEqual(run.alive, [1]);
  });
});

describe('safe-room restock', () => {
  it('buys a shop item into carried inventory at the existing Marks price', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    const d = store.stored();
    d.marks = 200;
    d.xp = 0;
    store.save(d, { asStored: true });
    let run = startGauntletRun({ seed: 3, players: 1 });
    run = markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true }));
    run.inventory = ['bottle'];
    run.inventorySlots = 3;
    run.battery = 0.4;
    store.saveGauntletRun(persistableGauntletSave(run));
    const before = store.get().marks;
    const bought = restockBuyItem(store, store.get().gauntletRun, 'battery');
    assert.equal(bought.ok, true);
    assert.equal(bought.cost, SHOP_ITEMS.battery.marks);
    assert.deepEqual(store.get().gauntletRun.inventory, ['bottle', 'battery']);
    assert.equal(store.get().marks, before - SHOP_ITEMS.battery.marks);
    const filled = restockRefillBattery(store, store.get().gauntletRun);
    assert.equal(filled.ok, true);
    assert.equal(store.get().gauntletRun.battery, 1);
  });

  it('closes restock on weekly runs and on odd Cold Stop nights', () => {
    assert.equal(restockOpenForRun({ weekly: true, depth: 2 }).reason, 'weekly');
    assert.equal(restockOpenForRun({ weekly: false, depth: 1, modifiers: ['coldStop'] }).reason, 'coldStop');
    assert.equal(restockOpenForRun({ weekly: false, depth: 2, modifiers: ['coldStop'] }).ok, true);
  });
});
