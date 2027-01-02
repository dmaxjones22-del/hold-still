import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dailyPlan, dailySeed, utcDateKey, DAILY_MAP_IDS, DAILY_REWARDS } from '../src/daily/day.js';
import { MAP_CHOICES, MONSTER_FOR_MAP } from '../src/maps.js';
import { GENERATORS } from '../src/maps/gen/index.js';
import { canScoreDaily, dailyAttemptForToday } from '../src/daily/attempt.js';
import { savePhoto, listPhotos, deletePhoto, resetMemoryGallery } from '../src/photos/gallery.js';
import { migrateProfile, mergeProfiles, ProfileStore } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { createRunStats } from '../src/progression/runStats.js';

describe('daily plan', () => {
  it('is stable for a UTC date and changes the next day', () => {
    const a = dailyPlan('2027-01-01');
    const b = dailyPlan('2027-01-01');
    const c = dailyPlan('2027-01-02');
    assert.deepEqual(a, b);
    assert.notEqual(a.seed, c.seed);
    assert.equal(a.date, '2027-01-01');
    assert.ok(a.seed >= 1);
    assert.ok(a.mapId);
    assert.ok(a.monster);
    assert.ok(a.mode);
  });

  it('hashes the UTC calendar day, not local time', () => {
    assert.equal(utcDateKey(Date.UTC(2027, 0, 1, 0, 0, 0)), '2027-01-01');
    assert.equal(utcDateKey(Date.UTC(2027, 0, 1, 23, 59, 59)), '2027-01-01');
    assert.equal(dailySeed('2027-01-01'), dailySeed('2027-01-01'));
  });

  it('pays Marks and XP on the scored daily run', () => {
    assert.ok(DAILY_REWARDS.scored.xp > 0);
    assert.ok(DAILY_REWARDS.scored.marks > 0);
    assert.equal(DAILY_REWARDS.photo, undefined);
  });

  it('picks a playable floor map and its home monster', () => {
    const playable = new Set(MAP_CHOICES.map((choice) => choice.id));
    assert.ok(DAILY_MAP_IDS.length >= 1);
    for (const id of DAILY_MAP_IDS) {
      assert.ok(playable.has(id), `${id} is in the Play map list`);
      assert.ok(GENERATORS[id], `${id} has a floor-map generator`);
      assert.equal(MONSTER_FOR_MAP[id], MAP_CHOICES.find((choice) => choice.id === id)?.monster);
    }
    for (let day = 1; day <= 40; day++) {
      const date = `2027-01-${String(day).padStart(2, '0')}`;
      if (day > 31) break;
      const plan = dailyPlan(date);
      assert.ok(DAILY_MAP_IDS.includes(plan.mapId), `${date} picked ${plan.mapId}`);
      assert.equal(plan.monster, MONSTER_FOR_MAP[plan.mapId]);
      const map = GENERATORS[plan.mapId](plan.seed);
      assert.equal(map.id, plan.mapId);
      assert.ok(Array.isArray(map.floors) && map.floors.length >= 1, `${plan.mapId} seed ${plan.seed} has floors`);
    }
  });
});

describe('daily attempt', () => {
  it('allows one scored attempt per UTC day', () => {
    assert.equal(canScoreDaily(null, '2027-01-01'), true);
    const used = dailyAttemptForToday({ date: '2027-01-01', scored: true }, '2027-01-01');
    assert.equal(used.scored, true);
    assert.equal(canScoreDaily(used, '2027-01-01'), false);
    assert.equal(canScoreDaily(used, '2027-01-02'), true);
  });
});

describe('photo gallery', () => {
  it('saves a gallery photo in the memory fallback', async () => {
    resetMemoryGallery();
    await savePhoto({ png: 'data:image/png;base64,aaa', thumb: 'data:image/jpeg;base64,bbb', monster: 'watcher' });
    const rows = await listPhotos();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].monster, 'watcher');
    assert.ok(rows[0].png.startsWith('data:image/png'));
    assert.equal(rows[0].score, undefined);
    await deletePhoto(rows[0].id);
    assert.equal((await listPhotos()).length, 0);
  });

  it('migrates dailyAttempt on old profiles', () => {
    const p = migrateProfile({ xp: 10 });
    assert.equal(p.dailyAttempt.scored, false);
    assert.equal(p.dailyAttempt.photoScore, undefined);
  });

  it('merges the scored daily attempt for the same UTC day', () => {
    const merged = mergeProfiles(
      { dailyAttempt: { date: '2027-01-01', scored: true, practice: 0 } },
      { dailyAttempt: { date: '2027-01-01', scored: false, practice: 2 } },
    );
    assert.equal(merged.dailyAttempt.scored, true);
    assert.equal(merged.dailyAttempt.practice, 2);
  });
});

describe('daily rewards', () => {
  function dailyGame(date = '2027-01-01') {
    return {
      daily: true,
      dailyPlan: { date },
      runStats: createRunStats(),
      monster: { kind: 'watcher' },
      player: {},
      wildcardIds: [],
    };
  }

  it('pays Marks and XP once, then treats later runs as practice', () => {
    const store = new ProfileStore();
    store.useMemory();
    const first = applyRunRewards(store, dailyGame(), { escaped: true, seconds: 40 });
    assert.equal(first.summary.daily.scored, true);
    assert.ok(first.payout.lines.some((line) => line.key === 'daily'));
    assert.ok(first.payout.lines.some((line) => line.key === 'dailyEscape'));
    assert.equal(store.stored().dailyAttempt.scored, true);

    const second = applyRunRewards(store, dailyGame(), { escaped: true, seconds: 30 });
    assert.equal(second.summary.daily.scored, false);
    assert.equal(second.summary.daily.practice, true);
    assert.equal(second.payout.lines.some((line) => line.key === 'daily'), false);
    assert.equal(store.stored().dailyAttempt.practice, 1);
  });
});
