import { CHAPTER_COUNT, CHAPTERS, chapterById } from './chapters.js';
import { maxedProfileEnabled, unlockAllEnabled } from '../progression/config.js';
import { unlockedVariantIds } from '../monsters/families.js';

export { CHAPTER_COUNT, CHAPTERS, chapterById };

export function cleanCompletedChapters(src) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(src) ? src : []) {
    const n = Math.floor(Number(raw));
    if (!Number.isInteger(n) || n < 1 || n > CHAPTER_COUNT || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  out.sort((a, b) => a - b);
  return out;
}

export function isCampaignUnlocked(profile, { unlockAll = unlockAllEnabled(), maxed = maxedProfileEnabled() } = {}) {
  return !!(unlockAll || maxed);
}

export function emptyCampaignProgress() {
  return { solo: [], coop: [] };
}

export function cleanCampaignProgress(raw, legacyCompleted = []) {
  const base = emptyCampaignProgress();
  const src = raw && typeof raw === 'object' ? raw : null;
  if (src && (cleanCompletedChapters(src.solo).length || cleanCompletedChapters(src.coop).length)) {
    base.solo = cleanCompletedChapters(src.solo);
    base.coop = cleanCompletedChapters(src.coop);
    return base;
  }
  // Older saves stored one list and did not record solo vs co-op. Those clears migrate to solo.
  base.solo = cleanCompletedChapters(legacyCompleted);
  return base;
}

export function campaignChaptersFor(profile, mode = 'solo') {
  const progress = cleanCampaignProgress(profile?.campaignProgress, profile?.completedChapters);
  return mode === 'coop' ? progress.coop : progress.solo;
}

export function campaignUnion(profile) {
  const progress = cleanCampaignProgress(profile?.campaignProgress, profile?.completedChapters);
  return cleanCompletedChapters([...(profile?.completedChapters ?? []), ...progress.solo, ...progress.coop]);
}

export function campaignCompletion(profile) {
  const progress = cleanCampaignProgress(profile?.campaignProgress, profile?.completedChapters);
  return {
    solo: progress.solo.includes(CHAPTER_COUNT),
    coop: progress.coop.includes(CHAPTER_COUNT),
    soloChapters: progress.solo,
    coopChapters: progress.coop,
  };
}

export function isChapterUnlocked(profile, id, opts = {}) {
  const n = Math.floor(Number(id));
  if (n < 1 || n > CHAPTER_COUNT) return false;
  if (isCampaignUnlocked(profile, opts)) return true;
  if (n === 1) return true;
  const mode = opts.mode === 'coop' ? 'coop' : opts.mode === 'solo' ? 'solo' : null;
  const done = new Set(mode ? campaignChaptersFor(profile, mode) : campaignUnion(profile));
  return done.has(n) || done.has(n - 1);
}

export function markChapterComplete(completed, id) {
  return cleanCompletedChapters([...(completed ?? []), id]);
}

export function freePlayUnlocks(profile, opts = {}) {
  const openAll = isCampaignUnlocked(profile, opts);
  const done = new Set(campaignUnion(profile));
  const monsters = new Set();
  const missions = new Set();
  if (openAll) {
    for (const ch of CHAPTERS) {
      monsters.add(ch.monster);
      missions.add(ch.mission);
    }
  } else {
    for (const ch of CHAPTERS) {
      if (!done.has(ch.id)) continue;
      monsters.add(ch.monster);
      missions.add(ch.mission);
    }
  }
  const parentChapterOf = (parent) => CHAPTERS.find((ch) => ch.monster === parent)?.id ?? null;
  for (const id of unlockedVariantIds(done, { role: 'main', openAll, parentChapterOf })) monsters.add(id);
  return { monsters, missions, mapsOpen: true };
}

export function isMonsterUnlocked(profile, monsterId, opts = {}) {
  return freePlayUnlocks(profile, opts).monsters.has(monsterId);
}

export function isMissionUnlocked(profile, missionId, opts = {}) {
  return freePlayUnlocks(profile, opts).missions.has(missionId);
}

/** Team escape (anyone got out) counts for every starter, including the dead. */
export function shouldUnlockChapterOnResult(result) {
  return !!(result && result.escaped);
}
