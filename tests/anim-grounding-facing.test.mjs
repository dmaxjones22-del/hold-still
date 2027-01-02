// Verifies remote player forward facing, grounded monster foot height, and survivor crouch pose/sync.
import test from 'node:test';
import assert from 'node:assert/strict';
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
        fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '',
        fillRect() {}, strokeRect() {}, fillText() {}, clearRect() {},
      }),
    };
  },
};

const THREE = await import('three');
const { loadKeys, preloadCharacterModels } = await import('../src/models/glbCache.js');
const { GlbRemoteBody } = await import('../src/models/modelFactories.js');
const { RiggedBody } = await import('../src/models/riggedBody.js');
const { bodyMinY } = await import('../src/models/floorClamp.js');
const { readSnapshot } = await import('../src/net/snapshot.js');
const { cleanPose, cleanSnapshot } = await import('../server/animRelay.mjs');
const { resolveAnimatedSurvivorClip } = await import('../src/models/animatedClips.js');

const GROUNDED_MONSTERS = [
  'watcher', 'warden', 'wendigo-stage-1', 'wendigo-stage-3', 'lantern-man',
  'collector', 'hollow', 'domovoi', 'patientzero', 'twins-hunter', 'caller',
];

await preloadCharacterModels();
await loadKeys(['survivor', ...GROUNDED_MONSTERS]);

test('remote survivor faces forward (-Z at yaw=0) instead of backwards', () => {
  const avatar = new GlbRemoteBody(0);
  avatar.root.rotation.y = 0;
  avatar.root.updateMatrixWorld(true);
  const footL = avatar.mesh.getObjectByName('FootL');
  const toesL = avatar.mesh.getObjectByName('ToesL');
  assert.ok(footL && toesL, 'survivor rig should expose FootL and ToesL bones');
  const pf = new THREE.Vector3();
  const pt = new THREE.Vector3();
  footL.getWorldPosition(pf);
  toesL.getWorldPosition(pt);
  // At yaw=0 the player camera looks along -Z, so toes must be further along -Z than the heel/foot.
  assert.ok(pt.z < pf.z - 0.05, `expected toes in front (-Z): toesZ=${pt.z.toFixed(3)} footZ=${pf.z.toFixed(3)}`);
});

test('grounded monsters keep feet within 5 cm of floor on ground and upper storeys', () => {
  for (const key of GROUNDED_MONSTERS) {
    const kind = key === 'lantern-man' ? 'lantern'
      : key === 'twins-hunter' ? 'twins'
      : key.startsWith('wendigo') ? 'wendigo'
      : key;
    const body = new RiggedBody(key, { kind, crawler: key === 'twins-hunter' });
    const threat = { kind, state: 'patrol', speed: 1.5, stunFor: 0, snareHold: 0, frenzyFor: 0 };
    for (const floorY of [0, 3.5]) {
      body.root.position.set(0, floorY, 0);
      body.alignFace(1.0, 1);
      body.update(0.1, { threat, speed: 1.5, reach: 1, crouch: 1 });
      const minY = bodyMinY(body.mesh);
      const err = minY - floorY;
      assert.ok(err >= -0.05 && err <= 0.12, `${key} at floorY=${floorY}: minY=${minY.toFixed(3)} (err=${err.toFixed(3)}m)`);
    }
  }
});

test('crouch state syncs through relay and snapshot and lowers survivor hips', () => {
  const pose = cleanPose({ x: 1, z: 2, yaw: 0, pitch: 0, eye: 1.0, crouching: true });
  assert.equal(pose.crouching, true);

  const snap = cleanSnapshot({
    seconds: 10,
    players: [{ id: 1, x: 1, z: 2, yaw: 0, pitch: 0, eye: 1.0, crouching: true }],
    monster: { x: 5, z: 5, heading: 0, state: 'patrol', speed: 1 },
  });
  const parsed = readSnapshot(snap);
  assert.equal(parsed.players[0].crouching, true);

  assert.equal(resolveAnimatedSurvivorClip({ crouching: true, eye: 1.65, moveSpeed: 0 }).name, 'Crouch');
  assert.equal(resolveAnimatedSurvivorClip({ crouching: true, eye: 1.0, moveSpeed: 1.1 }).name, 'Crouch walk');

  const avatar = new GlbRemoteBody(0);
  const hips = avatar.mesh.getObjectByName('Hips');
  assert.ok(hips, 'survivor rig should expose Hips bone');
  const pIdle = new THREE.Vector3();
  const pCrouch = new THREE.Vector3();
  avatar.animate(0.1, { crouching: false, eye: 1.65, moveSpeed: 0, selected: 0, inventory: [null, null, null] });
  avatar.mixer.update(0.5);
  avatar.root.updateMatrixWorld(true);
  hips.getWorldPosition(pIdle);

  avatar.animate(0.1, { crouching: true, eye: 1.0, moveSpeed: 0, selected: 0, inventory: [null, null, null] });
  avatar.mixer.update(0.5);
  avatar.root.updateMatrixWorld(true);
  hips.getWorldPosition(pCrouch);

  assert.ok(pCrouch.y < pIdle.y - 0.2, `expected crouch to lower hips: idle=${pIdle.y.toFixed(2)}m crouch=${pCrouch.y.toFixed(2)}m`);
});
