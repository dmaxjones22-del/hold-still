import { CHAPTER_COUNT, CHAPTERS, CAMPAIGN_FINALE } from '../campaign/chapters.js';
import { campaignUnion } from '../campaign/progress.js';
import { unlockedStrayVariants } from '../campaign/strays.js';
import { unlockedVariantIds } from '../monsters/families.js';
import { maxedProfileEnabled, unlockAllEnabled } from '../progression/config.js';
import { boardForPlayers, GAUNTLET_CONQUEROR, GAUNTLET_LEVELS } from './config.js';
import { generateGauntletRun } from './generate.js';

export function isGauntletUnlocked(profile, opts = {}) {
  const unlockAll = opts.unlockAll ?? unlockAllEnabled();
  const maxed = opts.maxed ?? maxedProfileEnabled();
  if (unlockAll || maxed) return true;
  const done = new Set(campaignUnion(profile));
  return done.has(CAMPAIGN_FINALE);
}

export function emptyGauntletStats() {
  return {
    bestDepth: { solo: 0, duo: 0, squad: 0 },
    fullClears: { solo: 0, duo: 0, squad: 0 },
    conqueror: false,
  };
}

export function cleanGauntletStats(raw) {
  const base = emptyGauntletStats();
  if (!raw || typeof raw !== 'object') return { ...base, badges: [], title: '', rewardedDepth: 0, weeklyCosmetics: [] };
  for (const board of ['solo', 'duo', 'squad']) {
    const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(raw.bestDepth?.[board]) || 0)));
    const c = Math.max(0, Math.floor(Number(raw.fullClears?.[board]) || 0));
    base.bestDepth[board] = d;
    base.fullClears[board] = c;
  }
  base.conqueror = raw.conqueror === true;
  const badges = [];
  for (const id of Array.isArray(raw.badges) ? raw.badges : []) {
    if (typeof id === 'string' && id.length <= 32 && !badges.includes(id)) badges.push(id);
  }
  base.badges = badges;
  base.title = raw.title === 'Unbroken' || raw.title === 'Conqueror' || raw.title === 'Gauntlet Conqueror' ? 'Unbroken' : '';
  base.badges = base.badges.map((id) => (id === 'party_conqueror' ? 'unbrokenParty' : id));
  base.rewardedDepth = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(raw.rewardedDepth) || 0)));
  base.weeklyCosmetics = Array.isArray(raw.weeklyCosmetics) ? raw.weeklyCosmetics.map(String).slice(0, 40) : [];
  const clears = base.fullClears.solo + base.fullClears.duo + base.fullClears.squad;
  const depth = Math.max(base.bestDepth.solo, base.bestDepth.duo, base.bestDepth.squad);
  base.winCount = clears > 0 ? clears : ((base.conqueror || depth >= GAUNTLET_LEVELS) ? 1 : 0);
  base.unbrokenWin = base.winCount > 0 ? Math.min(5, base.winCount) : 0;
  return base;
}

export function recordGauntletDepth(stats, { board, depth, escapedLevel100 }) {
  const next = cleanGauntletStats(stats);
  const b = ['solo', 'duo', 'squad'].includes(board) ? board : 'solo';
  const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(depth) || 0)));
  if (d > next.bestDepth[b]) next.bestDepth[b] = d;
  if (escapedLevel100 || d >= GAUNTLET_LEVELS) {
    next.fullClears[b] += 1;
    next.conqueror = true;
  }
  next.badges = [...(stats?.badges ?? next.badges ?? [])];
  next.title = stats?.title || next.title || '';
  next.rewardedDepth = stats?.rewardedDepth || next.rewardedDepth || 0;
  next.weeklyCosmetics = [...(stats?.weeklyCosmetics ?? next.weeklyCosmetics ?? [])];
  return next;
}

export function startGauntletRun({ seed, players = 1, weekly = false, modifiers = [], party = null, profile = null } = {}) {
  const done = campaignUnion(profile ?? {});
  const parentChapterOf = (parent) => CHAPTERS.find((ch) => ch.monster === parent)?.id ?? null;
  const unlockedStrays = weekly ? [] : unlockedStrayVariants(done);
  const unlockedMains = weekly ? [] : unlockedVariantIds(done, { role: 'main', parentChapterOf });
  const plan = generateGauntletRun(seed, { weekly, modifiers, unlockedStrays, unlockedMains });
  const n = Math.min(4, Math.max(1, Math.floor(Number(players) || 1)));
  const cleaned = cleanGauntletParty(party);
  return {
    seed: plan.seed,
    weekly: plan.weekly,
    modifiers: plan.modifiers,
    board: boardForPlayers(n),
    players: n,
    index: 0,
    depth: 0,
    cleanEscapes: 0,
    activeMs: 0,
    party: cleaned.length ? cleaned : (n <= 1 ? [{ id: 0, name: 'solo' }] : []),
    alive: cleaned.length ? cleaned.map((p) => p.id) : Array.from({ length: n }, (_, i) => i),
    inventory: [],
    battery: 1,
    ended: false,
    won: false,
    levels: plan.levels,
  };
}

export function currentGauntletLevel(run) {
  if (!run || run.ended) return null;
  return run.levels[run.index] ?? null;
}

/** Clearing a level (anyone escaped). Dead co-op players stay out of `alive`. */
export function clearGauntletLevel(run, { escaped = true, clean = false, deadIds = [], activeMs = 0 } = {}) {
  const next = { ...run, alive: [...(run.alive ?? [])], inventory: [...(run.inventory ?? [])] };
  next.activeMs = (next.activeMs || 0) + Math.max(0, activeMs);
  if (deadIds.length) next.alive = next.alive.filter((id) => !deadIds.includes(id));
  if (!escaped || next.alive.length === 0) {
    next.ended = true;
    next.won = false;
    return next;
  }
  next.depth = (next.depth || 0) + 1;
  if (clean) next.cleanEscapes = (next.cleanEscapes || 0) + 1;
  next.index = (next.index || 0) + 1;
  if (next.depth >= GAUNTLET_LEVELS) {
    next.ended = true;
    next.won = true;
    next.conqueror = GAUNTLET_CONQUEROR;
  }
  return next;
}

export function abandonGauntlet(run) {
  return { ...run, ended: true, won: false, abandoned: true, savedBetweenLevels: false };
}

/** Remaining nights in the seeded no-repeat plan (from the next index onward). */
export function remainingGauntletPool(run) {
  if (!run?.levels) return [];
  return run.levels.slice(Math.max(0, run.index || 0));
}

export function markGauntletCheckpoint(run) {
  if (!run || run.ended) return run;
  return { ...run, savedBetweenLevels: true };
}

/** One slot per profile. Only valid after a cleared night, never mid-level. */
export function persistableGauntletSave(run) {
  if (!run || run.ended || !run.savedBetweenLevels) return null;
  if ((run.index || 0) <= 0 || (run.depth || 0) <= 0) return null;
  return {
    seed: run.seed,
    weekly: !!run.weekly,
    modifiers: [...(run.modifiers ?? [])],
    board: run.board,
    players: run.players,
    index: run.index,
    depth: run.depth,
    cleanEscapes: run.cleanEscapes || 0,
    activeMs: run.activeMs || 0,
    alive: [...(run.alive ?? [])],
    inventory: [...(run.inventory ?? [])].filter((kind) => kind && kind !== 'flashlight'),
    rewardedDepth: Math.max(0, Math.floor(Number(run.rewardedDepth) || 0)),
    ...(Math.floor(Number(run.inventorySlots) || 0) > 0
      ? { inventorySlots: Math.floor(Number(run.inventorySlots)) }
      : {}),
    battery: Number.isFinite(run.battery) ? run.battery : 1,
    ended: false,
    won: false,
    savedBetweenLevels: true,
    hostOwned: true,
    party: cleanGauntletParty(run.party),
    levels: run.levels,
  };
}

export function cleanGauntletParty(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const id = Math.floor(Number(row.id));
    if (!Number.isFinite(id) || seen.has(id)) continue;
    seen.add(id);
    const name = String(row.name ?? '').trim().slice(0, 24) || `Player ${id}`;
    out.push({ id, name });
  }
  return out;
}

export function canResumeGauntlet(run) {
  return persistableGauntletSave(run) != null;
}

function partyBag(list, keyFn) {
  const bag = new Map();
  for (const row of list) {
    const key = keyFn(row);
    bag.set(key, (bag.get(key) || 0) + 1);
  }
  return bag;
}

function notCovered(need, have, keyFn) {
  const bag = partyBag(have, keyFn);
  const miss = [];
  for (const row of need) {
    const key = keyFn(row);
    const n = bag.get(key) || 0;
    if (n <= 0) miss.push(row);
    else bag.set(key, n - 1);
  }
  return miss;
}

/**
 * Co-op Continue needs the exact saved party in the lobby. Solo (0–1 party ids) is always ok.
 * Extra people cannot stand in for a missing teammate. IDs match a still-open session;
 * names match a reassembled lobby after save-and-quit (session ids do not survive a new room).
 */
export function gauntletPartyCheck(run, lobbyPlayers = []) {
  const party = cleanGauntletParty(run?.party);
  if (party.length <= 1) return { ok: true, solo: true, missing: [], extra: [], party };
  const lobby = [...(lobbyPlayers ?? [])].map((p) => ({
    id: Math.floor(Number(p.id)),
    name: String(p.name ?? '').trim(),
  }));
  const byId = (p) => p.id;
  const byName = (p) => String(p.name || '').trim().toLowerCase();
  const idMissing = notCovered(party, lobby, byId);
  const idExtra = notCovered(lobby, party, byId);
  const nameMissing = notCovered(party, lobby, byName);
  const nameExtra = notCovered(lobby, party, byName);
  const idOk = idMissing.length === 0 && idExtra.length === 0 && lobby.length === party.length;
  const nameOk = nameMissing.length === 0 && nameExtra.length === 0 && lobby.length === party.length;
  const ok = idOk || nameOk;
  return {
    ok,
    solo: false,
    missing: ok ? [] : (nameMissing.length ? nameMissing : idMissing),
    extra: ok ? [] : (nameExtra.length ? nameExtra : idExtra),
    party,
  };
}

/** Night is underway: the between-night checkpoint is no longer valid. */
export function beginGauntletNight(run) {
  if (!run || run.ended) return run;
  return { ...run, savedBetweenLevels: false, nightStarted: true };
}

/** Mid-level quit or a wipe: the save is gone so a reload cannot undo the death. */
export function wipeGauntletOnDeath(run) {
  if (!run) return { ended: true, won: false, midLevelQuit: true, savedBetweenLevels: false };
  return { ...run, ended: true, won: false, midLevelQuit: true, savedBetweenLevels: false };
}

/** Compact co-op room settings so guests start the same night as the host. */
export function gauntletRoomSettings(run) {
  if (!run || typeof run !== 'object' || run.ended) return null;
  if (run.seed == null || !Number.isFinite(Number(run.seed))) return null;
  return {
    seed: run.seed >>> 0,
    index: Math.max(0, Math.floor(Number(run.index) || 0)),
    depth: Math.max(0, Math.floor(Number(run.depth) || 0)),
    weekly: !!run.weekly,
    modifiers: [...(run.modifiers ?? [])],
    players: Math.min(4, Math.max(1, Math.floor(Number(run.players) || 1))),
    inventory: [...(run.inventory ?? [])],
    battery: Number.isFinite(run.battery) ? run.battery : 1,
    alive: [...(run.alive ?? [])],
    party: cleanGauntletParty(run.party),
  };
}

export function runFromGauntletSettings(settings, saved = null) {
  if (!settings || settings.seed == null) return null;
  const run = startGauntletRun({
    seed: settings.seed,
    players: settings.players || 1,
    weekly: !!settings.weekly,
    modifiers: settings.modifiers ?? [],
    party: settings.party ?? saved?.party ?? null,
  });
  run.index = Math.max(0, Math.floor(Number(settings.index) || 0));
  run.depth = Math.max(0, Math.floor(Number(settings.depth) || 0));
  if (Array.isArray(settings.inventory)) run.inventory = [...settings.inventory];
  if (Number.isFinite(settings.battery)) run.battery = settings.battery;
  if (Array.isArray(settings.alive) && settings.alive.length) run.alive = [...settings.alive];
  if (saved && saved.seed === run.seed && (saved.index || 0) === run.index) {
    if (saved.inventory?.length) run.inventory = [...saved.inventory];
    if (Number.isFinite(saved.battery)) run.battery = saved.battery;
  }
  return run;
}
