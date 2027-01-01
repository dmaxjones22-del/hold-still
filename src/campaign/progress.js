import { CHAPTER_COUNT, CHAPTERS, chapterById } from './chapters.js';
import { maxedProfileEnabled, unlockAllEnabled } from '../progression/config.js';
import { unlockedVariantIds } from '../monsters/families.js';
import { mapRetiredId } from '../monsters/disabledRoster.js';

/** Chapter table before the roster trim / reorder. Used once to snapshot Free Play unlocks. */
export const LEGACY_CHAPTER_UNLOCKS = Object.freeze([
  { id: 1, monster: 'watcher', mission: 'fuses' },
  { id: 2, monster: 'still', mission: 'keycard' },
  { id: 3, monster: 'moth', mission: 'supply' },
  { id: 4, monster: 'lullaby', mission: 'rescue' },
  { id: 5, monster: 'crawler', mission: 'evidence' },
  { id: 6, monster: 'taxidermist', mission: 'lockdown' },
  { id: 7, monster: 'rot', mission: 'beacons' },
  { id: 8, monster: 'mourner', mission: 'radio' },
  { id: 9, monster: 'echo', mission: 'getaway' },
  { id: 10, monster: 'grinner', mission: 'dawn' },
  { id: 11, monster: 'sleeper', mission: 'supply' },
  { id: 12, monster: 'wraith', mission: 'dawn' },
  { id: 13, monster: 'gashadokuro', mission: 'beacons' },
  { id: 14, monster: 'mimic', mission: 'rescue' },
  { id: 15, monster: 'inquisitor', mission: 'lockdown' },
  { id: 16, monster: 'twins', mission: 'evidence' },
  { id: 17, monster: 'understudy', mission: 'radio' },
  { id: 18, monster: 'lantern', mission: 'fuses' },
  { id: 19, monster: 'hollow', mission: 'keycard' },
  { id: 20, monster: 'wendigo', mission: 'getaway' },
]);

export function snapshotLegacyFreePlayUnlocks(profile) {
  const done = new Set(campaignUnion(profile));
  const monsters = [];
  const missions = [];
  const seenM = new Set();
  const seenS = new Set();
  for (const ch of LEGACY_CHAPTER_UNLOCKS) {
    if (!done.has(ch.id)) continue;
    const monster = mapRetiredId(ch.monster);
    if (!seenM.has(monster)) {
      seenM.add(monster);
      monsters.push(monster);
    }
    if (ch.monster !== monster && !seenM.has(ch.monster)) {
      seenM.add(ch.monster);
      monsters.push(ch.monster);
    }
    if (!seenS.has(ch.mission)) {
      seenS.add(ch.mission);
      missions.push(ch.mission);
    }
  }
  return { monsters, missions };
}

export function cleanFreePlayUnlockSnapshot(raw) {
  const monsters = [];
  const missions = [];
  const seenM = new Set();
  const seenS = new Set();
  for (const id of Array.isArray(raw?.monsters) ? raw.monsters : []) {
    if (typeof id !== 'string' || seenM.has(id)) continue;
    seenM.add(id);
    monsters.push(id);
  }
  for (const id of Array.isArray(raw?.missions) ? raw.missions : []) {
    if (typeof id !== 'string' || seenS.has(id)) continue;
    seenS.add(id);
    missions.push(id);
  }
  return { monsters, missions };
}

export function migrateRetiredGauntletRun(run) {
  if (!run || !Array.isArray(run.levels)) return run;
  const mapList = (ids) => {
    const out = [];
    const seen = new Set();
    for (const id of ids ?? []) {
      const mapped = mapRetiredId(id);
      if (!mapped || seen.has(mapped)) continue;
      seen.add(mapped);
      out.push(mapped);
    }
    return out;
  };
  return {
    ...run,
    levels: run.levels.map((level) => {
      if (!level || typeof level !== 'object') return level;
      const monster = mapRetiredId(level.monster);
      const extraMains = mapList(level.extraMains).filter((id) => id !== monster);
      const strays = mapList(level.strays);
      return {
        ...level,
        monster,
        extraMains,
        mains: [monster, ...extraMains],
        strays,
      };
    }),
  };
}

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
    const snap = cleanFreePlayUnlockSnapshot(profile?.freePlayUnlockSnapshot);
    for (const id of snap.monsters) {
      monsters.add(id);
      monsters.add(mapRetiredId(id));
    }
    for (const id of snap.missions) missions.add(id);
  }
  const parentChapterOf = (parent) => CHAPTERS.find((ch) => ch.monster === parent)?.id ?? null;
  for (const id of unlockedVariantIds(done, { role: 'main', openAll, parentChapterOf })) monsters.add(id);
  // Chapter 11 now teaches the Anesthetist. The Lullaby stays in Free Play once that chapter is cleared.
  if (openAll || done.has(11)) monsters.add('lullaby');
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
