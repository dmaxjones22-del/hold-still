import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CHAPTERS, CHAPTER_COUNT, BOSS_CHAPTERS, chapterById, selectionForChapter } from '../src/campaign/chapters.js';
import { mapIdForMonster, MAP_CHOICES, campaignBlurbForMap } from '../src/maps.js';
import {
  cleanCompletedChapters, isChapterUnlocked, markChapterComplete,
  freePlayUnlocks, shouldUnlockChapterOnResult,
} from '../src/campaign/progress.js';
import { handicapForPlayers, scaleStrayChance } from '../src/campaign/handicaps.js';
import { strayPolicyForChapter, EARLY_STRAY_POOL } from '../src/campaign/strays.js';
import { ProfileStore, applyMaxedProfile, keepStoredProgress, mergeProfiles } from '../src/progression/profile.js';
import { computePayout } from '../src/progression/payouts.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { PAYOUTS, MAX_LEVEL, levelFromTotalXp } from '../src/progression/config.js';
import { compatibleWildcards, rollWildcards } from '../src/monsters/wildcard.js';
const EXISTING_MAPS = new Set(MAP_CHOICES.map((m) => m.id));

describe('campaign chapters', () => {
  it('lists 20 chapters on live maps, with Grinner 10, Inquisitor 15, Wendigo 20', () => {
    assert.equal(CHAPTER_COUNT, 20);
    assert.equal(CHAPTERS.length, 20);
    assert.equal(CHAPTERS[0].monster, 'watcher');
    assert.equal(CHAPTERS[0].mission, 'fuses');
    assert.equal(CHAPTERS[9].monster, 'grinner');
    assert.equal(CHAPTERS[14].monster, 'inquisitor');
    assert.equal(CHAPTERS[19].monster, 'wendigo');
    assert.equal(CHAPTERS[19].mission, 'getaway');
    assert.deepEqual(BOSS_CHAPTERS, [10, 15, 20]);
    assert.equal(CHAPTERS[9].boss && CHAPTERS[14].boss && CHAPTERS[19].boss, true);
    assert.equal(CHAPTERS[11].extraItem, 'salt');
    assert.equal(CHAPTERS[9].extraItem, 'mirror');
    const missions = CHAPTERS.map((ch) => ch.mission);
    for (const id of new Set(missions)) {
      assert.equal(missions.filter((m) => m === id).length, 2, id);
    }
    const mains = CHAPTERS.map((ch) => ch.monster);
    assert.ok(mains.includes('lantern') && mains.includes('twins') && mains.includes('understudy'));
    assert.ok(!mains.includes('cold') && !mains.includes('tally') && !mains.includes('shuck'));
    for (const ch of CHAPTERS) {
      assert.ok(EXISTING_MAPS.has(ch.mapId), ch.id + ' map ' + ch.mapId);
      assert.equal(ch.mapId, mapIdForMonster(ch.monster));
      assert.equal(ch.boss, BOSS_CHAPTERS.includes(ch.id));
      const map = MAP_CHOICES.find((m) => m.id === ch.mapId);
      assert.equal(ch.mapBlurb, campaignBlurbForMap(ch.mapId));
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
    assert.equal(none.monsters.has('watcher'), false);
    assert.equal(none.missions.has('fuses'), false);
    const one = freePlayUnlocks({ completedChapters: [1] }, { unlockAll: false, maxed: false });
    assert.equal(one.monsters.has('watcher'), true);
    assert.equal(one.missions.has('fuses'), true);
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
    const game = { campaignChapter: 1, monster: { kind: 'watcher' }, player: {}, wildcardIds: [] };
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
    const mid = strayPolicyForChapter(5);
    assert.equal(mid.chance, 0.25);
    assert.equal(mid.max, 1);
    assert.deepEqual(mid.pool, [...EARLY_STRAY_POOL]);
    assert.equal(strayPolicyForChapter(9).chance, 0.35);
    assert.equal(strayPolicyForChapter(15).max, 2);
    assert.equal(strayPolicyForChapter(15).chance, 0.5);
    const early = compatibleWildcards('crawler', [], EARLY_STRAY_POOL);
    assert.ok(early.every((id) => EARLY_STRAY_POOL.includes(id)));
    const none = rollWildcards({
      mainId: 'watcher', max: 0, chance: 1, seed: 1, allowedPool: EARLY_STRAY_POOL,
    });
    assert.deepEqual(none.ids, []);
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
  it('points at the home map for that main', () => {
    assert.deepEqual(selectionForChapter(1), {
      campaignChapter: 1, map: mapIdForMonster('watcher'), monster: 'watcher', mission: 'fuses',
    });
    assert.equal(chapterById(0), null);
    assert.deepEqual(cleanCompletedChapters([1, 1, 99, 'x', 20]), [1, 20]);
  });
});
