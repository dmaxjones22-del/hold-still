// Puts the loading screen up first, then loads the game behind it.
import { createUI } from '/ui/index.js';
import { ITEMS } from './inventory.js';
import { ProfileStore } from './progression/profile.js';
import { restoreSignedInSession } from './progression/accountSession.js';
import { DEFAULT_MAP, MAP_CHOICES, selectedMap } from './maps.js';
import { chapterById, isChapterReady } from './campaign/chapters.js';

const { showSource, sourceUrl } = window.HOLD_STILL_SITE ?? {};
const campaignChapter = Number(new URLSearchParams(location.search).get('campaign')) || 0;
const campaignSel = isChapterReady(campaignChapter) ? chapterById(campaignChapter) : null;
const ui = createUI({
  initialScreen: 'loading',
  selection: campaignSel
    ? { map: campaignSel.mapId, monster: campaignSel.monster, mission: campaignSel.mission, campaignChapter: campaignSel.id }
    : { map: selectedMap.id },
  maps: MAP_CHOICES,
  items: ITEMS,
  sourceUrl: showSource ? sourceUrl : null,
  mapImages: Object.fromEntries(MAP_CHOICES.map(({ id }) => [id, `/assets/maps/${id}.jpg`])),
});
const profile = new ProfileStore();
window.holdStillUI = ui;
window.holdStillProfile = profile;
ui.profile = profile;
// The UI is created before the profile exists, so load the saved look now.
ui.equippedCosmetics = profile.get().equippedCosmetics ?? {};
ui.appearanceColors = profile.get().appearanceColors ?? {};
ui.hungTrophies = profile.get().hungTrophies ?? {};
ui.equippedCharms = profile.get().equippedCharms ?? [];
ui.equippedLoadout = profile.get().equippedLoadout ?? [];
await restoreSignedInSession(profile, ui);
document.body.classList.add('new-ui');

try {
  ui.setLoading({ progress: 0.1, label: 'Loading the engine…' });
  await import('three');
  ui.setLoading({ progress: 0.4, label: 'Loading the game…' });
  await import('./game.js');
  ui.setLoading({ progress: 0.7, label: 'Building the map…' });
  await new Promise((resolve) => { setTimeout(resolve, 30); }); // building it blocks the page, so let that show first
  await import('./main.js');
} catch (error) {
  console.error(error);
  ui.setLoading({ progress: 0, label: 'Could not load the game. Reload to try again.' });
}
