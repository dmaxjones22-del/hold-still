import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { Inventory } = await import('../src/inventory.js');
const {
  SIGNAL_SECONDS, SignalBoard, aimPoint, clampSignalPlace, floorPoint, isSignalKind,
} = await import('../src/signals.js');
const {
  DropBoard, canShareItem, dropPlace, nearestHandTarget, putSlot, takeSlot,
} = await import('../src/share.js');
const {
  MIC_MAX_RADIUS, micNoiseRadius, micReport, micThreshold, rmsLevel,
} = await import('../src/micNoise.js');
const { readSnapshot } = await import('../src/net/snapshot.js');
const { BINDINGS, DEFAULTS } = await import('../ui/settings.js');

function fakeLevel() {
  return {
    heightAt: () => 0,
    canSee: (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az) < 12,
    blocksMovement: (cell) => !cell || cell.wall,
    cellAt: (x) => (x > 20 ? { wall: true } : { wall: false }),
  };
}

/** Two storeys laid side by side, with solid rock between x=20 and x=40. */
function stackedLevel() {
  return {
    storeys: [{}, {}],
    stride: 40,
    storeyOf(x) { return x >= 40 ? 1 : 0; },
    heightAt(x) { return x >= 40 ? 4 : 0; },
    canSee(ax, az, bx, bz) { return this.storeyOf(ax) === this.storeyOf(bx) && Math.hypot(bx - ax, bz - az) < 16; },
    blocksMovement(cell) { return !cell || cell.wall; },
    cellAt(x) {
      if (x < 0 || (x >= 20 && x < 40) || x >= 60) return { wall: true };
      return { wall: false };
    },
    gap(a, b) {
      if (this.storeyOf(a.x) !== this.storeyOf(b.x)) return Infinity;
      return Math.hypot(a.x - b.x, a.z - b.z);
    },
    toward(place) { return place; },
  };
}

describe('silent co-op signals', () => {
  it('only accepts the three ping kinds and keeps them short-lived', () => {
    assert.equal(isSignalKind('monster'), true);
    assert.equal(isSignalKind('freeze'), true);
    assert.equal(isSignalKind('come'), true);
    assert.equal(isSignalKind('shout'), false);
    const board = new SignalBoard(null);
    const ping = board.add({ from: 2, kind: 'come', x: 3, z: 4, name: 'Ash' });
    assert.equal(ping.kind, 'come');
    board.tick(SIGNAL_SECONDS + 0.1);
    assert.equal(board.signals.length, 0);
  });

  it('keeps a ping on the board for sync and hides the sender\'s own marker', () => {
    const board = new SignalBoard(null);
    const ping = board.add({ from: 2, kind: 'come', x: 3, z: 4, name: 'Ash' });
    ping.mesh = { visible: true };
    board.setViewer(2);
    assert.equal(board.snapshot().length, 1);
    assert.equal(ping.mesh.visible, false);
    board.setViewer(1);
    assert.equal(ping.mesh.visible, true);
  });

  it('aims from the look ray and clamps a planted point back toward the sender', () => {
    const level = fakeLevel();
    const aimed = aimPoint({ x: 4, z: 4, yaw: 0, pitch: -0.4, eye: 1.65 }, level, 10);
    assert.ok(aimed.z < 4);
    const clamped = clampSignalPlace({ x: 80, z: 4 }, { x: 4, z: 4 }, level, 8);
    assert.ok(Math.hypot(clamped.x - 4, clamped.z - 4) <= 8.01);
  });

  it('keeps a monster-here marker on a real floor of a stacked map', () => {
    const level = stackedLevel();
    const from = { x: 4, z: 4 };
    assert.deepEqual(floorPoint({ x: 6, z: 4 }, from, level), { x: 6, z: 4 });
    assert.equal(floorPoint({ x: 44, z: 4 }, from, level), null);
    const aimed = aimPoint({ x: 4, z: 4, yaw: -Math.PI / 2, pitch: 0, eye: 1.65 }, level, 18);
    assert.equal(level.storeyOf(aimed.x), 0);
    assert.ok(aimed.x < 20);
  });

  it('round-trips signals and drops through snapshot sanitising', () => {
    const snap = readSnapshot({
      signals: [
        { id: 3, from: 2, kind: 'monster', x: 5, z: 6, name: 'Ash', left: 2 },
        { id: 4, from: 2, kind: 'nope', x: 1, z: 1, left: 2 },
      ],
      drops: [
        { id: 9, kind: 'battery', charges: 1, x: 2, y: 0.12, z: 3 },
        { id: 10, kind: 'flashlight', x: 2, z: 3 },
      ],
    });
    assert.equal(snap.signals.length, 1);
    assert.equal(snap.signals[0].kind, 'monster');
    assert.equal(snap.drops.length, 1);
    assert.equal(snap.drops[0].kind, 'battery');
  });
});

describe('item sharing', () => {
  it('refuses to drop or hand the flashlight, and keeps remaining uses', () => {
    assert.equal(canShareItem('flashlight'), false);
    assert.equal(canShareItem('salt'), true);
    const inventory = new Inventory();
    inventory.add('salt');
    inventory.charges[0] = 2;
    inventory.select(0);
    const held = inventory.takeSelected();
    assert.deepEqual(held, { kind: 'salt', charges: 2, slot: 0 });
    assert.equal(inventory.slots[0], null);
    assert.equal(inventory.add('salt', 2), true);
    assert.equal(inventory.charges[0], 2);

    inventory.select(inventory.flashlightIndex);
    assert.equal(inventory.takeSelected(), null);

    const slots = ['bottle', null, null];
    const charges = [null, null, null];
    assert.equal(takeSlot(slots, charges, 0).kind, 'bottle');
    assert.equal(putSlot(slots, charges, 'flare', null), 0);
    assert.equal(slots[0], 'flare');
  });

  it('hands only to a living teammate in range', () => {
    const from = { x: 0, z: 0 };
    const near = { id: 2, x: 1.2, z: 0, at: { x: 1.2, z: 0 } };
    const far = { id: 3, x: 6, z: 0, at: { x: 6, z: 0 } };
    const downed = { id: 4, x: 0.4, z: 0, at: { x: 0.4, z: 0 }, downed: true };
    assert.equal(nearestHandTarget(from, [far, downed, near]).id, 2);
    assert.equal(nearestHandTarget(from, [far, downed]), null);
  });

  it('drops and hands stay on the reachable floor', () => {
    const level = stackedLevel();
    const upstairs = { id: 2, x: 41.2, z: 0, at: { x: 41.2, z: 0 } };
    const beside = { id: 3, x: 1.1, z: 0, at: { x: 1.1, z: 0 } };
    assert.equal(nearestHandTarget({ x: 0, z: 0 }, [upstairs, beside], 2.2, level).id, 3);
    const dropped = dropPlace({ x: 19.8, z: 4, yaw: -Math.PI / 2 }, level);
    assert.equal(level.storeyOf(dropped.x), 0);
    const board = new DropBoard({ level, place() {}, group: null });
    const drop = board.spawn({ kind: 'bottle', x: dropped.x, z: dropped.z });
    assert.equal(drop.y, level.heightAt(dropped.x, dropped.z) + 0.12);
    assert.equal(board.spawn({ kind: 'flare', x: 30, z: 4 }), null);
    const upstairsDrop = board.spawn({ kind: 'flare', x: 44, z: 4 });
    assert.equal(upstairsDrop.y, 4.12);
  });

  it('keeps dropped items until they are taken', () => {
    const board = new DropBoard(null);
    const drop = board.spawn({ kind: 'bottle', x: 1, z: 2, charges: null });
    assert.equal(board.interactables().length, 1);
    assert.equal(board.take(drop.id).itemKind, 'bottle');
    assert.equal(board.interactables().length, 0);
    board.apply([{ id: 4, kind: 'flare', x: 3, y: 0.1, z: 3 }]);
    assert.equal(board.get(4).itemKind, 'flare');
  });
});

describe('mic noise', () => {
  it('is off by default and maps loudness to a capped radius', () => {
    assert.equal(DEFAULTS.micAttract, false);
    assert.ok(DEFAULTS.micSensitivity >= 10);
    assert.ok(micThreshold(90) < micThreshold(20));
    assert.equal(micNoiseRadius(0.01, 55), 0);
    const shout = micNoiseRadius(0.9, 55);
    assert.ok(shout > 10 && shout <= MIC_MAX_RADIUS);
    assert.deepEqual(micReport(1.7), { level: 1 });
    assert.equal(micReport('loud'), null);
    const samples = new Float32Array(8).fill(0.2);
    assert.ok(rmsLevel(samples) > 0.2);
  });

  it('adds rebindable ping, drop and hand controls', () => {
    assert.equal(BINDINGS.pingMonster[1], 'KeyG');
    assert.equal(BINDINGS.pingFreeze[1], 'KeyH');
    assert.equal(BINDINGS.pingCome[1], 'KeyV');
    assert.equal(BINDINGS.dropItem[1], 'KeyX');
    assert.equal(BINDINGS.handItem[1], 'KeyR');
  });
});
