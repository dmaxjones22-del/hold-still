// Loads handcrafted GLBs (rigged first), shares materials, clones instances for the game.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { clone as skeletonClone } from '../../vendor/utils/SkeletonUtils.js';
import { animatedPathForKey, ROT_KEYS, JOROGUMO_PROP_KEYS } from './animatedKeys.js';
import { isCoopPairedKillsLoaded, loadCoopPairedKills } from './coopPairedKills.js';
import { isCoopPossessedLoaded, loadCoopPossessed } from './coopPossessed.js';
import { skinTexture } from '../textures.js';
import { registerClipDurations, registerSurvivorClipNames } from '../net/animSync.js';
import { attachReactionClips, loadReactionClips } from './reactionClips.js';
import { WILDCARD_POOL } from '../monsters/wildcard.js';
import { inheritKind } from '../monsters/families.js';
import { MAIN_IDS } from '../gauntlet/config.js';

export const COOP_PAIRED_KEY = 'survivor-paired-kills';
export const COOP_POSSESSED_KEY = 'survivor-possessed';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');

const loader = new GLTFLoader();
/** @type {Map<string, { scene: THREE.Object3D, animations: THREE.AnimationClip[], rigged: boolean }>} */
const templates = new Map();
const poseLibraries = new Map();
const loadingKeys = new Map();

export const TARGET_HEIGHT = {
  watcher: 2.23,
  still: 2.15,
  hollow: 2.56,
  crawler: 1.2,
  mimic: 2.22,
  'mimic-grey': 2.22,
  'mimic-olive': 2.22,
  'mimic-rust': 2.22,
  tally: 2.28,
  moth: 1.67,
  lullaby: 1.93,
  anesthetist: 2.05,
  taxidermist: 2.05,
  grinner: 2.43,
  survivor: 1.77,
  'survivor-grey': 1.77,
  'survivor-olive': 1.77,
  'survivor-rust': 1.77,
  collector: 2.1,
  puppeteer: 2.2,
  hunger: 1.4,
  faceless: 1.77,
  'faceless-grey': 1.77,
  'faceless-olive': 1.77,
  'faceless-rust': 1.77,
  tenant: 1.85,
  hostess: 1.82,
  echo: 1.77,
  hush: 1.35,
  shadow: 1.15,
  swarm: 1.05,
  'swarm-bug': 0.12,
  'tenant-keys': 0.34,
  'lantern-man': 2.1,
  'twins-hunter': 1.15,
  'twins-watcher': 1.85,
  'twins-cord': 1,
  understudy: 1.8,
  warden: 1.9,
  'warden-keyring': 0.34,
  'wendigo-stage-1': 3,
  'wendigo-stage-2': 3.75,
  'wendigo-stage-3': 4.5,
  shuck: 1.55,
  'shuck-half': 1.55,
  gashadokuro: 15,
  llorona: 1.85,
  'llorona-angry': 1.85,
  kuchisake: 1.78,
  domovoi: 0.95,
  hungryghost: 1.7,
  banshee: 1.9,
  krasue: 0.7,
  'krasue-body': 1.65,
  jorogumo: 2.05,
  kappa: 1.25,
  patientzero: 1.82,
};

export const SURVIVOR_VARIANTS = ['survivor', 'survivor-grey', 'survivor-olive', 'survivor-rust'];
export const MIMIC_VARIANTS = ['mimic', 'mimic-grey', 'mimic-olive', 'mimic-rust'];
export const FACELESS_VARIANTS = ['faceless', 'faceless-grey', 'faceless-olive', 'faceless-rust'];

export const REFLECTION_VARIANTS = ['reflection', 'reflection-grey', 'reflection-olive', 'reflection-rust'];

/** Models whose own see-through, cut-out and glowing materials are kept. The rest are flattened to opaque. */
const KEEPS_MATERIALS = new Set([
  'wraith', 'mourner', 'cold', 'inquisitor', 'caller', 'sleeper', 'illusioner', 'illusioner-exposed', 'rot',
  'anesthetist',
  ...REFLECTION_VARIANTS,
  'shuck-half', 'hungryghost', 'krasue', 'banshee', 'llorona', 'llorona-angry', 'wendigo-stage-1', 'wendigo-stage-2',
  'wendigo-stage-3', 'gashadokuro', 'jorogumo', 'patientzero',
]);
const STAND_IN_TINT = {};

export const PROP_KEYS = [
  'collector-nest',
  'puppeteer-perch',
  'hunger-patch-tongues',
  'hunger-patch-swallowed',
  'hunger-fed',
  'tenant-keys',
  'warden-keyring',
];

const TAXIDERMY_POSE_NAMES = [
  'Figure 2 - Presenting',
  'Figure 3 - Reaching',
  'Figure 4 - Hiding its face',
];

const STATIC_ONLY = new Set([
  'collector-nest', 'puppeteer-perch', 'puppeteer-static',
  'hunger-patch-tongues', 'hunger-patch-swallowed', 'hunger-fed',
  'taxidermist-poses',
  'tenant-keys',
  'warden-keyring',
]);

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

const LOAD_RETRIES = 3;

export class ModelLoadError extends Error {
  constructor(failedKeys, causes = {}) {
    const list = [...failedKeys];
    super(list.length ? `Could not load models: ${list.join(', ')}` : 'Could not load models');
    this.name = 'ModelLoadError';
    this.failedKeys = list;
    this.causes = causes;
  }
}

export async function loadModelFile(file) {
  return loadFile(file);
}

async function loadFile(file) {
  let lastError;
  for (let attempt = 0; attempt < LOAD_RETRIES; attempt++) {
    try {
      if (isBrowser) return await loader.loadAsync(assetUrl(file));
      const { readFile } = await import('node:fs/promises');
      const data = await readFile(assetUrl(file));
      return await loader.parseAsync(data.buffer, assetUrl(file).pathname);
    } catch (error) {
      lastError = error;
      if (attempt < LOAD_RETRIES - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

export function isKeyLoaded(key) {
  if (key === COOP_PAIRED_KEY) return isCoopPairedKillsLoaded();
  if (key === COOP_POSSESSED_KEY) return isCoopPossessedLoaded();
  if (key === 'taxidermist-poses') return poseLibraries.has('taxidermist-poses');
  return templates.has(key);
}

function meshHeight(object) {
  const box = new THREE.Box3().setFromObject(object);
  return Math.max(0.01, box.max.y - box.min.y);
}

/** Skinned meshes need unique bones and safe bounds before frustum culling. */
function stabilizeSkinnedMeshes(root) {
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    node.frustumCulled = false;
    const bones = node.skeleton?.bones;
    if (bones?.length) {
      for (const bone of bones) bone.updateMatrixWorld(true);
    }
    try {
      node.computeBoundingSphere();
    } catch {
      /* bone graph not ready yet */
    }
  });
}

function prepareObject3D(object, { skinMap = isBrowser, keepMaterials = false, tint = null } = {}) {
  const map = skinMap ? skinTexture() : null;
  object.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const src = node.material;
    const mats = Array.isArray(src) ? src : [src];
    node.material = mats.map((m) => {
      const colour = m.color?.clone?.() ?? new THREE.Color(0x888888);
      if (tint != null) colour.multiply(new THREE.Color(tint));
      const named = Boolean(m.name);
      const plain = new THREE.MeshStandardMaterial({
        name: m.name || '',
        color: colour,
        map: m.map ?? (named ? null : map),
        roughness: m.roughness ?? 0.82,
        metalness: m.metalness ?? 0.08,
        emissive: m.emissive?.clone?.() ?? new THREE.Color(0x000000),
        emissiveIntensity: m.emissiveIntensity ?? 1,
        transparent: Boolean(m.transparent),
        opacity: m.opacity ?? 1,
        side: m.side ?? THREE.FrontSide,
        vertexColors: Boolean(m.vertexColors),
        flatShading: !named,
        alphaTest: m.alphaTest ?? 0,
      });
      if (keepMaterials) {
        plain.name = m.name;
        plain.side = m.side;
        plain.transparent = m.transparent;
        plain.opacity = m.opacity;
        plain.alphaTest = m.alphaTest;
        plain.emissive.copy(m.emissive);
        plain.emissiveMap = m.emissiveMap;
        plain.emissiveIntensity = m.emissiveIntensity;
        // Flat overlays never hide what is behind them, but a see-through body has to hide its own back.
        plain.depthWrite = !['Frost', 'Mist', 'veil', 'haze'].includes(m.name);
      }
      return plain;
    });
    if (!Array.isArray(src)) node.material = node.material[0];
  });
  return object;
}

function normalizeRoot(object, key) {
  const target = TARGET_HEIGHT[key] ?? TARGET_HEIGHT[inheritKind(key)];
  if (!target) return object;
  const h = meshHeight(object);
  if (h < 0.01 || Math.abs(h - target) / target < 0.08) return object;
  const scale = target / h;
  object.scale.multiplyScalar(scale);
  object.updateMatrixWorld(true);
  return object;
}

export function setKillMeshVisible(root, show, goreOn) {
  if (!root?.userData) return;
  const lids = root.userData._eyelids;
  const gore = root.userData._gore;
  if (lids) lids.visible = !!show;
  if (gore) gore.visible = !!show && !!goreOn;
}

function bindKillMeshRefs(root) {
  root.traverse((node) => {
    if (node.name === 'Eyelids') root.userData._eyelids = node;
    if (node.name === 'Gore') root.userData._gore = node;
    if (node.name === 'PlayerCamera') root.userData._playerCamera = node;
  });
  setKillMeshVisible(root, false, false);
}

function registerTemplate(key, gltf, rigged, { animated = false } = {}) {
  // Plain clone leaves SkinnedMesh skeletons pointing at the original bones.
  const scene = prepareObject3D(rigged ? skeletonClone(gltf.scene) : gltf.scene.clone(true), {
    keepMaterials: KEEPS_MATERIALS.has(key), tint: STAND_IN_TINT[key] ?? null,
  });
  if (rigged) {
    stabilizeSkinnedMeshes(scene);
    bindKillMeshRefs(scene);
  }
  normalizeRoot(scene, key);
  templates.set(key, {
    scene,
    animations: gltf.animations ?? [],
    rigged: rigged && (gltf.animations?.length > 0),
    animated: Boolean(animated),
  });
  registerClipDurations(gltf.animations);
  logModelResolution(key);
}

const SURVIVOR_BODY_JOB = 'survivor-body';

async function loadSharedSurvivorBody() {
  if (templates.has('survivor')) {
    const tpl = templates.get('survivor');
    for (const k of SURVIVOR_VARIANTS) {
      if (!templates.has(k)) templates.set(k, tpl);
    }
    return;
  }
  if (loadingKeys.has(SURVIVOR_BODY_JOB)) {
    await loadingKeys.get(SURVIVOR_BODY_JOB);
    return;
  }
  const job = (async () => {
    const gltf = await loadFile(animatedPathForKey('survivor'));
    registerTemplate('survivor', gltf, true, { animated: true });
    registerSurvivorClipNames(['Revive Tend', 'Revive Get Up', 'Revive Helped Up']);
    const tpl = templates.get('survivor');
    for (const k of SURVIVOR_VARIANTS) {
      if (k !== 'survivor') templates.set(k, tpl);
    }
  })();
  loadingKeys.set(SURVIVOR_BODY_JOB, job);
  try {
    await job;
  } finally {
    loadingKeys.delete(SURVIVOR_BODY_JOB);
  }
}

async function loadGlbForKey(key) {
  if (templates.has(key)) return;
  if (SURVIVOR_VARIANTS.includes(key)) {
    await loadSharedSurvivorBody();
    return;
  }
  if (loadingKeys.has(key)) {
    await loadingKeys.get(key);
    return;
  }

  const job = (async () => {
    const animatedFile = animatedPathForKey(key);
    if (animatedFile) {
      try {
        const gltf = await loadFile(animatedFile);
        registerTemplate(key, gltf, true, { animated: true });
        return;
      } catch { /* rigged / static fallback */ }
    }
    if (!STATIC_ONLY.has(key)) {
      try {
        const gltf = await loadFile(`rigged/${key}.glb`);
        registerTemplate(key, gltf, true);
        return;
      } catch { /* static fallback */ }
    }
    const staticFile = key === 'taxidermist-poses'
      ? 'taxidermist-poses.glb'
      : `${key}.glb`;
    const gltf = await loadFile(staticFile);
    registerTemplate(key, gltf, false);
  })();
  loadingKeys.set(key, job);
  try {
    await job;
  } finally {
    loadingKeys.delete(key);
  }
}

async function loadPoseGlb() {
  if (poseLibraries.has('taxidermist-poses')) return;
  const gltf = await loadFile('taxidermist-poses.glb');
  const poses = {};
  const visit = (node) => {
    if (node.isMesh || node.children.some((c) => c.isMesh)) {
      const name = node.name || `pose_${Object.keys(poses).length}`;
      const branch = prepareObject3D(node.clone(true));
      normalizeRoot(branch, 'taxidermist');
      poses[name] = branch;
    }
    node.children.forEach(visit);
  };
  visit(gltf.scene);
  poseLibraries.set('taxidermist-poses', poses);
}

export function hasTemplate(key) {
  return templates.has(key);
}

export function isRiggedTemplate(key) {
  return templates.get(key)?.rigged === true;
}

export function isAnimatedTemplate(key) {
  return templates.get(key)?.animated === true;
}

export function cloneTemplate(key) {
  const inst = cloneInstance(key);
  return inst?.root ?? null;
}

/** Per-instance skinned clone + mixer (or static clone). */
export function cloneInstance(key) {
  const tpl = templates.get(key);
  if (!tpl) return null;
  const root = tpl.rigged ? skeletonClone(tpl.scene) : tpl.scene.clone(true);
  let mixer = null;
  const actions = {};
  if (tpl.rigged && tpl.animations.length) {
    mixer = new THREE.AnimationMixer(root);
    for (const clip of tpl.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    stabilizeSkinnedMeshes(root);
    if (tpl.animated) bindKillMeshRefs(root);
    setKillMeshVisible(root, false, false);
    mixer.update(0);
    if (!SURVIVOR_VARIANTS.includes(key)) attachReactionClips(root, mixer, actions, key);
  }
  return { root, mixer, actions, rigged: tpl.rigged, animated: tpl.animated };
}

export function templateAnimations(key) {
  return templates.get(key)?.animations ?? [];
}

export function cloneTaxidermyPose(poseIndex = 0) {
  const lib = poseLibraries.get('taxidermist-poses');
  if (!lib) return null;
  const name = TAXIDERMY_POSE_NAMES[poseIndex % TAXIDERMY_POSE_NAMES.length];
  const tpl = lib[name] ?? Object.values(lib)[poseIndex % Object.values(lib).length];
  return tpl ? tpl.clone(true) : null;
}

export function templateFaceY(key) {
  const tpl = templates.get(key);
  const scene = tpl?.scene;
  if (!scene) {
    const height = TARGET_HEIGHT[key] ?? TARGET_HEIGHT[inheritKind(key)];
    return height ? height * 0.88 : 1.5;
  }
  const box = new THREE.Box3().setFromObject(scene);
  return box.max.y - box.min.y * 0.08;
}

/** GLB keys for a main-roster monster, including multi-file bodies (Lantern, Twins, Wendigo, …). */
export function addMonsterKeys(keys, monsterId) {
  if (!monsterId) return keys;
  const look = inheritKind(monsterId);
  if (look !== monsterId) return addMonsterKeys(keys, look);
  if (monsterId !== 'wendigo') keys.add(monsterId);
  if (monsterId === 'lantern') {
    keys.delete('lantern');
    keys.add('lantern-man');
  }
  if (monsterId === 'twins') {
    keys.delete('twins');
    keys.add('twins-hunter');
    keys.add('twins-watcher');
    keys.add('twins-cord');
  }
  if (monsterId === 'rot') {
    keys.add('rot');
    for (const k of ROT_KEYS) keys.add(k);
  }
  if (monsterId === 'illusioner') keys.add('illusioner-exposed');
  if (monsterId === 'patientzero') {
    for (const k of SURVIVOR_VARIANTS) keys.add(k);
  }
  if (monsterId === 'mimic') {
    for (const k of MIMIC_VARIANTS) keys.add(k);
    for (const k of SURVIVOR_VARIANTS) keys.add(k);
  }
  if (monsterId === 'taxidermist') keys.add('taxidermist-poses');
  if (monsterId === 'echo') keys.add('echo-trail');
  if (monsterId === 'wendigo') {
    keys.add('wendigo-stage-1');
    keys.add('wendigo-stage-2');
    keys.add('wendigo-stage-3');
  }
  if (monsterId === 'shuck') {
    keys.add('shuck');
    keys.add('shuck-half');
  }
  return keys;
}

export function keysForRun({ monsterId, wildcardIds = [], extraMainIds = [], coop = false, missionId = null }) {
  const keys = new Set();
  addMonsterKeys(keys, monsterId);
  for (const id of extraMainIds) addMonsterKeys(keys, id);
  for (const id of wildcardIds) {
    if (id === 'collector') {
      keys.add('collector');
      keys.add('collector-nest');
    }
    if (id === 'puppeteer') {
      keys.add('puppeteer');
      keys.add('puppeteer-perch');
    }
    if (id === 'hunger') {
      keys.add('hunger');
      keys.add('hunger-fed');
      keys.add('hunger-patch-mouths');
      keys.add('hunger-patch-tongues');
      keys.add('hunger-patch-swallowed');
    }
    if (id === 'faceless') for (const k of FACELESS_VARIANTS) keys.add(k);
    if (id === 'tenant') keys.add('tenant');
    if (id === 'warden') keys.add('warden');
    if (id === 'hostess') keys.add('hostess');
    if (id === 'echo') {
      keys.add('echo');
      keys.add('echo-trail');
    }
    if (id === 'hush') keys.add('hush');
    if (id === 'shadow') keys.add('shadow');
    if (id === 'swarm') {
      keys.add('swarm');
      keys.add('swarm-bug');
    }
    if (id === 'tenant') keys.add('tenant-keys');
    if (id === 'warden') keys.add('warden-keyring');
    if (id === 'caller') keys.add(id);
    if (id === 'illusioner') {
      keys.add('illusioner');
      keys.add('illusioner-exposed');
    }
    if (id === 'reflection') for (const k of REFLECTION_VARIANTS) keys.add(k);
    if (id === 'llorona') {
      keys.add('llorona');
      keys.add('llorona-angry');
    }
    if (id === 'krasue') {
      keys.add('krasue');
      keys.add('krasue-body');
    }
    if (id === 'jorogumo') {
      keys.add('jorogumo');
      for (const k of JOROGUMO_PROP_KEYS) keys.add(k);
    }
    if (['kuchisake', 'domovoi', 'hungryghost', 'banshee', 'kappa'].includes(id)) keys.add(id);
  }
  if (coop || missionId === 'rescue') {
    for (const k of SURVIVOR_VARIANTS) keys.add(k);
    keys.add(COOP_PAIRED_KEY);
    keys.add(COOP_POSSESSED_KEY);
  }
  return [...keys];
}

export async function loadKeys(keys, onProgress) {
  await loadReactionClips();
  const list = [...new Set(keys)];
  if (!list.length) {
    onProgress?.(1);
    return;
  }
  let done = 0;
  const bump = () => {
    done += 1;
    onProgress?.(done / list.length);
  };
  const failed = [];
  const causes = {};
  await Promise.all(list.map(async (key) => {
    try {
      if (key === COOP_PAIRED_KEY) await loadCoopPairedKills();
      else if (key === COOP_POSSESSED_KEY) await loadCoopPossessed();
      else if (key === 'taxidermist-poses') await loadPoseGlb();
      else await loadGlbForKey(key);
      if (!isKeyLoaded(key)) failed.push(key);
      else logModelResolution(key);
    } catch (error) {
      failed.push(key);
      causes[key] = error;
    } finally {
      bump();
    }
  }));
  if (failed.length) throw new ModelLoadError(failed, causes);
}

const resolutionLogged = new Set();

/** Log once per key which asset source won (rigged GLB or static GLB). */
export function logModelResolution(key) {
  if (resolutionLogged.has(key)) return;
  resolutionLogged.add(key);
  const tpl = templates.get(key);
  const source = tpl?.animated ? 'animated-glb' : tpl?.rigged ? 'rigged-glb' : 'static-glb';
  console.info(`[models] ${key}: ${source}`);
}

/** Read-only snapshot for debug (?debug) and tests. */
export function getModelDebugSnapshot() {
  const keys = [...new Set([...templates.keys(), ...poseLibraries.keys()])];
  const entries = {};
  for (const key of keys.sort()) {
    const tpl = templates.get(key);
    if (key === COOP_PAIRED_KEY) {
      if (isCoopPairedKillsLoaded()) entries[key] = 'coop-paired-glb';
    } else if (key === COOP_POSSESSED_KEY) {
      if (isCoopPossessedLoaded()) entries[key] = 'coop-possessed-glb';
    } else if (tpl) {
      entries[key] = tpl.animated ? 'animated-glb' : tpl.rigged ? 'rigged-glb' : 'static-glb';
    } else if (poseLibraries.has(key)) entries[key] = 'static-glb';
  }
  return { entries };
}

/** IDs this run must have GLBs for, including extra mains and co-op guest preloads. */
export function runModelRequest(game) {
  let wildcardIds = [...(game.wildcardIds ?? [])];
  let extraMainIds = [...(game.extraMainIds ?? [])];
  // Co-op guests do not roll threats locally; preload the stray pool so host snapshots can spawn any stray.
  // Extra mains are main-roster monsters: load the ones this night named, or every candidate if the night is not bound yet.
  if (game.coop?.active && !game.coop.isHost) {
    wildcardIds = [...new Set([...wildcardIds, ...WILDCARD_POOL])];
    if ((game.gauntletRun || game.gauntletLevel) && extraMainIds.length === 0 && !game.gauntletLevel) {
      extraMainIds = [...MAIN_IDS];
    }
  }
  return {
    monsterId: game.monster?.kind ?? 'watcher',
    wildcardIds,
    extraMainIds,
    coop: Boolean(game.coop?.active),
    missionId: game.objectives?.mission ?? null,
  };
}

/** Load every GLB this run needs (parallel). Rejects if any asset is still missing after retries. */
export async function ensureRunModels(game, onProgress) {
  const keys = keysForRun(runModelRequest(game));
  await loadKeys(keys, onProgress);
}

/** @deprecated Boot no longer preloads everything; use ensureRunModels per match. */
export async function preloadCharacterModels(onProgress) {
  const keys = [
    'watcher', 'still', 'hollow', 'crawler', 'tally', 'moth', 'lullaby', 'taxidermist', 'grinner',
    ...SURVIVOR_VARIANTS, ...MIMIC_VARIANTS,
  ];
  await loadKeys(keys, onProgress);
  await loadPoseGlb();
}

export function survivorVariantIndex(roster, playerId) {
  if (playerId == null) return 0;
  const sorted = [...(roster ?? [])].sort((a, b) => a.id - b.id);
  const idx = sorted.findIndex((p) => p.id === playerId);
  return idx >= 0 ? idx % SURVIVOR_VARIANTS.length : 0;
}

export function attachProp(scene, key, { x, z, y = 0, rotY = 0 } = {}) {
  const mesh = cloneTemplate(key);
  if (!mesh || !scene) return null;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(mesh);
  scene.add(g);
  return g;
}