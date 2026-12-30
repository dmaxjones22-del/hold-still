import {
  LEVEL_UNLOCKS,
  MULTIPLIERS,
  PAYOUTS,
  levelFromTotalXp,
  totalXpForLevel,
} from './config.js';

export function runMultiplier({ wildcardCount = 0, wildcardMax = 1, wildcardChance = 35 } = {}) {
  let mul = 1;
  mul += Math.max(0, wildcardCount) * MULTIPLIERS.perActiveWildcard;
  if (wildcardMax > 0) mul += wildcardMax * MULTIPLIERS.wildcardMaxBonus;
  const extraChance = Math.max(0, wildcardChance - MULTIPLIERS.wildcardChanceBaseline);
  mul += extraChance * MULTIPLIERS.wildcardChanceBonusPerPoint;
  return mul;
}

/**
 * @param {object} run
 * @param {boolean} run.escaped
 * @param {number} run.seconds
 * @param {number} run.objectiveSteps
 * @param {number} run.monstersStunned
 * @param {number} run.teammatesRevived
 * @param {number} [run.wildcardCount]
 * @param {number} [run.wildcardMax]
 * @param {number} [run.wildcardChance]
 */
export function computePayout(run) {
  const lines = [];
  const push = (key, label, xp, marks) => {
    if (xp <= 0 && marks <= 0) return;
    lines.push({ key, label, xp, marks });
  };

  push('base', 'Run attempted', PAYOUTS.basePlay.xp, PAYOUTS.basePlay.marks);

  if (run.escaped) {
    push('escape', 'Escaped alive', PAYOUTS.escapeBonus.xp, PAYOUTS.escapeBonus.marks);
  } else {
    push('death', 'Participation', PAYOUTS.deathConsolation.xp, PAYOUTS.deathConsolation.marks);
  }

  const steps = Math.max(0, run.objectiveSteps || 0);
  if (steps > 0) {
    push('objectives', `Objective progress (${steps})`, steps * PAYOUTS.perObjectiveStep.xp, steps * PAYOUTS.perObjectiveStep.marks);
  }

  const revives = Math.max(0, run.teammatesRevived || 0);
  if (revives > 0) {
    push('revives', `Teammates revived (${revives})`, revives * PAYOUTS.perTeammateRevived.xp, revives * PAYOUTS.perTeammateRevived.marks);
  }

  const stuns = Math.max(0, run.monstersStunned || 0);
  if (stuns > 0) {
    push('stuns', `Monsters stunned (${stuns})`, stuns * PAYOUTS.perMonsterStunned.xp, stuns * PAYOUTS.perMonsterStunned.marks);
  }

  const minutes = Math.max(0, (run.seconds || 0) / 60);
  if (minutes > 0) {
    const xp = Math.floor(minutes * PAYOUTS.perSurvivalMinute.xp);
    const marks = Math.floor(minutes * PAYOUTS.perSurvivalMinute.marks);
    push('survival', `Time survived (${Math.floor(minutes)}m)`, xp, marks);
  }

  let xp = lines.reduce((s, l) => s + l.xp, 0);
  let marks = lines.reduce((s, l) => s + l.marks, 0);

  const mul = runMultiplier(run);
  if (mul > 1.001) {
    const bonusXp = Math.floor(xp * (mul - 1));
    const bonusMarks = Math.floor(marks * (mul - 1));
    push('multiplier', `Difficulty bonus (×${mul.toFixed(2)})`, bonusXp, bonusMarks);
    xp += bonusXp;
    marks += bonusMarks;
  }

  return { lines, xp, marks, multiplier: mul };
}

export function unlocksBetweenLevels(fromLevel, toLevel) {
  const out = [];
  for (let l = fromLevel + 1; l <= toLevel; l++) {
    const list = LEVEL_UNLOCKS[l];
    if (list?.length) out.push({ level: l, items: [...list] });
  }
  return out;
}

export function xpProgress(totalXp) {
  const level = levelFromTotalXp(totalXp);
  const floor = totalXpForLevel(level);
  const ceil = totalXpForLevel(Math.min(level + 1, 30));
  const span = ceil - floor;
  return {
    level,
    current: totalXp - floor,
    needed: level >= 30 ? 0 : span,
    totalXp,
  };
}