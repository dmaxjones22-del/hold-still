// Co-op survivor clips for gore kills (survivor-gore-kills.glb).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { retargetClip } from '../../vendor/utils/SkeletonUtils.js';
import { playPairedKillOnAvatar } from './coopPairedKills.js';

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
}

export function isCoopGoreKillsLoaded() {
  return Boolean(goreSourceRoot && goreSurvivorClips.size);
}

export function goreSurvivorClipName(clipName) {
  return clipName && goreSurvivorClips.has(clipName) ? clipName : null;
}

function firstSkinned(root) {
  let mesh = null;
  root?.traverse((n) => {
    if (n.isSkinnedMesh && !mesh) mesh = n;
  });
  return mesh;
}

export function playGoreKillOnAvatar(avatar, survivorClipName) {
  if (!avatar?.mixer || !avatar.mesh || !goreSourceRoot) return false;
  const sourceClip = goreSurvivorClips.get(survivorClipName);
  if (!sourceClip) return false;
  const skinned = firstSkinned(avatar.mesh);
  const sourceSkinned = firstSkinned(goreSourceRoot);
  if (!skinned || !sourceSkinned) return false;
  const retargeted = retargetClip(skinned, sourceSkinned, sourceClip);
  const action = avatar.mixer.clipAction(retargeted, skinned);
  const prev = avatar._current;
  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.fadeIn(0.08).play();
  if (prev && prev !== action) action.crossFadeFrom(prev, 0.08, false);
  avatar._current = action;
  avatar._clipName = survivorClipName;
  avatar._pairedKillActive = true;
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