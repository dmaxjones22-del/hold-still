// Max's floor-gate mini-game models (assets/models/objectives). Loaded once, like the furniture pack, then cloned.
// Standing rule: these never fall back to procedural shapes. A model that fails to load is logged and recorded in
// objectiveModelFailures, which the tests check; the prop is simply left empty and the gate logic still runs.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();
const templates = new Map();
const failures = [];
let catalog = null;
let loading = null;
let digits = null;

export const OBJECTIVE_MODEL_IDS = [
  'crank_lift', 'lift_platform', 'shutter_crank', 'keypad_wall', 'bell_chime', 'brazier',
  'torch_carried', 'lantern_carried', 'plank_barricade_a', 'plank_barricade_b', 'plank_barricade_c',
  'vent_gas', 'plate_pressure', 'crate_push',
];

export const objectiveModelFailures = failures;

function fail(what, error) {
  const message = `[objectives] ${what} failed to load: ${error?.message ?? error}`;
  if (!failures.includes(message)) failures.push(message);
  console.error(message);
}

function assetUrl(file) {
  return isBrowser ? `/${file}` : new URL(`../../${file}`, import.meta.url);
}

async function readJson(file) {
  if (isBrowser) {
    const response = await fetch(assetUrl(file));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  const { readFile } = await import('node:fs/promises');
  return JSON.parse(await readFile(assetUrl(file), 'utf8'));
}

async function readModel(file) {
  if (isBrowser) return loader.loadAsync(assetUrl(file));
  if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
  const { readFile } = await import('node:fs/promises');
  const data = await readFile(assetUrl(file));
  return loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
}

async function readTexture(file) {
  if (isBrowser) return new THREE.TextureLoader().loadAsync(assetUrl(file));
  // Node has no image decoding; the sheet is only needed for its size there.
  const texture = new THREE.Texture();
  texture.image = { width: 192, height: 192 };
  return texture;
}

function prepare(root, spec) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of mats) {
      if (material.map) {
        material.map.magFilter = THREE.NearestFilter;
        material.map.minFilter = THREE.NearestFilter;
        material.map.generateMipmaps = false;
      }
      if (material.emissiveMap) {
        material.emissiveMap.magFilter = THREE.NearestFilter;
        material.emissiveMap.minFilter = THREE.NearestFilter;
        material.emissiveMap.generateMipmaps = false;
      }
      if (material.name === 'dye' && spec.dyeDefault) material.color.set(spec.dyeDefault);
    }
  });
  for (const toggle of spec.toggleNodes ?? []) {
    const node = root.getObjectByName(toggle.node);
    if (node && toggle.visibleByDefault === false) node.visible = false;
  }
}

export function objectiveModelsReady() {
  return templates.size > 0;
}

export function objectiveSpec(id) {
  return catalog?.models.find((model) => model.id === id) ?? null;
}

export function objectiveCatalog() {
  return catalog;
}

export function wallDigitTextures() {
  return digits;
}

export async function loadObjectiveModels(onProgress) {
  if (templates.size && digits) return catalog;
  if (loading) return loading;
  loading = (async () => {
    try {
      catalog = await readJson('assets/models/objectives/objectives.json');
    } catch (error) {
      fail('objectives.json', error);
      catalog = { models: [] };
    }
    const specs = catalog.models ?? [];
    let done = 0;
    await Promise.all(specs.map(async (spec) => {
      try {
        const gltf = await readModel(spec.file);
        prepare(gltf.scene, spec);
        templates.set(spec.id, gltf.scene);
      } catch (error) {
        fail(spec.file, error);
      }
      done += 1;
      onProgress?.(done / Math.max(1, specs.length));
    }));
    for (const id of OBJECTIVE_MODEL_IDS) {
      if (!templates.has(id) && !failures.some((f) => f.includes(id))) fail(`assets/models/objectives/${id}.glb`, 'missing from objectives.json');
    }
    const files = catalog.wallDigits?.files ?? ['assets/models/objectives/wall_digits.png', 'assets/models/objectives/wall_digits_mask.png'];
    try {
      const [paint, mask] = await Promise.all(files.map(readTexture));
      for (const texture of [paint, mask]) {
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
      }
      digits = { paint, mask };
    } catch (error) {
      fail('wall digits textures', error);
    }
    if (typeof window !== 'undefined') window.__objectiveModels = { failures, loaded: [...templates.keys()], digits: !!digits };
    return catalog;
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

/** Clone a loaded objective model. Returns null (never a stand-in shape) when it is not loaded. */
export function cloneObjective(id) {
  const template = templates.get(id);
  if (!template) {
    const message = `[objectives] ${id} is not loaded; leaving the prop empty (no procedural stand-in)`;
    if (!failures.includes(message)) failures.push(message);
    console.error(message);
    if (typeof window !== 'undefined') window.__objectiveModels = { failures, loaded: [...templates.keys()], digits: !!digits };
    return null;
  }
  const spec = objectiveSpec(id) ?? {};
  const root = template.clone(true);
  const nodes = {};
  root.traverse((node) => { if (node.name) nodes[node.name] = node; });
  root.userData.objectiveId = id;
  return { group: root, spec, nodes };
}

/** Every material under root, cloned so one instance can be tinted or faded alone. */
export function ownMaterials(root) {
  const out = [];
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map((m) => m.clone()) : node.material.clone();
    out.push(...(Array.isArray(node.material) ? node.material : [node.material]));
  });
  return out;
}
