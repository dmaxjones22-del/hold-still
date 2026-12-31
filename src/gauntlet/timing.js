// Full-length mission times for a 20-night Gauntlet (no quick cuts).
import { GAUNTLET_LEVELS, SAFE_ROOM_SECONDS } from './config.js';
import { BEACONS_RESCUE_WAIT, DAWN_SECONDS_DEFAULT } from '../modes/logic.js';

/** Seconds of play per night, not including the safe room. Dawn is a hard timer. */
export const FULL_PLAY_SECONDS = Object.freeze({
  fuses: { fast: 150, avg: 270, slow: 420 },
  keycard: { fast: 180, avg: 300, slow: 480 },
  radio: { fast: 160, avg: 280, slow: 450 },
  rescue: { fast: 180, avg: 320, slow: 500 },
  dawn: { fast: DAWN_SECONDS_DEFAULT, avg: DAWN_SECONDS_DEFAULT, slow: DAWN_SECONDS_DEFAULT },
  getaway: { fast: 170, avg: 300, slow: 480 },
  evidence: { fast: 190, avg: 330, slow: 520 },
  beacons: {
    fast: 140 + BEACONS_RESCUE_WAIT * 0.4,
    avg: 200 + BEACONS_RESCUE_WAIT * 0.7,
    slow: 280 + BEACONS_RESCUE_WAIT,
  },
  supply: { fast: 200, avg: 360, slow: 540 },
  lockdown: { fast: 170, avg: 300, slow: 480 },
});

const ROOM = { fast: 8, avg: 25, slow: SAFE_ROOM_SECONDS };

function meanPlay(pace) {
  const vals = Object.values(FULL_PLAY_SECONDS).map((row) => row[pace]);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function playSecondsForMission(mission, pace) {
  const row = FULL_PLAY_SECONDS[mission] ?? FULL_PLAY_SECONDS.fuses;
  return row[pace];
}

export function estimateGauntletRun({ levels = GAUNTLET_LEVELS, rooms = Math.max(0, levels - 1), missions = null } = {}) {
  const out = {};
  for (const pace of ['fast', 'avg', 'slow']) {
    const play = missions?.length
      ? missions.reduce((sum, id) => sum + playSecondsForMission(id, pace), 0)
      : meanPlay(pace) * levels;
    const rest = ROOM[pace] * rooms;
    out[pace] = {
      playSeconds: play,
      roomSeconds: rest,
      totalSeconds: play + rest,
      totalMinutes: (play + rest) / 60,
    };
  }
  return out;
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  const h = Math.floor(m / 60);
  if (h) return `${h}h ${m % 60}m`;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}
