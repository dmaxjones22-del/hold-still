import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CHAPTERS, CHAPTER_COUNT, BOSS_CHAPTERS, chapterById, selectionForChapter } from '../src/campaign/chapters.js';
import { MAP_CHOICES, campaignBlurbForMap } from '../src/maps.js';
import {
  cleanCompletedChapters, isChapterUnlocked, markChapterComplete,
  freePlayUnlocks, shouldUnlockChapterOnResult,
} from '../src/campaign/progress.js';
import { handicapForPlayers, scaleStrayChance } from '../src/campaign/handicaps.js';
import {
  strayPolicyForChapter, EARLY_STRAY_POOL, CHAPTER5_STRAY_POOL, CHAPTER6_STRAY_POOL,
  EASY_STRAY_POOL, LATE_STRAY_POOL,
} from '../src/campaign/strays.js';
import { migrateProfile } from '../src/progression/profile.js';
import { ProfileStore, applyMaxedProfile, keepStoredProgress, mergeProfiles } from '../src/progression/profile.js';
import { computePayout } from '../src/progression/payouts.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { PAYOUTS, MAX_LEVEL, levelFromTotalXp } from '../src/progression/config.js';
import { compatibleWildcards, rollWildcards } from '../src/monsters/wildcard.js';
const EXISTING_MAPS = new Set(MAP_CHOICES.map((m) => m.id));

describe('campaign chapters', () => {
  it('lists 20 chapters on the original map slots, easy-first, with Twins 10, Inquisitor 15, Wendigo 20', () => {
    assert.equal(CHAPTER_COUNT, 20);
    assert.equal(CHAPTERS.length, 20);
    assert.equal(CHAPTERS[0].monster, 'patientzero');
    assert.equal(CHAPTERS[18].monster, 'hollow');
    assert.match(CHAPTERS[0].teaches, /hold still/i);
    assert.match(CHAPTERS[0].teaches, /rise/i);
    assert.match(CHAPTERS[18].teaches, /Hold still/);
    assert.equal(CHAPTERS[0].mission, 'fuses');
    assert.equal(CHAPTERS[0].mapId, 'original');
    assert.equal(CHAPTERS[9].monster, 'twins');
    assert.equal(CHAPTERS[14].monster, 'inquisitor');
    assert.equal(CHAPTERS[19].monster, 'wendigo');
    assert.equal(CHAPTERS[19].mission, 'getaway');
    assert.deepEqual(CHAPTERS.map((ch) => ch.mapId), [
      'original', 'garden', 'lighthouse', 'orphanage', 'apartments', 'museum', 'farm', 'cemetery',
      'subway', 'carnival', 'hospital', 'asylum', 'village', 'school', 'warehouse', 'moor',
      'lodge', 'flooded', 'mine', 'forest',
    ]);
    assert.deepEqual(BOSS_CHAPTERS, [10, 15, 20]);
    assert.equal(CHAPTERS[9].boss && CHAPTERS[14].boss && CHAPTERS[19].boss, true);
    assert.equal(CHAPTERS[10].monster, 'anesthetist');
    assert.equal(CHAPTERS[10].mapId, 'hospital');
    assert.match(CHAPTERS[10].teaches, /Leave rooms filled with sleeping gas/);
    assert.equal(CHAPTERS[10].extraItem, null);
    assert.match(CHAPTERS[10].story, /Leave those rooms/);
    assert.equal(CHAPTERS[11].extraItem, 'salt');
    assert.equal(CHAPTERS[8].extraItem, 'mirror');
    const missions = CHAPTERS.map((ch) => ch.mission);
    for (const id of new Set(missions)) {
      assert.equal(missions.filter((m) => m === id).length, 2, id);
    }
    const mains = CHAPTERS.map((ch) => ch.monster);
    assert.ok(mains.includes('lantern') && mains.includes('twins') && mains.includes('understudy'));
    assert.ok(!mains.includes('cold') && !mains.includes('tally') && !mains.includes('shuck') && !mains.includes('watcher'));
    assert.match(CHAPTERS[9].teaches, /Watcher twin/);
    assert.match(CHAPTERS[5].teaches, /lockers and routes/);
    assert.doesNotMatch(CHAPTERS[15].teaches, /glimpse marks you/);
    assert.doesNotMatch(CHAPTERS[16].teaches, /Hold your breath/);
    assert.equal(CHAPTERS[1].monster, 'moth');
    assert.match(CHAPTERS[1].story, /light|beam/i);
    assert.doesNotMatch(CHAPTERS[1].story, /look away/i);
    assert.equal(CHAPTERS[8].monster, 'grinner');
    assert.match(CHAPTERS[8].story, /look/i);
    assert.doesNotMatch(CHAPTERS[8].story, /footsteps/i);
    assert.equal(CHAPTERS[12].monster, 'lantern');
    assert.match(CHAPTERS[12].story, /light|fires|dark/i);
    assert.doesNotMatch(CHAPTERS[12].story, /giant/i);
    for (const ch of CHAPTERS) {
      assert.ok(EXISTING_MAPS.has(ch.mapId), ch.id + ' map ' + ch.mapId);
      assert.equal(ch.boss, BOSS_CHAPTERS.includes(ch.id));
      const map = MAP_CHOICES.find((m) => m.id === ch.mapId);
      assert.equal(ch.mapBlurb, campaignBlurbForMap(ch.mapId, ch.monster));
      assert.ok(ch.mapBlurb.includes(map.name), ch.id + ' blurb names ' + map.name);
      assert.ok(ch.mapBlurb.length <= 80, ch.id + ' blurb length ' + ch.mapBlurb.length);
    }
  });
});

describe('campaign unlock rules', () => {
  it('unlocks chapter 1 always, then the next after a clear', () => {
    const fresh = { completedChapters: [] };
    assert.equal(isChapterUnlocked(fresh, 1, { unlockAll: false, maxed: false }), true);
    assert.equal(isChapterUnlocked(fresh, 2, { unlockAll: false, maxed: false }), false);
    const after1 = { completedChapters: markChapterComplete([], 1) };
    assert.equal(isChapterUnlocked(after1, 2, { unlockAll: false, maxed: false }), true);
    assert.equal(isChapterUnlocked(after1, 3, { unlockAll: false, maxed: false }), false);
    const skipped = { completedChapters: [10] };
    assert.equal(isChapterUnlocked(skipped, 10, { unlockAll: false, maxed: false }), true);
    assert.equal(isChapterUnlocked(skipped, 11, { unlockAll: false, maxed: false }), true);
    assert.equal(isChapterUnlocked(skipped, 9, { unlockAll: false, maxed: false }), false);
  });

  it('unlocks monster and mode in free play only after that chapter is beaten', () => {
    const none = freePlayUnlocks({ completedChapters: [] }, { unlockAll: false, maxed: false });
    assert.equal(none.monsters.has('patientzero'), false);
    assert.equal(none.missions.has('fuses'), false);
    const one = freePlayUnlocks({ completedChapters: [1] }, { unlockAll: false, maxed: false });
    assert.equal(one.monsters.has('patientzero'), true);
    assert.equal(one.monsters.has('hollow'), false);
    assert.equal(one.missions.has('fuses'), true);
    const nineteen = freePlayUnlocks({ completedChapters: [19] }, { unlockAll: false, maxed: false });
    assert.equal(nineteen.monsters.has('hollow'), true);
    assert.equal(one.monsters.has('still'), false);
    assert.equal(one.mapsOpen, true);
  });

  it('saves chapter progress on the profile and merges guest plus account', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.completeCampaignChapter(1);
    store.completeCampaignChapter(1);
    assert.deepEqual(store.get().completedChapters, [1]);
    assert.deepEqual(store.get().campaignProgress.solo, [1]);
    store.completeCampaignChapter(3);
    assert.deepEqual(store.get().completedChapters, [1, 3]);
    store.completeCampaignChapter(1, { coop: true });
    assert.deepEqual(store.get().campaignProgress.coop, [1]);
    assert.equal(isChapterUnlocked(store.get(), 2, { unlockAll: false, maxed: false, mode: 'coop' }), true);
    assert.equal(isChapterUnlocked(store.get(), 4, { unlockAll: false, maxed: false, mode: 'solo' }), true);
    assert.equal(isChapterUnlocked(store.get(), 2, { unlockAll: false, maxed: false, mode: 'solo' }), true);
    const merged = mergeProfiles({ completedChapters: [1, 2] }, { completedChapters: [5] });
    assert.deepEqual(merged.completedChapters, [1, 2, 5]);
  });

  it('TEST_MAXED_PROFILE overlay unlocks every chapter', () => {
    const view = applyMaxedProfile({ xp: 0, marks: 0, completedChapters: [] });
    assert.equal(view.completedChapters.length, 20);
    assert.equal(isChapterUnlocked(view, 20, { unlockAll: false, maxed: false }), true);
    const written = keepStoredProgress(view, { xp: 10, marks: 4, completedChapters: [1] });
    assert.deepEqual(written.completedChapters, [1]);
    assert.equal(levelFromTotalXp(view.xp), MAX_LEVEL);
  });

  it('a co-op team escape unlocks the chapter for a dead teammate', () => {
    assert.equal(shouldUnlockChapterOnResult({ escaped: true, coop: true }), true);
    assert.equal(shouldUnlockChapterOnResult({ escaped: false, coop: true }), false);
    const store = new ProfileStore();
    store.useMemory();
    const game = { campaignChapter: 1, monster: { kind: 'hollow' }, player: {}, wildcardIds: [] };
    const out = applyRunRewards(store, game, { escaped: true, seconds: 40 });
    assert.deepEqual(store.get().completedChapters, [1]);
    assert.ok(out.payout.lines.some((l) => l.key === 'firstClear'));
    assert.equal(out.payout.lines.find((l) => l.key === 'firstClear').xp, PAYOUTS.firstClearChapter.xp);
    const again = applyRunRewards(store, game, { escaped: true, seconds: 40 });
    assert.ok(!again.payout.lines.some((l) => l.key === 'firstClear'));
  });
});

describe('co-op handicaps', () => {
  it('scales about 5% per extra player', () => {
    const one = handicapForPlayers(1);
    const two = handicapForPlayers(2);
    const three = handicapForPlayers(3);
    const four = handicapForPlayers(4);
    assert.equal(one.speedMul, 1);
    assert.equal(two.speedMul, 1.05);
    assert.equal(three.speedMul, 1.1);
    assert.equal(four.speedMul, 1.15);
    assert.equal(four.senseMul, 1.15);
    assert.equal(four.lootMul, 0.85);
    assert.equal(four.objectiveMul, 1.15);
    assert.equal(four.reviveSeconds, 3.68);
    assert.equal(two.reviveSeconds, 3.36);
    assert.equal(three.reviveSeconds, 3.52);
    assert.equal(four.strayChanceMul, 1.15);
    assert.equal(four.salvageMul, 1.12);
    assert.equal(one.evidenceNeeded, 5);
    assert.equal(three.evidenceNeeded, 6);
    assert.equal(four.evidenceNeeded, 6);
    assert.equal(three.supplyNeeded, 4);
    assert.equal(four.supplyNeeded, 5);
    assert.equal(four.dawnSeconds, 483);
    assert.equal(scaleStrayChance(0.35, 1.15), 0.35 * 1.15);
    assert.equal(scaleStrayChance(1, 1.15), 1);
  });
});

describe('campaign strays', () => {
  it('starts Strays at chapter 5 with the early pool, then opens up', () => {
    assert.deepEqual(strayPolicyForChapter(4), { chance: 0, max: 0, pool: null });
    // Settings can turn Strays off; chapter policy still forces its own roll.
    assert.equal(strayPolicyForChapter(5).max, 1);
    assert.equal(strayPolicyForChapter(5).chance, 0.25);
    const ch5 = strayPolicyForChapter(5);
    assert.equal(ch5.chance, 0.25);
    assert.equal(ch5.max, 1);
    assert.deepEqual(ch5.pool, [...CHAPTER5_STRAY_POOL]);
    assert.deepEqual(strayPolicyForChapter(6).pool, [...CHAPTER6_STRAY_POOL]);
    assert.deepEqual(strayPolicyForChapter(8).pool, [...EASY_STRAY_POOL]);
    assert.ok(!strayPolicyForChapter(8).pool.includes('hunger'));
    assert.ok(!strayPolicyForChapter(11).pool.includes('warden'));
    assert.ok(strayPolicyForChapter(12).pool.includes('hunger'));
    assert.ok(strayPolicyForChapter(12).pool.includes('warden'));
    assert.equal(strayPolicyForChapter(9).chance, 0.35);
    assert.equal(strayPolicyForChapter(15).max, 2);
    assert.equal(strayPolicyForChapter(15).chance, 0.5);
    assert.deepEqual(strayPolicyForChapter(15).pool, [...LATE_STRAY_POOL]);
    const early = compatibleWildcards('crawler', [], EARLY_STRAY_POOL);
    assert.ok(early.every((id) => EARLY_STRAY_POOL.includes(id)));
    const none = rollWildcards({
      mainId: 'hollow', max: 0, chance: 1, seed: 1, allowedPool: EARLY_STRAY_POOL,
    });
    assert.deepEqual(none.ids, []);
  });

  it('keeps campaign Stray rates near the listed chapter chance', () => {
    const sample = (chapterId, mapId, missionId, mainId) => {
      const policy = strayPolicyForChapter(chapterId);
      let hits = 0;
      const N = 800;
      for (let seed = 1; seed <= N; seed++) {
        const { ids } = rollWildcards({
          mainId, mapId, missionId, max: policy.max, chance: policy.chance, seed,
          allowedPool: policy.pool,
        });
        if (ids.length) hits += 1;
      }
      return hits / N;
    };
    const ch8 = sample(8, 'cemetery', 'radio', 'taxidermist');
    assert.ok(ch8 > 0.18 && ch8 < 0.32, `ch8 stray rate ${ch8}`);
    const late = sample(16, 'moor', 'keycard', 'crawler');
    assert.ok(late > 0.40 && late < 0.62, `late stray rate ${late}`);
  });

  it('snapshots old Free Play unlocks so a reorder never takes them away', () => {
    const migrated = migrateProfile({ completedChapters: [1, 2], campaignProgress: { solo: [1, 2], coop: [] } });
    assert.equal(migrated.rosterTrimMigrated, true);
    assert.ok(migrated.freePlayUnlockSnapshot.monsters.includes('hollow'));
    assert.ok(migrated.freePlayUnlockSnapshot.monsters.includes('still'));
    const unlocks = freePlayUnlocks(migrated, { unlockAll: false, maxed: false });
    assert.equal(unlocks.monsters.has('hollow'), true);
    assert.equal(unlocks.monsters.has('still'), true);
    assert.equal(unlocks.missions.has('fuses'), true);
    assert.equal(unlocks.missions.has('keycard'), true);
  });
});

describe('campaign payout', () => {
  it('adds first-clear XP and Marks on top of the usual escape payout', () => {
    const payout = computePayout({ escaped: true, firstClearChapter: true, seconds: 10 });
    assert.ok(payout.lines.some((l) => l.key === 'firstClear'));
    assert.ok(payout.xp >= PAYOUTS.firstClearChapter.xp + PAYOUTS.escapeBonus.xp);
  });
});

describe('chapter selection', () => {
  it('points at the chapter map slot', () => {
    assert.deepEqual(selectionForChapter(1), {
      campaignChapter: 1, map: 'original', monster: 'patientzero', mission: 'fuses',
    });
    assert.equal(chapterById(0), null);
    assert.deepEqual(cleanCompletedChapters([1, 1, 99, 'x', 20, 28]), [1, 20, 28]);
  });
});
