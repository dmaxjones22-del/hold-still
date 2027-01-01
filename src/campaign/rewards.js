// Campaign completion rewards. Cosmetic only: no stat boosts.
import { CAMPAIGN_FINALE } from './chapters.js';
import { campaignCompletion } from './progress.js';

export const CAMPAIGN_JACKET = Object.freeze({
  id: 'first_light_jacket',
  name: 'First Light',
  slot: 'jacket',
  file: 'campaign/first_light_jacket.glb',
});

export const CAMPAIGN_FLASHLIGHT = Object.freeze({
  id: 'old_reliable_flashlight',
  name: 'Old Reliable',
  slot: 'torch',
  file: 'campaign/old_reliable_flashlight.glb',
  beamColor: 0xfff0dc,
});

export const LEGACY_CAMPAIGN_COSMETIC_IDS = Object.freeze({
  firstLightJacket: 'first_light_jacket',
  oldReliable: 'old_reliable_flashlight',
});

export const CAMPAIGN_TITLE = 'Survivor';

export const CAMPAIGN_BADGES = Object.freeze({
  campaign_solo: { id: 'campaign_solo', name: 'Campaign Solo' },
  campaign_coop: { id: 'campaign_coop', name: 'Campaign Co-op' },
});

export const CAMPAIGN_COSMETIC_IDS = Object.freeze([CAMPAIGN_JACKET.id, CAMPAIGN_FLASHLIGHT.id]);

export function emptyCampaignRewards() {
  return { granted: false, title: '', badges: [] };
}

export function cleanCampaignRewards(raw) {
  const base = emptyCampaignRewards();
  const allowed = new Set(Object.keys(CAMPAIGN_BADGES));
  const badges = [];
  for (const rawId of Array.isArray(raw?.badges) ? raw.badges : []) {
    const id = rawId === 'campaign_complete' ? 'campaign_solo' : rawId;
    if (allowed.has(id) && !badges.includes(id)) badges.push(id);
  }
  base.badges = badges;
  base.title = raw?.title === CAMPAIGN_TITLE ? CAMPAIGN_TITLE : '';
  base.granted = raw?.granted === true;
  return base;
}

function addUnique(list, id) {
  if (!id || list.includes(id)) return;
  list.push(id);
}

export function campaignFinished(profile) {
  const done = campaignCompletion(profile);
  return done.solo || done.coop || (profile?.completedChapters ?? []).includes(CAMPAIGN_FINALE);
}

/** Grant completion cosmetics once. Safe to call again. Does not invent a co-op badge. */
export function reconcileCampaignRewards(profile) {
  const rewards = cleanCampaignRewards(profile.campaignRewards);
  if (!campaignFinished(profile)) {
    profile.campaignRewards = rewards;
    return profile;
  }
  const cosmetics = [...(profile.unlockedCosmetics ?? [])];
  addUnique(cosmetics, CAMPAIGN_JACKET.id);
  addUnique(cosmetics, CAMPAIGN_FLASHLIGHT.id);
  const done = campaignCompletion(profile);
  if (done.solo || (!done.coop && (profile.completedChapters ?? []).includes(CAMPAIGN_FINALE))) {
    addUnique(rewards.badges, 'campaign_solo');
  }
  if (done.coop) addUnique(rewards.badges, 'campaign_coop');
  rewards.title = CAMPAIGN_TITLE;
  rewards.granted = true;
  profile.unlockedCosmetics = cosmetics;
  profile.campaignRewards = rewards;
  return profile;
}

export function grantCampaignCompletion(store) {
  if (!store) return null;
  const d = store.stored();
  if (!campaignFinished(d)) return d.campaignRewards ?? emptyCampaignRewards();
  reconcileCampaignRewards(d);
  store.save(d, { asStored: true });
  return d.campaignRewards;
}

/** Drop campaign cosmetics the stored clear cannot justify, unless the cloud save already had them. */
export function sanitizeCampaignRewards(incoming, existing = null) {
  const next = incoming;
  const had = existing ?? { unlockedCosmetics: [], completedChapters: [], campaignRewards: {} };
  const finished = campaignFinished(next) || campaignFinished(had);
  const keep = (id) => {
    if (!CAMPAIGN_COSMETIC_IDS.includes(id)) return true;
    if ((had.unlockedCosmetics ?? []).includes(id)) return true;
    return finished;
  };
  next.unlockedCosmetics = (next.unlockedCosmetics ?? []).filter(keep);
  const rewards = cleanCampaignRewards(next.campaignRewards);
  if (!finished && had.campaignRewards?.title !== CAMPAIGN_TITLE) {
    rewards.title = '';
    rewards.granted = false;
    rewards.badges = rewards.badges.filter((id) => (had.campaignRewards?.badges ?? []).includes(id));
  }
  if (!finished && !(had.campaignRewards?.badges ?? []).includes('campaign_coop')) {
    rewards.badges = rewards.badges.filter((id) => id !== 'campaign_coop');
  }
  next.campaignRewards = rewards;
  return next;
}

export function leaderboardTitles(profile) {
  const titles = [];
  if (profile?.campaignRewards?.title === CAMPAIGN_TITLE || campaignFinished(profile)) titles.push(CAMPAIGN_TITLE);
  if (profile?.gauntlet?.title === 'Unbroken') titles.push('Unbroken');
  return titles;
}
