import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  captureKillContext, formatDeathRecap, recapPayload, readRecap, senseForKind,
} from '../src/deathRecap.js';
import { readRecapMap } from '../src/deathRecap.js';

describe('death recaps', () => {
  it('records monster, sense, distance and action at kill time', () => {
    const game = {
      loudness: 0.8,
      monster: { kind: 'hollow', x: 0, z: 0, distanceTo: (p) => Math.hypot(p.x, p.z) },
      player: {
        x: 2, z: 0, velocity: { x: 1.2, z: 0 }, flashlightOn: false, crouching: false,
        isStill: false, fidget: 0,
      },
    };
    const ctx = captureKillContext(game, { reason: 'moved', by: game.monster, victim: game.player });
    assert.equal(ctx.killerKind, 'hollow');
    assert.equal(ctx.sense, 'hearing');
    assert.equal(ctx.distance, 2);
    assert.equal(ctx.action, 'moved');
    const lines = formatDeathRecap(ctx);
    assert.ok(lines.some((line) => /moved 2 m from the Hollow/i.test(line)), lines);
  });

  it('mentions a lit flashlight near the Watcher', () => {
    const lines = formatDeathRecap({
      reason: 'chase', killerKind: 'watcher', sense: 'hearing', distance: 3.2,
      action: 'still', flashlightOn: true, sprinting: false,
    });
    assert.ok(lines.some((line) => /flashlight was on near the Watcher/i.test(line)), lines);
  });

  it('mentions a sprint on the Wendigo trail', () => {
    const lines = formatDeathRecap({
      reason: 'drop', killerKind: 'wendigo', sense: 'scent', distance: 1.4,
      action: 'sprinted', flashlightOn: false, sprinting: true,
    });
    assert.ok(lines.some((line) => /sprinted and the Wendigo followed your trail/i.test(line)), lines);
  });

  it('hides the monster name while identity is unknown', () => {
    const lines = formatDeathRecap({
      reason: 'moved', killerKind: 'hollow', sense: 'hearing', distance: 2,
      action: 'moved', hiddenIdentity: true,
    });
    assert.ok(lines.some((line) => /from it/i.test(line)), lines);
    assert.ok(!lines.some((line) => /Hollow/.test(line)), lines);
  });

  it('round-trips a recap through the co-op sanitizer', () => {
    const payload = recapPayload({
      reason: 'chase', killerKind: 'watcher', sense: senseForKind('watcher'),
      distance: 4, action: 'sprinted', flashlightOn: true, sprinting: true,
    });
    const read = readRecap(payload);
    assert.equal(read.killerKind, 'watcher');
    assert.ok(read.lines.length >= 1);
    assert.equal(readRecap({ killerKind: '<script>', lines: ['ok'] }).killerKind, 'watcher');
    const recaps = readRecapMap({ 2: payload, nope: payload });
    assert.equal(recaps['2'].killerKind, 'watcher');
    assert.equal(recaps.nope, undefined);
  });
});
