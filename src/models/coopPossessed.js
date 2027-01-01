// Co-op Wraith: after a kill the body gets up and hunts, using survivor-possessed.glb.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { registerClipDurations, registerSurvivorClipNames } from '../net/animSync.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();

/** @type {Map<string, THREE.AnimationClip>} */
const clips = new Map();
let loaded = false;

export const POSSESSED_CLIPS = {
  rise: 'Possessed Rise',
  idle: 'Possessed Idle',
  walk: 'Possessed Walk',
  attack: 'Possessed Attack',
};

export const POSSESS_RISE = 4; // 96 frames at 24 fps
export const POSSESS_HUNT = 45;
export const POSSESS_FRENZY = 20;
export const POSSESS_SPEED = 1.15;
export const POSSESS_GRAB = 1.35;
export const POSSESS_ATTACK = 44 / 24;

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

export async function loadCoopPossessed() {
  if (loaded) return;
  const path = 'animated/coop/survivor-possessed.glb';
  let gltf;
  if (isBrowser) gltf = await loader.loadAsync(assetUrl(path));
  else {
    const { readFile } = await import('node:fs/promises');
    const data = await readFile(assetUrl(path));
    gltf = await loader.parseAsync(data.buffer, assetUrl(path).pathname);
  }
  for (const clip of gltf.animations ?? []) clips.set(clip.name, clip);
  registerSurvivorClipNames([...clips.keys()]);
  registerClipDurations(gltf.animations);
  loaded = true;
}

export function isCoopPossessedLoaded() {
  return loaded;
}

export function playPossessedOnAvatar(avatar, name, { loop = false } = {}) {
  if (!avatar?.mixer || !clips.has(name)) return false;
  if (avatar._clipName === name) return true;
  const action = avatar.mixer.clipAction(clips.get(name));
  const prev = avatar._current;
  action.reset();
  action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
  action.clampWhenFinished = !loop;
  action.fadeIn(0.08).play();
  if (prev && prev !== action) action.crossFadeFrom(prev, 0.08, false);
  avatar._current = action;
  avatar._clipName = name;
  avatar._pairedKillActive = true;
  return true;
}
