#!/usr/bin/env node
/**
 * Seeded Gauntlet beatability model.
 *
 * Uses real generateGauntletRun (main counts, stray caps/chances, pairings,
 * fairness through 80, maps/missions). Survival chance is a skilled-player
 * model — Hold Still has no headless night bot, so levels are not played.
 *
 * Assumptions (skilled, campaign-cleared, 3-slot kit, 15s skippable restock):
 *  - Live table is 50 nights, fair throughout. Target ~1–2% skilled solo
 *    full-clear (near-impossible but beatable). 0.97^50 ≈ 21.8% with one
 *    main and no extras, so extras + strays + ramped speed have to do the
 *    rest of the work.
 *  - Extra mains: ×0.88 / 0.84 for the 2nd–3rd.
 *  - Each stray ×0.985; stealers ×0.97 extra.
 *  - Speed/sense/loot from gauntletDifficulty; co-op handicapForPlayers
 *    already scales those. Squad fail chance is shared-map (not 4 independent).
 *  - Kit carries between nights; lootMul and SAFE_ROOM_SECONDS refill it.
 *
 * Run: node tools/gauntlet-sim.mjs
 */
import {
  extraMainSlotsForLevel, GAUNTLET_LEVELS, MAIN_IDS, SAFE_ROOM_SECONDS,
  gauntletDifficulty as liveDifficulty, rollExtraMainCount, strayCapForLevel,
  strayChanceForLevel,
} from '../src/gauntlet/config.js';
import { generateGauntletRun } from '../src/gauntlet/generate.js';
import { unfairReasons } from '../src/gauntlet/fairness.js';
import { handicapForPlayers } from '../src/campaign/handicaps.js';
import { WILDCARD_POOL } from '../src/monsters/wildcard.js';
import {
  BEACONS_NEEDED, DAWN_SECONDS_DEFAULT, DAWN_SECONDS_MAX, EVIDENCE_NEEDED,
  GETAWAY_FUEL_NEEDED, SUPPLY_NEEDED,
} from '../src/modes/logic.js';
import { ITEM_STEALING_STRAYS, INSTANT_PRESSURE, UNREMOVABLE } from '../src/gauntlet/fairness.js';

const BASE_SOLO = 0.985;
const EXTRA_MAIN_MUL = [0.92, 0.88, 0.86, 0.84];
const STRAY_MUL = 0.992;
const STEAL_MUL = 0.98;
const UNFAIR_MUL = 0.92;
const SQUAD_FAIL_EXP = 0.22;
const SEEDS = 48;

function clamp01(x) {
  return Math.min(0.999, Math.max(0.02, x));
}

function extraMainFactor(extraCount) {
  let f = 1;
  for (let i = 0; i < extraCount; i++) f *= EXTRA_MAIN_MUL[Math.min(i, EXTRA_MAIN_MUL.length - 1)];
  return f;
}

function missionPressure(mission, handicap) {
  let p = 1;
  if (mission === 'dawn') {
    const dur = Math.min(DAWN_SECONDS_MAX, Math.round(DAWN_SECONDS_DEFAULT * (handicap.dawnSeconds / DAWN_SECONDS_DEFAULT)));
    p *= dur >= 400 ? 0.995 : 0.97;
  }
  if (mission === 'evidence' && handicap.evidenceNeeded > EVIDENCE_NEEDED) p *= 0.985;
  if (mission === 'supply' && handicap.supplyNeeded > SUPPLY_NEEDED) p *= 0.985;
  if (mission === 'beacons') p *= 1 - 0.004 * Math.max(0, BEACONS_NEEDED - 3);
  if (mission === 'getaway') p *= GETAWAY_FUEL_NEEDED <= 2 ? 0.995 : 0.98;
  return p;
}

function kitAfterNight(kit, lootMul, strays, mains) {
  const steal = strays.some((id) => ITEM_STEALING_STRAYS.includes(id));
  const spend = 0.04 + 0.03 * Math.max(0, mains.length - 1) + 0.008 * strays.length + (steal ? 0.06 : 0);
  const refill = lootMul * 0.14 + (SAFE_ROOM_SECONDS / 60) * 0.06;
  return Math.min(1, Math.max(0.35, kit * (1 - spend) + refill));
}

/** Per-level survival for one skilled team. Model, not a played night. */
export function survivalForLevel(levelPlan, { players = 1, kit = 0.55 } = {}) {
  const mains = levelPlan.mains ?? [levelPlan.monster];
  const strays = levelPlan.strays ?? [];
  const handicap = handicapForPlayers(players);
  const diff = levelPlan.difficulty ?? liveDifficulty(levelPlan.level);
  const speedMul = diff.speedMul * handicap.speedMul;
  const senseMul = diff.senseMul * handicap.senseMul;
  const lootMul = diff.lootMul * handicap.lootMul;
  const after80 = (levelPlan.level ?? 0) > GAUNTLET_LEVELS;
  const reasons = unfairReasons(mains, strays, levelPlan.mission);

  let p = BASE_SOLO;
  p *= extraMainFactor(Math.max(0, mains.length - 1));
  p *= STRAY_MUL ** strays.length;
  for (const id of strays) {
    if (ITEM_STEALING_STRAYS.includes(id)) p *= STEAL_MUL;
  }
  p *= 1 - 0.10 * (speedMul - 1);
  p *= 1 - 0.06 * (senseMul - 1);
  p *= 0.97 + 0.03 * lootMul;
  p *= 0.985 + 0.015 * kit;
  p *= missionPressure(levelPlan.mission, handicap);
  if (after80 && reasons.length) p *= UNFAIR_MUL ** Math.min(2, reasons.length);
  const instant = mains.filter((id) => INSTANT_PRESSURE.includes(id)).length;
  if (instant >= 3) p *= 0.88;
  if (mains.includes('echo') && UNREMOVABLE.includes('echo') && instant >= 2) p *= 0.9;

  if (players >= 2) {
    const fail = 1 - clamp01(p);
    p = 1 - fail ** (1 + SQUAD_FAIL_EXP * (players - 1));
  }
  return {
    p: clamp01(p),
    reasons,
    speedMul,
    senseMul,
    lootMul,
    kit,
    mains: mains.length,
    strays: strays.length,
  };
}

export function literallyImpossible(levelPlan, { players = 1 } = {}) {
  const flags = [];
  const mains = levelPlan.mains ?? [];
  const strays = levelPlan.strays ?? [];
  const cap = levelPlan.strayCap ?? strayCapForLevel(levelPlan.level);
  if (cap > WILDCARD_POOL.length) flags.push(`stray-cap-${cap}-exceeds-pool-${WILDCARD_POOL.length}`);
  if (strays.length > WILDCARD_POOL.length) flags.push('more-strays-than-pool');
  const threats = mains.length + strays.length;
  if (threats > 22) flags.push(`threat-count-${threats}`);
  const handicap = handicapForPlayers(players);
  if (handicap.dawnSeconds > DAWN_SECONDS_MAX + 1 && levelPlan.mission === 'dawn') {
    flags.push('dawn-timer-unclamped');
  }
  if (mains.length > MAIN_IDS.length) flags.push('more-mains-than-roster');
  return flags;
}

export const TABLES = {
  live: {
    name: 'live (#45)',
    levelCount: GAUNTLET_LEVELS,
    strayCapForLevel,
    strayChanceForLevel,
    extraMainSlotsForLevel,
    rollExtraMainCount,
    gauntletDifficulty: liveDifficulty,
  },
  A: {
    name: 'A: 100 levels, gentler after 50',
    levelCount: 100,
    fairAfterLevel: 100,
    strayCapForLevel(level) {
      const n = Math.floor(Number(level)) || 1;
      if (n <= 12) return 1;
      if (n <= 20) return 2;
      if (n <= 30) return 3;
      if (n <= 40) return 4;
      if (n <= 50) return 5;
      if (n <= 75) return 5;
      return 6;
    },
    strayChanceForLevel(level) {
      const n = Math.floor(Number(level)) || 1;
      if (n <= 20) return strayChanceForLevel(n);
      return Math.min(0.78, 0.65 + 0.004 * (n - 20));
    },
    extraMainSlotsForLevel(level) {
      const n = Math.floor(Number(level)) || 1;
      if (n < 25) return { slots: 0, chance: 0 };
      if (n < 50) return { slots: 1, chance: 0.12 + 0.38 * ((n - 25) / 24) };
      if (n < 100) return { slots: 1, chance: 0.28 + 0.20 * ((n - 50) / 49) };
      return { slots: 2, chance: 0.30 };
    },
    gauntletDifficulty(level) {
      const n = Math.floor(Number(level)) || 1;
      const base = liveDifficulty(n);
      if (n <= 50) return base;
      return {
        speedMul: Math.min(1.14, base.speedMul),
        senseMul: Math.min(1.18, base.senseMul),
        lootMul: Math.max(0.64, base.lootMul),
      };
    },
  },
  B: {
    name: 'B: 75 levels, slightly toned-down ramp',
    levelCount: 75,
    fairAfterLevel: 75,
    strayCapForLevel(level) {
      const n = Math.floor(Number(level)) || 1;
      if (n <= 12) return 1;
      if (n <= 20) return 2;
      if (n <= 30) return 3;
      if (n <= 45) return 4;
      if (n <= 60) return 5;
      return 6;
    },
    strayChanceForLevel(level) {
      const n = Math.floor(Number(level)) || 1;
      if (n <= 20) return strayChanceForLevel(n);
      return Math.min(0.88, 0.7 + 0.006 * (n - 20));
    },
    extraMainSlotsForLevel(level) {
      const n = Math.floor(Number(level)) || 1;
      if (n < 25) return { slots: 0, chance: 0 };
      if (n < 50) return { slots: 1, chance: 0.12 + 0.36 * ((n - 25) / 24) };
      if (n < 75) return { slots: 1, chance: 0.42 + 0.22 * ((n - 50) / 24) };
      return { slots: 2, chance: 0.40 };
    },
    gauntletDifficulty(level) {
      const n = Math.floor(Number(level)) || 1;
      const base = liveDifficulty(Math.min(n, 75));
      return {
        speedMul: Math.min(1.16, base.speedMul),
        senseMul: Math.min(1.22, base.senseMul),
        lootMul: Math.max(0.62, base.lootMul),
      };
    },
  },
};

function printCapTable(fn, max) {
  const rows = [];
  for (let n = 1; n <= max; n++) {
    const cap = fn(n);
    const last = rows[rows.length - 1];
    if (!last || last.cap !== cap) rows.push({ from: n, to: n, cap });
    else last.to = n;
  }
  return rows.map((r) => `  ${String(r.from).padStart(3)}–${String(r.to).padStart(3)}  stray cap ${r.cap}`).join('\n');
}

function printMainTable(slotsFn, max) {
  const lines = [];
  for (const n of [1, 24, 25, 40, 49, 50, 60, 74, 75, 90, 99, 100].filter((x) => x <= max)) {
    const { slots, chance } = slotsFn(n);
    lines.push(`  lv ${String(n).padStart(3)}  extra slots ${slots}  newest-slot chance ${chance.toFixed(3)}  (max mains ${slots + 1})`);
  }
  return lines.join('\n');
}

function evaluatePlan(plan, players) {
  let kit = 0.8;
  let win = 1;
  const per = [];
  const impossible = [];
  let worst = { p: 1, level: 1 };
  for (const lv of plan.levels) {
    const flags = literallyImpossible(lv, { players });
    if (flags.length) impossible.push({ level: lv.level, flags, mains: lv.mains, strays: lv.strays, mission: lv.mission });
    const s = survivalForLevel(lv, { players, kit });
    kit = kitAfterNight(kit, s.lootMul, lv.strays, lv.mains);
    win *= s.p;
    per.push({
      level: lv.level, p: s.p, mains: s.mains, strays: s.strays,
      mission: lv.mission, mapId: lv.mapId, reasons: s.reasons, kit,
    });
    if (s.p < worst.p) worst = { p: s.p, level: lv.level, mains: s.mains, strays: s.strays };
  }
  return { win, per, impossible, worst, kit };
}

function decadeMeans(per) {
  const buckets = new Map();
  for (const row of per) {
    const key = `${Math.floor((row.level - 1) / 10) * 10 + 1}–${Math.floor((row.level - 1) / 10) * 10 + 10}`;
    const b = buckets.get(key) ?? { p: 0, n: 0, mains: 0, strays: 0 };
    b.p += row.p;
    b.mains += row.mains;
    b.strays += row.strays;
    b.n += 1;
    buckets.set(key, b);
  }
  return [...buckets.entries()].map(([band, b]) => ({
    band,
    p: b.p / b.n,
    mains: b.mains / b.n,
    strays: b.strays / b.n,
  }));
}

function runVariant(key, players) {
  const tables = TABLES[key];
  const wins = [];
  const worsts = [];
  const impossibles = [];
  let samplePer = null;
  for (let i = 0; i < SEEDS; i++) {
    const seed = `gauntlet-sim-${key}-${i}`;
    const plan = generateGauntletRun(seed, {
      tables: key === 'live' ? null : tables,
      levelCount: tables.levelCount,
    });
    const ev = evaluatePlan(plan, players);
    wins.push(ev.win);
    worsts.push(ev.worst);
    impossibles.push(...ev.impossible.map((x) => ({ seed, ...x })));
    if (i === 0) samplePer = ev.per;
  }
  wins.sort((a, b) => a - b);
  const mean = wins.reduce((a, b) => a + b, 0) / wins.length;
  const median = wins[Math.floor(wins.length / 2)];
  const geoNight = samplePer.reduce((a, r) => a + Math.log(r.p), 0) / samplePer.length;
  return {
    key,
    name: tables.name,
    players,
    levels: tables.levelCount,
    meanWin: mean,
    medianWin: median,
    minWin: wins[0],
    maxWin: wins[wins.length - 1],
    meanLogP: geoNight,
    decades: decadeMeans(samplePer),
    worstAcross: worsts.reduce((a, b) => (b.p < a.p ? b : a)),
    impossibleCount: impossibles.length,
    impossibleSample: impossibles.slice(0, 8),
    sampleTail: samplePer.slice(-3),
    sampleHead: samplePer.slice(0, 3),
  };
}

function fmtPct(x) {
  if (x < 1e-6) return x.toExponential(2);
  if (x < 0.0001) return `${(x * 100).toExponential(2)}%`;
  return `${(x * 100).toFixed(3)}%`;
}

function report(rep) {
  const lines = [
    `\n## ${rep.name}  (${rep.players === 1 ? 'skilled solo' : `${rep.players}-player squad`})`,
    `seeds ${SEEDS}  nights ${rep.levels}`,
    `expected full-clear chance  mean ${fmtPct(rep.meanWin)}  median ${fmtPct(rep.medianWin)}  range ${fmtPct(rep.minWin)}–${fmtPct(rep.maxWin)}`,
    `hardest modelled night (one seed's worst): lv ${rep.worstAcross.level}  p=${rep.worstAcross.p.toFixed(3)}  mains ${rep.worstAcross.mains} strays ${rep.worstAcross.strays}`,
    `literally-impossible flags: ${rep.impossibleCount} across seeds`,
    'per-decade mean survival / mains / strays (seed 0):',
    ...rep.decades.map((d) => `  ${d.band.padEnd(8)}  p=${d.p.toFixed(3)}  mains ${d.mains.toFixed(2)}  strays ${d.strays.toFixed(2)}`),
  ];
  if (rep.impossibleSample.length) {
    lines.push('impossible sample:');
    for (const x of rep.impossibleSample) {
      lines.push(`  ${x.seed} lv ${x.level} ${x.flags.join(',')} mains=${x.mains} strays=${x.strays.length}`);
    }
  }
  return lines.join('\n');
}

const args = new Set(process.argv.slice(2));
if (!args.has('--quiet-import')) {
  const playerSets = [1, 4];
  console.log('Gauntlet beatability model (not a played bot).');
  console.log(`MAIN_IDS ${MAIN_IDS.length}  WILDCARD_POOL ${WILDCARD_POOL.length}  SAFE_ROOM ${SAFE_ROOM_SECONDS}s  inventory 3 slots.`);
  console.log('No headless night runner exists; calibration is the 97% one-main skilled baseline.\n');

  console.log('### Live stray caps');
  console.log(printCapTable(strayCapForLevel, GAUNTLET_LEVELS));
  console.log('### Live extra-main slots');
  console.log(printMainTable(extraMainSlotsForLevel, GAUNTLET_LEVELS));

  const wantAll = args.has('--all');
  const variants = wantAll ? ['live', 'A', 'B'] : ['live'];
  if (wantAll) {
    console.log('\n### Option A stray caps');
    console.log(printCapTable(TABLES.A.strayCapForLevel, 100));
    console.log('### Option A extra-main slots');
    console.log(printMainTable(TABLES.A.extraMainSlotsForLevel, 100));
    console.log('\n### Option B stray caps');
    console.log(printCapTable(TABLES.B.strayCapForLevel, 75));
    console.log('### Option B extra-main slots');
    console.log(printMainTable(TABLES.B.extraMainSlotsForLevel, 75));
  }

  for (const players of playerSets) {
    for (const key of variants) console.log(report(runVariant(key, players)));
  }
}
