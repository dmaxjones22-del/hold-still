import {
  FREE_PERKS,
  MAX_LEVEL,
  MAXED_PROFILE_MARKS,
  PROFILE_STORAGE_KEY,
  PROFILE_VERSION,
  SHOP_ITEMS,
  levelFromTotalXp,
  levelUpMarks,
  maxedProfileEnabled,
  totalXpForLevel,
} from './config.js';
import { CHARMS, cleanCharmId } from '../charms.js';
import { CHALLENGES } from './challenges.js';
import { PERKS } from '../perks.js';
import { isFlashlight, itemInPlay } from '../inventory.js';
import {
  COSMETIC_IDS,
  cleanEquippedCosmetics, cleanUnlockedCosmetics, clampEquippedCosmetics, mergeCosmetics,
  cleanAppearanceColors,
} from '../cosmetics.js';
import { cleanHungTrophies, maxedCleanEscapes, mergeCleanEscapes, mergeHungTrophies } from '../trophies.js';
import {
  CHAPTER_COUNT, campaignUnion, cleanCampaignProgress, cleanCompletedChapters,
  cleanFreePlayUnlockSnapshot, cleanOptionalUnlocks, migrateRetiredGauntletRun, snapshotLegacyFreePlayUnlocks,
} from '../campaign/progress.js';
import { cleanGauntletStats, emptyGauntletStats, persistableGauntletSave, recordGauntletDepth } from '../gauntlet/run.js';
import { LEGACY_GAUNTLET_IDS, reconcileGauntletUnlocks, sanitizeGauntletRewards } from '../gauntlet/rewards.js';
import { emptyCampaignRewards, reconcileCampaignRewards, sanitizeCampaignRewards, cleanCampaignRewards } from '../campaign/rewards.js';
import { cleanJournal, emptyJournal, mergeJournal, unlockJournal } from '../journal.js';
import { cleanDailyAttempt } from '../daily/attempt.js';

export const SHOP_ITEM_IDS = new Set(Object.keys(SHOP_ITEMS));
export const CHARM_ID_SET = new Set(Object.keys(CHARMS));
export const PERK_ID_SET = new Set(Object.keys(PERKS));
export const CHALLENGE_ID_SET = new Set(Object.keys(CHALLENGES));

function defaultProfile() {
  return {
    version: PROFILE_VERSION,
    xp: 0,
    marks: 0,
    unlockedPerks: [...FREE_PERKS],
    unlockedCharms: [],
    equippedCharms: [],
    completedChallenges: [],
    firstEscapes: {},
    stash: {},
    equippedLoadout: [],
    unlockedCosmetics: [],
    equippedCosmetics: {},
    appearanceColors: {},
    cleanEscapes: {},
    hungTrophies: {},
    completedChapters: [],
    campaignProgress: { solo: [], coop: [] },
    optionalUnlocks: [],
    freePlayUnlockSnapshot: { monsters: [], missions: [] },
    rosterTrimMigrated: false,
    patientZeroChapterMigrated: false,
    campaignRewards: emptyCampaignRewards(),
    gauntlet: emptyGauntletStats(),
    gauntletRun: null,
    weeklyBadges: [],
    weeklyTrophies: [],
    journal: emptyJournal(),
    dailyAttempt: { date: '', scored: false, practice: 0 },
    stats: {
      runs: 0,
      escapes: 0,
      deaths: 0,
      monstersStunned: 0,
      teammatesRevived: 0,
      straysRemoved: 0,
      straysPleased: 0,
      bestEscapeSeconds: null,
    },
  };
}

function cleanStash(src) {
  const out = {};
  if (!src || typeof src !== 'object') return out;
  for (const [key, val] of Object.entries(src)) {
    if (!SHOP_ITEM_IDS.has(key)) continue;
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) out[key] = Math.min(999, Math.floor(n));
  }
  return out;
}

function cleanIdList(src, allowed, max = 64) {
  const out = [];
  const seen = new Set();
  for (const id of Array.isArray(src) ? src : []) {
    if (!allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

export function migrateProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const incomingVersion = Number(raw.version) || 0;
  const p = { ...base, ...raw };
  p.version = PROFILE_VERSION;
  p.xp = Math.max(0, Number(p.xp) || 0);
  p.marks = Math.max(0, Number(p.marks) || 0);
  let perkIds = Array.isArray(p.unlockedPerks) ? [...p.unlockedPerks] : [];
  if (incomingVersion < 4) {
    perkIds = perkIds.map((id) => (id === 'steadyHands' ? 'sureSwing' : id));
  }
  perkIds = perkIds.map((id) => LEGACY_GAUNTLET_IDS[id] ?? id);
  if (Array.isArray(p.unlockedCharms)) {
    p.unlockedCharms = p.unlockedCharms.map((id) => LEGACY_GAUNTLET_IDS[id] ?? id);
  }
  if (Array.isArray(p.equippedCharms)) {
    p.equippedCharms = p.equippedCharms.map((id) => LEGACY_GAUNTLET_IDS[id] ?? id);
  }
  if (Array.isArray(p.unlockedCosmetics)) {
    p.unlockedCosmetics = p.unlockedCosmetics.map((id) => LEGACY_GAUNTLET_IDS[id] ?? id);
  }
  if (p.equippedCosmetics && typeof p.equippedCosmetics === 'object') {
    const equipped = { ...p.equippedCosmetics };
    for (const [slot, id] of Object.entries(equipped)) {
      if (LEGACY_GAUNTLET_IDS[id]) equipped[slot] = LEGACY_GAUNTLET_IDS[id];
    }
    p.equippedCosmetics = equipped;
  }
  const perks = new Set([...FREE_PERKS, ...cleanIdList(perkIds, PERK_ID_SET)]);
  p.unlockedPerks = [...perks];
  p.unlockedCharms = cleanIdList(p.unlockedCharms, CHARM_ID_SET);
  p.equippedCharms = cleanIdList(p.equippedCharms, CHARM_ID_SET, 2)
    .filter((id) => p.unlockedCharms.includes(id));
  p.completedChallenges = cleanIdList(p.completedChallenges, CHALLENGE_ID_SET);
  const fe = p.firstEscapes && typeof p.firstEscapes === 'object' ? p.firstEscapes : {};
  p.firstEscapes = {};
  for (const [k, v] of Object.entries(fe)) {
    if (v) p.firstEscapes[k] = true;
  }
  p.stash = cleanStash(p.stash);
  if (p.stash && typeof p.stash === 'object') delete p.stash.flashlight;
  const loadoutIds = (Array.isArray(p.equippedLoadout) ? p.equippedLoadout : [])
    .filter((id) => !isFlashlight(id) && SHOP_ITEM_IDS.has(id) && itemInPlay(id));
  const seenLoadout = new Set();
  p.equippedLoadout = [];
  for (const id of loadoutIds) {
    if (seenLoadout.has(id)) continue;
    seenLoadout.add(id);
    p.equippedLoadout.push(id);
    if (p.equippedLoadout.length >= 2) break;
  }
  p.unlockedCosmetics = cleanUnlockedCosmetics(p.unlockedCosmetics);
  p.equippedCosmetics = clampEquippedCosmetics(
    { ...p, level: levelFromTotalXp(p.xp) },
    cleanEquippedCosmetics(p.equippedCosmetics),
  );
  p.appearanceColors = cleanAppearanceColors(p.appearanceColors, p.equippedCosmetics);
  const ce = p.cleanEscapes && typeof p.cleanEscapes === 'object' ? p.cleanEscapes : {};
  p.cleanEscapes = {};
  for (const [k, v] of Object.entries(ce)) {
    const n = Math.max(0, Math.floor(Number(v) || 0));
    if (n) p.cleanEscapes[k] = n;
  }
  p.hungTrophies = cleanHungTrophies(p.hungTrophies);
  p.campaignProgress = cleanCampaignProgress(p.campaignProgress, p.completedChapters);
  p.completedChapters = campaignUnion(p);
  p.optionalUnlocks = cleanOptionalUnlocks(p.optionalUnlocks);
  if (!p.rosterTrimMigrated) {
    p.freePlayUnlockSnapshot = snapshotLegacyFreePlayUnlocks(p);
    p.rosterTrimMigrated = true;
  } else {
    p.freePlayUnlockSnapshot = cleanFreePlayUnlockSnapshot(p.freePlayUnlockSnapshot);
  }
  if (!p.patientZeroChapterMigrated) {
    // Chapter 1 used to be the Hollow. Anyone who already beat it keeps that Free Play unlock.
    if (campaignUnion(p).includes(1)) {
      const snap = cleanFreePlayUnlockSnapshot(p.freePlayUnlockSnapshot);
      if (!snap.monsters.includes('hollow')) snap.monsters.push('hollow');
      p.freePlayUnlockSnapshot = snap;
    }
    p.patientZeroChapterMigrated = true;
  }
  p.gauntlet = cleanGauntletStats(p.gauntlet);
  p.gauntletRun = persistableGauntletSave(migrateRetiredGauntletRun(p.gauntletRun));
  reconcileGauntletUnlocks(p);
  sanitizeGauntletRewards(p);
  p.campaignRewards = cleanCampaignRewards(p.campaignRewards);
  reconcileCampaignRewards(p);
  sanitizeCampaignRewards(p);
  p.unlockedCosmetics = cleanUnlockedCosmetics(p.unlockedCosmetics);
  p.equippedCosmetics = clampEquippedCosmetics({ ...p, level: levelFromTotalXp(p.xp) }, p.equippedCosmetics);
  p.weeklyBadges = Array.isArray(p.weeklyBadges) ? p.weeklyBadges.map(String).slice(0, 200) : [];
  p.weeklyTrophies = Array.isArray(p.weeklyTrophies) ? p.weeklyTrophies.map(String).slice(0, 200) : [];
  p.journal = cleanJournal(p.journal);
  p.dailyAttempt = cleanDailyAttempt(p.dailyAttempt);
  const s = p.stats && typeof p.stats === 'object' ? p.stats : {};
  p.stats = {
    runs: Math.max(0, Number(s.runs) || 0),
    escapes: Math.max(0, Number(s.escapes) || 0),
    deaths: Math.max(0, Number(s.deaths) || 0),
    monstersStunned: Math.max(0, Number(s.monstersStunned) || 0),
    teammatesRevived: Math.max(0, Number(s.teammatesRevived) || 0),
    straysRemoved: Math.max(0, Number(s.straysRemoved) || 0),
    straysPleased: Math.max(0, Number(s.straysPleased) || 0),
    bestEscapeSeconds: typeof s.bestEscapeSeconds === 'number' ? s.bestEscapeSeconds : null,
  };
  return p;
}

/** In-memory view while TEST_MAXED_PROFILE is on. Does not mutate `profile`. */
export function applyMaxedProfile(profile) {
  const p = migrateProfile(profile);
  p.xp = totalXpForLevel(MAX_LEVEL);
  p.marks = Math.max(p.marks, MAXED_PROFILE_MARKS);
  p.unlockedPerks = [...PERK_ID_SET];
  p.unlockedCharms = [...CHARM_ID_SET];
  p.unlockedCosmetics = cleanUnlockedCosmetics([...COSMETIC_IDS]);
  p.completedChallenges = [...CHALLENGE_ID_SET];
  p.cleanEscapes = maxedCleanEscapes();
  p.completedChapters = cleanCompletedChapters(Array.from({ length: CHAPTER_COUNT }, (_, i) => i + 1));
  p.campaignProgress = { solo: [...p.completedChapters], coop: [...p.completedChapters] };
  p.gauntlet = cleanGauntletStats({ ...p.gauntlet, conqueror: p.gauntlet?.conqueror });
  p.equippedCosmetics = clampEquippedCosmetics({ ...p, level: MAX_LEVEL }, p.equippedCosmetics);
  p.appearanceColors = cleanAppearanceColors(p.appearanceColors, p.equippedCosmetics);
  return p;
}

/** Keep stored XP / unlocks when a maxed view is written back. */
export function keepStoredProgress(incoming, stored) {
  const next = migrateProfile(incoming);
  const real = migrateProfile(stored);
  next.xp = real.xp;
  next.marks = real.marks;
  next.unlockedPerks = real.unlockedPerks;
  next.unlockedCharms = real.unlockedCharms;
  next.unlockedCosmetics = real.unlockedCosmetics;
  next.completedChallenges = real.completedChallenges;
  next.firstEscapes = real.firstEscapes;
  next.cleanEscapes = real.cleanEscapes;
  next.completedChapters = real.completedChapters;
  next.campaignProgress = real.campaignProgress;
  next.optionalUnlocks = real.optionalUnlocks;
  next.freePlayUnlockSnapshot = real.freePlayUnlockSnapshot;
  next.rosterTrimMigrated = real.rosterTrimMigrated;
  next.patientZeroChapterMigrated = real.patientZeroChapterMigrated;
  next.campaignRewards = real.campaignRewards;
  next.gauntlet = real.gauntlet;
  next.gauntletRun = real.gauntletRun;
  next.weeklyBadges = real.weeklyBadges;
  next.weeklyTrophies = real.weeklyTrophies;
  next.journal = real.journal;
  next.dailyAttempt = real.dailyAttempt;
  return next;
}

/** Combine guest local progress with a server profile after first sign-in. */
export function mergeProfiles(local, remote) {
  const a = migrateProfile(local);
  const b = migrateProfile(remote);
  const stash = { ...b.stash };
  for (const [key, count] of Object.entries(a.stash ?? {})) {
    stash[key] = Math.max(stash[key] || 0, count);
  }
  const stats = { ...b.stats };
  for (const key of Object.keys(stats)) {
    if (key === 'bestEscapeSeconds') {
      const left = a.stats.bestEscapeSeconds;
      const right = b.stats.bestEscapeSeconds;
      if (typeof left === 'number' && typeof right === 'number') stats.bestEscapeSeconds = Math.min(left, right);
      else stats.bestEscapeSeconds = left ?? right ?? null;
    } else {
      stats[key] = Math.max(Number(a.stats[key]) || 0, Number(b.stats[key]) || 0);
    }
  }
  const firstEscapes = { ...b.firstEscapes };
  for (const k of Object.keys(a.firstEscapes ?? {})) firstEscapes[k] = true;
  return migrateProfile({
    xp: Math.max(a.xp, b.xp),
    marks: Math.max(a.marks, b.marks),
    unlockedPerks: [...new Set([...a.unlockedPerks, ...b.unlockedPerks])],
    unlockedCharms: [...new Set([...a.unlockedCharms, ...b.unlockedCharms])],
    equippedCharms: a.equippedCharms?.length ? a.equippedCharms : b.equippedCharms,
    completedChallenges: [...new Set([...a.completedChallenges, ...b.completedChallenges])],
    firstEscapes,
    stash,
    equippedLoadout: a.equippedLoadout?.length ? a.equippedLoadout : b.equippedLoadout,
    ...mergeCosmetics(a, b),
    appearanceColors: Object.keys(a.appearanceColors ?? {}).length ? a.appearanceColors : b.appearanceColors,
    cleanEscapes: mergeCleanEscapes(a.cleanEscapes, b.cleanEscapes),
    hungTrophies: mergeHungTrophies(a.hungTrophies, b.hungTrophies),
    campaignProgress: {
      solo: cleanCompletedChapters([...(a.campaignProgress?.solo ?? []), ...(b.campaignProgress?.solo ?? [])]),
      coop: cleanCompletedChapters([...(a.campaignProgress?.coop ?? []), ...(b.campaignProgress?.coop ?? [])]),
    },
    completedChapters: cleanCompletedChapters([
      ...(a.completedChapters ?? []), ...(b.completedChapters ?? []),
      ...(a.campaignProgress?.solo ?? []), ...(a.campaignProgress?.coop ?? []),
      ...(b.campaignProgress?.solo ?? []), ...(b.campaignProgress?.coop ?? []),
    ]),
    optionalUnlocks: cleanOptionalUnlocks([
      ...(a.optionalUnlocks ?? []), ...(b.optionalUnlocks ?? []),
    ]),
    rosterTrimMigrated: !!(a.rosterTrimMigrated || b.rosterTrimMigrated),
    patientZeroChapterMigrated: !!(a.patientZeroChapterMigrated || b.patientZeroChapterMigrated),
    freePlayUnlockSnapshot: cleanFreePlayUnlockSnapshot({
      monsters: [...(a.freePlayUnlockSnapshot?.monsters ?? []), ...(b.freePlayUnlockSnapshot?.monsters ?? [])],
      missions: [...(a.freePlayUnlockSnapshot?.missions ?? []), ...(b.freePlayUnlockSnapshot?.missions ?? [])],
    }),
    campaignRewards: {
      granted: !!(a.campaignRewards?.granted || b.campaignRewards?.granted),
      title: a.campaignRewards?.title || b.campaignRewards?.title || '',
      badges: [...new Set([...(a.campaignRewards?.badges ?? []), ...(b.campaignRewards?.badges ?? [])])],
    },
    gauntlet: cleanGauntletStats({
      bestDepth: {
        solo: Math.max(a.gauntlet?.bestDepth?.solo || 0, b.gauntlet?.bestDepth?.solo || 0),
        duo: Math.max(a.gauntlet?.bestDepth?.duo || 0, b.gauntlet?.bestDepth?.duo || 0),
        squad: Math.max(a.gauntlet?.bestDepth?.squad || 0, b.gauntlet?.bestDepth?.squad || 0),
      },
      fullClears: {
        solo: Math.max(a.gauntlet?.fullClears?.solo || 0, b.gauntlet?.fullClears?.solo || 0),
        duo: Math.max(a.gauntlet?.fullClears?.duo || 0, b.gauntlet?.fullClears?.duo || 0),
        squad: Math.max(a.gauntlet?.fullClears?.squad || 0, b.gauntlet?.fullClears?.squad || 0),
      },
      conqueror: !!(a.gauntlet?.conqueror || b.gauntlet?.conqueror),
      badges: [...new Set([...(a.gauntlet?.badges ?? []), ...(b.gauntlet?.badges ?? [])])],
      title: a.gauntlet?.title || b.gauntlet?.title || '',
      rewardedDepth: Math.max(a.gauntlet?.rewardedDepth || 0, b.gauntlet?.rewardedDepth || 0),
      weeklyCosmetics: [...new Set([...(a.gauntlet?.weeklyCosmetics ?? []), ...(b.gauntlet?.weeklyCosmetics ?? [])])],
    }),
    weeklyBadges: [...new Set([...(a.weeklyBadges ?? []), ...(b.weeklyBadges ?? [])])],
    weeklyTrophies: [...new Set([...(a.weeklyTrophies ?? []), ...(b.weeklyTrophies ?? [])])],
    journal: mergeJournal(a.journal, b.journal),
    dailyAttempt: (() => {
      const left = cleanDailyAttempt(a.dailyAttempt);
      const right = cleanDailyAttempt(b.dailyAttempt);
      if (left.date && left.date === right.date) {
        return {
          date: left.date,
          scored: left.scored || right.scored,
          practice: Math.max(left.practice, right.practice),
        };
      }
      return (left.date || '') >= (right.date || '') ? left : right;
    })(),
    gauntletRun: persistableGauntletSave(a.gauntletRun) ?? persistableGauntletSave(b.gauntletRun),
    stats,
  });
}

export class ProfileStore {
  constructor({ storageKey = PROFILE_STORAGE_KEY, storage = null } = {}) {
    this.storageKey = storageKey;
    this._memory = null;
    this._storage = storage;
    this.persisted = true;
    this.data = defaultProfile();
    this.accountToken = null;
    this.username = '';
    this._cloudTimer = null;
    this.load();
  }

  setAccount({ token, username }) {
    this.accountToken = token || null;
    this.username = username || '';
  }

  clearAccount() {
    this.accountToken = null;
    this.username = '';
  }

  get signedIn() {
    return !!this.accountToken;
  }

  async pushToCloud() {
    if (!this.accountToken) return;
    const { saveCloudProfile } = await import('../net/accountAuth.js');
    await saveCloudProfile(this.accountToken, this.stored());
  }

  _scheduleCloudPush() {
    if (!this.accountToken) return;
    clearTimeout(this._cloudTimer);
    this._cloudTimer = setTimeout(() => { this.pushToCloud().catch(() => {}); }, 500);
  }

  _readStorage() {
    if (this._storage) return this._storage.getItem(this.storageKey);
    if (this._memory != null) return this._memory;
    try { return localStorage.getItem(this.storageKey); } catch { return null; }
  }

  _writeStorage(json) {
    if (this._storage) {
      this._storage.setItem(this.storageKey, json);
      this.persisted = true;
      return;
    }
    if (this._memory != null) {
      this._memory = json;
      this.persisted = true;
      return;
    }
    try {
      localStorage.setItem(this.storageKey, json);
      this.persisted = true;
    } catch {
      this.persisted = false;
    }
  }

  useMemory() {
    this._memory = JSON.stringify(this.data);
    this._storage = null;
  }

  load() {
    try {
      const raw = this._readStorage();
      if (raw) this.data = migrateProfile(JSON.parse(raw));
    } catch {
      this.data = defaultProfile();
    }
    return this.get();
  }

  stored() {
    return migrateProfile(JSON.parse(JSON.stringify(this.data)));
  }

  get() {
    const real = this.stored();
    return maxedProfileEnabled() ? applyMaxedProfile(real) : real;
  }

  save(next, { asStored = false } = {}) {
    let p = migrateProfile(next);
    if (maxedProfileEnabled() && !asStored) p = keepStoredProgress(p, this.data);
    this.data = p;
    this._writeStorage(JSON.stringify(this.data));
    this._scheduleCloudPush();
    return this.get();
  }

  reset() {
    this.data = defaultProfile();
    this._writeStorage(JSON.stringify(this.data));
    this._scheduleCloudPush();
    return this.get();
  }

  get level() {
    return levelFromTotalXp(this.get().xp);
  }

  addRewards({ xp = 0, marks = 0 }, runMeta = {}) {
    const d = this.stored();
    const before = levelFromTotalXp(d.xp);
    d.xp += Math.max(0, Math.floor(xp));
    d.marks += Math.max(0, Math.floor(marks));
    const afterXpLevel = levelFromTotalXp(d.xp);
    for (let l = before + 1; l <= afterXpLevel; l++) d.marks += levelUpMarks(l);
    d.stats.runs += 1;
    if (runMeta.escaped) {
      d.stats.escapes += 1;
      const sec = runMeta.seconds;
      if (typeof sec === 'number' && (d.stats.bestEscapeSeconds === null || sec < d.stats.bestEscapeSeconds)) {
        d.stats.bestEscapeSeconds = sec;
      }
      if (!runMeta.skipFirstEscape && runMeta.monsterKind) d.firstEscapes[runMeta.monsterKind] = true;
    } else d.stats.deaths += 1;
    d.stats.monstersStunned += Math.max(0, runMeta.monstersStunned || 0);
    d.stats.teammatesRevived += Math.max(0, runMeta.teammatesRevived || 0);
    d.stats.straysRemoved += Math.max(0, runMeta.straysRemoved || 0);
    d.stats.straysPleased += Math.max(0, runMeta.straysPleased || 0);
    this.save(d, { asStored: true });
    return { beforeLevel: before, afterLevel: levelFromTotalXp(this.data.xp), leveledUp: levelFromTotalXp(this.data.xp) > before };
  }

  isPerkUnlocked(id) {
    return this.get().unlockedPerks.includes(id);
  }

  unlockPerk(id) {
    const d = this.stored();
    if (!d.unlockedPerks.includes(id)) d.unlockedPerks.push(id);
    this.save(d, { asStored: true });
  }

  isCharmUnlocked(id) {
    return this.get().unlockedCharms.includes(id);
  }

  completeCampaignChapter(id, { coop = false } = {}) {
    const d = this.stored();
    const progress = cleanCampaignProgress(d.campaignProgress, d.completedChapters);
    const track = coop ? 'coop' : 'solo';
    progress[track] = cleanCompletedChapters([...(progress[track] ?? []), id]);
    d.campaignProgress = progress;
    d.completedChapters = campaignUnion({ ...d, campaignProgress: progress });
    this.save(d, { asStored: true });
    return this.get();
  }

  unlockOptionalMonster(id) {
    const d = this.stored();
    d.optionalUnlocks = cleanOptionalUnlocks([...(d.optionalUnlocks ?? []), id]);
    this.save(d, { asStored: true });
    return this.get();
  }

  saveDailyAttempt(attempt) {
    const d = this.stored();
    d.dailyAttempt = cleanDailyAttempt(attempt);
    this.save(d, { asStored: true });
    return this.get();
  }

  saveGauntletRun(run) {
    const d = this.stored();
    d.gauntletRun = run && typeof run === 'object' ? run : null;
    this.save(d, { asStored: true });
    return this.get();
  }

  recordGauntletDepth(board, depth, escapedLevel100) {
    const d = this.stored();
    d.gauntlet = recordGauntletDepth(d.gauntlet, { board, depth, escapedLevel100 });
    if (d.gauntlet.conqueror) {
      d.weeklyBadges = [...new Set([...(d.weeklyBadges ?? []), 'gauntlet_conqueror'])];
    }
    this.save(d, { asStored: true });
    return this.get();
  }

  awardWeeklyTop10(badgeId, trophyId) {
    const d = this.stored();
    d.weeklyBadges = [...new Set([...(d.weeklyBadges ?? []), String(badgeId)])];
    d.weeklyTrophies = [...new Set([...(d.weeklyTrophies ?? []), String(trophyId)])];
    this.save(d, { asStored: true });
    return this.get();
  }

  unlockCharms(ids) {
    const d = this.stored();
    let changed = false;
    for (const id of ids ?? []) {
      const c = cleanCharmId(id);
      if (!c || d.unlockedCharms.includes(c)) continue;
      d.unlockedCharms.push(c);
      changed = true;
    }
    if (changed) this.save(d, { asStored: true });
    return changed;
  }

  setEquippedCharms(ids) {
    const d = this.get();
    d.equippedCharms = (ids ?? []).map(cleanCharmId).filter(Boolean)
      .filter((id, i, a) => a.indexOf(id) === i && d.unlockedCharms.includes(id))
      .slice(0, 2);
    this.save(d);
  }

  completeChallenges(challenges) {
    const d = this.stored();
    let marks = 0;
    const newly = [];
    for (const ch of challenges ?? []) {
      const id = ch.id ?? ch;
      if (!CHALLENGE_ID_SET.has(id) || d.completedChallenges.includes(id)) continue;
      d.completedChallenges.push(id);
      const spec = CHALLENGES[id];
      marks += spec?.marks ?? 0;
      newly.push(spec ?? { id });
    }
    if (newly.length) this.save(d, { asStored: true });
    return { marks, newly };
  }

  addStash(kind, count = 1) {
    if (!SHOP_ITEM_IDS.has(kind)) return;
    const d = this.stored();
    d.stash[kind] = (d.stash[kind] || 0) + count;
    this.save(d, { asStored: true });
  }

  consumeLoadout(ids) {
    const d = this.stored();
    const kinds = [...new Set(ids)];
    for (const kind of kinds) {
      if (!d.stash[kind]) return false;
      d.stash[kind] -= 1;
      if (d.stash[kind] <= 0) delete d.stash[kind];
    }
    this.save(d, { asStored: true });
    return true;
  }

  unlockCosmetic(id) {
    const d = this.stored();
    if (!d.unlockedCosmetics.includes(id)) d.unlockedCosmetics.push(id);
    this.save(d, { asStored: true });
  }

  setEquippedCosmetics(equipped) {
    const d = this.get();
    d.equippedCosmetics = clampEquippedCosmetics({ ...d, level: this.level }, equipped);
    this.save(d);
  }

  setAppearanceColors(colors) {
    const d = this.get();
    d.appearanceColors = cleanAppearanceColors(colors, d.equippedCosmetics);
    this.save(d);
  }

  setHungTrophies(hung) {
    const d = this.get();
    d.hungTrophies = cleanHungTrophies(hung);
    this.save(d);
  }

  setEquippedLoadout(ids) {
    const d = this.get();
    const seen = new Set();
    d.equippedLoadout = [];
    for (const id of ids ?? []) {
      if (!SHOP_ITEM_IDS.has(id) || !itemInPlay(id) || seen.has(id)) continue;
      seen.add(id);
      d.equippedLoadout.push(id);
      if (d.equippedLoadout.length >= 2) break;
    }
    this.save(d);
  }

  spendMarks(amount) {
    const d = this.get();
    if (d.marks < amount) return false;
    d.marks -= amount;
    this.save(d);
    return true;
  }

  unlockJournal(patch) {
    const d = this.stored();
    d.journal = unlockJournal(d.journal, patch);
    this.save(d, { asStored: true });
    return d.journal;
  }
}
