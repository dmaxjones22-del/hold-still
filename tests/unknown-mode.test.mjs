import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  identifyGuess, rollUnknownMonster, unknownPool, UNKNOWN_IDENTIFY_BONUS,
  startLootPhase, objectiveReadyForLoot,
} from '../src/unknownMode.js';
import { computePayout } from '../src/progression/payouts.js';
import { MAIN_MONSTER_IDS } from '../src/progression/challenges.js';

describe('unknown monster mode', () => {
  it('rolls from the unlocked main roster', () => {
    const pool = unknownPool({ completedChapters: [] }, { unlockAll: true });
    assert.ok(pool.includes('hollow'));
    assert.ok(pool.includes('patientzero'));
    assert.equal(pool.includes('watcher'), false);
    assert.ok(pool.every((id) => MAIN_MONSTER_IDS.includes(id)));
    const rolled = rollUnknownMonster({}, () => 0, { unlockAll: true });
    assert.equal(rolled, pool[0]);
  });

  it('accepts a correct identify and rejects a wrong one', () => {
    const game = { unknownMode: true, monster: { kind: 'moth' }, monsterIdentified: false };
    const wrong = identifyGuess(game, 'hollow');
    assert.equal(wrong.correct, false);
    assert.equal(game.monsterIdentified, false);
    const right = identifyGuess(game, 'moth');
    assert.equal(right.correct, true);
    assert.equal(game.monsterIdentified, true);
    const again = identifyGuess(game, 'moth');
    assert.equal(again.reason, 'already');
  });

  it('pays Marks and XP for a correct identify', () => {
    const base = computePayout({ escaped: true, seconds: 60, objectiveSteps: 1, playerLevel: 1 });
    const bonus = computePayout({
      escaped: true, seconds: 60, objectiveSteps: 1, playerLevel: 1, identifiedUnknown: true,
    });
    const identify = bonus.lines.find((line) => line.key === 'identify');
    assert.equal(identify.xp, UNKNOWN_IDENTIFY_BONUS.xp);
    assert.equal(identify.marks, UNKNOWN_IDENTIFY_BONUS.marks);
    assert.ok(bonus.xp > base.xp);
    assert.ok(bonus.marks > base.marks);
  });

  it('opens a loot phase only after the objective is ready', () => {
    const game = {
      unknownMode: true, lootPhase: false, mode: 'playing',
      objectives: { canEscape: () => true },
      handicap: { speedMul: 1, senseMul: 1 },
      monster: { handicapSpeedMul: 1 },
      hud: { say() {} },
    };
    assert.equal(objectiveReadyForLoot(game), true);
    assert.equal(startLootPhase(game), true);
    assert.equal(game.lootPhase, true);
    assert.ok(game.handicap.speedMul > 1);
    const closed = { unknownMode: true, objectives: { canEscape: () => false, exitUnlocked: false } };
    assert.equal(objectiveReadyForLoot(closed), false);
  });
});
