import { CHAPTER_COUNT, CHAPTERS, chapterById } from './chapters.js';
import { maxedProfileEnabled, unlockAllEnabled } from '../progression/config.js';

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

export function isChapterUnlocked(profile, id, opts = {}) {
  const n = Math.floor(Number(id));
  if (n < 1 || n > CHAPTER_COUNT) return false;
  if (isCampaignUnlocked(profile, opts)) return true;
  if (n === 1) return true;
  const done = new Set(cleanCompletedChapters(profile?.completedChapters));
  return done.has(n) || done.has(n - 1);
}

export function markChapterComplete(completed, id) {
  return cleanCompletedChapters([...(completed ?? []), id]);
}

export function freePlayUnlocks(profile, opts = {}) {
  const openAll = isCampaignUnlocked(profile, opts);
  const done = new Set(cleanCompletedChapters(profile?.completedChapters));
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
