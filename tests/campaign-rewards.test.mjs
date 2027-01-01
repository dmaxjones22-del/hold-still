import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProfileStore, migrateProfile } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import {
  grantCampaignCompletion, sanitizeCampaignRewards, CAMPAIGN_TITLE, leaderboardTitles,
} from '../src/campaign/rewards.js';
import { COSMETICS } from '../src/cosmetics.js';
import { buildPerkModifiers } from '../src/perks.js';

function store() {
  const s = new ProfileStore({ storage: { getItem() { return null; }, setItem() {} } });
  s.useMemory();
  return s;
}

describe('campaign completion rewards', () => {
  it('grants First Light, Old Reliable, Survivor, and the completion badge once', () => {
    const s = store();
    s.completeCampaignChapter(20);
    grantCampaignCompletion(s, { coop: false });
    const first = s.stored();
    assert.ok(first.unlockedCosmetics.includes('firstLightJacket'));
    assert.ok(first.unlockedCosmetics.includes('oldReliable'));
    assert.equal(first.campaignRewards.title, CAMPAIGN_TITLE);
    assert.deepEqual(first.campaignRewards.badges, ['campaign_complete']);
    assert.equal(COSMETICS.firstLightJacket.placeholder, true);
    assert.equal(COSMETICS.oldReliable.placeholder, true);
    assert.equal(COSMETICS.oldReliable.beamColor, 0xffe2b8);
    grantCampaignCompletion(s, { coop: false });
    assert.equal(s.stored().unlockedCosmetics.filter((id) => id === 'firstLightJacket').length, 1);
    assert.equal(buildPerkModifiers([]).maxStaminaMul, 1);
  });

  it('adds the co-op badge when chapter 20 is finished in a party', () => {
    const s = store();
    const game = {
      campaignChapter: 20,
      coop: { active: true, roster: [{ id: 1 }, { id: 2 }] },
      monster: { kind: 'wendigo' },
      player: { inventory: { slots: [] } },
      wildcardIds: [],
    };
    applyRunRewards(s, game, { escaped: true, seconds: 40 });
    const p = s.stored();
    assert.ok(p.completedChapters.includes(20));
    assert.ok(p.campaignRewards.badges.includes('campaign_complete'));
    assert.ok(p.campaignRewards.badges.includes('campaign_coop'));
  });

  it('migrates a profile that already finished the campaign', () => {
    const migrated = migrateProfile({ completedChapters: [20] });
    assert.ok(migrated.unlockedCosmetics.includes('firstLightJacket'));
    assert.ok(migrated.unlockedCosmetics.includes('oldReliable'));
    assert.equal(migrated.campaignRewards.title, 'Survivor');
    assert.ok(migrated.campaignRewards.badges.includes('campaign_complete'));
    assert.equal(migrated.campaignRewards.badges.includes('campaign_coop'), false);
    assert.deepEqual(leaderboardTitles(migrated), ['Survivor']);
  });

  it('strips campaign cosmetics when chapter 20 is not finished', () => {
    const clean = sanitizeCampaignRewards({
      unlockedCosmetics: ['firstLightJacket', 'oldReliable'],
      completedChapters: [3],
      campaignRewards: { granted: true, title: 'Survivor', badges: ['campaign_complete', 'campaign_coop'] },
    }, { unlockedCosmetics: [], completedChapters: [3], campaignRewards: {} });
    assert.equal(clean.unlockedCosmetics.includes('firstLightJacket'), false);
    assert.equal(clean.unlockedCosmetics.includes('oldReliable'), false);
    assert.equal(clean.campaignRewards.title, '');
  });
});
