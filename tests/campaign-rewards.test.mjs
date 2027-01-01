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
    grantCampaignCompletion(s);
    const first = s.stored();
    assert.ok(first.unlockedCosmetics.includes('first_light_jacket'));
    assert.ok(first.unlockedCosmetics.includes('old_reliable_flashlight'));
    assert.equal(first.campaignRewards.title, CAMPAIGN_TITLE);
    assert.deepEqual(first.campaignRewards.badges, ['campaign_solo']);
    assert.equal(first.campaignProgress.solo.includes(20), true);
    assert.equal(first.campaignProgress.coop.includes(20), false);
    assert.equal(COSMETICS.first_light_jacket.file, 'campaign/first_light_jacket.glb');
    assert.equal(COSMETICS.old_reliable_flashlight.file, 'campaign/old_reliable_flashlight.glb');
    assert.equal(COSMETICS.old_reliable_flashlight.beamColor, 0xfff0dc);
    grantCampaignCompletion(s);
    assert.equal(s.stored().unlockedCosmetics.filter((id) => id === 'first_light_jacket').length, 1);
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
    assert.ok(p.campaignProgress.coop.includes(20));
    assert.equal(p.campaignProgress.solo.includes(20), false);
    assert.ok(p.campaignRewards.badges.includes('campaign_coop'));
    assert.equal(p.campaignRewards.badges.includes('campaign_solo'), false);
    assert.ok(p.unlockedCosmetics.includes('first_light_jacket'));
  });

  it('migrates a profile that already finished the campaign', () => {
    const migrated = migrateProfile({ completedChapters: [20] });
    assert.ok(migrated.unlockedCosmetics.includes('first_light_jacket'));
    assert.ok(migrated.unlockedCosmetics.includes('old_reliable_flashlight'));
    assert.equal(migrated.campaignRewards.title, 'Survivor');
    assert.ok(migrated.campaignRewards.badges.includes('campaign_solo'));
    assert.equal(migrated.campaignRewards.badges.includes('campaign_coop'), false);
    assert.deepEqual(migrated.campaignProgress.solo, [20]);
    assert.deepEqual(migrated.campaignProgress.coop, []);
    assert.deepEqual(leaderboardTitles(migrated), ['Survivor']);
  });

  it('strips campaign cosmetics when chapter 20 is not finished', () => {
    const clean = sanitizeCampaignRewards({
      unlockedCosmetics: ['first_light_jacket', 'old_reliable_flashlight'],
      completedChapters: [3],
      campaignRewards: { granted: true, title: 'Survivor', badges: ['campaign_solo', 'campaign_coop'] },
    }, { unlockedCosmetics: [], completedChapters: [3], campaignRewards: {} });
    assert.equal(clean.unlockedCosmetics.includes('first_light_jacket'), false);
    assert.equal(clean.unlockedCosmetics.includes('old_reliable_flashlight'), false);
    assert.equal(clean.campaignRewards.title, '');
  });

  it('does not grant the cosmetics again when the other track finishes later', () => {
    const s = store();
    s.completeCampaignChapter(20, { coop: false });
    grantCampaignCompletion(s);
    const marks = s.stored().unlockedCosmetics.filter((id) => id === 'first_light_jacket' || id === 'old_reliable_flashlight').length;
    s.completeCampaignChapter(20, { coop: true });
    grantCampaignCompletion(s);
    const later = s.stored();
    assert.equal(later.unlockedCosmetics.filter((id) => id === 'first_light_jacket' || id === 'old_reliable_flashlight').length, marks);
    assert.ok(later.campaignRewards.badges.includes('campaign_solo'));
    assert.ok(later.campaignRewards.badges.includes('campaign_coop'));
  });
});
