import * as THREE from 'three';
import { attachDuskCloak } from './charmWorld.js';
import { COSMETICS, DEFAULT_COSMETICS, cleanEquippedCosmetics, cleanAppearanceColors, defaultColorForSlot } from './cosmetics.js';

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

/**
 * The survivor is one skinned mesh, so clothing regions cannot be tinted mesh by
 * mesh. Regions come from the dominant skin bone of each vertex (bind-pose height
 * when the mesh has no skin). Each region gets its own vertex colour.
 */
const REGION_BONES = [
  [/^(Head|Neck)/i, 'head'],
  [/^(Foot|Toes)/i, 'shoes'],
  [/^(Thigh|Shin|Hips)/i, 'pants'],
  [/^(Hand|Fing)/i, 'hands'],
  [/^(Chest|Arm|Fore|Shoulder|Spine)/i, 'jacket'],
];

function regionForBone(name) {
  for (const [re, region] of REGION_BONES) if (re.test(name ?? '')) return region;
  return null;
}

function regionForHeight(y) {
  if (y >= 1.47) return 'head';
  if (y >= 0.95) return 'jacket';
  if (y >= 0.3) return 'pants';
  return 'shoes';
}

function bodyMeshes(root) {
  const out = [];
  root.traverse((n) => {
    if (!n.isMesh || !n.material || !n.geometry?.attributes?.position) return;
    // Cosmetic accessories, charm tokens and the cloak carry their own colours.
    for (let p = n; p && p !== root.parent; p = p.parent) {
      if (p.name === 'cosmetics' || p.name === 'wornCharms' || p === root.userData.duskCloak) return;
    }
    out.push(n);
  });
  return out;
}

function prepareRegionColors(mesh) {
  if (mesh.geometry.userData.cosmeticRegions && mesh.geometry.attributes.color) return;
  mesh.geometry = mesh.geometry.clone();
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const joints = geo.attributes.skinIndex;
  const weights = geo.attributes.skinWeight;
  const bones = mesh.isSkinnedMesh ? mesh.skeleton?.bones : null;
  const regions = new Array(pos.count);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let region = null;
    if (bones && joints && weights) {
      let best = 0;
      for (let c = 1; c < 4; c++) if (weights.getComponent(i, c) > weights.getComponent(i, best)) best = c;
      region = regionForBone(bones[joints.getComponent(i, best)]?.name);
    }
    if (!region) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform?.(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      region = regionForHeight(v.y);
    }
    regions[i] = region;
  }
  geo.userData.cosmeticRegions = regions;
  const colors = new Float32Array(pos.count * 3).fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function ownMaterials(mesh) {
  if (mesh.userData.cosmeticMaterialsOwned) return;
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
  mesh.userData.cosmeticMaterialsOwned = true;
  for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.vertexColors = true;
}

/** dye: region -> colour, or null/undefined to leave the authored colour. */
function paintRegions(root, dye) {
  root.updateMatrixWorld(true);
  for (const mesh of bodyMeshes(root)) {
    prepareRegionColors(mesh);
    ownMaterials(mesh);
    const regions = mesh.geometry.userData.cosmeticRegions;
    const attr = mesh.geometry.attributes.color;
    const cache = {};
    for (let i = 0; i < regions.length; i++) {
      const region = regions[i];
      const color = dye[region];
      if (color == null) {
        attr.setXYZ(i, 1, 1, 1);
        continue;
      }
      const c = cache[region] ?? (cache[region] = new THREE.Color(color));
      attr.setXYZ(i, c.r, c.g, c.b);
    }
    attr.needsUpdate = true;
  }
}

/** A picked colour only repaints when it differs from the slot's natural colour. */
function pickedColor(dye, look, slot) {
  const picked = dye?.[slot];
  if (picked == null) return null;
  return picked === defaultColorForSlot(look, slot) ? null : picked;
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
  const head = pickedColor(dye, look, 'head');
  paintRegions(root, {
    head,
    hands: head,
    jacket: pickedColor(dye, look, 'jacket'),
    pants: pickedColor(dye, look, 'pants'),
    shoes: pickedColor(dye, look, 'shoes'),
  });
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
