// Co-op survivor clips for gore kills (survivor-gore-kills.glb).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { playPairedKillOnAvatar } from './coopPairedKills.js';
import { registerClipDurations, registerSurvivorClipNames } from '../net/animSync.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();

/** @type {THREE.Object3D | null} */
let goreSourceRoot = null;
/** @type {Map<string, THREE.AnimationClip>} */
const goreSurvivorClips = new Map();

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

export async function loadCoopGoreKills() {
  if (goreSourceRoot) return;
  let gltf;
  const path = 'animated/coop/survivor-gore-kills.glb';
  if (isBrowser) {
    gltf = await loader.loadAsync(assetUrl(path));
  } else {
    const { readFile } = await import('node:fs/promises');
    const data = await readFile(assetUrl(path));
    gltf = await loader.parseAsync(data.buffer, assetUrl(path).pathname);
  }
  goreSourceRoot = gltf.scene;
  goreSourceRoot.updateMatrixWorld(true);
  for (const clip of gltf.animations ?? []) {
    goreSurvivorClips.set(clip.name, clip);
  }
  registerSurvivorClipNames([...goreSurvivorClips.keys()]);
  registerClipDurations(gltf.animations);
}

export function isCoopGoreKillsLoaded() {
  return Boolean(goreSourceRoot && goreSurvivorClips.size);
}

export function goreSurvivorClipName(clipName) {
  return clipName && goreSurvivorClips.has(clipName) ? clipName : null;
}

export function playGoreKillOnAvatar(avatar, survivorClipName) {
  if (!avatar?.mixer || !avatar.mesh || !goreSourceRoot) return false;
  const sourceClip = goreSurvivorClips.get(survivorClipName);
  if (!sourceClip) return false;
  // Every survivor shares this rig, so the clip fits as it is, including where the body is in front of the killer.
  const action = avatar.mixer.clipAction(sourceClip);
  const prev = avatar._current;
  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.fadeIn(0.08).play();
  if (prev && prev !== action) action.crossFadeFrom(prev, 0.08, false);
  avatar._current = action;
  avatar._clipName = survivorClipName;
  avatar._goreKillActive = true;
  return true;
}

/**
 * Resolve survivor clip for co-op spectator: gore path vs clean paired kills.
 * @param {object | null} goreEntry row from gore_mapping when applicable
 */
export function resolveCoopVictimClip(kind, monsterKillClip, goreOn, goreEntry, pairedFn) {
  if (goreOn && goreEntry?.survivor_clip) {
    const name = goreSurvivorClipName(goreEntry.survivor_clip);
    if (name) return name;
  }
  return pairedFn(kind, monsterKillClip);
}

export { playPairedKillOnAvatar };