import * as THREE from 'three';
import { attachDuskCloak } from './charmWorld.js';
import { COSMETICS, DEFAULT_COSMETICS, cleanEquippedCosmetics, cleanAppearanceColors } from './cosmetics.js';

const LAYER = 'cosmeticLayer';
const CHARM_LAYER = 'charmWearLayer';

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08, ...extra });
}

function meshBuilders() {
  return {
    hair_short(color) {
      const g = new THREE.Group();
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(color));
      cap.scale.set(1.05, 0.7, 1.1);
      cap.position.y = 1.66;
      g.add(cap);
      return g;
    },
    hair_bun(color) {
      const g = new THREE.Group();
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(color));
      bun.position.set(0, 1.72, -0.1);
      g.add(bun);
      return g;
    },
    hair_tail(color) {
      const g = new THREE.Group();
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.28, 6), mat(color));
      tail.position.set(0, 1.52, -0.14);
      tail.rotation.x = 0.45;
      g.add(tail);
      return g;
    },
    hat_cap(color) {
      const g = new THREE.Group();
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.1, 10), mat(color));
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), mat(color));
      crown.position.y = 1.74;
      brim.position.set(0, 1.69, 0.12);
      g.add(crown, brim);
      return g;
    },
    hat_beanie(color) {
      const g = new THREE.Group();
      const hat = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), mat(color));
      hat.position.y = 1.7;
      g.add(hat);
      return g;
    },
    glasses_round() {
      const g = new THREE.Group();
      const m = mat(0x1a1a1c, { metalness: 0.4, roughness: 0.3 });
      const ring = () => new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 10), m);
      const l = ring();
      const r = ring();
      l.position.set(-0.06, 1.58, 0.16);
      r.position.set(0.06, 1.58, 0.16);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.01), m);
      bridge.position.set(0, 1.58, 0.16);
      g.add(l, r, bridge);
      return g;
    },
    pack_small(color) {
      const g = new THREE.Group();
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), mat(color));
      pack.position.set(0, 1.15, -0.22);
      g.add(pack);
      return g;
    },
    pack_duffel(color) {
      const g = new THREE.Group();
      const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 8), mat(color));
      pack.rotation.z = Math.PI / 2;
      pack.position.set(0, 1.05, -0.24);
      g.add(pack);
      return g;
    },
  };
}

const BUILDERS = meshBuilders();

function clearLayer(root, key) {
  const old = root.userData[key];
  if (!old) return;
  old.removeFromParent?.();
  old.traverse?.((n) => {
    n.geometry?.dispose?.();
    n.material?.dispose?.();
  });
  root.userData[key] = null;
}

function tintByHeight(root, { yMin, yMax, color }) {
  if (!color) return;
  const c = new THREE.Color(color);
  root.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    const box = new THREE.Box3().setFromObject(n);
    const mid = (box.min.y + box.max.y) / 2;
    if (mid < yMin || mid > yMax) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (m.color) m.color.lerp(c, 0.55);
    }
  });
}

function tintHead(root, color) {
  if (!color) return;
  const c = new THREE.Color(color);
  root.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    const box = new THREE.Box3().setFromObject(n);
    if (box.min.y < 1.35) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (m.color) m.color.lerp(c, 0.4);
    }
  });
}

function addMesh(root, spec, colorOverride) {
  if (!spec?.mesh || spec.mesh === 'none') return;
  const build = BUILDERS[spec.mesh];
  if (!build) return;
  const node = build(colorOverride ?? spec.color ?? 0x333333);
  node.userData.placeholder = spec.mesh;
  if (spec.part) node.userData.glbPart = spec.part;
  root.userData[LAYER].add(node);
}

export function applyAccessories(root, equipped, colors) {
  if (!root) return;
  clearLayer(root, LAYER);
  const layer = new THREE.Group();
  layer.name = 'cosmetics';
  root.add(layer);
  root.userData[LAYER] = layer;
  const look = cleanEquippedCosmetics(equipped);
  const dye = cleanAppearanceColors(colors, look);
  for (const slot of ['hair', 'hat', 'glasses', 'backpack']) {
    addMesh(root, COSMETICS[look[slot]], dye[slot]);
  }
}

export function applyBodyTints(root, equipped, colors) {
  if (!root) return;
  const look = cleanEquippedCosmetics(equipped);
  const dye = cleanAppearanceColors(colors, look);
  tintHead(root, dye.head ?? COSMETICS[look.head]?.tint);
  tintByHeight(root, { yMin: 0.95, yMax: 1.45, color: dye.jacket });
  tintByHeight(root, { yMin: 0.35, yMax: 0.95, color: dye.pants ?? COSMETICS[look.pants]?.tint });
  tintByHeight(root, { yMin: -0.05, yMax: 0.28, color: dye.shoes ?? COSMETICS[look.shoes]?.tint });
}

function charmToken(id, i) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.045, 0),
    mat(id === 'duskCloak' ? 0x1a1520 : 0xc9b48a, { metalness: 0.4, emissive: 0x3a2a10, emissiveIntensity: 0.2 }),
  );
  g.add(body);
  const belt = i % 2 === 0;
  g.position.set(belt ? -0.12 + i * 0.08 : 0.02, belt ? 0.92 : 1.28, belt ? 0.12 : 0.14);
  g.userData.charmId = id;
  return g;
}

export function applyWornCharms(root, charmIds) {
  if (!root) return;
  clearLayer(root, CHARM_LAYER);
  if (root.userData.duskCloak) {
    root.userData.duskCloak.removeFromParent?.();
    root.userData.duskCloak = null;
  }
  const layer = new THREE.Group();
  layer.name = 'wornCharms';
  root.add(layer);
  root.userData[CHARM_LAYER] = layer;
  const ids = [...new Set(charmIds ?? [])];
  if (ids.includes('duskCloak')) attachDuskCloak(root);
  let n = 0;
  for (const id of ids) {
    if (id === 'duskCloak') continue;
    layer.add(charmToken(id, n));
    n += 1;
  }
}

export function applySurvivorLook(root, { cosmetics, charmIds, colors } = {}) {
  const look = cleanEquippedCosmetics(cosmetics ?? DEFAULT_COSMETICS);
  const dye = cleanAppearanceColors(colors, look);
  applyBodyTints(root, look, dye);
  applyAccessories(root, look, dye);
  applyWornCharms(root, charmIds);
  return look;
}
