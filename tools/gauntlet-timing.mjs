#!/usr/bin/env node
/**
 * Expected Gauntlet run length from quick-mode timers (no headless play bot).
 * Dawn is a hard 90s. Other modes use compact-count walk times (60–100s slow).
 */
import { generateGauntletRun } from '../src/gauntlet/generate.js';
import { estimateGauntletRun, formatDuration } from '../src/gauntlet/timing.js';
import { GAUNTLET_LEVELS, SAFE_ROOM_SECONDS } from '../src/gauntlet/config.js';

const SEEDS = 24;
const rows = [];
for (let i = 0; i < SEEDS; i++) {
  const plan = generateGauntletRun(`timing-${i}`);
  const missions = plan.levels.map((lv) => lv.mission);
  rows.push(estimateGauntletRun({
    levels: plan.levels.length,
    rooms: plan.levels.length - 1,
    missions,
  }));
}

function mean(key, pace) {
  return rows.reduce((a, r) => a + r[pace][key], 0) / rows.length;
}

const uniform = estimateGauntletRun();
console.log(`Gauntlet timing (${GAUNTLET_LEVELS} nights, ${SAFE_ROOM_SECONDS}s skippable restock)`);
console.log('Uniform mix of modes:');
for (const pace of ['fast', 'avg', 'slow']) {
  console.log(`  ${pace.padEnd(5)}  ${formatDuration(uniform[pace].totalSeconds)}  (${uniform[pace].totalMinutes.toFixed(1)} min)`);
}
console.log(`Seeded mix (${SEEDS} plans):`);
for (const pace of ['fast', 'avg', 'slow']) {
  console.log(`  ${pace.padEnd(5)}  ${formatDuration(mean('totalSeconds', pace))}  (${(mean('totalMinutes', pace)).toFixed(1)} min)`);
}
const slow = mean('totalSeconds', 'slow');
if (slow >= 2 * 3600) {
  console.error(`FAIL: slow estimate ${formatDuration(slow)} is not under 2 hours`);
  process.exit(1);
}
console.log('Slow estimate is under 2 hours.');
