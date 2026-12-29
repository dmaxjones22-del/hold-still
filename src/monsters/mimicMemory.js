// Persistent habits the Mimic learns across runs. Stored in localStorage so a returning player finds it waiting
// at the lockers and corridors they used last time. Storage can be blocked; every path still returns a usable object.

export const STORE_KEY = 'holdStill.mimicMemory.v1';

const emptyPlayer = () => ({
  lockers: {},
  hides: {},
  routes: {},
  flashlight: 0,
  sprints: 0,
  lures: { bottle: 0, noisemaker: 0 },
  lureSpots: {},
  escapes: {},
});

const emptyMemory = () => ({ players: {} });

let cache = null;

function playerKey(player) {
  if (player?.id != null) return `id:${player.id}`;
  if (typeof player?.name === 'string' && player.name) return `name:${player.name}`;
  return 'solo';
}

function bump(map, key, amount = 1) {
  if (key == null || key === '') return;
  const id = String(key);
  map[id] = (map[id] || 0) + amount;
}

function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyMemory();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.players !== 'object') return emptyMemory();
    return parsed;
  } catch {
    return emptyMemory();
  }
}

/** Loads (or returns the in-memory cache of) the learned habits. */
export function loadMemory() {
  if (!cache) cache = readStore();
  if (!cache.players) cache.players = {};
  return cache;
}

/** Writes `mem` back to localStorage. Failures (private mode, quota) are ignored. */
export function saveMemory(mem) {
  cache = mem && typeof mem === 'object' ? mem : emptyMemory();
  if (!cache.players) cache.players = {};
  try { localStorage.setItem(STORE_KEY, JSON.stringify(cache)); } catch { /* storage can be blocked */ }
  return cache;
}

/** Wipes learned habits, in memory and in storage. */
export function resetMemory() {
  cache = emptyMemory();
  try { localStorage.removeItem(STORE_KEY); } catch { /* storage can be blocked */ }
  return cache;
}

function slot(mem, player) {
  const key = playerKey(player);
  if (!mem.players[key]) mem.players[key] = emptyPlayer();
  const habits = mem.players[key];
  habits.lockers ??= {};
  habits.hides ??= {};
  habits.routes ??= {};
  habits.lures ??= { bottle: 0, noisemaker: 0 };
  habits.lureSpots ??= {};
  habits.escapes ??= {};
  habits.flashlight ??= 0;
  habits.sprints ??= 0;
  return habits;
}

/**
 * Records one observed habit. `event` is a short name: locker, hide, route, flashlight, sprint, lure, escape.
 * `detail` is the locker index, cell key, lure kind, or `{ kind, key }` for a lure at a spot.
 */
export function observe(player, event, detail) {
  const mem = loadMemory();
  const habits = slot(mem, player);
  switch (event) {
    case 'locker': bump(habits.lockers, detail?.index ?? detail); break;
    case 'hide': bump(habits.hides, detail?.key ?? detail); break;
    case 'route': bump(habits.routes, detail); break;
    case 'flashlight': habits.flashlight += detail === false ? 0 : 1; break;
    case 'sprint': habits.sprints += 1; break;
    case 'lure': {
      const kind = typeof detail === 'string' ? detail : detail?.kind;
      if (kind === 'bottle' || kind === 'noisemaker') habits.lures[kind] = (habits.lures[kind] || 0) + 1;
      else habits.lures.bottle = (habits.lures.bottle || 0) + 1;
      if (detail?.key) bump(habits.lureSpots, detail.key);
      break;
    }
    case 'escape': bump(habits.escapes, detail); break;
    default: break;
  }
  saveMemory(mem);
  return habits;
}

/** Habit counters for one player, plus ranked favourites the Mimic can act on. */
export function counters(mem, key) {
  const habits = mem?.players?.[key] ?? emptyPlayer();
  const ranked = (map) => Object.entries(map || {}).sort((a, b) => b[1] - a[1]);
  const lureTotal = (habits.lures?.bottle || 0) + (habits.lures?.noisemaker || 0);
  return {
    lockers: habits.lockers || {},
    hides: habits.hides || {},
    routes: habits.routes || {},
    flashlight: habits.flashlight || 0,
    sprints: habits.sprints || 0,
    lures: habits.lures || { bottle: 0, noisemaker: 0 },
    lureSpots: habits.lureSpots || {},
    escapes: habits.escapes || {},
    favouriteLockers: ranked(habits.lockers).map(([index]) => Number(index)).filter(Number.isInteger),
    favouriteHides: ranked(habits.hides).map(([cell]) => cell),
    commonRoutes: ranked(habits.routes).map(([cell]) => cell),
    escapeRoutes: ranked(habits.escapes).map(([cell]) => cell),
    lureTotal,
    overusedLure: lureTotal > 3,
  };
}

export { playerKey };
