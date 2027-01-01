// Flashlight skins for the torch slot. Grip at the origin, beam along +Z.
// `lens` is the light origin. Missing reward files fall back to the standard torch.
import * as THREE from 'three';
import { clone as skeletonClone } from '../vendor/utils/SkeletonUtils.js';
import { loadModelFile } from './models/glbCache.js';
import { COSMETICS, migrateCosmeticId } from './cosmetics.js';
import { findSkin } from './models/cosmeticAssets.js';

const templates = new Map();
const pending = new Map();

export function flashlightSkinId(cosmetics) {
  const raw = cosmetics?.torch ?? cosmetics?.flashlight;
  const id = migrateCosmeticId(raw);
  return COSMETICS[id]?.slot === 'torch' ? id : 'torch_standard';
}

export function torchSpec(skinId) {
  const id = flashlightSkinId({ torch: skinId });
  return COSMETICS[id] ?? COSMETICS.torch_standard;
}

function placeholderTorch() {
  const group = new THREE.Group();
  group.name = 'flashlight-placeholder';
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.7, metalness: 0.35 }),
  );
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.06;
  const lens = new THREE.Object3D();
  lens.name = 'lens';
  lens.position.set(0, 0, 0.155);
  group.add(body, lens);
  group.userData.placeholder = true;
  return group;
}

function prepare(root, spec) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.frustumCulled = false;
    node.castShadow = false;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.name !== 'torch_light' && mat.name !== 'lens') {
        mat.emissive?.setHex?.(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  });
  let lens = root.getObjectByName('lens');
  if (!lens) {
    lens = new THREE.Object3D();
    lens.name = 'lens';
    const at = spec?.lens ?? [0, 0, 0.16];
    lens.position.set(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0.16);
    root.add(lens);
  }
  return root;
}

export function setFlashlightLens(root, on) {
  root?.traverse?.((node) => {
    if (!node.isMesh) return;
    for (const mat of [].concat(node.material)) {
      if (mat?.name !== 'torch_light' && mat?.name !== 'lens') continue;
      mat.emissive = mat.emissive ?? new THREE.Color(0x000000);
      mat.emissive.setHex(on ? 0xffc56a : 0x000000);
      mat.emissiveIntensity = on ? 0.85 : 0;
    }
  });
}

export async function loadFlashlightSkin(skinId = 'torch_standard') {
  const id = flashlightSkinId({ torch: skinId });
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
        root = prepare(skeletonClone(gltf.scene), spec);
      } catch {
        root = null;
      }
    }
    templates.set(id, root ?? placeholderTorch());
  })();
  pending.set(id, job);
  try {
    await job;
  } finally {
    pending.delete(id);
  }
  return skeletonClone(templates.get(id));
}

export function placeholderFlashlightSkin() {
  return placeholderTorch();
}

/** Place a torch on HandR with the item's attach transform, as in the cosmetics README. */
export function attachTorchToHand(body, torch, spec) {
  const skin = findSkin(body);
  const bones = skin?.skeleton?.bones;
  if (!bones?.length || !torch) return null;
  const boneName = spec?.bone || 'HandR';
  const i = bones.findIndex((b) => b.name === boneName);
  if (i < 0) return null;
  const attach = spec?.attach;
  if (attach?.position && attach?.quaternion) {
    const at = new THREE.Matrix4().compose(
      new THREE.Vector3(...attach.position),
      new THREE.Quaternion(...attach.quaternion),
      new THREE.Vector3(1, 1, 1),
    );
    torch.applyMatrix4(at.premultiply(skin.skeleton.boneInverses[i]));
  } else {
    torch.applyMatrix4(skin.skeleton.boneInverses[i]);
  }
  bones[i].add(torch);
  torch.name = torch.name || 'held-torch';
  return torch;
}
