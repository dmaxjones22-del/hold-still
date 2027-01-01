import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}
globalThis.document = {
  createElement() {
    return {
      width: 0, height: 0,
      getContext: () => ({
        fillStyle: '', font: '', textAlign: '', textBaseline: '',
        fillRect() {}, fillText() {}, clearRect() {},
      }),
    };
  },
};

const { loadKeys } = await import('../src/models/glbCache.js');
const { GlbRemoteBody } = await import('../src/models/modelFactories.js');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const {
  RAGDOLL_LINKS, shouldStartRagdoll, createRagdoll, stepRagdoll, freezeRagdoll,
  hipsAboveFloor, ragdollAabb, clearCameraFromRagdolls, findBone,
} = await import('../src/models/ragdoll.js');
const { mapColliderBoxes, boxContains } = await import('../src/physics/mapColliders.js');
const { spectateCameraOffset } = await import('../src/net/spectateCam.js');

await loadKeys(['survivor']);

describe('death ragdoll gates', () => {
  it('only starts for dead players, not downed, and not mid-kill or during Wraith possess', () => {
    assert.equal(shouldStartRagdoll({ dead: false, downed: true }), false);
    assert.equal(shouldStartRagdoll({ dead: true, ragdoll: null }, { killPlaying: true, killVictimId: 1 }), false);
    assert.equal(shouldStartRagdoll({ dead: true, id: 2, ragdoll: null }, { possess: { id: 2 } }), false);
    assert.equal(shouldStartRagdoll({ dead: true, id: 2, ragdoll: null }, { possess: { id: 9 }, killPlaying: false }), true);
  });
});

describe('map colliders from grid', () => {
  it('includes a floor slab and nearby walls so a body cannot fall through', () => {
    const level = new Level(MAPS.original);
    const start = level.find('S')[0];
    const boxes = mapColliderBoxes(level, start.x, start.z, 4);
    assert.ok(boxes.some((b) => b.kind === 'floor'));
    assert.ok(boxes.some((b) => b.kind === 'wall'));
    const floor = boxes.find((b) => b.kind === 'floor');
    assert.ok(boxContains(floor, start.x, floor.y, start.z, 0.01));
  });
});

describe('survivor ragdoll simulation', () => {
  it('builds from the skeleton, stays above the floor, then sleeps', async () => {
    const level = new Level(MAPS.original);
    const start = level.find('S')[0];
    const body = new GlbRemoteBody(0);
    body.root.position.set(start.x, start.y ?? 0, start.z);
    body.root.updateMatrixWorld(true);
    for (const link of RAGDOLL_LINKS) {
      assert.ok(findBone(body.mesh, link.name), `missing bone ${link.name}`);
    }
    const doll = await createRagdoll({
      root: body.mesh,
      mixer: body.mixer,
      level,
      x: start.x,
      z: start.z,
      dt: 1 / 20,
    });
    const floorY = level.heightAt(start.x, start.z);
    for (let i = 0; i < 90; i++) stepRagdoll(doll, 1 / 30);
    assert.ok(hipsAboveFloor(doll, floorY, 0.25), 'hips fell through the floor');
    const { skinnedMinY } = await import('../src/models/floorClamp.js');
    assert.ok(skinnedMinY(body.mesh) >= floorY - 0.02, 'ragdoll mesh stayed above the floor');
    const box = ragdollAabb(doll);
    assert.ok(box.maxY - box.minY < 3, 'doll exploded');
    freezeRagdoll(doll);
    assert.equal(doll.sleeping, true);
    const hipsY = doll.bodies.Hips.body.position.y;
    stepRagdoll(doll, 1);
    assert.equal(doll.bodies.Hips.body.position.y, hipsY);
  });

  it('keeps spectator and kill cameras out of the corpse AABB', async () => {
    const level = new Level(MAPS.original);
    const start = level.find('S')[0];
    const body = new GlbRemoteBody(0);
    body.root.position.set(start.x, 0, start.z);
    const doll = await createRagdoll({
      root: body.mesh, mixer: body.mixer, level, x: start.x, z: start.z,
    });
    for (let i = 0; i < 40; i++) stepRagdoll(doll, 1 / 30);
    const box = ragdollAabb(doll);
    const inside = {
      x: (box.minX + box.maxX) / 2,
      y: (box.minY + box.maxY) / 2,
      z: (box.minZ + box.maxZ) / 2,
    };
    const out = clearCameraFromRagdolls(inside, [doll], 0.35);
    const stillIn = out.x >= box.minX - 0.2 && out.x <= box.maxX + 0.2
      && out.y >= box.minY - 0.2 && out.y <= box.maxY + 0.2
      && out.z >= box.minZ - 0.2 && out.z <= box.maxZ + 0.2;
    assert.equal(stillIn, false);
    const placed = spectateCameraOffset(
      { x: start.x, z: start.z, yaw: 0, ground: 0, eye: 1.65, pitch: 0 },
      { cellAt: () => '.', blocksMovement: () => false },
      [doll],
    );
    assert.ok(Number.isFinite(placed.y));
  });
});

describe('cannon is lazy', () => {
  it('is not imported from the play shell or game module graph at parse time', () => {
    const game = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    assert.equal(/cannon-es/.test(game), false);
    assert.equal(/cannon-es/.test(main), false);
    const lazy = readFileSync(new URL('../src/physics/cannonLazy.js', import.meta.url), 'utf8');
    assert.match(lazy, /import\('\.\.\/\.\.\/vendor\/cannon-es\.js'\)/);
  });
});
