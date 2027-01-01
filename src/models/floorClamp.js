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
