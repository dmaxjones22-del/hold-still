// Pure win / lose / progress helpers for the six new missions.
// Kept free of Three.js and DOM so node unit tests can import them directly.

/** Dawn: survive until the clock hits zero. Tunable window is ~6–8 minutes. */
export const DAWN_SECONDS_DEFAULT = 7 * 60;
export const DAWN_SECONDS_MIN = 6 * 60;
export const DAWN_SECONDS_MAX = 8 * 60;

export function clampDawnDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n)) return DAWN_SECONDS_DEFAULT;
  return Math.min(DAWN_SECONDS_MAX, Math.max(DAWN_SECONDS_MIN, n));
}

export function dawnProgress(elapsed, duration = DAWN_SECONDS_DEFAULT) {
  const d = Math.max(1, duration);
  return Math.min(1, Math.max(0, elapsed / d));
}

/** Monster anger 0..1 as dawn approaches (more aggressive near sunrise). */
export function dawnAnger(progress) {
  return Math.min(1, Math.max(0, progress) ** 1.15);
}

export function dawnWon({ elapsed, duration, living }) {
  return elapsed >= duration && living > 0;
}

export function dawnLost({ elapsed, duration, living }) {
  return living <= 0 && elapsed < duration;
}

/** Getaway: fuel cans + keys into the vehicle, then a noisy hold to start it. */
export const GETAWAY_FUEL_NEEDED = 2;
export const GETAWAY_START_HOLD = 4.5;
export const GETAWAY_START_NOISE = 48;

export function getawayCanStart({ fuelLoaded, keysLoaded, fuelNeeded = GETAWAY_FUEL_NEEDED }) {
  return fuelLoaded >= fuelNeeded && keysLoaded;
}

export function getawayWon({ started, escaped }) {
  return !!(started && escaped);
}

/** Evidence: photograph N anomalies with a camera, then reach the exit. */
export const EVIDENCE_NEEDED = 5;
export const EVIDENCE_FLASH_NOISE = 36;
export const EVIDENCE_FLASH_RANGE = 9;
export const EVIDENCE_AIM_DOT = 0.72; // how directly you must face the anomaly
export const EVIDENCE_AIM_RANGE = 8;

export function evidenceCanUnlock({ photos, needed = EVIDENCE_NEEDED, hasCamera }) {
  return hasCamera && photos >= needed;
}

export function evidenceWon({ exitUnlocked, escaped }) {
  return !!(exitUnlocked && escaped);
}

/** Beacons: light N fires, then survive a wait or reach extract. */
export const BEACONS_NEEDED = 3;
export const BEACONS_HOLD = 2.8;
export const BEACONS_HOLD_NOISE = 28;
export const BEACONS_RESCUE_WAIT = 60;

export function beaconsReady({ lit, needed = BEACONS_NEEDED }) {
  return lit >= needed;
}

export function beaconsWon({ lit, needed = BEACONS_NEEDED, waitLeft, atExtract, escaped }) {
  if (lit < needed) return false;
  if (escaped) return true;
  if (atExtract) return true;
  return waitLeft <= 0;
}

/** Supply Run: deliver N medicine one-at-a-time into the safe room. */
export const SUPPLY_NEEDED = 4;

export function supplyDelivered(delivered, needed = SUPPLY_NEEDED) {
  return Math.min(needed, Math.max(0, delivered));
}

export function supplyIsCheckpoint(delivered) {
  return delivered > 0;
}

export function supplyWon({ delivered, needed = SUPPLY_NEEDED, escaped }) {
  return delivered >= needed && !!escaped;
}

export function supplyInSafeRoom(safeRoom, x, z) {
  if (!safeRoom) return false;
  if (typeof safeRoom.contains === 'function') return safeRoom.contains(x, z);
  const radius = safeRoom.radius ?? 3.2;
  return Math.hypot(x - safeRoom.cell.x, z - safeRoom.cell.z) <= radius;
}

/** Lockdown: restore power at N breakers (mini-puzzle each), then open blast door. */
export const LOCKDOWN_BREAKERS = 2;
export const LOCKDOWN_SWITCHES = 3;
export const LOCKDOWN_BLAST_HOLD = 6.5;
export const LOCKDOWN_BLAST_NOISE = 55;

export function lockdownBreakerSolved(progress, switches = LOCKDOWN_SWITCHES) {
  return progress >= switches;
}

export function lockdownPowerRestored({ solved, needed = LOCKDOWN_BREAKERS }) {
  return solved >= needed;
}

export function lockdownCanOpenDoor({ powerRestored }) {
  return !!powerRestored;
}

export function lockdownWon({ doorOpen, escaped }) {
  return !!(doorOpen && escaped);
}

/** Advance a switch-order puzzle: correct next index increments; wrong resets to 0. */
export function lockdownToggleSwitch(state, index) {
  const order = state.order ?? [0, 1, 2];
  const next = state.progress ?? 0;
  if (order[next] === index) {
    const progress = next + 1;
    return { ...state, progress, solved: progress >= order.length };
  }
  return { ...state, progress: 0, solved: false };
}
