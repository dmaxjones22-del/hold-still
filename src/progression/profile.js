import {
  FREE_PERKS,
  PROFILE_STORAGE_KEY,
  PROFILE_VERSION,
  SHOP_ITEMS,
  levelFromTotalXp,
} from './config.js';

export const SHOP_ITEM_IDS = new Set(Object.keys(SHOP_ITEMS));

function defaultProfile() {
  return {
    version: PROFILE_VERSION,
    xp: 0,
    marks: 0,
    unlockedPerks: [...FREE_PERKS],
    stash: {},
    equippedLoadout: [],
    stats: {
      runs: 0,
      escapes: 0,
      deaths: 0,
      monstersStunned: 0,
      teammatesRevived: 0,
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

export function migrateProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  const p = { ...base, ...raw };
  p.version = PROFILE_VERSION;
  p.xp = Math.max(0, Number(p.xp) || 0);
  p.marks = Math.max(0, Number(p.marks) || 0);
  const perks = new Set([...FREE_PERKS, ...(Array.isArray(p.unlockedPerks) ? p.unlockedPerks : [])]);
  p.unlockedPerks = [...perks];
  p.stash = cleanStash(p.stash);
  const loadoutIds = (Array.isArray(p.equippedLoadout) ? p.equippedLoadout : [])
    .filter((id) => SHOP_ITEM_IDS.has(id));
  const seenLoadout = new Set();
  p.equippedLoadout = [];
  for (const id of loadoutIds) {
    if (seenLoadout.has(id)) continue;
    seenLoadout.add(id);
    p.equippedLoadout.push(id);
    if (p.equippedLoadout.length >= 2) break;
  }
  const s = p.stats && typeof p.stats === 'object' ? p.stats : {};
  p.stats = {
    runs: Math.max(0, Number(s.runs) || 0),
    escapes: Math.max(0, Number(s.escapes) || 0),
    deaths: Math.max(0, Number(s.deaths) || 0),
    monstersStunned: Math.max(0, Number(s.monstersStunned) || 0),
    teammatesRevived: Math.max(0, Number(s.teammatesRevived) || 0),
    bestEscapeSeconds: typeof s.bestEscapeSeconds === 'number' ? s.bestEscapeSeconds : null,
  };
  return p;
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
  return migrateProfile({
    xp: Math.max(a.xp, b.xp),
    marks: Math.max(a.marks, b.marks),
    unlockedPerks: [...new Set([...a.unlockedPerks, ...b.unlockedPerks])],
    stash,
    equippedLoadout: a.equippedLoadout?.length ? a.equippedLoadout : b.equippedLoadout,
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
    await saveCloudProfile(this.accountToken, this.get());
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

  get() {
    return migrateProfile(JSON.parse(JSON.stringify(this.data)));
  }

  save(next) {
    this.data = migrateProfile(next);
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
    return levelFromTotalXp(this.data.xp);
  }

  addRewards({ xp = 0, marks = 0 }, runMeta = {}) {
    const before = this.level;
    const d = this.get();
    d.xp += Math.max(0, Math.floor(xp));
    d.marks += Math.max(0, Math.floor(marks));
    d.stats.runs += 1;
    if (runMeta.escaped) {
      d.stats.escapes += 1;
      const sec = runMeta.seconds;
      if (typeof sec === 'number' && (d.stats.bestEscapeSeconds === null || sec < d.stats.bestEscapeSeconds)) {
        d.stats.bestEscapeSeconds = sec;
      }
    } else d.stats.deaths += 1;
    d.stats.monstersStunned += Math.max(0, runMeta.monstersStunned || 0);
    d.stats.teammatesRevived += Math.max(0, runMeta.teammatesRevived || 0);
    this.save(d);
    return { beforeLevel: before, afterLevel: this.level, leveledUp: this.level > before };
  }

  isPerkUnlocked(id) {
    return this.data.unlockedPerks.includes(id);
  }

  unlockPerk(id) {
    const d = this.get();
    if (!d.unlockedPerks.includes(id)) d.unlockedPerks.push(id);
    this.save(d);
  }

  addStash(kind, count = 1) {
    const d = this.get();
    d.stash[kind] = (d.stash[kind] || 0) + count;
    this.save(d);
  }

  consumeLoadout(ids) {
    const d = this.get();
    const kinds = [...new Set(ids)];
    for (const kind of kinds) {
      if (!d.stash[kind]) return false;
      d.stash[kind] -= 1;
      if (d.stash[kind] <= 0) delete d.stash[kind];
    }
    this.save(d);
    return true;
  }

  setEquippedLoadout(ids) {
    const d = this.get();
    const seen = new Set();
    d.equippedLoadout = [];
    for (const id of ids ?? []) {
      if (!SHOP_ITEM_IDS.has(id) || seen.has(id)) continue;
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
}