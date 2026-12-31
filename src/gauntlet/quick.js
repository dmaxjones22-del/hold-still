// Gauntlet-only short missions. Campaign and free play keep the full counts.
import {
  BEACONS_HOLD, GETAWAY_START_HOLD, LOCKDOWN_BLAST_HOLD,
} from '../modes/logic.js';

export const GAUNTLET_DAWN_SECONDS = 90;
export const GAUNTLET_BEACON_WAIT = 20;
export const GAUNTLET_RADIO_CRY = 5.2;

export function isGauntletQuick(game) {
  return !!game?.gauntletLevel;
}

export function fusesNeededFor(game) {
  return isGauntletQuick(game) ? 1 : 3;
}

export function notesNeededFor(game) {
  return isGauntletQuick(game) ? 1 : 3;
}

export function gauntletQuickCounts(game) {
  if (!isGauntletQuick(game)) return null;
  return {
    fuses: 1,
    notes: 1,
    anomalies: 1,
    beacons: 1,
    medicine: 1,
    fuel: 1,
    breakers: 1,
  };
}

/** Passed into resolveModeAnchors so objectives sit closer together. */
export function gauntletAnchorOpts(game, avoid = []) {
  const extraCounts = gauntletQuickCounts(game);
  return {
    avoid,
    extraCounts: extraCounts ?? {},
    minFromStart: extraCounts ? 1 : 4,
  };
}

export function applyGauntletQuick(game) {
  if (!isGauntletQuick(game) || !game.handicap) return;
  game.fusesNeeded = 1;
  game.handicap = {
    ...game.handicap,
    evidenceNeeded: 1,
    supplyNeeded: 1,
    dawnSeconds: GAUNTLET_DAWN_SECONDS,
    getawayFuel: 1,
    getawayHold: GETAWAY_START_HOLD * 0.55,
    beaconsNeeded: 1,
    beaconWait: GAUNTLET_BEACON_WAIT,
    beaconHold: BEACONS_HOLD * 0.7,
    lockdownBreakers: 1,
    lockdownSwitches: 2,
    lockdownBlast: LOCKDOWN_BLAST_HOLD * 0.55,
  };
}

export function compactSpawnCell(level) {
  const [exit] = level.find('X');
  const [start] = level.find('S');
  if (!exit || !level.floor) return start;
  let best = start;
  let bestScore = Infinity;
  for (const cell of level.floor) {
    if (cell.char === 'X' || cell.char === 'M') continue;
    const dExit = Math.hypot(cell.x - exit.x, cell.z - exit.z);
    if (dExit < 2.2 || dExit > 9) continue;
    const dStart = start ? Math.hypot(cell.x - start.x, cell.z - start.z) : 0;
    const score = dExit + dStart * 0.15;
    if (score < bestScore) {
      bestScore = score;
      best = cell;
    }
  }
  return best || start;
}

