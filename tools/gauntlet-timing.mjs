#!/usr/bin/env node
import { generateGauntletRun } from '../src/gauntlet/generate.js';
import { estimateGauntletRun, formatDuration } from '../src/gauntlet/timing.js';
import { GAUNTLET_LEVELS, SAFE_ROOM_SECONDS } from '../src/gauntlet/config.js';

const SEEDS = 24;
const rows = [];
for (let i = 0; i < SEEDS; i++) {
  const plan = generateGauntletRun(`timing-${i}`);
  rows.push(estimateGauntletRun({
    levels: plan.levels.length,
    rooms: plan.levels.length - 1,
    missions: plan.levels.map((lv) => lv.mission),
  }));
}

function mean(key, pace) {
  return rows.reduce((a, r) => a + r[pace][key], 0) / rows.length;
}

const uniform = estimateGauntletRun();
console.log(`Gauntlet timing (${GAUNTLET_LEVELS} full-length nights, ${SAFE_ROOM_SECONDS}s restock)`);
console.log('Uniform mix of modes:');
for (const pace of ['fast', 'avg', 'slow']) {
  console.log(`  ${pace.padEnd(5)}  ${formatDuration(uniform[pace].totalSeconds)}  (${uniform[pace].totalMinutes.toFixed(1)} min)`);
}
console.log(`Seeded mix (${SEEDS} plans):`);
for (const pace of ['fast', 'avg', 'slow']) {
  console.log(`  ${pace.padEnd(5)}  ${formatDuration(mean('totalSeconds', pace))}  (${mean('totalMinutes', pace).toFixed(1)} min)`);
}
