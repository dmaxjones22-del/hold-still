// Tuning numbers and pure rules for the six newer missions. No Three.js or DOM, so tests can import it directly.

/** Dawn: seconds until sunrise. Keep it between the two limits. */
export const DAWN_SECONDS_DEFAULT = 7 * 60;
export const DAWN_SECONDS_MIN = 6 * 60;
export const DAWN_SECONDS_MAX = 490;
/** Dawn: seconds between the monster being drawn towards someone, early in the night and right before sunrise. */
export const DAWN_RESTLESS_EARLY = 50;
export const DAWN_RESTLESS_LATE = 14;

export function clampDawnDuration(seconds, { allowShort = false } = {}) {
  const n = Number(seconds);
  if (!Number.isFinite(n)) return DAWN_SECONDS_DEFAULT;
  const min = allowShort ? 30 : DAWN_SECONDS_MIN;
  return Math.min(DAWN_SECONDS_MAX, Math.max(min, n));
}

export function dawnProgress(elapsed, duration = DAWN_SECONDS_DEFAULT) {
  return Math.min(1, Math.max(0, elapsed / Math.max(1, duration)));
}

/** Monster anger 0..1 as dawn approaches. */
export function dawnAnger(progress) {
  return Math.min(1, Math.max(0, progress) ** 1.15);
}

export function dawnRestlessEvery(progress) {
  return DAWN_RESTLESS_EARLY + (DAWN_RESTLESS_LATE - DAWN_RESTLESS_EARLY) * progress;
}

export const GETAWAY_FUEL_NEEDED = 2;
export const GETAWAY_START_HOLD = 4.5;
export const GETAWAY_START_NOISE = 48;

export const EVIDENCE_NEEDED = 5;
export const EVIDENCE_FLASH_NOISE = 36;
/** How far away the light of the flash still affects a monster that can see it. */
export const EVIDENCE_FLASH_RANGE = 12;
export const EVIDENCE_FLASH_COOLDOWN = 1;
/** How directly you must face the anomaly: 1 is dead ahead. */
export const EVIDENCE_AIM_DOT = 0.85;
export const EVIDENCE_AIM_RANGE = 8;

export const BEACONS_NEEDED = 3;
export const BEACONS_HOLD = 2.8;
export const BEACONS_HOLD_NOISE = 28;
export const BEACONS_RESCUE_WAIT = 60;
export const BEACONS_EXTRACT_RANGE = 1.8;

export const SUPPLY_NEEDED = 4;

export const LOCKDOWN_BREAKERS = 2;
export const LOCKDOWN_SWITCHES = 3;
export const LOCKDOWN_BLAST_HOLD = 6.5;
export const LOCKDOWN_BLAST_NOISE = 55;

/** Switch-order puzzle: the right switch moves on, a wrong one starts again. */
export function lockdownToggleSwitch(state, index) {
  if (state.order[state.progress] !== index) return { ...state, progress: 0, solved: false };
  const progress = state.progress + 1;
  return { ...state, progress, solved: progress >= state.order.length };
}
