// Keep gore drops, drips, and splats from falling through the floor at the end of a clip.
import * as THREE from 'three';

const GORE_BONE = /^(Drop|Drip|Splat)/;
const _world = new THREE.Vector3();
const _vertex = new THREE.Vector3();

function goreBones(root) {
  const bones = [];
  root?.traverse?.((node) => {
    if (node.isBone && GORE_BONE.test(node.name)) bones.push(node);
  });
  return bones;
}

function liftBone(bone, delta) {
  if (!bone?.parent || delta <= 0) return;
  bone.getWorldPosition(_world);
  _world.y += delta;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.worldToLocal(_world);
  bone.position.copy(_world);
}

function goreMeshMinY(root) {
  let min = Infinity;
  root.traverse((node) => {
    if (!node.isSkinnedMesh || !/gore/i.test(node.name)) return;
    node.skeleton?.update?.();
    const pos = node.geometry?.attributes?.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      node.getVertexPosition(i, _vertex);
      node.localToWorld(_vertex);
      if (_vertex.y < min) min = _vertex.y;
    }
  });
  return min;
}

/** Raise Drop/Drip/Splat bones, then the gore mesh, so neither finishes below `floorY`. */
export function clampGoreAboveFloor(root, floorY = 0.02) {
  if (!root) return;
  root.updateMatrixWorld(true);
  const bones = goreBones(root);
  if (!bones.length) return;
  for (const bone of bones) {
    bone.getWorldPosition(_world);
    if (_world.y < floorY) liftBone(bone, floorY - _world.y);
  }
  root.updateMatrixWorld(true);
  const min = goreMeshMinY(root);
  if (Number.isFinite(min) && min < floorY) {
    const delta = floorY - min;
    for (const bone of bones) liftBone(bone, delta);
    root.updateMatrixWorld(true);
  }
}

/** Lowest body vertex, ignoring gore props and eyelids. */
export function bodyMinY(root) {
  let min = Infinity;
  if (!root) return min;
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isSkinnedMesh || /gore|eyelid/i.test(node.name)) return;
    node.skeleton?.update?.();
    const pos = node.geometry?.attributes?.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i += 2) {
      node.getVertexPosition(i, _vertex);
      node.localToWorld(_vertex);
      if (_vertex.y < min) min = _vertex.y;
    }
  });
  return min;
}

/** Lowest skinned vertex on `root`, or Infinity when there is no skinned mesh. */
export function skinnedMinY(root) {
  let min = Infinity;
  if (!root) return min;
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isSkinnedMesh || !node.visible) return;
    node.skeleton?.update?.();
    const pos = node.geometry?.attributes?.position;
    if (!pos) return;
    const step = pos.count > 1200 ? 2 : 1;
    for (let i = 0; i < pos.count; i += step) {
      node.getVertexPosition(i, _vertex);
      node.localToWorld(_vertex);
      if (_vertex.y < min) min = _vertex.y;
    }
  });
  return min;
}

const FINGER_BONE = /^F[LR]\d\d$/;
const FOOT_BONE = /^(Foot|Toes)[LR]$/;
const _gw = new THREE.Vector3();
const _gv = new THREE.Vector3();

function shiftBoneWorldY(bone, delta) {
  if (!bone?.parent || !(delta > 0)) return;
  bone.getWorldPosition(_gw);
  _gw.y += delta;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.worldToLocal(_gw);
  bone.position.copy(_gw);
}

/**
 * The Gashadokuro is ~15 m tall and crouches to peer and reach through windows, and its long
 * fingers (sometimes the hands) curl up to ~1.5 m below the floor while its feet stay planted.
 * Its Flinch, Stagger and Stun clips also drop the feet themselves ~1.2-1.5 m under the floor.
 * Lift the whole body only when the feet are under the floor; otherwise raise each arm part
 * (forearm, hand, finger chain) just enough that the skin weighted to it clears the floor.
 */
export function clampGashadokuroAboveFloor(mesh, floorY) {
  if (!mesh) return;
  mesh.updateMatrixWorld(true);
  let footMin = Infinity;
  mesh.traverse((node) => {
    if (node.isBone && FOOT_BONE.test(node.name)) {
      node.getWorldPosition(_gw);
      footMin = Math.min(footMin, _gw.y);
    }
  });
  const bodyMin = bodyMinY(mesh);
  if (!Number.isFinite(bodyMin) || bodyMin >= floorY) return;
  if (footMin < floorY - 0.02) {
    (mesh.parent ?? mesh).position.y += floorY - bodyMin;
    mesh.updateMatrixWorld(true);
    return;
  }
  // Map every arm bone to the part that should be lifted for it.
  const partOf = new Map();
  const parts = [];
  mesh.traverse((node) => {
    if (!node.isBone) return;
    let part = null;
    if (/^(Hand|Fore)[LR]$/.test(node.name)) part = node;
    else if (FINGER_BONE.test(node.name)) {
      part = node;
      while (part.parent?.isBone && FINGER_BONE.test(part.parent.name)) part = part.parent;
    }
    if (!part) return;
    partOf.set(node, part);
    if (!parts.includes(part)) parts.push(part);
  });
  const depth = (b) => { let d = 0; for (let p = b.parent; p; p = p.parent) d++; return d; };
  parts.sort((a, b) => depth(a) - depth(b));
  for (const part of parts) {
    mesh.updateMatrixWorld(true);
    let low = Infinity;
    mesh.traverse((node) => {
      if (!node.isSkinnedMesh || /gore|eyelid/i.test(node.name)) return;
      const pos = node.geometry?.attributes?.position;
      const si = node.geometry?.attributes?.skinIndex;
      const sw = node.geometry?.attributes?.skinWeight;
      if (!pos || !si || !sw) return;
      node.skeleton.update();
      for (let i = 0; i < pos.count; i++) {
        node.getVertexPosition(i, _gv);
        node.localToWorld(_gv);
        if (_gv.y >= floorY || _gv.y >= low) continue;
        let best = -1, bw = -1;
        for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; best = si.getComponent(i, j); } }
        if (partOf.get(node.skeleton.bones[best]) === part) low = _gv.y;
      }
    });
    if (low < floorY) shiftBoneWorldY(part, floorY - low + 0.005);
  }
  mesh.updateMatrixWorld(true);
  // If non-arm geometry (e.g. foot soles during Walk while the foot bone sits above floorY - 0.02)
  // is still below the floor, lift the rig so nothing ever clips through it.
  const afterArms = bodyMinY(mesh);
  if (Number.isFinite(afterArms) && afterArms < floorY) {
    (mesh.parent ?? mesh).position.y += floorY - afterArms;
    mesh.updateMatrixWorld(true);
  }
}
