// Expected Gauntlet run length with quick missions + 15 s skippable restock.
import { GAUNTLET_LEVELS, SAFE_ROOM_SECONDS } from './config.js';
import { GAUNTLET_BEACON_WAIT, GAUNTLET_DAWN_SECONDS } from './quick.js';

/** Play seconds per night (not including the safe room). Dawn is a hard timer. */
export const QUICK_PLAY_SECONDS = Object.freeze({
  fuses: { fast: 40, avg: 70, slow: 95 },
  keycard: { fast: 45, avg: 75, slow: 100 },
  radio: { fast: 40, avg: 70, slow: 95 },
  rescue: { fast: 45, avg: 75, slow: 100 },
  dawn: { fast: GAUNTLET_DAWN_SECONDS, avg: GAUNTLET_DAWN_SECONDS, slow: GAUNTLET_DAWN_SECONDS },
  getaway: { fast: 50, avg: 80, slow: 100 },
  evidence: { fast: 35, avg: 65, slow: 90 },
  beacons: { fast: 35 + 10, avg: 55 + GAUNTLET_BEACON_WAIT * 0.4, slow: 80 + GAUNTLET_BEACON_WAIT },
  supply: { fast: 40, avg: 70, slow: 95 },
  lockdown: { fast: 45, avg: 75, slow: 100 },
});

const ROOM = { fast: 4, avg: 10, slow: SAFE_ROOM_SECONDS };

function meanPlay(pace) {
  const vals = Object.values(QUICK_PLAY_SECONDS).map((row) => row[pace]);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function playSecondsForMission(mission, pace) {
  const row = QUICK_PLAY_SECONDS[mission] ?? QUICK_PLAY_SECONDS.fuses;
  return row[pace];
}

export function estimateGauntletRun({ levels = GAUNTLET_LEVELS, rooms = Math.max(0, levels - 1), missions = null } = {}) {
  const out = {};
  for (const pace of ['fast', 'avg', 'slow']) {
    let play;
    if (missions?.length) {
      play = missions.reduce((sum, id) => sum + playSecondsForMission(id, pace), 0);
    } else {
      play = meanPlay(pace) * levels;
    }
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
