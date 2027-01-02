// Lazy, cached cosmetic GLBs. Clones share template geometry; materials are owned per attach.
import * as THREE from 'three';
import { clone as skeletonClone } from '../../vendor/utils/SkeletonUtils.js';
import { loadModelFile } from './glbCache.js';

const templates = new Map();
const loading = new Map();

function cosmeticFile(rel) {
  return `cosmetics/${rel}`;
}

export async function loadCosmeticTemplate(rel) {
  if (templates.has(rel)) return templates.get(rel);
  if (loading.has(rel)) {
    await loading.get(rel);
    return templates.get(rel);
  }
  const job = (async () => {
    const gltf = await loadModelFile(cosmeticFile(rel));
    const scene = skeletonClone(gltf.scene);
    scene.traverse((node) => {
      if (!node.isMesh) return;
      node.frustumCulled = false;
    });
    templates.set(rel, scene);
  })();
  loading.set(rel, job);
  try {
    await job;
  } finally {
    loading.delete(rel);
  }
  return templates.get(rel);
}

/**
 * Cosmetic GLBs use KHR_materials_specular, which loads as MeshPhysicalMaterial: a heavier shader that has to be
 * compiled separately. Every cosmetic ships specularFactor 0 (no dielectric highlight), which MeshStandardMaterial
 * cannot express, so only those are swapped, and only when nothing else physical is in use. The colour is kept.
 */
function standardIfPlainPhysical(m) {
  if (!m?.isMeshPhysicalMaterial || m.specularIntensity !== 0) return m;
  if (m.clearcoat || m.transmission || m.sheen || m.iridescence || m.anisotropy) return m;
  const std = new THREE.MeshStandardMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(std, m);
  std.name = m.name;
  return std;
}

function ownMaterials(mesh) {
  const src = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const next = src.map((m) => {
    if (!m) return m;
    m = standardIfPlainPhysical(m);
    const clone = m.clone();
    clone.name = m.name;
    clone.userData.owned = true;
    if (m.name === 'ghost' || m.name === 'net') {
      clone.transparent = false;
      clone.alphaTest = 0.45;
      clone.depthWrite = true;
    }
    if (m.name === 'cloth_outer' || m.name === 'cloth_lining') clone.side = THREE.FrontSide;
    return clone;
  });
  mesh.material = Array.isArray(mesh.material) ? next : next[0];
}

export function cloneCosmeticMeshes(template) {
  const root = skeletonClone(template);
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isMesh) return;
    ownMaterials(node);
    meshes.push(node);
  });
  return meshes;
}

export function findSkin(body) {
  return body?.getObjectByName?.('Survivor_Skin') ?? null;
}

export function attachSkinnedMeshes(body, meshes) {
  const skin = findSkin(body);
  if (!skin?.skeleton || !skin.parent) return [];
  const attached = [];
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    skin.parent.add(mesh);
    if (mesh.isSkinnedMesh) mesh.bind(skin.skeleton, mesh.bindMatrix);
    attached.push(mesh);
  }
  return attached;
}

export function attachRigidMeshes(body, meshes, boneName, extraMatrix = null) {
  const skin = findSkin(body);
  const bones = skin?.skeleton?.bones;
  if (!bones?.length) return [];
  const i = bones.findIndex((b) => b.name === boneName);
  if (i < 0) return [];
  const attached = [];
  const inverse = skin.skeleton.boneInverses[i];
  for (const mesh of meshes) {
    if (extraMatrix) mesh.applyMatrix4(extraMatrix);
    mesh.applyMatrix4(inverse);
    bones[i].add(mesh);
    attached.push(mesh);
  }
  return attached;
}

export function paintNamedMaterial(root, name, color) {
  if (!root || color == null) return;
  const c = new THREE.Color(color);
  root.traverse((node) => {
    if (!node.isMesh) return;
    for (const m of [].concat(node.material)) {
      if (m?.name === name && m.color) m.color.copy(c);
    }
  });
}

export function disposeAttached(meshes) {
  for (const mesh of meshes ?? []) {
    mesh.removeFromParent();
    for (const m of [].concat(mesh.material)) {
      if (m?.userData?.owned) m.dispose();
    }
  }
}
