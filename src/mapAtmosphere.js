// Signature landmarks, sky treatments and lighting for the six expansion maps.
// Decor only — never changes collision or the grid. Uses InstancedMesh where density is high.
import * as THREE from 'three';
import { bake } from './bake.js';
import { CELL, SIDES, WALL_HEIGHT } from './level.js';

const OUTDOOR = new Set(['forest', 'farm']);

const heightOf = (level) => level.wallHeight ?? WALL_HEIGHT;

let seed = 91;
const rand = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + ((seed - 1) / 2147483646) * (b - a);
};

function texture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...extra });
}

function matrixAt(x, y, z, rotY = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function instanced(geometry, material, matrices, castShadow = false) {
  if (!matrices.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function skyDome(scene, top, bottom) {
  const geo = new THREE.SphereGeometry(90, 16, 10);
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, top);
  g.addColorStop(0.55, bottom);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

function openCeiling(world) {
  for (const { mesh, kind } of world.shell) {
    if (kind === 'ceiling') mesh.visible = false;
  }
}

function cellAt(level, row, col) {
  return level.at(row, col);
}

function room(world, row, col) {
  return world.isRoom(row, col);
}

/** Called from decorateMap after surfaces are applied. */
export function applyAtmosphere(world, scene, style) {
  seed = 91 + style.length * 17;
  const level = world.level;
  const root = new THREE.Group();
  world.group.add(root);

  const add = (geometry, material, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  if (OUTDOOR.has(style)) openCeiling(world);

  if (style === 'forest') decorateForest(world, scene, root, add);
  else if (style === 'warehouse') decorateWarehouse(world, scene, root, add);
  else if (style === 'hospital') decorateHospital(world, scene, root, add);
  else if (style === 'farm') decorateFarm(world, scene, root, add);
  else if (style === 'subway') decorateSubway(world, scene, root, add);
  else if (style === 'lodge') decorateLodge(world, scene, root, add);

  bake(root, world.atmosphereMoving ?? []);
}

// ---------------------------------------------------------------- forest

function decorateForest(world, scene, root, add) {
  const { level } = world;
  skyDome(scene, '#0b1a28', '#1c3540');
  scene.fog.color.setHex(0x1c3540);
  scene.fog.density = 0.028;
  scene.background.setHex(0x1c3540);

  const hemi = new THREE.HemisphereLight(0x7aa0c0, 0x1a2018, 0.7);
  world.group.add(hemi);
  const moon = new THREE.DirectionalLight(0xa8c8e8, 0.5);
  moon.position.set(18, 40, -12);
  world.group.add(moon);

  const barkTex = texture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      const v = (Math.random() - 0.5) * 30;
      ctx.fillStyle = `rgb(${58 + v},${42 + v},${24 + v})`;
      ctx.fillRect(x, 0, 5, h);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(x + 1, 0, 1, h);
    }
  });
  const leafTex = texture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#1a3020';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${20 + Math.random() * 40},${50 + Math.random() * 40},${20 + Math.random() * 20},.7)`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const barkMat = mat(0xffffff, { map: barkTex, roughness: 0.95 });
  const leafMat = mat(0xffffff, { map: leafTex, roughness: 1 });
  const moss = mat(0x2a3a22);
  const wood = mat(0x5a3e24);
  const dark = mat(0x2a1e12);
  const ember = mat(0xff6622, { emissive: 0xff4400, emissiveIntensity: 1.2 });
  const steel = mat(0x555555, { metalness: 0.5, roughness: 0.45 });
  const red = mat(0x220000, { emissive: 0xff1100, emissiveIntensity: 2.5 });

  // Instanced pines on wall cells that border rooms — trunks rise above walls into the sky.
  const trunks = [];
  const crowns = [];
  for (const cell of level.cells) {
    if (cell.char !== '#') continue;
    const nextToRoom = SIDES.some(([dr, dc]) => room(world, cell.row + dr, cell.col + dc));
    if (!nextToRoom) continue;
    if ((cell.row * 3 + cell.col * 5) % 2 !== 0) continue;
    const h = 4.2 + rand(0, 2.8);
    const lean = rand(-0.15, 0.15);
    trunks.push(matrixAt(cell.x + lean, h * 0.45, cell.z + rand(-0.2, 0.2), rand(0, 6), rand(0.7, 1.2), h / 5, rand(0.7, 1.2)));
    crowns.push(matrixAt(cell.x + lean, h * 0.85, cell.z, rand(0, 6), rand(0.9, 1.4), rand(0.9, 1.35), rand(0.9, 1.4)));
    if ((cell.row + cell.col) % 5 === 0) {
      crowns.push(matrixAt(cell.x + lean * 0.5, h * 0.55, cell.z + 0.3, rand(0, 6), 0.7, 0.7, 0.7));
    }
  }
  // Extra trees just outside the map border for a denser silhouette.
  for (let col = 1; col < level.cols - 1; col += 2) {
    for (const row of [-1, level.rows]) {
      const x = (col + 0.5) * CELL;
      const z = (row + 0.5) * CELL;
      const h = 5 + rand(0, 3);
      trunks.push(matrixAt(x, h * 0.45, z, 0, 1, h / 5, 1));
      crowns.push(matrixAt(x, h * 0.9, z, 0, 1.2, 1.2, 1.2));
    }
  }
  const trunkMesh = instanced(new THREE.CylinderGeometry(0.18, 0.26, 5, 6), barkMat, trunks);
  const crownMesh = instanced(new THREE.ConeGeometry(1.15, 3.2, 6), leafMat, crowns);
  if (trunkMesh) root.add(trunkMesh);
  if (crownMesh) root.add(crownMesh);

  // Undergrowth clumps on floor near walls.
  for (const cell of level.floor) {
    if ((cell.row + cell.col) % 4 !== 0) continue;
    if (!SIDES.some(([dr, dc]) => cellAt(level, cell.row + dr, cell.col + dc)?.char === '#')) continue;
    const bush = add(new THREE.DodecahedronGeometry(0.35, 0), moss, cell.x + rand(-0.5, 0.5), 0.15, cell.z + rand(-0.5, 0.5));
    bush.scale.set(1.4, 0.55, 1.1);
  }

  // Fallen logs as low barriers (visual only) near campsite.
  for (const [x, z, yaw] of [[8, 6, 0.4], [12, 40, -0.7], [48, 10, 1.1]]) {
    const log = add(new THREE.CylinderGeometry(0.18, 0.2, 2.4, 6), barkMat, x, 0.18, z);
    log.rotation.set(0, yaw, Math.PI / 2);
  }

  // Ranger cabin porch around the generator.
  const [gen] = level.find('P');
  if (gen) {
    add(new THREE.BoxGeometry(3.2, 0.12, 2.4), wood, gen.x, 0.06, gen.z + 1.6);
    add(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood, gen.x - 1.4, 1.1, gen.z + 2.5);
    add(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood, gen.x + 1.4, 1.1, gen.z + 2.5);
    add(new THREE.BoxGeometry(3.2, 0.1, 0.8), wood, gen.x, 2.15, gen.z + 2.5);
    add(new THREE.BoxGeometry(0.08, 1.4, 1.6), dark, gen.x - 1.55, 1.2, gen.z);
    add(new THREE.BoxGeometry(0.08, 1.4, 1.6), dark, gen.x + 1.55, 1.2, gen.z);
  }

  // Campfire ring near western crates.
  const camps = level.find('C').filter((c) => c.col < 10);
  const camp = camps[0] ?? level.find('C')[0];
  if (camp) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(new THREE.BoxGeometry(0.25, 0.12, 0.18), dark, camp.x + Math.cos(a) * 0.7, 0.06, camp.z + Math.sin(a) * 0.7);
    }
    add(new THREE.DodecahedronGeometry(0.2, 0), ember, camp.x, 0.22, camp.z);
    const fire = new THREE.PointLight(0xff6622, 8, 7, 2);
    fire.position.set(camp.x, 0.5, camp.z);
    world.group.add(fire);
    world.atmosphereLights = world.atmosphereLights ?? [];
    world.atmosphereLights.push({ light: fire, base: 8, kind: 'fire' });
  }

  // Collapsed bridge over a creek strip (visual water + broken planks) near the northern choke.
  const creekZ = 3.5 * CELL;
  for (let col = 8; col <= 22; col++) {
    const x = (col + 0.5) * CELL;
    const water = add(new THREE.PlaneGeometry(CELL * 0.95, 0.9), mat(0x2a4a48, { transparent: true, opacity: 0.55, roughness: 0.2, metalness: 0.3 }), x, 0.04, creekZ);
    water.rotation.x = -Math.PI / 2;
  }
  add(new THREE.BoxGeometry(1.8, 0.12, 0.45), wood, 18, 0.35, creekZ - 0.6);
  add(new THREE.BoxGeometry(1.2, 0.12, 0.4), wood, 22, 0.15, creekZ + 0.5).rotation.z = 0.4;
  add(new THREE.BoxGeometry(0.15, 1.1, 0.15), wood, 16, 0.55, creekZ - 0.9);

  // Radio tower with blinking red beacon — visible from the title corridor.
  const towerX = 58;
  const towerZ = 30;
  add(new THREE.CylinderGeometry(0.12, 0.22, 9, 6), steel, towerX, 4.5, towerZ);
  for (const y of [2, 4.5, 7]) {
    add(new THREE.BoxGeometry(1.4, 0.06, 0.06), steel, towerX, y, towerZ);
    add(new THREE.BoxGeometry(0.06, 0.06, 1.4), steel, towerX, y, towerZ);
  }
  add(new THREE.SphereGeometry(0.18, 8, 6), red, towerX, 9.1, towerZ);
  const beacon = new THREE.PointLight(0xff1100, 12, 40, 1.5);
  beacon.position.set(towerX, 9.1, towerZ);
  world.group.add(beacon);
  world.atmosphereLights = world.atmosphereLights ?? [];
  world.atmosphereLights.push({ light: beacon, base: 14, kind: 'blink' });
}

// ---------------------------------------------------------------- warehouse

function decorateWarehouse(world, scene, root, add) {
  const { level } = world;
  scene.fog.color.setHex(0x1a1208);
  scene.fog.density = 0.042;
  scene.background.setHex(0x120e08);
  const hemi = new THREE.HemisphereLight(0xffc070, 0x2a1810, 0.4);
  world.group.add(hemi);

  const steel = mat(0x6a6860, { metalness: 0.55, roughness: 0.4 });
  const rust = mat(0x75432b, { metalness: 0.25 });
  const wood = mat(0x8a6a3a);
  const concrete = mat(0x5a584e);
  const orange = mat(0xc47a20, { emissive: 0x5a3008, emissiveIntensity: 0.35 });
  const frost = mat(0xc8d8e8, { transparent: true, opacity: 0.35, roughness: 0.3 });
  const yellow = mat(0xc8a020);

  // Floor aisle markings.
  for (const cell of level.floor) {
    if (cell.row % 3 !== 0) continue;
    const line = add(new THREE.PlaneGeometry(0.12, CELL * 0.9), yellow, cell.x - 0.7, 0.015, cell.z);
    line.rotation.x = -Math.PI / 2;
  }

  // Tall multi-level pallet racks along north-south aisles — scale to the raised ceiling.
  const h = heightOf(level);
  const uprights = [];
  const shelves = [];
  const boxes = [];
  const shelfYs = [0.6, 1.5, 2.4, 3.3, 4.2].filter((y) => y < h - 0.4);
  for (const cell of level.cells) {
    if (!room(world, cell.row, cell.col)) continue;
    const nsAisle = room(world, cell.row - 1, cell.col) && room(world, cell.row + 1, cell.col)
      && !room(world, cell.row, cell.col - 1) && !room(world, cell.row, cell.col + 1);
    if (!nsAisle) continue;
    for (const side of [-0.88, 0.88]) {
      uprights.push(matrixAt(cell.x + side, h * 0.5, cell.z, 0, 1, h / 4, 1));
      for (const y of shelfYs) {
        shelves.push(matrixAt(cell.x + side, y, cell.z, 0, 1, 1, 1));
        if ((cell.row + Math.round(y * 10)) % 3 === 0) {
          boxes.push(matrixAt(cell.x + side * 0.55, y + 0.28, cell.z + rand(-0.3, 0.3), rand(-0.2, 0.2), rand(0.7, 1), rand(0.7, 1), rand(0.7, 1)));
        }
      }
    }
  }
  const u = instanced(new THREE.BoxGeometry(0.12, 4.0, 0.12), steel, uprights);
  const s = instanced(new THREE.BoxGeometry(0.55, 0.07, CELL * 0.9), rust, shelves);
  const b = instanced(new THREE.BoxGeometry(0.55, 0.45, 0.5), wood, boxes);
  if (u) root.add(u);
  if (s) root.add(s);
  if (b) root.add(b);

  // Hanging sodium lamps at ceiling lamp markers — orange pools.
  world.atmosphereLights = world.atmosphereLights ?? [];
  for (const lamp of level.find('*')) {
    add(new THREE.CylinderGeometry(0.18, 0.25, 0.2, 8), orange, lamp.x, h - 0.25, lamp.z);
    const light = new THREE.PointLight(0xffaa44, 22, Math.max(11, h * 2.2), 1.6);
    light.position.set(lamp.x, h - 0.5, lamp.z);
    world.group.add(light);
    world.atmosphereLights.push({ light, base: 22, kind: 'sodium' });
  }

  // Forklift near the loading-dock / start area.
  const [start] = level.find('S');
  if (start) {
    const fx = start.x + 4;
    const fz = start.z - 2;
    add(new THREE.BoxGeometry(1.1, 0.7, 1.8), orange, fx, 0.45, fz);
    add(new THREE.BoxGeometry(0.7, 0.9, 0.7), steel, fx, 1.1, fz - 0.4);
    add(new THREE.BoxGeometry(0.08, 1.6, 0.08), steel, fx - 0.35, 1.4, fz + 0.7);
    add(new THREE.BoxGeometry(0.08, 1.6, 0.08), steel, fx + 0.35, 1.4, fz + 0.7);
    add(new THREE.BoxGeometry(0.8, 0.08, 0.08), steel, fx, 2.15, fz + 0.7);
    for (const [dx, dz] of [[-0.45, 0.6], [0.45, 0.6], [-0.45, -0.6], [0.45, -0.6]]) {
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 8), darkRubber(), fx + dx, 0.22, fz + dz).rotation.z = Math.PI / 2;
    }
  }

  // Roll-up dock doors on the south approach wall faces.
  for (const cell of level.floor) {
    if (cell.row !== level.rows - 3) continue;
    if (cell.col % 5 !== 2) continue;
    if (cellAt(level, cell.row + 1, cell.col)?.char !== '#') continue;
    add(new THREE.BoxGeometry(1.6, 2.2, 0.08), steel, cell.x, 1.1, cell.z + CELL / 2 - 0.05);
    for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(1.55, 0.04, 0.02), rust, cell.x, 0.25 + i * 0.25, cell.z + CELL / 2);
  }

  // Mezzanine office with window panes near the generator.
  const [gen] = level.find('P');
  if (gen) {
    const deckY = Math.min(2.8, h * 0.55);
    add(new THREE.BoxGeometry(3.5, 0.12, 2.5), concrete, gen.x, deckY, gen.z);
    add(new THREE.BoxGeometry(0.12, deckY, 0.12), steel, gen.x - 1.6, deckY / 2, gen.z - 1.1);
    add(new THREE.BoxGeometry(0.12, deckY, 0.12), steel, gen.x + 1.6, deckY / 2, gen.z - 1.1);
    add(new THREE.BoxGeometry(3.2, 1.2, 0.06), mat(0x88aacc, { transparent: true, opacity: 0.25, metalness: 0.4 }), gen.x, deckY * 0.6, gen.z - 1.15);
    add(new THREE.BoxGeometry(1.2, 0.7, 0.6), wood, gen.x, deckY + 0.2, gen.z);
  }

  // Cold storage frost on the NE pocket.
  for (const cell of level.floor) {
    if (cell.row > 8 || cell.col < 24) continue;
    const pane = add(new THREE.PlaneGeometry(CELL * 0.9, h * 0.55), frost, cell.x, h * 0.35, cell.z);
    // Face nearest wall
    for (const [dr, dc] of SIDES) {
      if (cellAt(level, cell.row + dr, cell.col + dc)?.char === '#') {
        pane.position.set(cell.x + dc * (CELL / 2 - 0.02), h * 0.35, cell.z + dr * (CELL / 2 - 0.02));
        pane.rotation.y = Math.atan2(-dc, -dr);
        break;
      }
    }
  }
}

function darkRubber() {
  return mat(0x1a1a1a, { roughness: 0.95 });
}

// ---------------------------------------------------------------- hospital

function decorateHospital(world, scene, root, add) {
  const { level } = world;
  scene.fog.color.setHex(0x101814);
  scene.fog.density = 0.04;
  scene.background.setHex(0x0c1410);
  world.group.add(new THREE.HemisphereLight(0xc8e0d0, 0x2a3028, 0.35));

  const chrome = mat(0xa8b0b0, { metalness: 0.65, roughness: 0.35 });
  const curtain = mat(0x7a8a90);
  const tile = mat(0xd0d8d0);
  const counter = mat(0x4a5248);
  const drawer = mat(0x3a4240, { metalness: 0.3 });
  const lampGlow = mat(0xffffee, { emissive: 0xddeeaa, emissiveIntensity: 1.4 });
  const greenTube = mat(0xaad8a0, { emissive: 0x406040, emissiveIntensity: 0.8 });

  // Curtains + IV stands by beds.
  for (const bed of level.find('H')) {
    add(new THREE.BoxGeometry(0.04, 2.0, 1.2), curtain, bed.x + 0.7, 1.0, bed.z);
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), chrome, bed.x - 0.7, 0.9, bed.z - 0.5);
    add(new THREE.BoxGeometry(0.25, 0.15, 0.08), chrome, bed.x - 0.7, 1.7, bed.z - 0.5);
    add(new THREE.SphereGeometry(0.08, 6, 4), mat(0x88aacc, { transparent: true, opacity: 0.5 }), bed.x - 0.7, 1.55, bed.z - 0.35);
  }

  // Nurses' station counter around the generator.
  const [gen] = level.find('P');
  if (gen) {
    add(new THREE.BoxGeometry(2.8, 1.05, 0.55), counter, gen.x, 0.52, gen.z + 1.5);
    add(new THREE.BoxGeometry(0.9, 0.05, 0.5), tile, gen.x - 0.7, 1.08, gen.z + 1.5);
    add(new THREE.BoxGeometry(0.4, 0.35, 0.08), mat(0x222222), gen.x + 0.7, 1.25, gen.z + 1.5);
  }

  // Operating lamp above a central bed / open cell near P.
  if (gen) {
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), chrome, gen.x + 3, 2.5, gen.z);
    add(new THREE.SphereGeometry(0.35, 10, 8), lampGlow, gen.x + 3, 2.1, gen.z);
    const orLight = new THREE.SpotLight(0xffffee, 40, 10, 0.6, 0.5, 1.2);
    orLight.position.set(gen.x + 3, 2.3, gen.z);
    orLight.target.position.set(gen.x + 3, 0, gen.z);
    world.group.add(orLight, orLight.target);
  }

  // Morgue drawers on northern wall pockets.
  for (const cell of level.floor) {
    if (cell.row > 4) continue;
    const north = cellAt(level, cell.row - 1, cell.col);
    if (north?.char !== '#') continue;
    if ((cell.col % 2) !== 0) continue;
    for (const y of [0.45, 1.15, 1.85]) {
      add(new THREE.BoxGeometry(0.9, 0.55, 0.5), drawer, cell.x, y, cell.z - CELL / 2 + 0.28);
      add(new THREE.BoxGeometry(0.15, 0.04, 0.04), chrome, cell.x, y, cell.z - CELL / 2 + 0.55);
    }
  }

  // Greenish flickering tube accents at lamp spots.
  const h = heightOf(level);
  world.atmosphereLights = world.atmosphereLights ?? [];
  for (const lamp of level.find('*')) {
    add(new THREE.BoxGeometry(1.2, 0.06, 0.12), greenTube, lamp.x, h - 0.12, lamp.z);
    const light = new THREE.PointLight(0xc8e8c0, 10, 9, 1.5);
    light.position.set(lamp.x, h - 0.4, lamp.z);
    world.group.add(light);
    world.atmosphereLights.push({ light, base: 10, kind: 'flicker' });
  }
}

// ---------------------------------------------------------------- farm

function decorateFarm(world, scene, root, add) {
  const { level } = world;
  openCeiling(world);
  skyDome(scene, '#1a1020', '#e09048');
  scene.fog.color.setHex(0x3a2018);
  scene.fog.density = 0.032;
  scene.background.setHex(0x3a2018);
  world.group.add(new THREE.HemisphereLight(0xffc090, 0x4a3020, 0.75));
  const sun = new THREE.DirectionalLight(0xffaa55, 0.65);
  sun.position.set(-20, 25, 10);
  world.group.add(sun);

  const wood = mat(0x6a4a28);
  const dark = mat(0x3a2818);
  const hayMat = mat(0xc8a048);
  const cornMat = mat(0x8a9a32);
  const metal = mat(0x6a6860, { metalness: 0.4 });
  const rust = mat(0x8a4a28);

  // Barn stalls + hayloft ladder near generator.
  const [gen] = level.find('P');
  if (gen) {
    for (const dx of [-1.5, 0, 1.5]) {
      add(new THREE.BoxGeometry(0.08, 1.4, 1.4), wood, gen.x + dx, 0.7, gen.z - 1.2);
    }
    add(new THREE.BoxGeometry(4.5, 0.1, 0.1), wood, gen.x, 1.4, gen.z - 1.2);
    // Hayloft platform
    add(new THREE.BoxGeometry(3.5, 0.1, 2.0), wood, gen.x, 2.4, gen.z);
    add(new THREE.BoxGeometry(1.2, 0.35, 0.8), hayMat, gen.x - 0.8, 2.6, gen.z);
    add(new THREE.BoxGeometry(1.0, 0.4, 0.7), hayMat, gen.x + 0.7, 2.65, gen.z + 0.2);
    // Ladder
    for (let i = 0; i < 8; i++) {
      add(new THREE.BoxGeometry(0.5, 0.05, 0.05), wood, gen.x + 1.8, 0.25 + i * 0.28, gen.z + 0.9);
    }
    add(new THREE.BoxGeometry(0.05, 2.3, 0.05), wood, gen.x + 1.55, 1.15, gen.z + 0.9);
    add(new THREE.BoxGeometry(0.05, 2.3, 0.05), wood, gen.x + 2.05, 1.15, gen.z + 0.9);
  }

  // Farmhouse kitchen counter near south-west.
  const [start] = level.find('S');
  if (start) {
    add(new THREE.BoxGeometry(2.2, 0.9, 0.55), dark, start.x - 3, 0.45, start.z - 1);
    add(new THREE.BoxGeometry(0.5, 0.15, 0.4), metal, start.x - 3.5, 0.95, start.z - 1);
    add(new THREE.BoxGeometry(0.35, 0.5, 0.35), rust, start.x - 2.4, 1.15, start.z - 1);
  }

  // Corn wall edge — dense stalks on western low-col cells.
  const stalks = [];
  for (const cell of level.floor) {
    if (cell.col > 8 || cell.row < 13) continue;
    if ((cell.row + cell.col) % 2 !== 0) continue;
    for (let i = 0; i < 3; i++) {
      stalks.push(matrixAt(cell.x + rand(-0.6, 0.6), 0.85, cell.z + rand(-0.6, 0.6), rand(0, 6), rand(0.7, 1.2), rand(0.9, 1.3), rand(0.7, 1.2)));
    }
  }
  const cornMesh = instanced(new THREE.CylinderGeometry(0.04, 0.06, 1.7, 5), cornMat, stalks);
  if (cornMesh) root.add(cornMesh);

  // Silo — tall cylinder on the east edge.
  const siloX = 60;
  const siloZ = 28;
  add(new THREE.CylinderGeometry(1.4, 1.5, 7, 12), rust, siloX, 3.5, siloZ);
  add(new THREE.ConeGeometry(1.55, 1.2, 12), metal, siloX, 7.5, siloZ);
  add(new THREE.BoxGeometry(0.8, 1.6, 0.08), dark, siloX - 1.45, 0.8, siloZ);

  // Cellar hatch near a southern floor cell.
  if (start) {
    add(new THREE.BoxGeometry(1.2, 0.08, 1.0), wood, start.x + 5, 0.05, start.z - 3);
    add(new THREE.BoxGeometry(0.15, 0.05, 0.4), metal, start.x + 5.4, 0.1, start.z - 3);
  }

  // Hay bales near crates.
  for (const c of level.find('C')) {
    add(new THREE.BoxGeometry(0.9, 0.55, 0.7), hayMat, c.x + 0.8, 0.28, c.z);
  }
}

// ---------------------------------------------------------------- subway

function decorateSubway(world, scene, root, add) {
  const { level } = world;
  scene.fog.color.setHex(0x0a141c);
  scene.fog.density = 0.05;
  scene.background.setHex(0x0a141c);
  world.group.add(new THREE.HemisphereLight(0x6080a0, 0x101820, 0.4));

  const tile = mat(0xffffff, {
    map: texture(64, 64, (ctx, w, h) => {
      ctx.fillStyle = '#8a9aaa';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(40,50,60,.6)';
      for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) ctx.strokeRect(x, y, 16, 16);
    }),
  });
  const steel = mat(0x555860, { metalness: 0.55, roughness: 0.4 });
  const seat = mat(0x3a4a58);
  const signMat = mat(0x102030, { emissive: 0x406080, emissiveIntensity: 0.6 });
  const rail = mat(0x333338, { metalness: 0.7, roughness: 0.35 });
  const pipe = mat(0x4a5a50, { metalness: 0.35, roughness: 0.45 });

  // Platform edge + tracks through the open central rows.
  for (const cell of level.floor) {
    if (cell.row < 10 || cell.row > 12) continue;
    add(new THREE.BoxGeometry(CELL * 0.95, 0.08, 0.15), steel, cell.x, 0.2, cell.z - 0.85);
    if (cell.row === 11) {
      add(new THREE.BoxGeometry(0.06, 0.05, CELL), rail, cell.x - 0.35, 0.04, cell.z);
      add(new THREE.BoxGeometry(0.06, 0.05, CELL), rail, cell.x + 0.35, cell.z ? 0.04 : 0.04, cell.z);
      add(new THREE.BoxGeometry(0.9, 0.04, 0.12), mat(0x3a2a18), cell.x, 0.02, cell.z);
    }
  }

  // Walk-through train car in the middle of the platform corridor.
  const carZ = 11.5 * CELL;
  const carX = 32;
  add(new THREE.BoxGeometry(10, 2.6, 2.6), steel, carX, 1.4, carZ);
  add(new THREE.BoxGeometry(9.6, 2.2, 0.08), mat(0x88aacc, { transparent: true, opacity: 0.2 }), carX, 1.5, carZ - 1.25);
  add(new THREE.BoxGeometry(9.6, 2.2, 0.08), mat(0x88aacc, { transparent: true, opacity: 0.2 }), carX, 1.5, carZ + 1.25);
  // Open ends so you can walk through
  for (const dx of [-4.5, -1.5, 1.5, 4.5]) {
    add(new THREE.BoxGeometry(1.4, 0.45, 0.5), seat, carX + dx, 0.55, carZ - 0.7);
    add(new THREE.BoxGeometry(1.4, 0.45, 0.5), seat, carX + dx, 0.55, carZ + 0.7);
    add(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6), steel, carX + dx, 1.5, carZ);
  }

  // Station name signage.
  for (const cell of level.floor) {
    if (!SIDES.some(([dr, dc]) => cellAt(level, cell.row + dr, cell.col + dc)?.char === '#')) continue;
    if ((cell.row * 5 + cell.col) % 11 !== 0) continue;
    for (const [dr, dc] of SIDES) {
      if (cellAt(level, cell.row + dr, cell.col + dc)?.char !== '#') continue;
      const g = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.06), signMat);
      board.position.set(0, 2.15, 0.04);
      g.add(board);
      g.position.set(cell.x + dc * CELL / 2, 0, cell.z + dr * CELL / 2);
      g.rotation.y = Math.atan2(-dc, -dr);
      root.add(g);
      break;
    }
  }
  // Big LINE 4 sign near title view.
  add(new THREE.BoxGeometry(3.2, 0.7, 0.1), signMat, 12, 2.3, 24);

  // Maintenance pipes in tunnel rows.
  for (const cell of level.floor) {
    if (cell.row < 14 || cell.row > 17) continue;
    if ((cell.col + cell.row) % 2 !== 0) continue;
    add(new THREE.CylinderGeometry(0.1, 0.1, CELL, 6), pipe, cell.x, 2.7, cell.z).rotation.z = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.06, 0.06, CELL, 6), pipe, cell.x, 2.5, cell.z + 0.25).rotation.z = Math.PI / 2;
  }

  // Wall tiles accent panels.
  for (const cell of level.floor) {
    for (const [dr, dc] of SIDES) {
      if (cellAt(level, cell.row + dr, cell.col + dc)?.char !== '#') continue;
      if ((cell.row + cell.col + dr) % 3 !== 0) continue;
      const panel = add(new THREE.PlaneGeometry(CELL * 0.9, 1.4), tile, 0, 1.2, 0);
      panel.position.set(cell.x + dc * (CELL / 2 - 0.02), 1.1, cell.z + dr * (CELL / 2 - 0.02));
      panel.rotation.y = Math.atan2(-dc, -dr);
    }
  }
}

// ---------------------------------------------------------------- lodge

function decorateLodge(world, scene, root, add) {
  const { level } = world;
  const h = heightOf(level);
  scene.fog.color.setHex(0x1a2838);
  scene.fog.density = 0.045;
  scene.background.setHex(0x1a2838);
  world.group.add(new THREE.HemisphereLight(0x90b0d0, 0x2a2018, 0.45));

  const timber = mat(0xffffff, {
    map: texture(64, 128, (ctx, w, hh) => {
      for (let y = 0; y < hh; y += 14) {
        const v = (Math.random() - 0.5) * 24;
        ctx.fillStyle = `rgb(${100 + v},${70 + v},${40 + v})`;
        ctx.fillRect(0, y, w, 13);
        ctx.fillStyle = 'rgba(30,20,10,.5)';
        ctx.fillRect(0, y + 13, w, 1);
      }
    }),
  });
  const stone = mat(0x5a5a58);
  const snowMat = mat(0xe8f0f8, { roughness: 0.98 });
  const antler = mat(0xc8b090);
  const fireMat = mat(0xff6622, { emissive: 0xff4400, emissiveIntensity: 2 });
  const steel = mat(0x555555, { metalness: 0.5 });

  // Tall timber posts / beams that read the raised great-room ceiling.
  for (const cell of level.floor) {
    if ((cell.row + cell.col) % 6 !== 0) continue;
    add(new THREE.BoxGeometry(0.22, h, 0.22), timber, cell.x, h / 2, cell.z);
  }
  for (const cell of level.floor) {
    if (cell.row < 10 || cell.row > 12) continue;
    if (cell.col % 4 !== 0) continue;
    add(new THREE.BoxGeometry(CELL * 3.6, 0.18, 0.22), timber, cell.x, h - 0.2, cell.z);
  }

  // Stone fireplace with glowing fire near generator (great room).
  const [gen] = level.find('P');
  if (gen) {
    const fx = gen.x - 2.5;
    const fz = gen.z;
    const hearthH = Math.min(3.2, h * 0.6);
    add(new THREE.BoxGeometry(2.4, hearthH, 1.0), stone, fx, hearthH / 2, fz);
    add(new THREE.BoxGeometry(1.2, 0.9, 0.5), mat(0x1a1a1a), fx, 0.7, fz + 0.4);
    add(new THREE.BoxGeometry(0.6, 0.5, 0.4), fireMat, fx, 0.55, fz + 0.5);
    const fire = new THREE.PointLight(0xff6622, 28, 12, 2);
    fire.position.set(fx, 0.9, fz + 0.65);
    world.group.add(fire);
    world.atmosphereLights = world.atmosphereLights ?? [];
    world.atmosphereLights.push({ light: fire, base: 28, kind: 'fire' });
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5), antler, fx - 0.3, hearthH - 0.4, fz + 0.5).rotation.z = 0.8;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5), antler, fx + 0.3, hearthH - 0.4, fz + 0.5).rotation.z = -0.8;
  }

  // Snow drifts on the deck / concourse rows.
  for (const cell of level.floor) {
    if (cell.row < 10 || cell.row > 12) continue;
    const drift = add(new THREE.DodecahedronGeometry(0.4, 0), snowMat, cell.x + rand(-0.4, 0.4), 0.08, cell.z + rand(-0.4, 0.4));
    drift.scale.set(1.5, 0.35, 1.2);
  }

  // Falling snow (blizzard blow-in under the high eaves).
  const count = 500;
  const positions = new Float32Array(count * 3);
  const width = level.cols * CELL;
  const depth = level.rows * CELL;
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rand(0, width);
    positions[i * 3 + 1] = rand(1, h + 4);
    positions[i * 3 + 2] = rand(0, depth);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    color: 0xddeeff, size: 0.08, transparent: true, opacity: 0.75, sizeAttenuation: true,
  }));
  world.group.add(snow);
  world.snowParticles = snow;
  world.atmosphereMoving = world.atmosphereMoving ?? [];

  // Chairlift station at the east edge of the larger floor plan.
  const lx = (level.cols - 3) * CELL;
  const lz = 14 * CELL;
  add(new THREE.BoxGeometry(0.25, h + 1, 0.25), steel, lx - 2, (h + 1) / 2, lz);
  add(new THREE.BoxGeometry(0.25, h + 1, 0.25), steel, lx + 2, (h + 1) / 2, lz);
  add(new THREE.BoxGeometry(4.5, 0.18, 0.18), steel, lx, h + 0.9, lz);
  add(new THREE.BoxGeometry(1.2, 0.8, 0.5), mat(0x3a2a18), lx, h * 0.55, lz);
  add(new THREE.BoxGeometry(0.08, 0.08, 10), steel, lx, h + 0.8, lz + 5);
  add(new THREE.BoxGeometry(2.5, 0.1, 2.0), snowMat, lx, 0.05, lz);
}
