import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extraMainSlotsForLevel, GAUNTLET_LEVELS, MAIN_IDS, rollExtraMainCount, strayCapForLevel,
  SAFE_ROOM_SECONDS,
} from '../src/gauntlet/config.js';
import { isFairCombo, unfairReasons } from '../src/gauntlet/fairness.js';
import { generateGauntletRun } from '../src/gauntlet/generate.js';
import { isGauntletUnlocked, startGauntletRun, clearGauntletLevel } from '../src/gauntlet/run.js';
import { weeklyFixedLoadout, weekNumber, weeklyRunPlan, weeklySeed, modifiersForWeek, WEEKLY_LOADOUT } from '../src/weekly/week.js';
import { awardTop10, compareWeeklyScores, weeklyBadgeId, weeklyTrophyId } from '../src/weekly/leaderboard.js';
import { MemoryScoreStore } from '../src/weekly/boardStore.js';
import { applyMaxedProfile, ProfileStore } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { PROFILE_VERSION } from '../src/progression/config.js';
import { estimateGauntletRun } from '../src/gauntlet/timing.js';
import { applyGauntletQuick, fusesNeededFor, GAUNTLET_DAWN_SECONDS } from '../src/gauntlet/quick.js';
import { clampDawnDuration } from '../src/modes/logic.js';

describe('gauntlet stray band caps', () => {
  it('rises from 21 after unique mains 1–20', () => {
    assert.equal(GAUNTLET_LEVELS, 50);
    assert.equal(SAFE_ROOM_SECONDS, 15);
    assert.equal(strayCapForLevel(1), 1);
    assert.equal(strayCapForLevel(20), 2);
    assert.equal(strayCapForLevel(21), 3);
    assert.equal(strayCapForLevel(30), 3);
    assert.equal(strayCapForLevel(31), 4);
    assert.equal(strayCapForLevel(40), 4);
    assert.equal(strayCapForLevel(41), 5);
    assert.equal(strayCapForLevel(50), 5);
  });
});

describe('extra main count chances', () => {
  it('unlocks 2nd from 25 and 3rd from about 40', () => {
    assert.equal(extraMainSlotsForLevel(24).slots, 0);
    assert.equal(extraMainSlotsForLevel(25).slots, 1);
    assert.ok(extraMainSlotsForLevel(25).chance < extraMainSlotsForLevel(39).chance);
    assert.equal(extraMainSlotsForLevel(40).slots, 2);
    assert.equal(extraMainSlotsForLevel(50).slots, 2);
    assert.equal(rollExtraMainCount(24, [0, 0, 0, 0]), 0);
    assert.equal(rollExtraMainCount(25, [0, 0, 0, 0]), 1);
    assert.equal(rollExtraMainCount(40, [0, 0, 0, 0]), 2);
  });
});

describe('fairness table', () => {
  it('blocks contradicting sight rules, moth+darkness, and sole-counter strays', () => {
    assert.ok(unfairReasons(['still', 'grinner'], []).includes('sight-conflict'));
    assert.equal(isFairCombo(['still', 'grinner'], [], 'fuses', { after80: false }), false);
    assert.ok(unfairReasons(['moth'], ['sleeper']).includes('moth-darkness'));
    assert.ok(unfairReasons(['still'], ['collector']).includes('stray-counters-sole-item'));
  });

  it('generated 50-night runs stay fair throughout', () => {
    const plan = generateGauntletRun('fair-check-seed');
    assert.equal(plan.levels.length, 50);
    for (const lv of plan.levels) {
      assert.equal(isFairCombo(lv.mains, lv.strays, lv.mission, { after80: false }), true, 'level ' + lv.level);
      assert.ok(lv.strays.length <= lv.strayCap);
    }
  });
});

describe('gauntlet generation', () => {
  it('is deterministic and unique mains for 1–20 with no immediate repeats later', () => {
    const a = generateGauntletRun('same-seed');
    const b = generateGauntletRun('same-seed');
    assert.deepEqual(a.levels, b.levels);
    assert.equal(a.levels.length, GAUNTLET_LEVELS);
    const first = a.levels.slice(0, 20).map((l) => l.monster);
    assert.equal(new Set(first).size, 20);
    assert.equal(first.length, MAIN_IDS.length);
    for (let i = 1; i < a.levels.length; i++) {
      assert.notEqual(a.levels[i].monster, a.levels[i - 1].monster);
      assert.notEqual(a.levels[i].mapId, a.levels[i - 1].mapId);
      assert.notEqual(a.levels[i].mission, a.levels[i - 1].mission);
    }
    const lv50 = a.levels[49];
    assert.ok(lv50.mains.length <= 3);
    assert.ok(lv50.mains.length >= 1);
  });

  it('unlocks only after campaign 20', () => {
    assert.equal(isGauntletUnlocked({ completedChapters: [] }, { unlockAll: false, maxed: false }), false);
    assert.equal(isGauntletUnlocked({ completedChapters: [20] }, { unlockAll: false, maxed: false }), true);
    const done = Array.from({ length: 20 }, (_, i) => i + 1);
    assert.equal(isGauntletUnlocked({ completedChapters: done }, { unlockAll: false, maxed: false }), true);
  });
});

describe('gauntlet quick missions', () => {
  it('cuts counts and allows a 90s dawn', () => {
    const game = { gauntletLevel: { level: 1 }, handicap: {} };
    applyGauntletQuick(game);
    assert.equal(fusesNeededFor(game), 1);
    assert.equal(game.handicap.dawnSeconds, GAUNTLET_DAWN_SECONDS);
    assert.equal(clampDawnDuration(GAUNTLET_DAWN_SECONDS, { allowShort: true }), GAUNTLET_DAWN_SECONDS);
    assert.ok(clampDawnDuration(GAUNTLET_DAWN_SECONDS) >= 360);
  });
});

describe('gauntlet timing', () => {
  it('slow full run stays under 2 hours', () => {
    const est = estimateGauntletRun();
    assert.ok(est.slow.totalSeconds < 2 * 3600, String(est.slow.totalSeconds));
    assert.ok(est.slow.totalMinutes < 120);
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
  it('records depth and conqueror placeholder on level 50 escape', () => {
    const store = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
    store.useMemory();
    let run = startGauntletRun({ seed: 1, players: 1 });
    run.index = 49;
    run.depth = 49;
    const game = {
      gauntletRun: run,
      monster: { kind: 'watcher' },
      player: { inventory: { slots: ['bottle'] } },
      wildcardIds: [],
    };
    const out = applyRunRewards(store, game, { escaped: true, seconds: 20 });
    assert.equal(out.summary.gauntlet.depth, 50);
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
