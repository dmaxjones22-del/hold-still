// Background preload for gore props and co-op survivor gore clips when the setting is on.
import { loadGoreMapping, goreKillsForKind } from './goreMapping.js';
import { preloadGorePropFiles } from './goreProps.js';
import { loadCoopGoreKills } from './coopGoreKills.js';

let preloadPromise = Promise.resolve();
const loadedKinds = new Set();

/**
 * Warm gore assets without blocking boot (safe to call multiple times).
 * Extra mains each need their own prop subset, so kinds accumulate.
 * @param {string} monsterKind primary threat kind for prop subset
 */
export function preloadGoreAssets(monsterKind = 'watcher') {
  const kind = monsterKind || 'watcher';
  if (loadedKinds.has(kind)) return preloadPromise;
  loadedKinds.add(kind);
  preloadPromise = preloadPromise.then(async () => {
    await loadGoreMapping();
    const paths = [];
    for (const row of goreKillsForKind(kind)) {
      for (const ev of row.prop_events ?? []) {
        if (ev.file) paths.push(ev.file);
      }
    }
    await Promise.all([
      paths.length ? preloadGorePropFiles(paths) : Promise.resolve(),
      loadCoopGoreKills(),
    ]);
  }).catch((err) => {
    console.warn('[gore] preload failed', err);
    loadedKinds.delete(kind);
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