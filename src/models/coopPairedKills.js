// Co-op third-person victim clips (retarget paired kills onto survivor variants).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { retargetClip } from '../../vendor/utils/SkeletonUtils.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();

/** @type {THREE.Object3D | null} */
let pairedSourceRoot = null;
/** @type {Map<string, string>} `${character}|${monsterKillClip}` → survivor_clip */
const mapping = new Map();
/** @type {Map<string, THREE.AnimationClip>} */
const pairedClips = new Map();

export const KIND_TO_CHARACTER = {
  watcher: 'Watcher',
  still: 'Still One',
  hollow: 'Hollow',
  crawler: 'Crawler',
  mimic: 'Mimic',
  tally: 'Tally',
  moth: 'Moth',
  lullaby: 'Lullaby',
  taxidermist: 'Taxidermist',
  grinner: 'Grinner',
  collector: 'Collector',
  puppeteer: 'Puppeteer',
  hunger: 'Hunger',
  faceless: 'Faceless',
  tenant: 'Tenant',
  hostess: 'Hostess',
  echo: 'Echo',
  hush: 'Hush',
  shadow: 'Second Shadow',
  swarm: 'Swarm',
  wraith: 'Wraith',
  mourner: 'Mourner',
  cold: 'Cold One',
  inquisitor: 'Inquisitor',
  sleeper: 'Sleeper',
  caller: 'Caller',
  reflection: 'Reflection',
  illusioner: 'Illusioner',
};

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

async function readMapping() {
  if (mapping.size) return;
  const url = assetUrl('animated/coop/mapping.json');
  let rows;
  if (isBrowser) {
    const res = await fetch(url);
    rows = await res.json();
  } else {
    const { readFile } = await import('node:fs/promises');
    rows = JSON.parse(await readFile(url, 'utf8'));
  }
  for (const row of rows) {
    mapping.set(`${row.character}|${row.clip}`, row.survivor_clip);
  }
}

export async function loadCoopPairedKills() {
  if (pairedSourceRoot) return;
  await readMapping();
  let gltf;
  if (isBrowser) {
    gltf = await loader.loadAsync(assetUrl('animated/coop/survivor-paired-kills.glb'));
  } else {
    const { readFile } = await import('node:fs/promises');
    const data = await readFile(assetUrl('animated/coop/survivor-paired-kills.glb'));
    gltf = await loader.parseAsync(data.buffer, assetUrl('animated/coop/survivor-paired-kills.glb').pathname);
  }
  pairedSourceRoot = gltf.scene;
  pairedSourceRoot.updateMatrixWorld(true);
  for (const clip of gltf.animations ?? []) {
    pairedClips.set(clip.name, clip);
  }
}

export function isCoopPairedKillsLoaded() {
  return Boolean(pairedSourceRoot && pairedClips.size);
}

export function pairedSurvivorClipForKill(kind, monsterKillClip) {
  if (!kind || !monsterKillClip) return null;
  const character = KIND_TO_CHARACTER[kind] ?? kind;
  const name = mapping.get(`${character}|${monsterKillClip}`);
  return name && pairedClips.has(name) ? name : null;
}

/**
 * Play a paired victim clip on a survivor avatar (GlbRemoteBody / GlbSurvivorModel shape).
 * @returns {boolean} false → caller should fall back to Death
 */
function firstSkinned(root) {
  let mesh = null;
  root?.traverse((n) => {
    if (n.isSkinnedMesh && !mesh) mesh = n;
  });
  return mesh;
}

export function playPairedKillOnAvatar(avatar, survivorClipName) {
  if (!avatar?.mixer || !avatar.mesh || !pairedSourceRoot) return false;
  const sourceClip = pairedClips.get(survivorClipName);
  if (!sourceClip) return false;
  const skinned = firstSkinned(avatar.mesh);
  const sourceSkinned = firstSkinned(pairedSourceRoot);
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
  return true;
}

export function pairedKillClipFinished(avatar) {
  if (!avatar?._pairedKillActive || !avatar._current) return false;
  const a = avatar._current;
  if (!a.isRunning()) {
    avatar._pairedKillActive = false;
    return true;
  }
  const dur = a.getClip()?.duration ?? 0;
  return dur > 0 && a.time >= dur - 0.03;
}