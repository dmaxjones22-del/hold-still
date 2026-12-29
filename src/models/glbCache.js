// Preloads handcrafted GLBs, prepares materials, and clones instances for the game.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { skinTexture } from '../textures.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');

const loader = new GLTFLoader();
const templates = new Map();
const poseLibraries = new Map();
let preloadPromise = null;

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
  taxidermist: 2.05,
  grinner: 2.43,
  survivor: 1.77,
  'survivor-grey': 1.77,
  'survivor-olive': 1.77,
  'survivor-rust': 1.77,
};

export const SURVIVOR_VARIANTS = ['survivor', 'survivor-grey', 'survivor-olive', 'survivor-rust'];
export const MIMIC_VARIANTS = ['mimic', 'mimic-grey', 'mimic-olive', 'mimic-rust'];

const TAXIDERMY_POSE_NAMES = [
  'Figure 2 - Presenting',
  'Figure 3 - Reaching',
  'Figure 4 - Hiding its face',
];

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

async function loadFile(file) {
  if (isBrowser) return loader.loadAsync(assetUrl(file));
  const { readFile } = await import('node:fs/promises');
  const data = await readFile(assetUrl(file));
  return loader.parseAsync(data.buffer, assetUrl(file).pathname);
}

function meshHeight(object) {
  const box = new THREE.Box3().setFromObject(object);
  return Math.max(0.01, box.max.y - box.min.y);
}

function prepareObject3D(object, { skinMap = isBrowser } = {}) {
  const map = skinMap ? skinTexture() : null;
  object.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const src = node.material;
    const mats = Array.isArray(src) ? src : [src];
    node.material = mats.map((m) => {
      const colour = m.color?.clone?.() ?? new THREE.Color(0x888888);
      return new THREE.MeshStandardMaterial({
        color: colour,
        map: m.map ?? map,
        roughness: 0.82,
        metalness: m.metalness ?? 0.08,
        flatShading: true,
      });
    });
    if (!Array.isArray(src)) node.material = node.material[0];
  });
  return object;
}

function normalizeRoot(object, key) {
  const target = TARGET_HEIGHT[key];
  if (!target) return object;
  const h = meshHeight(object);
  if (h < 0.01 || Math.abs(h - target) / target < 0.08) return object;
  const scale = target / h;
  object.scale.multiplyScalar(scale);
  object.updateMatrixWorld(true);
  return object;
}

async function loadGlb(key, file) {
  const gltf = await loadFile(file);
  const root = prepareObject3D(gltf.scene.clone(true));
  normalizeRoot(root, key);
  templates.set(key, root);
}

async function loadPoseGlb(key, file) {
  const gltf = await loadFile(file);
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
  poseLibraries.set(key, poses);
}

export function cloneTemplate(key) {
  const tpl = templates.get(key);
  if (!tpl) return null;
  return tpl.clone(true);
}

export function cloneTaxidermyPose(poseIndex = 0) {
  const lib = poseLibraries.get('taxidermist-poses');
  if (!lib) return null;
  const name = TAXIDERMY_POSE_NAMES[poseIndex % TAXIDERMY_POSE_NAMES.length];
  const tpl = lib[name] ?? Object.values(lib)[poseIndex % Object.values(lib).length];
  return tpl ? tpl.clone(true) : null;
}

export function hasTemplate(key) {
  return templates.has(key);
}

export function templateFaceY(key) {
  const tpl = templates.get(key);
  if (!tpl) return TARGET_HEIGHT[key] ? TARGET_HEIGHT[key] * 0.88 : 1.5;
  const box = new THREE.Box3().setFromObject(tpl);
  return box.max.y - box.min.y * 0.08;
}

/** Loads every shipped GLB. Safe to call more than once. */
export function preloadCharacterModels(onProgress) {
  if (preloadPromise) return preloadPromise;
  const files = [
    ['watcher', 'watcher.glb'],
    ['still', 'still.glb'],
    ['hollow', 'hollow.glb'],
    ['crawler', 'crawler.glb'],
    ['tally', 'tally.glb'],
    ['moth', 'moth.glb'],
    ['lullaby', 'lullaby.glb'],
    ['taxidermist', 'taxidermist.glb'],
    ['grinner', 'grinner.glb'],
    ...SURVIVOR_VARIANTS.map((k) => [k, `${k}.glb`]),
    ...MIMIC_VARIANTS.map((k) => [k, `${k}.glb`]),
  ];
  let done = 0;
  const step = () => {
    done += 1;
    onProgress?.(done / (files.length + 1));
  };
  preloadPromise = (async () => {
    for (const [key, file] of files) {
      try {
        await loadGlb(key, file);
      } catch (error) {
        console.warn(`[models] failed to load ${file}`, error);
      }
      step();
    }
    try {
      await loadPoseGlb('taxidermist-poses', 'taxidermist-poses.glb');
    } catch (error) {
      console.warn('[models] failed to load taxidermist-poses.glb', error);
    }
    step();
  })();
  return preloadPromise;
}

export function survivorVariantIndex(roster, playerId) {
  if (playerId == null) return 0;
  const sorted = [...(roster ?? [])].sort((a, b) => a.id - b.id);
  const idx = sorted.findIndex((p) => p.id === playerId);
  return idx >= 0 ? idx % SURVIVOR_VARIANTS.length : 0;
}