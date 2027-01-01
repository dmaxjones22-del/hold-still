// Daily run: one UTC day, one map / monster / mission / seed for everyone.
import { hashSeed, mulberry32 } from '../gauntlet/rng.js';
import { MAP_CHOICES, MONSTER_FOR_MAP } from '../maps.js';
import { GENERATORS } from '../maps/gen/index.js';
import { MISSIONS } from '../modes/registry.js';

export const DAILY_SALT = 'hold-still-daily';

/** Playable floor maps: listed in the Play picker, generated, and paired with a home monster. */
export const DAILY_MAP_IDS = Object.freeze(
  MAP_CHOICES.map((choice) => choice.id).filter((id) => GENERATORS[id] && MONSTER_FOR_MAP[id]),
);
export const DAILY_MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));

export const DAILY_REWARDS = Object.freeze({
  scored: Object.freeze({ xp: 80, marks: 25 }),
  escaped: Object.freeze({ xp: 60, marks: 20 }),
});

/** YYYY-MM-DD in UTC. */
export function utcDateKey(at = Date.now()) {
  const d = new Date(Number(at));
  if (!Number.isFinite(d.getTime())) return utcDateKey(Date.now());
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''));
}

export function dailySeed(dateKey, salt = DAILY_SALT) {
  const key = isDateKey(dateKey) ? dateKey : utcDateKey();
  const hashed = hashSeed(`${salt}:${key}`);
  return (hashed % 1_000_000_000) + 1;
}

function pick(list, rand) {
  if (!list.length) return null;
  return list[Math.floor(rand() * list.length)];
}

function validDailyMap(mapId) {
  return DAILY_MAP_IDS.includes(mapId) ? mapId : (DAILY_MAP_IDS[0] ?? 'original');
}

/** Same plan for every player that UTC day. */
export function dailyPlan(dateKey = utcDateKey()) {
  const date = isDateKey(dateKey) ? dateKey : utcDateKey();
  const seed = dailySeed(date);
  const rand = mulberry32(seed);
  const mapId = validDailyMap(pick(DAILY_MAP_IDS, rand) ?? 'original');
  const monster = MONSTER_FOR_MAP[mapId] ?? 'watcher';
  const mode = pick(DAILY_MISSION_IDS, rand) ?? 'fuses';
  return { date, seed, mapId, monster, mode };
}
