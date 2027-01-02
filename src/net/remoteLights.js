// Flashlights of the other survivors. Three.js rebuilds every material's shader when the number of lights in the
// scene changes, so these are made once per scene, before the first frame, and never added or removed after that.
// Each remote player borrows one while it is in the round and gives it back (switched off) when it leaves.
import * as THREE from 'three';
import { MAX_PLAYERS } from './protocol.js';

const POOL_SIZE = MAX_PLAYERS - 1;

export function ensureRemoteLightPool(scene) {
  if (!scene) return [];
  if (scene.userData.remoteLightPool) return scene.userData.remoteLightPool;
  const pool = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const light = new THREE.SpotLight(0xffefd2, 0, 22, 0.55, 0.5, 1.3);
    light.castShadow = false;
    light.name = 'remote-flashlight';
    const target = new THREE.Object3D();
    target.name = 'remote-flashlight-target';
    scene.add(light, target);
    light.target = target;
    pool.push({ light, target, owner: null });
  }
  scene.userData.remoteLightPool = pool;
  return pool;
}

export function borrowRemoteLight(scene, owner) {
  const pool = ensureRemoteLightPool(scene);
  const slot = pool.find((entry) => !entry.owner) ?? null;
  if (!slot) {
    // More remote players than seats (shouldn't happen): a light that is never drawn keeps the count stable.
    const light = new THREE.SpotLight(0xffefd2, 0, 22, 0.55, 0.5, 1.3);
    light.castShadow = false;
    return { light, target: new THREE.Object3D(), owner, loose: true };
  }
  slot.owner = owner;
  return slot;
}

export function releaseRemoteLight(slot) {
  if (!slot) return;
  slot.light.intensity = 0;
  if (!slot.loose) slot.owner = null;
}
