// Puts the loading screen up first, then loads the game behind it.
import { createUI } from '/ui/index.js';
import { ITEMS } from './inventory.js';
import { DEFAULT_MAP, MAP_CHOICES, selectedMap } from './maps.js';

const { showSource, sourceUrl } = window.HOLD_STILL_SITE ?? {};
const ui = createUI({
  initialScreen: 'loading',
  selection: { map: selectedMap?.id ?? DEFAULT_MAP },
  maps: MAP_CHOICES,
  items: ITEMS,
  sourceUrl: showSource ? sourceUrl : null,
  mapImages: Object.fromEntries(MAP_CHOICES.map(({ id }) => [id, `/assets/maps/${id}.jpg`])),
});
window.holdStillUI = ui;
document.body.classList.add('new-ui');

try {
  ui.setLoading({ progress: 0.1, label: 'Loading the engine…' });
  await import('three');
  ui.setLoading({ progress: 0.35, label: 'Loading figures…' });
  const { preloadCharacterModels } = await import('./models/glbCache.js');
  await preloadCharacterModels((p) => ui.setLoading({ progress: 0.35 + p * 0.12, label: 'Loading figures…' }));
  ui.setLoading({ progress: 0.48, label: 'Loading the game…' });
  await import('./game.js');
  ui.setLoading({ progress: 0.7, label: 'Building the map…' });
  await new Promise((resolve) => { setTimeout(resolve, 30); }); // building it blocks the page, so let that show first
  await import('./main.js');
} catch (error) {
  console.error(error);
  ui.setLoading({ progress: 0, label: 'Could not load the game. Reload to try again.' });
}
