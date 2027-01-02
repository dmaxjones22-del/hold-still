// Building blocks for the props that dress the zoned maps. A Kit draws into one group in its own coordinates; `at` gives a
// kit moved and turned to somewhere else, so a table or a pallet rack is written once and placed many times.
import * as THREE from 'three';
import { CELL, SIDES } from '../level.js';
import { surface } from '../mapSurfaces.js';

export { surface };

const paints = new Map();

/** A flat painted material, shared between every prop that asks for the same one. */
export function paint(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!paints.has(key)) paints.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
  return paints.get(key);
}

export const metal = (color) => paint(color, { metalness: 0.35, roughness: 0.5 });
export const glow = (color, strength = 1.5) => paint(color, { emissive: color, emissiveIntensity: strength });
export const glass = (color = 0x9fb8c8, opacity = 0.2) => paint(color, { transparent: true, opacity, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });

const boards = new Map();
function lettering(text, { w, h, ink = '#e8e4d4', back = '#1d3a34', lit = 0, border = false, font = 'Arial Narrow, Arial, sans-serif' }) {
  const key = [text, w, h, ink, back, lit, border].join('|');
  if (boards.has(key)) return boards.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(512, Math.round(w * 110));
  canvas.height = Math.max(24, Math.round((canvas.width * h) / w));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ctx.strokeStyle = ink;
  if (border) {
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  }
  const lines = text.split('\n');
  let size = (canvas.height / lines.length) * 0.72;
  ctx.font = `bold ${size}px ${font}`;
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  size *= Math.min(1, (canvas.width * 0.88) / widest);
  ctx.font = `bold ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, ((i + 0.55) * canvas.height) / lines.length));
  // Years of dirt, so signs don't look printed yesterday.
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(16,12,6,${0.08 + (i % 4) * 0.05})`;
    ctx.fillRect((i * 97) % canvas.width, (i * 41) % canvas.height, 3 + (i % 9) * 3, 1 + (i % 3));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
  if (lit) Object.assign(material, { emissiveMap: map, emissive: new THREE.Color(0xffffff), emissiveIntensity: lit });
  boards.set(key, material);
  return material;
}

const placer = new THREE.Object3D();
/** An instance matrix: position, turn around the vertical, scale. */
export function placed(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) {
  placer.position.set(x, y, z);
  placer.rotation.set(0, yaw, 0);
  placer.scale.set(sx, sy, sz);
  placer.updateMatrix();
  return placer.matrix.clone();
}

export class Kit {
  constructor(world, group) {
    this.world = world;
    this.level = world.level;
    this.group = group;
  }

  at(x, y, z, yaw = 0) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    this.group.add(group);
    return new Kit(this.world, group);
  }

  /** The middle of a cell, or of a block of cells, on its floor. */
  cell(row, col, yaw = 0, row2 = row, col2 = col) {
    return this.at(((col + col2 + 1) / 2) * CELL, this.level.at(row, col).y, ((row + row2 + 1) / 2) * CELL, yaw);
  }

  /** Against the wall on one side of a cell, facing into the room: `side` is n, s, w or e. */
  wall(row, col, side) {
    const [dr, dc] = SIDES['nswe'.indexOf(side)];
    const cell = this.level.at(row, col);
    return this.at(cell.x + (dc * CELL) / 2, cell.y, cell.z + (dr * CELL) / 2, Math.atan2(-dc, -dr));
  }

  mesh(geometry, material, x, y, z, { ry = 0, rx = 0, rz = 0, shadow = !material.transparent } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** A box standing on `y`. Painted surfaces keep their real size on it instead of stretching. */
  box(w, h, d, material, x = 0, y = 0, z = 0, turn) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const { metres } = material.userData;
    if (metres) {
      const uv = geometry.getAttribute('uv');
      const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let i = 0; i < uv.count; i++) {
        const [across, up] = faces[Math.floor(i / 4)];
        uv.setXY(i, (uv.getX(i) * across) / metres[0], (uv.getY(i) * up) / metres[1]);
      }
    }
    return this.mesh(geometry, material, x, y + h / 2, z, turn);
  }

  /** A cylinder standing on `y`, or lying down when turned with rx or rz. */
  tube(top, bottom, h, material, x = 0, y = 0, z = 0, { sides = 8, ...turn } = {}) {
    return this.mesh(new THREE.CylinderGeometry(top, bottom, h, sides), material, x, turn.rx || turn.rz ? y : y + h / 2, z, turn);
  }

  ball(radius, material, x, y, z, turn) {
    return this.mesh(new THREE.IcosahedronGeometry(radius, 0), material, x, y, z, turn);
  }

  /** A flat sheet lying on the floor. */
  sheet(w, d, material, x = 0, y = 0.015, z = 0, ry = 0) {
    const geometry = new THREE.PlaneGeometry(w, d);
    const { metres } = material.userData;
    if (metres) {
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / metres[0], (uv.getY(i) * d) / metres[1]);
    }
    geometry.rotateX(-Math.PI / 2);
    return this.mesh(geometry, material, x, y, z, { ry, shadow: false });
  }

  /** A sign facing +Z, centred on `y`. */
  sign(text, w, h, x, y, z, style = {}) {
    this.box(w + 0.06, h + 0.06, 0.05, metal(0x2a2c2c), x, y - h / 2 - 0.03, z);
    return this.mesh(new THREE.PlaneGeometry(w, h), lettering(text, { w, h, ...style }), x, y, z + 0.03, { shadow: false });
  }

  /** A sign hung from above that reads from both sides. */
  hanging(text, w, h, x, y, z, style = {}, drop = 0.5) {
    this.sign(text, w, h, x, y, z + 0.03, style);
    this.mesh(new THREE.PlaneGeometry(w, h), lettering(text, { w, h, ...style }), x, y, z - 0.03, { ry: Math.PI, shadow: false });
    for (const side of [-1, 1]) this.box(0.03, drop, 0.03, metal(0x2a2c2c), x + side * w * 0.4, y + h / 2, z);
  }

  /** `kind` picks the way it wavers: fire, flicker, blink or sodium; without one it is steady. */
  light(color, intensity, range, x, y, z, kind) {
    const light = new THREE.PointLight(color, intensity, range, 1.7);
    light.position.set(x, y, z);
    this.group.add(light);
    if (kind) (this.world.atmosphereLights ??= []).push({ light, base: intensity, kind });
    return light;
  }

  /** The same shape many times over in one draw call. Always in world coordinates. */
  many(geometry, material, matrices, shadow = true) {
    if (!matrices.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    this.world.group.add(mesh);
  }

  /** A sloping roof plane, `run` wide and `length` long, rising from `low` to `high` towards +X. */
  slope(run, length, low, high, material, x, z, { thick = 0.12 } = {}) {
    const rise = high - low;
    return this.box(Math.hypot(run, rise), thick, length, material, x, (low + high) / 2, z, { rz: Math.atan2(rise, run) });
  }

  /** The triangle of wall under a gable, facing +Z, as wide as `w` at `y`. */
  gable(w, h, material, x, y, z) {
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    const geometry = new THREE.ShapeGeometry(shape);
    const uv = geometry.getAttribute('uv');
    const [across, up] = material.userData.metres ?? [1, 1];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / across, uv.getY(i) / up);
    const sheet = this.mesh(geometry, material, x, y, z);
    const back = this.mesh(geometry, material, x, y, z, { ry: Math.PI });
    return [sheet, back];
  }
}

/** Repeatable scatter, so the same map looks the same every night. */
export function scatter(seed) {
  let state = seed;
  return (from = 0, to = 1) => {
    state = (state * 16807) % 2147483647;
    return from + ((state - 1) / 2147483646) * (to - from);
  };
}

/** Fills a doorway with a frame and, if `leaf` is given and `plan` allows, a door standing open against its wall. */
export function doorway(kit, row, col, axis, { frame, leaf = null, height = 2.4, text = '', plan = null }) {
  const door = kit.cell(row, col, axis === 'ns' ? 0 : Math.PI / 2);
  for (const side of [-1, 1]) {
    door.box(0.12, height, 0.16, frame, side * 0.94, 0, 0.98);
    door.box(0.12, height, 0.16, frame, side * 0.94, 0, -0.98);
  }
  door.box(2, 0.12, 0.16, frame, 0, height - 0.12, 0.98);
  door.box(2, 0.12, 0.16, frame, 0, height - 0.12, -0.98);
  if (leaf && plan?.kind !== 'arch') {
    const swingSide = plan?.swingSide ?? 1;
    const hingeSide = plan?.hingeSide ?? 1;
    const leafLen = 1.42;
    const leafH = Math.max(1.8, height - 0.18);
    const leafX = hingeSide * 0.91;
    const leafZ = swingSide * (0.96 + leafLen / 2);
    door.box(0.06, leafH, leafLen, leaf, leafX, 0, leafZ);
    // Brass handle near the free edge of the open leaf
    door.box(0.11, 0.08, 0.14, metal(0xa88842), leafX - hingeSide * 0.02, 0.98, swingSide * (0.96 + leafLen - 0.18));
  }
  if (text) {
    door.sign(text, 1.4, 0.28, 0, height + 0.22, 1.02);
    door.at(0, 0, -1.02, Math.PI).sign(text, 1.4, 0.28, 0, height + 0.22, 0);
  }
}

/** Closes the wall above and below a window opening of one cell and glazes it. `axis` is the way you look through. */
export function windowBay(kit, row, col, axis, { sill = 0.9, head = 2.1, top, inside, outside = inside, frame, pane = glass() }) {
  const bay = kit.cell(row, col, axis === 'ns' ? 0 : Math.PI / 2);
  const wall = (from, to) => {
    if (to - from < 0.01) return;
    bay.box(2, to - from, 0.1, inside, 0, from, -0.95);
    bay.box(2, to - from, 0.1, outside, 0, from, 0.95);
  };
  wall(0, sill);
  wall(head, top);
  bay.box(2, 0.06, 2, frame, 0, sill, 0);
  bay.box(0.08, head - sill, 0.1, frame, 0, sill, 0);
  bay.box(2, 0.08, 0.1, frame, 0, (sill + head) / 2, 0);
  bay.box(2, head - sill, 0.02, pane, 0, sill, 0);
}
