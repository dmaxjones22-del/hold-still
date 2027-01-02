// Survivor death ragdoll: Cannon bodies on Hips / Chest / Head / limbs, from the kill-end pose.
import * as THREE from 'three';
import { loadCannon } from '../physics/cannonLazy.js';
import { mapColliderBoxes } from '../physics/mapColliders.js';
import { skinnedMinY } from './floorClamp.js';
export { ragdollAabb, clearCameraFromRagdolls } from './ragdollCam.js';

const _wp = new THREE.Vector3();
const _wq = new THREE.Quaternion();
const _ws = new THREE.Vector3();

/** Chain used for the doll. Hands/feet follow as skinned children. */
export const RAGDOLL_LINKS = [
  { name: 'Hips', parent: null, size: [0.18, 0.12, 0.14], mass: 4 },
  { name: 'Chest', parent: 'Hips', size: [0.16, 0.2, 0.12], mass: 3.2, twist: 0.45 },
  { name: 'Head', parent: 'Chest', size: [0.1, 0.12, 0.1], mass: 1.1, twist: 0.55 },
  { name: 'ArmL', parent: 'Chest', size: [0.07, 0.16, 0.07], mass: 1.2, twist: 0.9 },
  { name: 'ForeL', parent: 'ArmL', size: [0.06, 0.16, 0.06], mass: 0.9, hinge: true },
  { name: 'ArmR', parent: 'Chest', size: [0.07, 0.16, 0.07], mass: 1.2, twist: 0.9 },
  { name: 'ForeR', parent: 'ArmR', size: [0.06, 0.16, 0.06], mass: 0.9, hinge: true },
  { name: 'ThighL', parent: 'Hips', size: [0.08, 0.22, 0.08], mass: 2.2, twist: 0.6 },
  { name: 'ShinL', parent: 'ThighL', size: [0.07, 0.22, 0.07], mass: 1.4, hinge: true },
  { name: 'ThighR', parent: 'Hips', size: [0.08, 0.22, 0.08], mass: 2.2, twist: 0.6 },
  { name: 'ShinR', parent: 'ThighR', size: [0.07, 0.22, 0.07], mass: 1.4, hinge: true },
];

export function findBone(root, name) {
  return root?.getObjectByName?.(name) ?? null;
}

/** `bones` may be cached [[name, bone]] pairs from an earlier lookup; otherwise they are found by name. */
export function sampleBoneWorld(root, bones = null) {
  const out = {};
  if (!root) return out;
  root.updateMatrixWorld(true);
  const pairs = bones ?? RAGDOLL_LINKS.map((link) => [link.name, findBone(root, link.name)]);
  for (const [name, bone] of pairs) {
    const link = { name };
    if (!bone) continue;
    bone.getWorldPosition(_wp);
    bone.getWorldQuaternion(_wq);
    bone.getWorldScale(_ws);
    out[link.name] = {
      pos: _wp.clone(),
      quat: _wq.clone(),
      scale: _ws.clone(),
    };
  }
  return out;
}

export function boneVelocities(prev, next, dt) {
  const v = {};
  const t = Math.max(dt, 1 / 60);
  for (const name of Object.keys(next ?? {})) {
    const a = prev?.[name]?.pos;
    const b = next[name].pos;
    if (!a || !b) continue;
    v[name] = { x: (b.x - a.x) / t, y: (b.y - a.y) / t, z: (b.z - a.z) / t };
  }
  return v;
}

export function shouldStartRagdoll(remote, { possess, killPlaying, killVictimId } = {}) {
  if (!remote?.dead) return false;
  if (remote.ragdoll) return false;
  if (possess?.id === remote.id) return false;
  if (killPlaying && (killVictimId == null || killVictimId === remote.id)) return false;
  return true;
}

function quatToCannon(CANNON, q) {
  return new CANNON.Quaternion(q.x, q.y, q.z, q.w);
}

/**
 * Build a ragdoll on `root` (survivor mesh group). Returns a handle; call `step` each frame.
 */
export async function createRagdoll({ root, mixer, prevSample, dt = 1 / 20, level, x, z }) {
  const CANNON = await loadCannon();
  const now = sampleBoneWorld(root);
  const vel = boneVelocities(prevSample, now, dt);
  mixer?.stopAllAction?.();
  if (mixer) mixer.timeScale = 0;

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.2, 0) });
  world.broadphase = new CANNON.NaiveBroadphase();
  world.allowSleep = true;
  world.defaultContactMaterial.friction = 0.55;
  world.defaultContactMaterial.restitution = 0.02;

  for (const box of mapColliderBoxes(level, x, z)) {
    const body = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
      shape: new CANNON.Box(new CANNON.Vec3(box.hx, box.hy, box.hz)),
      position: new CANNON.Vec3(box.x, box.y, box.z),
      collisionFilterGroup: 1,
      collisionFilterMask: 2,
    });
    world.addBody(body);
  }

  const bodies = {};
  for (const link of RAGDOLL_LINKS) {
    const sample = now[link.name];
    const bone = findBone(root, link.name);
    if (!sample || !bone) continue;
    const [sx, sy, sz] = link.size;
    const body = new CANNON.Body({
      mass: link.mass,
      shape: new CANNON.Box(new CANNON.Vec3(sx, sy, sz)),
      position: new CANNON.Vec3(sample.pos.x, sample.pos.y, sample.pos.z),
      quaternion: quatToCannon(CANNON, sample.quat),
      linearDamping: 0.12,
      angularDamping: 0.22,
      allowSleep: true,
      sleepSpeedLimit: 0.12,
      sleepTimeLimit: 0.45,
      collisionFilterGroup: 2,
      collisionFilterMask: 1,
    });
    const v = vel[link.name];
    if (v) body.velocity.set(v.x, v.y, v.z);
    world.addBody(body);
    bodies[link.name] = { body, bone, link };
  }

  for (const link of RAGDOLL_LINKS) {
    if (!link.parent || !bodies[link.name] || !bodies[link.parent]) continue;
    const child = bodies[link.name];
    const parent = bodies[link.parent];
    const pivotWorld = now[link.name].pos;
    const pivotA = parent.body.pointToLocalFrame(new CANNON.Vec3(pivotWorld.x, pivotWorld.y, pivotWorld.z));
    const pivotB = child.body.pointToLocalFrame(new CANNON.Vec3(pivotWorld.x, pivotWorld.y, pivotWorld.z));
    if (link.hinge) {
      world.addConstraint(new CANNON.HingeConstraint(parent.body, child.body, {
        pivotA, pivotB,
        axisA: new CANNON.Vec3(1, 0, 0),
        axisB: new CANNON.Vec3(1, 0, 0),
        maxForce: 1e6,
      }));
    } else {
      world.addConstraint(new CANNON.ConeTwistConstraint(parent.body, child.body, {
        pivotA, pivotB,
        axisA: new CANNON.Vec3(0, 1, 0),
        axisB: new CANNON.Vec3(0, 1, 0),
        angle: link.twist ?? 0.5,
        twistAngle: 0.35,
        maxForce: 1e6,
      }));
    }
  }

  const floorY = level?.heightAt?.(x, z) ?? 0;
  return {
    world, bodies, root, sleeping: false, stillFor: 0, age: 0, CANNON, floorY,
  };
}

function keepBodiesAboveFloor(doll) {
  const floorY = doll.floorY ?? 0;
  for (const entry of Object.values(doll.bodies)) {
    const half = entry.link.size[1];
    const minCenter = floorY + half;
    if (entry.body.position.y >= minCenter) continue;
    entry.body.position.y = minCenter;
    if (entry.body.velocity.y < 0) entry.body.velocity.y = 0;
  }
}

function keepMeshAboveFloor(doll) {
  const floorY = (doll.floorY ?? 0) + 0.01;
  const min = skinnedMinY(doll.root);
  if (!Number.isFinite(min) || min >= floorY) return;
  const delta = floorY - min;
  for (const entry of Object.values(doll.bodies)) {
    entry.body.position.y += delta;
    if (entry.body.velocity.y < 0) entry.body.velocity.y = 0;
    applyBodyToBone(entry);
  }
}

function applyBodyToBone(entry) {
  const { body, bone } = entry;
  _wp.set(body.position.x, body.position.y, body.position.z);
  _wq.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  if (!bone.parent) {
    bone.position.copy(_wp);
    bone.quaternion.copy(_wq);
    return;
  }
  bone.parent.updateWorldMatrix(true, false);
  const inv = bone.parent.matrixWorld.clone().invert();
  bone.position.copy(_wp).applyMatrix4(inv);
  const pq = new THREE.Quaternion().setFromRotationMatrix(bone.parent.matrixWorld);
  bone.quaternion.copy(pq.invert().multiply(_wq));
}

export function stepRagdoll(doll, dt) {
  if (!doll || doll.sleeping) return doll;
  const steps = Math.max(1, Math.round(dt / (1 / 60)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    doll.world.step(h);
    keepBodiesAboveFloor(doll);
  }
  let maxSpeed = 0;
  for (const entry of Object.values(doll.bodies)) {
    applyBodyToBone(entry);
    maxSpeed = Math.max(maxSpeed, entry.body.velocity.length(), entry.body.angularVelocity.length());
  }
  keepMeshAboveFloor(doll);
  doll.age = (doll.age ?? 0) + dt;
  if (maxSpeed < 0.22) doll.stillFor += dt;
  else doll.stillFor = 0;
  if (doll.stillFor > 0.4 || doll.age > 2.8) freezeRagdoll(doll);
  return doll;
}

export function freezeRagdoll(doll) {
  if (!doll || doll.sleeping) return;
  for (const entry of Object.values(doll.bodies)) {
    entry.body.velocity.setZero();
    entry.body.angularVelocity.setZero();
    entry.body.type = doll.CANNON.Body.STATIC;
    entry.body.sleep();
  }
  doll.sleeping = true;
}

export function hipsAboveFloor(doll, floorY, slop = 0.12) {
  const hips = doll?.bodies?.Hips?.body;
  if (!hips) return false;
  return hips.position.y >= floorY - slop;
}
