// Co-op third-person victim clips (paired kills played on survivor variants).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { registerClipDurations, registerSurvivorClipNames } from '../net/animSync.js';
import { inheritKind } from '../monsters/families.js';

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
  lantern: 'Lantern Man',
  crawler: 'Crawler',
  mimic: 'Mimic',
  tally: 'Tally',
  moth: 'Moth',
  lullaby: 'Lullaby',
  anesthetist: 'Anesthetist',
  taxidermist: 'Taxidermist',
  grinner: 'Grinner',
  twins: 'Twin Hunter',
  'twins-watch': 'Twins',
  collector: 'Collector',
  puppeteer: 'Puppeteer',
  hunger: 'Hunger',
  faceless: 'Faceless',
  tenant: 'Tenant',
  warden: 'Warden',
  hostess: 'Hostess',
  echo: 'Echo',
  hush: 'Hush',
  shadow: 'Second Shadow',
  swarm: 'Swarm',
  wraith: 'Wraith',
  mourner: 'Mourner',
  cold: 'Cold One',
  inquisitor: 'Inquisitor',
  understudy: 'Understudy',
  sleeper: 'Sleeper',
  rot: 'Rot',
  caller: 'Caller',
  reflection: 'Reflection',
  illusioner: 'Illusioner',
  wendigo: 'Wendigo',
  shuck: 'Black Shuck',
  gashadokuro: 'Gashadokuro',
  llorona: 'La Llorona',
  kuchisake: 'Kuchisake-onna',
  domovoi: 'Domovoi',
  hungryghost: 'Hungry Ghost',
  banshee: 'Banshee',
  krasue: 'Krasue',
  jorogumo: 'Jorogumo',
  kappa: 'Kappa',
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
    if (row.monster_file) mapping.set(`${row.character}|${row.clip}|${row.monster_file}`, row.survivor_clip);
  }
  registerSurvivorClipNames(rows.map((row) => row.survivor_clip));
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
  registerSurvivorClipNames([...pairedClips.keys()]);
  registerClipDurations(gltf.animations);
}

export function isCoopPairedKillsLoaded() {
  return Boolean(pairedSourceRoot && pairedClips.size);
}

export function pairedSurvivorClipForKill(kind, monsterKillClip, monsterFile = null) {
  if (!kind || !monsterKillClip) return null;
  const character = KIND_TO_CHARACTER[kind] ?? KIND_TO_CHARACTER[inheritKind(kind)] ?? kind;
  const file = monsterFile
    ? (monsterFile.endsWith('.glb') ? monsterFile : `${monsterFile}.glb`)
    : null;
  const lookup = (who, clip, glb) => (glb && mapping.get(`${who}|${clip}|${glb}`))
    ?? mapping.get(`${who}|${clip}`);
  let name = lookup(character, monsterKillClip, file);
  if (!name && kind === 'twins') {
    const alias = monsterKillClip === 'Kill 2 Both ends of the cord'
      ? 'Kill 1 Both ends of the cord'
      : monsterKillClip === 'Gore Kill 2 Torn between them'
        ? 'Gore Kill 1 Torn between them'
        : monsterKillClip;
    name = lookup('Twins', alias, 'twins-watcher.glb');
  }
  return name && pairedClips.has(name) ? name : null;
}

/**
 * Play a paired victim clip on a survivor avatar (GlbRemoteBody / GlbSurvivorModel shape).
 * @returns {boolean} false → caller should fall back to Death
 */
export function playPairedKillOnAvatar(avatar, survivorClipName, { loop = false } = {}) {
  if (!avatar?.mixer || !avatar.mesh || !pairedSourceRoot) return false;
  const sourceClip = pairedClips.get(survivorClipName);
  if (!sourceClip) return false;
  // Every survivor shares this rig, so the clip fits as it is, including where the body is in front of the killer.
  const action = avatar.mixer.clipAction(sourceClip);
  const prev = avatar._current;
  action.reset();
  action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
  action.clampWhenFinished = !loop;
  action.fadeIn(0.08).play();
  if (prev && prev !== action) action.crossFadeFrom(prev, 0.08, false);
  avatar._current = action;
  avatar._clipName = survivorClipName;
  return true;
}
