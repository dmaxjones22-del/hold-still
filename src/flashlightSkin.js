// Flashlight skins: held models that replace the default torch.
// GLB contract: origin at the grip, +Z down the beam, empty node `beam_origin` at the lens.
// Emissive, if any, only on a material named `lens`. Missing files use a simple placeholder torch.
import * as THREE from 'three';
import { clone as skeletonClone } from '../vendor/utils/SkeletonUtils.js';
import { loadModelFile } from './models/glbCache.js';
import { COSMETICS } from './cosmetics.js';

const templates = new Map();
const pending = new Map();

export function flashlightSkinId(cosmetics) {
  const id = cosmetics?.flashlight;
  return COSMETICS[id]?.slot === 'flashlight' ? id : 'flashlight_standard';
}

function placeholderTorch(skinId) {
  const group = new THREE.Group();
  group.name = 'flashlight-placeholder';
  const brass = skinId === 'unbrokenTorch';
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(brass ? 0.028 : 0.022, brass ? 0.032 : 0.024, brass ? 0.16 : 0.18, 8),
    new THREE.MeshStandardMaterial({
      color: brass ? 0x8a7040 : skinId === 'oldReliable' ? 0x6a6e72 : 0x3a3d42,
      roughness: 0.7,
      metalness: 0.35,
    }),
  );
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.06;
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(brass ? 0.03 : 0.02, 8),
    new THREE.MeshStandardMaterial({
      name: 'lens',
      color: 0xffe2b8,
      emissive: 0x000000,
      roughness: 0.4,
    }),
  );
  lens.position.z = brass ? 0.145 : 0.155;
  const beam = new THREE.Object3D();
  beam.name = 'beam_origin';
  beam.position.copy(lens.position);
  group.add(body, lens, beam);
  group.userData.placeholder = true;
  return group;
}

function prepare(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.frustumCulled = false;
    node.castShadow = false;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.name !== 'lens') {
        mat.emissive?.setHex?.(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  });
  if (!root.getObjectByName('beam_origin')) {
    const beam = new THREE.Object3D();
    beam.name = 'beam_origin';
    beam.position.set(0, 0, 0.16);
    root.add(beam);
  }
  return root;
}

export function setFlashlightLens(root, on) {
  root?.traverse?.((node) => {
    if (!node.isMesh) return;
    for (const mat of [].concat(node.material)) {
      if (mat?.name !== 'lens') continue;
      mat.emissive = mat.emissive ?? new THREE.Color(0x000000);
      mat.emissive.setHex(on ? 0xffc56a : 0x000000);
      mat.emissiveIntensity = on ? 0.8 : 0;
    }
  });
}

export async function loadFlashlightSkin(skinId = 'flashlight_standard') {
  const id = flashlightSkinId({ flashlight: skinId });
  if (templates.has(id)) return skeletonClone(templates.get(id));
  if (pending.has(id)) {
    await pending.get(id);
    return skeletonClone(templates.get(id));
  }
  const spec = COSMETICS[id];
  const job = (async () => {
    let root = null;
    if (spec?.file) {
      try {
        const gltf = await loadModelFile(`cosmetics/${spec.file}`);
        root = prepare(skeletonClone(gltf.scene));
      } catch {
        root = null;
      }
    }
    templates.set(id, root ?? placeholderTorch(id));
  })();
  pending.set(id, job);
  try {
    await job;
  } finally {
    pending.delete(id);
  }
  return skeletonClone(templates.get(id));
}

export function placeholderFlashlightSkin(skinId = 'flashlight_standard') {
  return placeholderTorch(flashlightSkinId({ flashlight: skinId }));
}
