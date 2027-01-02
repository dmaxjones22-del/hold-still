// Generic sense-category multipliers. Every threat should read these instead of
// hard-coding a single monster. New threats (Wraith, Cold, Inquisitor, Caller,
// Illusioner, Reflection, …) hook in by calling getSenseMul(survivor, category).
//
// Categories:
//   sight      — Watcher eyes, Still One stare, Moth beam lock, Dusk Cloak
//   hearing    — Watcher/Hollow/Tally ears, Owl Feather, Keen Ears
//   scent      — trail/blood trackers (Echo, upcoming scent hunters), Dried Lavender, Scentless
//   soul       — Wraith / spirit range (Faint Soul, Veiled Locket)
//   cold       — frost slow / chill (Cold One, Ember Stone, Cold Blooded)
//   physical   — metal / movement / vibration (Crawler, upcoming Inquisitor/webs), Lead Coin
//   deception  — fake tells (Mimic, Caller, Illusioner, Reflection), Cracked Lens
//
// Return value is a range/strength multiplier: < 1 means the hunter has a harder
// time (closer range, slower spot, weaker trail). Charms are per-player; perk
// sense mods follow team perkMods in co-op.

export const SENSE_CATEGORIES = Object.freeze([
  'sight', 'hearing', 'scent', 'soul', 'cold', 'physical', 'deception',
]);

/** Primary sense per kind. Variants fall back to the parent. */
export const KIND_SENSE = Object.freeze({
  watcher: 'hearing', hollow: 'hearing', crawler: 'hearing', mimic: 'deception',
  tally: 'hearing', lullaby: 'hearing', anesthetist: 'hearing', sleeper: 'hearing', inquisitor: 'physical',
  still: 'sight', moth: 'sight', lantern: 'sight', grinner: 'sight', taxidermist: 'sight', patientzero: 'sight',
  twins: 'sight', mourner: 'scent', wendigo: 'scent', echo: 'scent', understudy: 'scent',
  wraith: 'soul', hungryghost: 'soul', krasue: 'soul',
  cold: 'cold', rot: 'physical',
  faceless: 'deception', caller: 'deception', illusioner: 'deception', reflection: 'deception',
});

function mulOf(bag, sense) {
  if (!bag) return 1;
  const nested = bag.sense?.[sense];
  if (typeof nested === 'number' && Number.isFinite(nested)) return nested;
  const flat = bag[`${sense}Mul`];
  if (typeof flat === 'number' && Number.isFinite(flat)) return flat;
  return 1;
}

/**
 * Combined detection multiplier for one survivor vs one sense.
 * @param {object} player  local player or RemotePlayer
 * @param {'sight'|'hearing'|'scent'|'soul'|'cold'|'physical'|'deception'} sense
 */
const DETECTION_SENSES = new Set(['soul', 'sight', 'hearing', 'physical']);

export function getSenseMul(player, sense) {
  if (!SENSE_CATEGORIES.includes(sense)) return 1;
  const perk = mulOf(player?.perkMods, sense);
  const charm = mulOf(player?.charmMods, sense);
  const extra = typeof player?.senseMul === 'function' ? player.senseMul(sense) : 1;
  const handicap = Number(player?.handicapSenseMul);
  const out = perk * charm * (Number.isFinite(extra) ? extra : 1) * (Number.isFinite(handicap) && handicap > 0 ? handicap : 1);
  const floor = DETECTION_SENSES.has(sense) ? 0.5 : 0.15;
  return Math.max(floor, Math.min(3.5, out));
}

/** Scale a detection range by the survivor's sense mul. */
export function senseRange(player, sense, metres) {
  return metres * getSenseMul(player, sense);
}

/** Deception: how soon a fake shows its tell (seconds). Lower mul → sooner. */
export function deceptionTellScale(player) {
  return getSenseMul(player, 'deception');
}

export function senseForKind(kind, parentOf = null) {
  let cur = kind;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    if (KIND_SENSE[cur]) return KIND_SENSE[cur];
    seen.add(cur);
    cur = typeof parentOf === 'function' ? parentOf(cur) : null;
  }
  return 'hearing';
}
