import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { spectateCameraOffset } from '../src/net/spectateCam.js';

const css = readFileSync(new URL('../ui/prepRoom.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../ui/index.js', import.meta.url), 'utf8');

describe('B1 trophies panel does not cover the preview', () => {
  it('shifts the stage the same way as Perks and Charms', () => {
    assert.match(css, /data-hpr-panel="perks"[\s\S]*data-hpr-panel="charms"[\s\S]*data-hpr-panel="trophies"[\s\S]*hpr-stage-wrap \{ left: calc\(1068\*var\(--k\)\)/);
    assert.match(css, /\.hpr-full-stage\[data-hpr-panel="trophies"\] \.hpr-drag \{ left: 56%/);
  });
});

describe('B2 spectator camera stays out of the watched survivor', () => {
  const target = { x: 0, z: 0, yaw: 0, ground: 0, eye: 1.65, pitch: 0 };

  it('sits behind them in open space', () => {
    const placed = spectateCameraOffset(target, { cellAt: () => '.', blocksMovement: () => false });
    assert.ok(placed.z > 1);
    assert.equal(placed.hideMesh, false);
  });

  it('shrinks and hides the mesh when a wall is immediately behind', () => {
    const placed = spectateCameraOffset(target, {
      cellAt: () => '#',
      blocksMovement: () => true,
    });
    assert.ok(placed.hideMesh);
    assert.ok(Math.hypot(placed.x - target.x, placed.z - target.z) < 0.9);
  });
});

describe('B3 named co-op server toast', () => {
  it('repeats the toast on the join screen and stores the last toast text', () => {
    assert.match(main, /function announceNamedServer/);
    assert.equal([...main.matchAll(/announceNamedServer\(\)/g)].length, 3);
    assert.match(ui, /this\.lastToast = String\(text/);
  });
});
