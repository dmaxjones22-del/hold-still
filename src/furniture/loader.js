// Loads the furniture GLBs once, then clones them. Geometry and materials stay shared.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();
const templates = new Map();
let catalog = null;
let loading = null;

function assetUrl(file) {
  return isBrowser ? `/${file}` : new URL(`../../${file}`, import.meta.url);
}

async function readJson(file) {
  if (isBrowser) return (await fetch(assetUrl(file))).json();
  const { readFile } = await import('node:fs/promises');
  return JSON.parse(await readFile(assetUrl(file), 'utf8'));
}

async function readModel(file) {
  if (isBrowser) return loader.loadAsync(assetUrl(file));
  const { readFile } = await import('node:fs/promises');
  const data = await readFile(assetUrl(file));
  return loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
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
      if (material.name === 'dye' && spec.dyeDefault) material.color.set(spec.dyeDefault);
    }
  });
  for (const toggle of spec.toggleNodes ?? []) {
    const node = root.getObjectByName(toggle.node);
    if (node && toggle.visibleByDefault === false) node.visible = false;
  }
  for (const move of spec.movingNodes ?? []) {
    const node = root.getObjectByName(move.node);
    if (!node) continue;
    node.userData.furnitureMove = move;
    const axis = move.axis;
    if (move.type === 'slide') node.position[axis] += (move.exportedAt ?? 0) - (move.closed ?? 0);
    else node.rotation[axis] = move.exportedAt ?? move.closed ?? 0;
  }
}

export function furnitureReady() {
  return templates.size > 0;
}

export function furnitureSpec(id) {
  return catalog?.models.find((model) => model.id === id) ?? null;
}

export function furnitureCatalog() {
  return catalog;
}

export async function loadFurniture(onProgress) {
  if (templates.size) return catalog;
  if (loading) return loading;
  loading = (async () => {
    catalog = await readJson('assets/models/furniture/furniture.json');
    const models = catalog.models;
    let done = 0;
    // The menu waits on this. Loading one model at a time makes a slow network hold the title screen for minutes.
    await Promise.all(models.map(async (spec) => {
      const gltf = await readModel(spec.file);
      prepare(gltf.scene, spec);
      templates.set(spec.id, gltf.scene);
      done += 1;
      onProgress?.(done / models.length);
    }));
    return catalog;
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

/** Clone a loaded model. Returns null when the pack has not been loaded, so callers can keep the old prop. */
export function cloneFurniture(id) {
  const template = templates.get(id);
  const spec = furnitureSpec(id);
  if (!template || !spec) return null;
  const root = template.clone(true);
  const moves = [];
  root.traverse((node) => {
    const move = node.userData.furnitureMove;
    if (move) moves.push({ node, move });
  });
  const anchors = {};
  for (const [name, anchor] of Object.entries(spec.anchors ?? {})) {
    const point = new THREE.Object3D();
    point.name = name;
    point.position.fromArray(anchor.position);
    root.add(point);
    anchors[name] = point;
  }
  root.userData.furnitureId = id;
  root.userData.moves = moves;
  root.userData.anchors = anchors;
  return { group: root, spec, moves, anchors };
}

/** Ease every moving node toward open or closed. */
export function poseFurniture(moves, open, dt) {
  const blend = 1 - Math.exp(-10 * dt);
  for (const { node, move } of moves ?? []) {
    const target = open ? move.open : move.closed;
    if (move.type === 'slide') node.position[move.axis] += (target - node.position[move.axis]) * blend;
    else node.rotation[move.axis] += (target - node.rotation[move.axis]) * blend;
  }
}

export const LOOT_MODEL = {
  drawer: 'loot_drawer',
  locker: 'loot_locker',
  cabinet: 'loot_cabinet',
  medicineCabinet: 'loot_medicine_cabinet',
  firstAid: 'loot_first_aid',
  toolbox: 'loot_toolbox',
  crate: 'loot_crate',
  fridge: 'loot_fridge',
  pantry: 'loot_pantry',
  linenCloset: 'loot_linen_closet',
  shrine: 'loot_shrine',
  chapel: 'loot_shrine',
  kitchen: 'loot_cabinet',
  garage: 'loot_toolbox',
  workshop: 'loot_toolbox',
  bedroom: 'loot_bedroom',
};
