// Shared Flinch, Stagger, and Stun clips, retargeted onto compatible threat rigs.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();

/** Upper-body-only threats. Legs stay on the creature's own clip. */
export const UPPER_BODY_REACTIONS = new Set([
  'anesthetist', 'banshee', 'collector', 'hostess', 'hungryghost', 'illusioner', 'illusioner-exposed',
  'jorogumo', 'krasue', 'lantern', 'lantern-man', 'llorona', 'llorona-angry', 'mourner', 'understudy', 'warden', 'wraith',
]);

const BONE_ALIASES = {
  Chest: ['Chest', 'Spine1', 'Sp2'],
  Neck1: ['Neck1', 'Spine4', 'Nk1', 'Neck'],
  Neck2: ['Neck2', 'Nk2'],
  Head: ['Head'],
  Hips: ['Hips'],
  ArmL: ['ArmL'], ForeL: ['ForeL'], HandL: ['HandL'],
  ArmR: ['ArmR'], ForeR: ['ForeR'], HandR: ['HandR'],
  ThighL: ['ThighL'], ShinL: ['ShinL'], FootL: ['FootL'],
  ThighR: ['ThighR'], ShinR: ['ShinR'], FootR: ['FootR'],
};

const UPPER_BONES = new Set(['Chest', 'Neck1', 'Neck2', 'Head', 'ArmL', 'ForeL', 'HandL', 'ArmR', 'ForeR', 'HandR']);

let reactionClips = null;

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

export async function loadReactionClips() {
  if (reactionClips) return reactionClips;
  const url = assetUrl('animated/reactions.glb');
  let gltf;
  if (isBrowser) gltf = await loader.loadAsync(url);
  else {
    const { readFile } = await import('node:fs/promises');
    const data = await readFile(url);
    gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), 'reactions.glb');
  }
  reactionClips = gltf.animations ?? [];
  return reactionClips;
}

export function reactionClipsLoaded() {
  return Boolean(reactionClips?.length);
}

function targetBone(root, sourceName) {
  for (const name of BONE_ALIASES[sourceName] ?? [sourceName]) {
    if (root.getObjectByName(name)) return name;
  }
  return null;
}

function retargetClip(clip, root, upperOnly) {
  const tracks = [];
  for (const track of clip.tracks) {
    const dot = track.name.indexOf('.');
    if (dot < 0) continue;
    const sourceBone = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    if (prop !== 'quaternion') continue;
    if (upperOnly && !UPPER_BONES.has(sourceBone)) continue;
    const dest = targetBone(root, sourceBone);
    if (!dest) continue;
    const next = track.clone();
    next.name = `${dest}.${prop}`;
    tracks.push(next);
  }
  if (!tracks.length) return null;
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** Add shared reaction actions to a cloned rig. Existing clips with the same name win. */
export function attachReactionClips(root, mixer, actions, kind) {
  if (!reactionClips || !root || !mixer || !actions) return;
  const upperOnly = UPPER_BODY_REACTIONS.has(kind);
  for (const clip of reactionClips) {
    if (actions[clip.name]) continue;
    const retargeted = retargetClip(clip, root, upperOnly);
    if (!retargeted) continue;
    actions[clip.name] = mixer.clipAction(retargeted);
  }
}
