// Samples every animated GLB clip. Fails when a body bone or the root drops
// through the floor, or when a locomotion clip ends with horizontal root drift.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { register } from 'node:module';
import { FLOOR_ALLOWLIST, DRIFT_ALLOWLIST } from './floor-drift-allowlist.mjs';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}

const THREE = await import('three');
const { GLTFLoader } = await import('../vendor/GLTFLoader.js');

const FLOOR_Y = -0.03;
const DRIFT_M = 0.15;
const SAMPLE_HZ = 8;
const LOCOMOTION = /^(Walk|Run|Sprint|Crawl)\b/i;
// View helpers sit below the mesh on purpose. Body bones and Root are still checked.
const HELPER_BONE = /^(PlayerCamera|LidTop|LidBottom|LidL|LidR)$/;

const floorAllow = new Map(FLOOR_ALLOWLIST.map((row) => [`${row.file}\t${row.clip}`, row.reason]));
const driftAllow = new Map(DRIFT_ALLOWLIST.map((row) => [`${row.file}\t${row.clip}`, row.reason]));

const rootDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../assets/models/animated');
const files = [];
async function walk(dir) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const next = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(next);
    else if (ent.name.endsWith('.glb')) files.push(next);
  }
}
await walk(rootDir);

const loader = new GLTFLoader();
const point = new THREE.Vector3();
const failures = [];
let clips = 0;

for (const file of files.sort()) {
  const rel = path.relative(rootDir, file);
  const buf = await readFile(file);
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), rel);
  const bones = [];
  gltf.scene.traverse((node) => {
    if (node.isBone && !HELPER_BONE.test(node.name)) bones.push(node);
  });
  if (!bones.length || !(gltf.animations ?? []).length) continue;
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const rootBone = bones.find((bone) => bone.name === 'Root') ?? bones[0];
  for (const clip of gltf.animations) {
    clips += 1;
    const action = mixer.clipAction(clip);
    action.play();
    const steps = Math.max(2, Math.ceil(clip.duration * SAMPLE_HZ));
    let worstY = Infinity;
    let worstBone = '';
    let start = null;
    let end = null;
    for (let i = 0; i <= steps; i++) {
      action.time = clip.duration * (i / steps);
      mixer.update(0);
      gltf.scene.updateMatrixWorld(true);
      for (const bone of bones) {
        bone.getWorldPosition(point);
        if (point.y < worstY) {
          worstY = point.y;
          worstBone = bone.name;
        }
      }
      rootBone.getWorldPosition(point);
      if (i === 0) start = point.clone();
      if (i === steps) end = point.clone();
    }
    action.stop();
    mixer.uncacheClip(clip);
    const key = `${rel}\t${clip.name}`;
    if (worstY < FLOOR_Y && !floorAllow.has(key)) {
      failures.push(`${rel} / ${clip.name}: ${worstBone} y=${worstY.toFixed(3)}`);
    }
    if (LOCOMOTION.test(clip.name) && start && end) {
      const drift = Math.hypot(end.x - start.x, end.z - start.z);
      if (drift > DRIFT_M && !driftAllow.has(key)) {
        failures.push(`${rel} / ${clip.name}: root drift ${drift.toFixed(3)} m`);
      }
    }
  }
}

for (const row of FLOOR_ALLOWLIST) {
  if (!row.reason) failures.push(`allowlist ${row.file} / ${row.clip} has no reason`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  throw new Error(`${failures.length} floor or drift checks failed`);
}
console.log(`Floor and drift checks passed. ${files.length} files, ${clips} clips.`);
