import { hashSeed, mulberry32, shuffleInPlace } from '../gauntlet/rng.js';
import { generateGauntletRun } from '../gauntlet/generate.js';

/** Monday 00:00 UTC of the launch week. Override with GAUNTLET_WEEK_EPOCH (ms or ISO). */
export const DEFAULT_WEEK_EPOCH = Date.UTC(2027, 0, 4);

export const WEEKLY_LOADOUT = Object.freeze({
  items: Object.freeze(['bottle', 'battery']),
  perks: Object.freeze([]),
  charms: Object.freeze([]),
});

export const WEEKLY_MODIFIERS = Object.freeze([
  { id: 'blackout', name: 'Blackout', drain: 'light', effect: 'Flashlight disabled. Flares and work lamps still light.' },
  { id: 'crowded', name: 'Crowded Night', drain: 'pressure', effect: 'At least two Strays, up to the level cap.' },
  { id: 'thinShelves', name: 'Thin Shelves', drain: 'loot', effect: '20% less optional loot.' },
  { id: 'coldStop', name: 'Cold Stop', drain: 'loot', effect: 'Safe-room restocks only every other level.' },
  { id: 'sharpEars', name: 'Sharp Ears', drain: 'hearing', effect: 'Hearing range +15%.' },
  { id: 'watchingEyes', name: 'Watching Eyes', drain: 'sight', effect: 'Sight range +15%.' },
  { id: 'restless', name: 'Restless', drain: 'speed', effect: 'Monster speed +8%.' },
  { id: 'fadingLight', name: 'Fading Light', drain: 'light', effect: 'Battery drains 30% faster.' },
  { id: 'creakingFloors', name: 'Creaking Floors', drain: 'noise', effect: 'Footsteps and interactions 20% louder.' },
  { id: 'heavyRescue', name: 'Heavy Rescue', drain: 'rescue', effect: 'Revives 20% longer; solo instead loses 10% loot.' },
]);

const DRAIN_CLASH = new Set(['loot+loot', 'light+light']);

export function weekEpochMs() {
  const raw = typeof process !== 'undefined' ? process.env?.GAUNTLET_WEEK_EPOCH : null;
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return DEFAULT_WEEK_EPOCH;
}

export function weekNumber(at = Date.now(), epoch = weekEpochMs()) {
  const ms = 7 * 24 * 60 * 60 * 1000;
  const delta = Math.floor(Number(at)) - epoch;
  if (!Number.isFinite(delta)) return 1;
  return Math.max(1, Math.floor(delta / ms) + 1);
}

export function weeklySeed(week, salt = 'hold-still-weekly') {
  return hashSeed(`${salt}:${week}`);
}

function clashes(a, b) {
  const key = [a.drain, b.drain].sort().join('+');
  return DRAIN_CLASH.has(key);
}

export function modifiersForWeek(week) {
  const n = Math.max(1, Math.floor(Number(week) || 1));
  const two = n % 2 === 0;
  const prev = n > 1 ? modifiersForWeek(n - 1).map((m) => m.id) : [];
  const rand = mulberry32(weeklySeed(n, 'mods'));
  const pool = WEEKLY_MODIFIERS.filter((m) => !prev.includes(m.id));
  shuffleInPlace(pool, rand);
  const first = pool[0] ?? WEEKLY_MODIFIERS[0];
  if (!two) return [first];
  const second = pool.find((m) => m.id !== first.id && !clashes(first, m)) ?? pool[1];
  return second ? [first, second] : [first];
}

/** Same plan for every player that week. Co-op handicaps still apply at play time. */
export function weeklyRunPlan(week) {
  const mods = modifiersForWeek(week);
  return generateGauntletRun(weeklySeed(week), { weekly: true, modifiers: mods.map((m) => m.id) });
}

/** Weekly ranked loadout ignores profile, unlocks, and TEST_MAXED_PROFILE. */
export function weeklyFixedLoadout(_profile) {
  return {
    items: [...WEEKLY_LOADOUT.items],
    perks: [...WEEKLY_LOADOUT.perks],
    charms: [...WEEKLY_LOADOUT.charms],
  };
}
