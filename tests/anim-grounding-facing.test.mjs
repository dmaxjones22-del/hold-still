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

// ---- Full-clip sweep for every grounded monster in the registry, plus stair step tops. ----
const { MONSTER_MEMBERS } = await import('../src/monsters/families.js');
const { ANIMATED_FILE, animatedKeyForKind } = await import('../src/models/animatedKeys.js');
const { Level } = await import('../src/level.js');

/** Monsters that fly, hover, cling to walls/ceilings, or live under the floor by design. */
const NOT_GROUNDED = new Set([
  'moth', 'wraith', 'banshee', 'hush', 'swarm', 'hungryghost', 'krasue', 'llorona', 'rot', 'gashadokuro', 'shadow',
]);

function registryGroundedKeys() {
  const ids = new Set(['hollow', ...Object.keys(MONSTER_MEMBERS)]);
  const keys = new Set();
  for (const id of ids) {
    if (NOT_GROUNDED.has(id)) continue;
    for (const k of [animatedKeyForKind(id), id === 'wendigo' ? 'wendigo-stage-1' : null,
      id === 'wendigo' ? 'wendigo-stage-2' : null, id === 'wendigo' ? 'wendigo-stage-3' : null,
      id === 'twins' ? 'twins-watcher' : null, id === 'krasue' ? 'krasue-body' : null]) {
      if (k && ANIMATED_FILE[k] && !NOT_GROUNDED.has(k)) keys.add(k);
    }
  }
  return [...keys].sort();
}

const kindForKey = (key) => key === 'lantern-man' ? 'lantern'
  : key === 'twins-hunter' ? 'twins'
  : key === 'twins-watcher' ? 'twins-watch'
  : key.startsWith('wendigo') ? 'wendigo'
  : key.replace(/-(grey|olive|rust)$/, '');

test('every clip of every grounded registry monster keeps its feet within 5 cm of the floor', async () => {
  const keys = registryGroundedKeys();
  assert.ok(keys.includes('hollow'), 'registry sweep includes the Hollow');
  assert.ok(keys.length >= 25, `registry sweep covers the roster (${keys.length})`);
  await loadKeys(keys);
  const failures = [];
  for (const key of keys) {
    const kind = kindForKey(key);
    const body = new RiggedBody(key, { kind, crawler: key === 'twins-hunter' });
    const lift = new THREE.Group();
    lift.add(body.root);
    for (const floorY of [0, -4, 3.5]) {
      lift.position.y = floorY;
      for (const name of Object.keys(body.actions)) {
        const clip = body.actions[name].getClip();
        const isKill = /kill/i.test(name);
        body.setKillView?.(isKill, false);
        body.playClip(name, { fade: 0, once: isKill });
        const threat = { kind, state: 'patrol', speed: 0, _playKill: isKill, _killClipName: isKill ? name : undefined };
        const steps = Math.max(8, Math.ceil(clip.duration * 8));
        let worst = Infinity;
        let at = 0;
        for (let i = 0; i <= steps; i++) {
          // Pose the clip, then let update() clamp that same pose (no second seek afterwards).
          body.mixer.setTime(clip.duration * i / steps);
          body.update(0, { threat, speed: 0 });
          body.root.updateMatrixWorld(true);
          const err = bodyMinY(body.mesh) - floorY;
          if (err < worst) { worst = err; at = i / steps; }
        }
        if (!(worst >= -0.05)) failures.push(`${key} ${name} floor ${floorY}: ${worst.toFixed(3)} at ${at.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('monsters stand on the stair step tops, not sunk into them', async () => {
  const level = new Level(undefined);
  const stairs = level.cells.filter((c) => c.ramp);
  if (!stairs.length) return; // default map without stairs
  let checked = 0;
  for (const cell of stairs) {
    const rowwise = cell.ramp.axis === 'row';
    for (let s = 0; s < 10; s++) {
      const off = -1 + (s + 0.5) * 0.2;
      const x = cell.x + (rowwise ? 0 : off);
      const z = cell.z + (rowwise ? off : 0);
      const stand = level.standHeightAt(x, z);
      const ramp = level.heightAt(x, z);
      assert.ok(stand >= ramp - 1e-6, `step top below ramp at ${x},${z}`);
      assert.ok(stand - ramp <= 0.2, `step top too far above ramp: ${(stand - ramp).toFixed(3)}`);
      checked++;
    }
  }
  assert.ok(checked > 0);
  // Flat floor is unchanged.
  const flat = level.cells.find((c) => !c.ramp && !level.blocksMovement(c));
  assert.equal(level.standHeightAt(flat.x, flat.z), level.heightAt(flat.x, flat.z));
});


test('Gashadokuro clips keep feet and fingers on or above the floor', async () => {
  await loadKeys(['gashadokuro']);
  const body = new RiggedBody('gashadokuro', { kind: 'gashadokuro' });
  const lift = new THREE.Group();
  lift.add(body.root);
  const failures = [];
  for (const floorY of [0, -4]) {
    lift.position.y = floorY;
    for (const name of Object.keys(body.actions)) {
      const clip = body.actions[name].getClip();
      const isKill = /kill/i.test(name);
      // Isolate the clip: a fade of 0 leaves earlier actions at full weight and blends them in.
      for (const a of Object.values(body.actions)) { a.stop(); a.enabled = false; a.setEffectiveWeight(0); }
      const act = body.actions[name];
      act.reset(); act.enabled = true; act.setEffectiveWeight(1);
      act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play(); act.paused = true;
      body._current = act;
      const threat = { kind: 'gashadokuro', state: 'patrol', speed: 0, _playKill: isKill, _killClipName: isKill ? name : undefined };
      const steps = Math.max(8, Math.ceil(clip.duration * 8));
      let worst = Infinity;
      let footLo = Infinity, footHi = -Infinity;
      for (let i = 0; i <= steps; i++) {
        act.time = clip.duration * i / steps;
        body.update(0, { threat, speed: 0 });
        act.time = clip.duration * i / steps;
        body.mixer.update(0);
        body.root.updateMatrixWorld(true);
        worst = Math.min(worst, bodyMinY(body.mesh) - floorY);
        for (const bn of ['ToesL', 'ToesR']) {
          const b = body.mesh.getObjectByName(bn);
          if (b) { const y = b.getWorldPosition(new THREE.Vector3()).y - floorY; footLo = Math.min(footLo, y); footHi = Math.max(footHi, y); }
        }
      }
      if (!(worst >= -0.05)) failures.push(name + ' floor ' + floorY + ': body ' + worst.toFixed(3));
      if (!(footLo >= -0.05 && footHi <= 1.0)) failures.push(name + ' floor ' + floorY + ': toes ' + footLo.toFixed(2) + '..' + footHi.toFixed(2));
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('reaction clips keep Lantern Man, Anesthetist, Understudy and Warden feet on the floor', async () => {
  const keys = ['lantern-man', 'anesthetist', 'understudy', 'warden'];
  await loadKeys(keys);
  for (const key of keys) {
    const kind = key === 'lantern-man' ? 'lantern' : key;
    const body = new RiggedBody(key, { kind });
    for (const name of ['Flinch', 'Stagger', 'Stun']) {
      const act = body.actions[name];
      if (!act) continue;
      for (const a of Object.values(body.actions)) { a.stop(); a.enabled = false; a.setEffectiveWeight(0); }
      act.reset(); act.enabled = true; act.setEffectiveWeight(1); act.play(); act.paused = true; act.time = 0.2;
      body._current = act;
      body.update(0, { threat: { kind, state: 'patrol', speed: 0 }, speed: 0 });
      const minY = bodyMinY(body.mesh);
      assert.ok(minY >= -0.05 && minY <= 0.15, `${key} ${name}: expected feet near floor, got minY=${minY.toFixed(3)}m`);
    }
  }
});
