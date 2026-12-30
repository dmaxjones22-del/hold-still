// Background preload for gore props and co-op survivor gore clips when the setting is on.
import { loadGoreMapping, goreKillsForKind } from './goreMapping.js';
import { preloadGorePropFiles } from './goreProps.js';
import { loadCoopGoreKills } from './coopGoreKills.js';

let preloadPromise = null;

/**
 * Warm gore assets without blocking boot (safe to call multiple times).
 * @param {string} monsterKind primary threat kind for prop subset
 */
export function preloadGoreAssets(monsterKind = 'watcher') {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    await loadGoreMapping();
    const paths = [];
    for (const row of goreKillsForKind(monsterKind)) {
      for (const ev of row.prop_events ?? []) {
        if (ev.file) paths.push(ev.file);
      }
    }
    await Promise.all([
      paths.length ? preloadGorePropFiles(paths) : Promise.resolve(),
      loadCoopGoreKills(),
    ]);
  })().catch((err) => {
    console.warn('[gore] preload failed', err);
    preloadPromise = null;
  });
  return preloadPromise;
}

export async function ensureGoreAssetsLoaded(monsterKind = 'watcher') {
  if (!goreSettingOn()) return;
  await preloadGoreAssets(monsterKind);
}

export function goreSettingOn() {
  if (typeof window === 'undefined') return true;
  return window.holdStillUI?.settings?.values?.gore !== false;
}