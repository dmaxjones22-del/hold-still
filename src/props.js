// Builds each object in the building. Models face +Z, stand on y = 0 and are centred on x = 0 unless noted.
import * as THREE from 'three';
import { bake } from './bake.js';
import { WALL_HEIGHT } from './level.js';
import { clothTexture, metalTexture, signTexture, wallTexture, woodTexture } from './textures.js';

const rand = (min, max) => min + Math.random() * (max - min);
const standard = (options) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...options });

// The strip of wall above doors and lockers: the plaster end of the wall texture.
const plaster = wallTexture();
plaster.repeat.y = 0.3;
plaster.offset.y = 0.7;

const materials = {
  locker: standard({ map: metalTexture([62, 84, 88]), roughness: 0.5, metalness: 0.2 }),
  steel: standard({ map: metalTexture([112, 112, 104], 3), roughness: 0.45, metalness: 0.3 }),
  machine: standard({ map: metalTexture([104, 92, 50], 9), roughness: 0.6, metalness: 0.15 }),
  exitDoor: standard({ map: metalTexture([98, 104, 104], 7), roughness: 0.5, metalness: 0.2 }),
  plaster: standard({ map: plaster, roughness: 0.95 }),
  wood: standard({ map: woodTexture(), roughness: 0.95 }),
  cloth: standard({ map: clothTexture(), roughness: 1 }),
  bottle: standard({ color: 0x3f7a4c, roughness: 0.12, emissive: 0x0d2a14 }),
  battery: standard({ color: 0xc9a227, roughness: 0.4, emissive: 0x3a2c04 }),
  void: new THREE.MeshBasicMaterial({ color: 0x000000 }),
};

function shape(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const box = (w, h, d, material, x, y, z) => shape(new THREE.BoxGeometry(w, h, d), material, x, y, z);
const tube = (radius, length, material, x, y, z) => shape(new THREE.CylinderGeometry(radius, radius, length, 10), material, x, y, z);
const glow = (colour, intensity) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: colour, emissiveIntensity: intensity });

const LOCKER_HEIGHT = 2.1;
const LOCKER_DEPTH = 0.8;

/** A bank of three lockers filling a wall niche; z = 0 is the wall face. The middle door opens and has real slats to look out through. */
export function buildLocker() {
  const group = new THREE.Group();
  const { locker, steel } = materials;
  group.add(
    box(2, WALL_HEIGHT - LOCKER_HEIGHT, 0.06, materials.plaster, 0, (WALL_HEIGHT + LOCKER_HEIGHT) / 2, -0.03),
    box(2, 0.06, LOCKER_DEPTH, locker, 0, LOCKER_HEIGHT - 0.03, -LOCKER_DEPTH / 2),
    box(2, 0.06, LOCKER_DEPTH, locker, 0, 0.03, -LOCKER_DEPTH / 2),
    box(0.68, LOCKER_HEIGHT, 0.02, materials.void, 0, LOCKER_HEIGHT / 2, -LOCKER_DEPTH),
  );
  for (const x of [-0.98, -0.34, 0.34, 0.98]) {
    group.add(box(0.04, LOCKER_HEIGHT, LOCKER_DEPTH, locker, x, LOCKER_HEIGHT / 2, -LOCKER_DEPTH / 2));
  }
  for (const x of [-0.66, 0.66]) {
    group.add(box(0.6, 1.96, 0.03, locker, x, 1.05, -0.03), box(0.025, 0.16, 0.04, steel, x + 0.2, 1.05, 0));
    for (let i = 0; i < 5; i++) group.add(box(0.36, 0.02, 0.01, materials.void, x, 1.5 + i * 0.08, -0.012));
  }

  // Hinged on its left edge.
  const door = new THREE.Group();
  door.position.set(-0.31, 0, -0.03);
  door.add(
    box(0.62, 1.2, 0.03, locker, 0.31, 0.66, 0),
    box(0.62, 0.2, 0.03, locker, 0.31, 1.92, 0),
    box(0.07, 0.56, 0.03, locker, 0.035, 1.54, 0),
    box(0.07, 0.56, 0.03, locker, 0.585, 1.54, 0),
    box(0.025, 0.16, 0.05, steel, 0.53, 1.05, 0.03),
  );
  for (let i = 0; i < 6; i++) door.add(box(0.5, 0.034, 0.02, locker, 0.31, 1.307 + i * 0.094, 0));
  group.add(bake(door));
  return { group, door };
}

export function buildCrates() {
  const group = new THREE.Group();
  const upper = box(1.05, 0.9, 1.05, materials.wood, rand(-0.15, 0.15), 1.55, rand(-0.15, 0.15));
  upper.rotation.y = rand(-0.5, 0.5);
  group.add(box(1.6, 1.1, 1.6, materials.wood, 0, 0.55, 0), upper);
  return group;
}

/** Hospital bed with its head at -Z. An occupied one has a shape under the sheet. */
export function buildBed(occupied) {
  const group = new THREE.Group();
  const { steel, cloth } = materials;
  group.add(box(0.9, 0.05, 1.9, steel, 0, 0.45, 0), box(0.84, 0.14, 1.8, cloth, 0, 0.55, 0));
  for (const [z, height] of [[-0.94, 1.05], [0.94, 0.8]]) {
    group.add(box(0.94, 0.04, 0.04, steel, 0, height, z));
    for (const x of [-0.44, -0.22, 0, 0.22, 0.44]) group.add(box(0.025, height, 0.025, steel, x, height / 2, z));
  }
  if (occupied) {
    for (const [y, z, sx, sy, sz] of [[0.7, -0.7, 0.13, 0.13, 0.15], [0.65, -0.2, 0.26, 0.17, 0.42], [0.63, 0.45, 0.2, 0.11, 0.5]]) {
      const lump = shape(new THREE.IcosahedronGeometry(1, 2), cloth, 0, y, z);
      lump.scale.set(sx, sy, sz);
      group.add(lump);
    }
  }
  return group;
}

export function buildFuse() {
  const group = new THREE.Group();
  group.add(
    shape(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 8), glow(0xff9a2e, 2.4)),
    tube(0.042, 0.05, materials.steel, 0, 0.11, 0),
    tube(0.042, 0.05, materials.steel, 0, -0.11, 0),
  );
  return bake(group);
}

/** Wall-mounted fuse cabinet; z = 0 is the wall face. The fuse can be hidden when it is empty. */
export function buildCabinet() {
  const group = new THREE.Group();
  const { steel } = materials;
  const door = box(0.44, 0.6, 0.02, steel, 0.42, 1.4, 0.2);
  door.rotation.y = -1.15;
  group.add(
    box(0.46, 0.62, 0.03, materials.void, 0, 1.4, 0.02),
    box(0.03, 0.62, 0.14, steel, -0.23, 1.4, 0.07),
    box(0.03, 0.62, 0.14, steel, 0.23, 1.4, 0.07),
    box(0.49, 0.03, 0.14, steel, 0, 1.71, 0.07),
    box(0.49, 0.03, 0.14, steel, 0, 1.09, 0.07),
    door,
  );
  const fuse = buildFuse();
  fuse.position.set(0, 1.4, 0.09);
  group.add(fuse);
  return { group, fuse };
}

export function buildGenerator() {
  const group = new THREE.Group();
  const { machine, steel } = materials;
  const tank = tube(0.34, 1.4, machine, 0, 1.55, -0.3);
  tank.rotation.z = Math.PI / 2;
  group.add(
    box(1.6, 0.14, 1.6, steel, 0, 0.07, 0),
    box(1.5, 1.15, 1.05, machine, 0, 0.7, -0.15),
    tank,
    tube(0.09, 1.3, steel, 0.55, 2.35, -0.3),
    box(1.0, 0.8, 0.14, steel, 0, 0.95, 0.44),
  );
  for (const x of [-0.757, 0.757]) {
    for (let i = 0; i < 4; i++) group.add(box(0.02, 0.6, 0.1, materials.void, x, 0.75, -0.48 + i * 0.22));
  }

  const sockets = [-0.29, 0, 0.29].map((x) => {
    const fuse = buildFuse();
    fuse.position.set(x, 0.95, 0.54);
    const light = box(0.06, 0.06, 0.02, glow(0xff2a1a, 2), x, 1.25, 0.52);
    group.add(box(0.17, 0.36, 0.02, materials.void, x, 0.95, 0.51), fuse, light);
    return { fuse, light };
  });
  return { group, sockets };
}

/** Double doors with a way out behind them; z = 0 is the wall face and the passage runs back along -Z. */
export function buildExit() {
  const group = new THREE.Group();
  const { steel, exitDoor } = materials;
  const leaves = [-1, 1].map((side) => {
    const leaf = new THREE.Group();
    leaf.position.x = side * 0.5;
    leaf.add(
      box(0.99, 2.4, 0.08, exitDoor, 0, 1.2, -0.12),
      box(0.06, 0.5, 0.05, steel, side * -0.38, 1.1, -0.06),
      box(0.99, 0.12, 0.1, steel, 0, 0.3, -0.12),
    );
    group.add(bake(leaf));
    return leaf;
  });

  const signOff = signTexture('EXIT', '#5c1510');
  const signOn = signTexture('EXIT', '#4dff7a');
  const sign = box(0.96, 0.32, 0.08, new THREE.MeshBasicMaterial({ map: signOff }), 0, 2.68, 0.05);
  const daylight = shape(new THREE.PlaneGeometry(2, 2.4), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }), 0, 1.2, -1.95);
  group.add(
    box(2, 0.6, 0.24, materials.plaster, 0, 2.7, -0.12),
    sign,
    daylight,
    box(0.04, 2.4, 1.8, materials.plaster, -1, 1.2, -1.1),
    box(0.04, 2.4, 1.8, materials.plaster, 1, 1.2, -1.1),
    box(2, 0.04, 2, steel, 0, -0.02, -1),
  );
  return { group, leaves, sign, signOff, signOn, daylight };
}

/** Ceiling strip light, hanging down from y = 0. */
export function buildLamp() {
  const group = new THREE.Group();
  const tubeMaterial = glow(0xdcebd2, 0);
  group.add(box(1.3, 0.07, 0.28, materials.steel, 0, -0.035, 0), box(1.2, 0.03, 0.1, tubeMaterial, 0, -0.085, 0));
  for (const mesh of group.children) mesh.castShadow = false;
  return { group, tubeMaterial };
}

export function buildBattery() {
  const group = new THREE.Group();
  for (const x of [-0.05, 0.05]) {
    const cell = tube(0.04, 0.17, materials.battery, x, 0.045, 0);
    cell.rotation.x = Math.PI / 2;
    group.add(cell);
  }
  return bake(group);
}

// Shared, because bottles are thrown and broken throughout a run. The outline is [radius, height] pairs from the base up.
const BOTTLE_OUTLINE = [[0, 0], [0.045, 0], [0.045, 0.17], [0.017, 0.23], [0.017, 0.3], [0, 0.3]];
const bottleGeometry = new THREE.LatheGeometry(BOTTLE_OUTLINE.map(([r, h]) => new THREE.Vector2(r, h)), 8);
const shardGeometry = new THREE.TetrahedronGeometry(0.035);

export function buildBottle() {
  return shape(bottleGeometry, materials.bottle);
}

/** Loose glass, moved around as instances. */
export function buildShards(count) {
  const shards = new THREE.InstancedMesh(shardGeometry, materials.bottle, count);
  shards.frustumCulled = false;
  return shards;
}
