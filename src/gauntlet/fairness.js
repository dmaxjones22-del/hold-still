import { INCOMPATIBLE } from '../monsters/wildcard.js';
import { lookupInherited } from '../monsters/families.js';

/** Sight-rule mains that contradict each other if two or more share a match. */
export const SIGHT_CONFLICT = Object.freeze(['still', 'grinner', 'shuck']);

/** Darkness / sleep hunters that stack unfairly with The Moth (light as bait vs no-light). */
export const MOTH_DARKNESS = Object.freeze(['sleeper', 'hush']);

/** Threats with no reliable remove, or that kill too fast together. */
export const UNREMOVABLE = Object.freeze(['echo']);
export const INSTANT_PRESSURE = Object.freeze(['sleeper', 'wendigo', 'wraith', 'inquisitor']);

/** Echo + Supply Run forces looping the map with a copy behind you. */
export const ECHO_BAD_MISSIONS = Object.freeze(['supply', 'beacons']);

/**
 * Main → the item that is basically its only reliable counter.
 * Strays that steal or swallow that item hard-counter the main.
 */
export const MAIN_SOLE_COUNTER = Object.freeze({
  still: 'flare',
  lullaby: 'musicbox',
  crawler: 'snare',
  moth: 'flare',
  wraith: 'salt',
  rot: 'salt',
  hollow: 'soundgrenade',
  cold: 'handwarmer',
  grinner: 'mirror',
  // Anesthetist is omitted: leaving the room is the counter, so item-stealing Strays are not a sole-item hard counter.
});

export const ITEM_STEALING_STRAYS = Object.freeze(['collector', 'hunger', 'tenant']);

function countIn(ids, group) {
  const set = new Set(group);
  return ids.filter((id) => set.has(id)).length;
}

/**
 * Unfair pairing table used through level 80. After 80, nothing is blocked.
 * `mains` includes the primary. `strays` are wildcard ids.
 */
export function unfairReasons(mains, strays = [], mission = null) {
  const reasons = [];
  const all = [...mains, ...strays];
  if (countIn(mains, SIGHT_CONFLICT) >= 2) reasons.push('sight-conflict');
  if (mains.includes('moth') && all.some((id) => MOTH_DARKNESS.includes(id))) reasons.push('moth-darkness');
  if (mains.includes('echo') && ECHO_BAD_MISSIONS.includes(mission)) reasons.push('echo-loop-mission');
  if (countIn(all, UNREMOVABLE) >= 1 && countIn(mains, INSTANT_PRESSURE) >= 2) reasons.push('unremovable-instant');
  if (countIn(mains, INSTANT_PRESSURE) >= 3) reasons.push('too-many-instant');
  for (const main of mains) {
    if (!lookupInherited(MAIN_SOLE_COUNTER, main, null)) continue;
    if (strays.some((id) => ITEM_STEALING_STRAYS.includes(id))) reasons.push('stray-counters-sole-item');
  }
  const taken = [];
  for (const id of all) {
    const blocked = lookupInherited(INCOMPATIBLE, id, null);
    const hits = (t) => (blocked?.has ? blocked.has(t) : blocked?.includes?.(t));
    if (blocked && taken.some((t) => hits(t))) reasons.push('incompatible-pair');
    taken.push(id);
  }
  return [...new Set(reasons)];
}

export function isFairCombo(mains, strays, mission, { after80 = false } = {}) {
  if (after80) return true;
  return unfairReasons(mains, strays, mission).length === 0;
}
