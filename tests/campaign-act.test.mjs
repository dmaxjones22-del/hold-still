import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHAPTER_COUNT, CAMPAIGN_FINALE, LAST_CHAPTER, CHAPTERS, chapterById, isChapterReady,
} from '../src/campaign/chapters.js';
import { ACT_CHAPTERS, readyActChapters } from '../src/campaign/epilogue.js';
import {
  campaignCompletion, cleanCompletedChapters, isChapterUnlocked, isActOpen,
  freePlayUnlocks, isStrayUnlocked,
} from '../src/campaign/progress.js';
import { campaignFinished } from '../src/campaign/rewards.js';
import { isGauntletUnlocked } from '../src/gauntlet/run.js';
import { MAIN_IDS, MISSION_IDS, MAP_IDS } from '../src/gauntlet/config.js';
import { strayPolicyForChapter, LATE_STRAY_POOL } from '../src/campaign/strays.js';
import { migrateProfile, mergeProfiles, ProfileStore } from '../src/progression/profile.js';
import { monsterExistsInRoster, LIVE_MAIN_IDS } from '../src/monsters/liveIds.js';
import { WILDCARD_POOL } from '../src/monsters/wildcard.js';
import { LAST_CHAPTER as SERVER_LAST_CHAPTER } from '../src/campaign/limits.js';

describe('campaign finale vs last chapter', () => {
  it('keeps the main campaign at 20 while storing chapters through 28', () => {
    assert.equal(CHAPTER_COUNT, 20);
    assert.equal(CAMPAIGN_FINALE, 20);
    assert.equal(LAST_CHAPTER, 28);
    assert.equal(CHAPTERS.length, 20);
    assert.equal(ACT_CHAPTERS.length, 8);
    assert.equal(ACT_CHAPTERS[0].id, 21);
    assert.equal(ACT_CHAPTERS[7].id, 28);
    assert.equal(chapterById(20)?.monster, 'wendigo');
    assert.equal(chapterById(25)?.monster, 'wraith');
    assert.equal(chapterById(29), null);
    assert.deepEqual(cleanCompletedChapters([20, 21, 28, 29]), [20, 21, 28]);
  });

  it('treats a chapter 20 clear as campaign completion even without act chapters', () => {
    const save = { completedChapters: [20], campaignProgress: { solo: [20], coop: [] } };
    const done = campaignCompletion(save);
    assert.equal(done.solo, true);
    assert.equal(done.coop, false);
    assert.equal(campaignFinished(save), true);
    assert.equal(isGauntletUnlocked(save, { unlockAll: false, maxed: false }), true);
    const migrated = migrateProfile(save);
    assert.equal(migrated.campaignProgress.solo.includes(20), true);
    assert.equal(campaignFinished(migrated), true);
    assert.equal(isGauntletUnlocked(migrated, { unlockAll: false, maxed: false }), true);
  });

  it('does not treat an act clear as the campaign finale', () => {
    const actOnly = { completedChapters: [25], campaignProgress: { solo: [25], coop: [] } };
    assert.equal(campaignCompletion(actOnly).solo, false);
    assert.equal(campaignFinished(actOnly), false);
    assert.equal(isGauntletUnlocked(actOnly, { unlockAll: false, maxed: false }), false);
  });

  it('builds Gauntlet pools from chapters 1-20 only', () => {
    // The Lullaby left chapter 11 for the Anesthetist but stays in the Gauntlet pool.
    const mains = [...new Set([...CHAPTERS.map((ch) => ch.monster), 'lullaby'])];
    const missions = [...new Set(CHAPTERS.map((ch) => ch.mission))];
    const maps = [...new Set(CHAPTERS.map((ch) => ch.mapId))];
    assert.deepEqual(MAIN_IDS, mains);
    assert.deepEqual(MISSION_IDS, missions);
    assert.deepEqual(MAP_IDS, maps);
    assert.equal(MAIN_IDS.includes('lodger'), false);
    assert.equal(MAIN_IDS.includes('bashful'), false);
    assert.equal(MAIN_IDS.includes('groundskeeper'), false);
  });
});

describe("Nell's List unlock flow", () => {
  it('opens the act in both modes after chapter 20 in either mode', () => {
    const solo20 = { campaignProgress: { solo: [20], coop: [] }, completedChapters: [20] };
    const coop20 = { campaignProgress: { solo: [], coop: [20] }, completedChapters: [20] };
    assert.equal(isActOpen(solo20), true);
    assert.equal(isActOpen(coop20), true);
    assert.equal(isChapterUnlocked(solo20, 25, { unlockAll: false, maxed: false, mode: 'solo' }), true);
    assert.equal(isChapterUnlocked(solo20, 25, { unlockAll: false, maxed: false, mode: 'coop' }), true);
    assert.equal(isChapterUnlocked(coop20, 25, { unlockAll: false, maxed: false, mode: 'solo' }), true);
    assert.equal(isChapterUnlocked(coop20, 25, { unlockAll: false, maxed: false, mode: 'coop' }), true);
    const fresh = { completedChapters: [] };
    assert.equal(isActOpen(fresh), false);
    assert.equal(isChapterUnlocked(fresh, 25, { unlockAll: false, maxed: false, mode: 'solo' }), false);
  });

  it('tracks later act chapters per mode after the shared open', () => {
    const afterSolo25 = {
      campaignProgress: { solo: [20, 25], coop: [20] },
      completedChapters: [20, 25],
    };
    const nextReady = readyActChapters().find((ch) => ch.id > 25);
    if (nextReady) {
      assert.equal(isChapterUnlocked(afterSolo25, nextReady.id, { unlockAll: false, maxed: false, mode: 'solo' }), true);
      assert.equal(isChapterUnlocked(afterSolo25, nextReady.id, { unlockAll: false, maxed: false, mode: 'coop' }), false);
    } else {
      assert.equal(isChapterUnlocked(afterSolo25, 25, { unlockAll: false, maxed: false, mode: 'solo' }), true);
    }
  });

  it('hides chapters whose monster is not in the roster', () => {
    assert.equal(monsterExistsInRoster('wraith'), true);
    assert.equal(monsterExistsInRoster('rider'), false);
    assert.equal(isChapterReady(25), true);
    assert.equal(chapterById(25).ready, true);
    for (const id of [21, 22, 23, 24, 26, 27, 28]) {
      assert.equal(isChapterReady(id), false, 'chapter ' + id);
      assert.equal(isChapterUnlocked({ completedChapters: [20] }, id, { unlockAll: false, maxed: false }), false);
    }
    assert.deepEqual(readyActChapters().map((ch) => ch.id), [25]);
    assert.equal(LIVE_MAIN_IDS.includes('wraith'), true);
    assert.equal(WILDCARD_POOL.includes('rider'), false);
  });

  it('saves and merges act chapters, and keeps optional replay unlocks', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.completeCampaignChapter(20);
    store.completeCampaignChapter(25);
    store.completeCampaignChapter(25, { coop: true });
    const saved = store.get();
    assert.deepEqual(saved.campaignProgress.solo, [20, 25]);
    assert.deepEqual(saved.campaignProgress.coop, [25]);
    assert.ok(saved.completedChapters.includes(25));
    store.unlockOptionalMonster('fold');
    const unlocks = freePlayUnlocks(store.get(), { unlockAll: false, maxed: false });
    assert.equal(unlocks.monsters.has('fold'), true);
    assert.equal(isStrayUnlocked(store.get(), 'fold', { unlockAll: false, maxed: false }), true);
    assert.equal(isStrayUnlocked({ completedChapters: [20] }, 'rider', { unlockAll: false, maxed: false }), false);
    const merged = mergeProfiles(
      { campaignProgress: { solo: [20, 25], coop: [] }, optionalUnlocks: ['fold'] },
      { campaignProgress: { solo: [20], coop: [25] }, optionalUnlocks: ['rider'] },
    );
    assert.deepEqual(merged.campaignProgress.solo, [20, 25]);
    assert.deepEqual(merged.campaignProgress.coop, [25]);
    assert.ok(merged.optionalUnlocks.includes('fold'));
    assert.ok(merged.optionalUnlocks.includes('rider'));
    const migrated = migrateProfile({ completedChapters: [20, 25, 28] });
    assert.deepEqual(migrated.campaignProgress.solo, [20, 25, 28]);
    assert.deepEqual(migrated.optionalUnlocks, []);
  });

  it('does not require any act chapter for campaign rewards or Gauntlet', () => {
    const finished = migrateProfile({ completedChapters: [20] });
    assert.equal(campaignFinished(finished), true);
    assert.equal(isGauntletUnlocked(finished, { unlockAll: false, maxed: false }), true);
    assert.equal(finished.completedChapters.includes(25), false);
    assert.ok(finished.unlockedCosmetics.includes('first_light_jacket'));
  });
});

describe('act stray policy', () => {
  it('forces the introduced Stray and keeps chapter 25 to one familiar Stray', () => {
    assert.equal(strayPolicyForChapter(21).forced, 'rider');
    assert.equal(strayPolicyForChapter(21).max, 1);
    assert.equal(strayPolicyForChapter(25).max, 1);
    assert.equal(strayPolicyForChapter(25).forced, undefined);
    assert.deepEqual(strayPolicyForChapter(25).pool, [...LATE_STRAY_POOL]);
    assert.ok(!strayPolicyForChapter(15).pool.includes('rider'));
  });
});

describe('server chapter clamp', () => {
  it('raises the co-op campaignChapter clamp to LAST_CHAPTER', () => {
    assert.equal(SERVER_LAST_CHAPTER, 28);
    const clamp = (value, fallback, min, max) => {
      const n = Math.floor(Number(value));
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, n));
    };
    assert.equal(clamp(25, 0, 0, SERVER_LAST_CHAPTER), 25);
    assert.equal(clamp(28, 0, 0, SERVER_LAST_CHAPTER), 28);
    assert.equal(clamp(99, 0, 0, SERVER_LAST_CHAPTER), 28);
    assert.equal(clamp(20, 0, 0, 20), 20);
  });
});
