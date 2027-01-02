// What the dressing of every generated map is made with. A Dresser finds places (walls, props, rooms), builds things
// there, and looks after the few things that move. Decor only: it never changes the grid.
import * as THREE from 'three';
import { bake } from '../bake.js';
import { CELL, SIDES } from '../level.js';
import { Kit, doorway, glass, glow, paint as flatPaint, placed, scatter, surface, windowBay } from './kit.js';
import { planMapDoors } from '../furniture/doors.js';

export { CELL, SIDES, THREE, glass, glow, placed, surface };

let dirt = null;
/** Blotches, scratches and speckle in greys, laid over every painted prop so none of them looks new. */
function grime() {
  if (dirt) return dirt;
  const canvas = document.createElement('canvas'), rand = scatter(8191); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#d4d2cc'; ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 26; i++) { const x = rand(0, 64), y = rand(0, 64), r = rand(5, 18), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(58,46,30,${rand(0.15, 0.5)})`); g.addColorStop(1, 'rgba(58,46,30,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 900; i++) { ctx.fillStyle = rand() < 0.6 ? `rgba(20,14,8,${rand(0.05, 0.3)})` : `rgba(255,250,235,${rand(0.04, 0.2)})`; ctx.fillRect(Math.floor(rand(0, 64)), Math.floor(rand(0, 64)), rand() < 0.1 ? 4 : 1, 1); }
  const g = ctx.createLinearGradient(0, 40, 0, 64); g.addColorStop(0, 'rgba(24,18,10,0)'); g.addColorStop(1, 'rgba(24,18,10,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 40, 64, 24);
  dirt = new THREE.CanvasTexture(canvas); dirt.colorSpace = THREE.SRGBColorSpace; dirt.magFilter = THREE.NearestFilter; dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping;
  return dirt;
}
const mixer = new THREE.Color(), hsl = {}, coats = new Map();
/** Painted, but faded and dirty. Anything lit, clear or cut like stone keeps its plain colour. */
export function paint(color, extra = {}) {
  if (extra.emissive || extra.transparent || extra.flatShading) return flatPaint(color, extra);
  const key = color + JSON.stringify(extra);
  if (!coats.has(key)) { mixer.setHex(color).getHSL(hsl); mixer.setHSL(hsl.h, hsl.s * 0.78, hsl.l * 0.98); coats.set(key, new THREE.MeshStandardMaterial({ roughness: 0.85, ...extra, color: mixer.getHex(), map: grime() })); }
  return coats.get(key);
}
export const metal = (color) => paint(color, { metalness: 0.35, roughness: 0.55 });

const SIDE = { '-1,0': 'n', '1,0': 's', '0,-1': 'w', '0,1': 'e' };
export const C = {
  steel: metal(0x8d9490), dark: metal(0x34383a), black: paint(0x141516), chrome: metal(0xb4bcbc), rust: paint(0x7a4528, { metalness: 0.2 }), brass: metal(0xa88842),
  wood: paint(0x76522f), darkWood: paint(0x43301f), paleWood: paint(0x9c7a4c), paper: paint(0xb8b094), white: paint(0xc4c6ba), cloth: paint(0x8f8a78), rubber: paint(0x1c1d1e),
  red: paint(0x9a3226), blue: paint(0x35597a), green: paint(0x47694a), yellow: paint(0xc09a30), teal: paint(0x4c7d74), rope: paint(0x97835a), stone: paint(0x6c6a64), bone: paint(0xc9c0a4),
};
const book = [0x7a3228, 0x2f4d6a, 0x4a5e3c, 0x8a6a34, 0x5a3f5c].map((c) => paint(c));

export class Dresser {
  constructor(world, root) {
    this.world = world; this.level = world.level; this.map = world.level.map; this.kit = new Kit(world, root);
    this.R = scatter(((this.map.seed ?? 1) * 977 + 31) % 2147483646 + 1);
    this.done = new Set();
    this.walls = new Set();
    world.atmosphereMoving = []; world.atmosphereLights = []; world.decorTicks = [];
    for (const [r, c, [dr, dc]] of this.map.scrawls) this.walls.add(`${r},${c},${dr},${dc}`);
    for (const f of this.level.find('F')) { const s = SIDES.find(([r, c]) => this.level.at(f.row + r, f.col + c).char === '#'); this.walls.add(`${f.row},${f.col},${s}`); }
    const spots = this.map.strays; // mirrors and the like get their walls first
    for (const { row, col, side } of spots ? [...spots.mirrors, spots.hearth, ...spots.water].filter(Boolean) : []) this.walls.add(`${row},${col},${side}`);
    for (const { row, col, side } of this.map.vents ?? []) this.walls.add(`${row},${col},${side}`);
    this.owner = new Map();
    for (const it of this.map.rooms) for (let r = it.at[0]; r <= it.at[2]; r++) for (let c = it.at[1]; c <= it.at[3]; c++) this.owner.set(this.level.at(r, c), it);
  }

  chance(p) { return this.R() < p; }
  pick(list) { return list[Math.min(list.length - 1, Math.floor(this.R() * list.length))]; }
  type(cell) { return this.owner.get(cell)?.type; }
  rooms(...types) { return this.map.rooms.filter((it) => types.includes(it.type)); }
  room(type) { return this.map.rooms.find((it) => it.type === type); }
  at(r, c) { return this.level.at(r, c); }
  tick(fn) { this.world.decorTicks.push(fn); }

  /** Cells of a kind of room, optionally only those showing one of `chars`. */
  cells(types, chars) {
    const list = [types].flat();
    return this.level.cells.filter((cell) => list.includes(this.type(cell)) && (!chars || chars.includes(cell.char)));
  }

  /** Water, pits and things that turn: solid from edge to edge whatever can be measured there. See hitboxes.js. */
  whole(cells) { for (const cell of cells) if (cell) (this.level.whole ??= new Set()).add(cell); }

  /** Visits each solid prop cell once: the map file decides what an '=' is, room by room. */
  props(chars, types, build) {
    for (const cell of this.cells(types, chars)) {
      if (this.done.has(cell)) continue;
      this.done.add(cell);
      build(this.kit.cell(cell.row, cell.col, this.along(cell)), cell);
    }
  }

  /** 0 if a run of the same prop carries on east-west, a quarter turn if it runs north-south. */
  along({ row, col, char }) {
    const same = (r, c) => this.at(r, c)?.char === char;
    return !(same(row, col - 1) || same(row, col + 1)) && (same(row - 1, col) || same(row + 1, col)) ? Math.PI / 2 : 0;
  }

  /** Free stretches of wall, one per cell side, shuffled. `gap` keeps them that many metres apart. */
  spots(types, { gap = 0, max = Infinity, floor = '.,*BO' } = {}) {
    const out = [];
    for (const cell of this.cells(types)) {
      if (!floor.includes(cell.char)) continue;
      for (const s of SIDES) if (this.at(cell.row + s[0], cell.col + s[1])?.char === '#' && !this.walls.has(`${cell.row},${cell.col},${s}`)) out.push([cell, s, this.R()]);
    }
    out.sort((a, b) => a[2] - b[2]);
    const kept = [];
    for (const [cell, s] of out) {
      if (kept.length >= max) break;
      if (gap && kept.some(([o]) => Math.hypot(o.x - cell.x, o.z - cell.z) < gap)) continue;
      kept.push([cell, s]);
    }
    return kept;
  }

  /** Hangs something on free walls and marks them used. */
  hang(types, options, build) {
    return this.spots(types, options).map(([cell, s], i) => {
      this.walls.add(`${cell.row},${cell.col},${s}`);
      const kit = this.kit.wall(cell.row, cell.col, SIDE[s]);
      build(kit, cell, i, s);
      return { cell, side: s, x: cell.x + s[1] * 0.98, y: cell.y, z: cell.z + s[0] * 0.98, yaw: Math.atan2(-s[1], -s[0]) };
    });
  }

  /** Loose things on open floor, out of the way of anything that matters. */
  litter(types, n, build, { gap = 2 } = {}) {
    const cells = this.cells(types, '.').map((c) => [c, this.R()]).sort((a, b) => a[1] - b[1]);
    const kept = [];
    for (const [cell] of cells) {
      if (kept.length >= n) break;
      if (kept.some((o) => Math.hypot(o.x - cell.x, o.z - cell.z) < gap)) continue;
      kept.push(cell);
      const kit = this.kit.at(cell.x + this.R(-0.5, 0.5), cell.y, cell.z + this.R(-0.5, 0.5), this.R(0, 6.28));
      kit.group.userData.loose = true; // walked through, so it is no part of any hitbox
      build(kit, cell);
    }
  }

  doors(styles, fallback) {
    this.doorPlans ??= planMapDoors(this.level);
    for (const d of this.map.doors) {
      const style = styles[d.type] ?? fallback;
      if (!style) continue;
      const plan = this.doorPlans.get(`${d.row},${d.col}`) ?? null;
      if (plan && style.leaf && plan.kind === 'swing') plan.leafMaterial = style.leaf;
      doorway(this.kit, d.row, d.col, d.axis, { frame: C.dark, ...style, plan, height: Math.min(2.4, this.at(d.row, d.col).top - this.at(d.row, d.col).y) });
    }
  }

  windows(style) {
    for (const w of this.map.windows) {
      const cell = this.at(w.row, w.col);
      if (cell.char !== '=') continue;
      this.done.add(cell);
      windowBay(this.kit, w.row, w.col, w.axis, { top: cell.sky ? 3 : cell.top - cell.y, frame: C.dark, ...style });
    }
  }

  /** Something that moves. Its meshes are merged on their own and then left alone. */
  mover(x, y, z, yaw, build) {
    const kit = this.kit.at(x, y, z, yaw);
    build(kit);
    bake(kit.group, []);
    this.world.atmosphereMoving.push(kit.group);
    return kit.group;
  }

  /** Many copies of a small shape whose places or colours change. */
  swarm(geometry, material, count, shadow = false) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count; mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = shadow;
    this.world.group.add(mesh);
    const dummy = new THREE.Object3D(), colour = new THREE.Color();
    return {
      mesh,
      put(i, x, y, z, { rx = 0, ry = 0, rz = 0, s = 1, sy = s, sx = s, sz = s } = {}) { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz, 'YXZ'); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.instanceMatrix.needsUpdate = true; },
      tint(i, hex, k = 1) { mesh.setColorAt(i, colour.setHex(hex).multiplyScalar(k)); mesh.instanceColor.needsUpdate = true; },
    };
  }

  /** Lamps under open sky need something to hang from. */
  posts(material = C.dark) {
    for (const cell of this.level.find('*')) {
      if (!cell.sky) continue;
      const h = Math.min(cell.top, cell.y + (cell.zone?.lamp ?? this.level.wallHeight)) - cell.y;
      const k = this.kit.at(cell.x, cell.y, cell.z);
      k.box(0.12, h + 0.12, 0.12, material, 0.85, 0, 0.85); k.box(1.25, 0.08, 0.08, material, 0.42, h, 0.42, { ry: Math.PI / 4 }); k.box(0.36, 0.1, 0.36, C.stone, 0.85, 0, 0.85);
    }
  }

  /** Rails and fences on '-' and '|' cells. */
  rails(types, post, bar, { heights = [0.5, 1], thick = 0.07, y = (cell) => cell.y } = {}) {
    for (const cell of this.cells(types, '-|')) {
      const k = this.kit.at(cell.x, y(cell), cell.z, cell.char === '|' ? Math.PI / 2 : 0);
      k.box(thick * 1.4, heights.at(-1) + 0.06, thick * 1.4, post, -1, 0, 0);
      for (const h of heights) k.box(2, thick, thick, bar, 0, h - thick, 0);
    }
  }

  /** Anything solid that no map claimed still has to be visible. */
  leftovers() {
    for (const cell of this.level.cells) {
      if (!'=%'.includes(cell.char) || this.done.has(cell)) continue;
      const k = this.kit.at(cell.x, cell.y, cell.z, this.R(-0.15, 0.15));
      if (cell.char === '=') { crate(k, 1.5, 0.9); } else { crate(k, 1.6, 1.2); k.box(1.2, 0.9, 1.2, C.wood, 0.1, 1.2, 0, { ry: 0.3 }); }
    }
  }
}

// ---------------------------------------------------------------- things that turn up in more than one map

export function crate(k, w = 1, h = 1) {
  k.box(w, h, w, C.wood);
  for (const s of [-1, 1]) { k.box(w + 0.04, 0.09, w + 0.04, C.darkWood, 0, s < 0 ? 0 : h - 0.09, 0); k.box(0.09, h, w + 0.04, C.darkWood, s * (w / 2 - 0.05), 0, 0); }
}
export function barrel(k, material = C.rust, h = 0.95, r = 0.32) {
  k.tube(r, r, h, material, 0, 0, 0, { sides: 9 });
  for (const y of [0.2, 0.7]) k.tube(r + 0.02, r + 0.02, 0.04, C.dark, 0, y * h, 0, { sides: 9 });
}
export function table(k, w, h, d, top = C.wood, legs = C.dark) {
  k.box(w, 0.06, d, top, 0, h - 0.06, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.06, h - 0.06, 0.06, legs, x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08));
}
export function chair(k, seat = C.wood, legs = C.dark) {
  k.box(0.42, 0.05, 0.42, seat, 0, 0.42, 0); k.box(0.42, 0.42, 0.04, seat, 0, 0.55, -0.2);
  for (const x of [-0.18, 0.18]) { k.box(0.035, 0.97, 0.035, legs, x, 0, -0.2); k.box(0.035, 0.42, 0.035, legs, x, 0, 0.18); }
}
/** Open racking, two metres wide. `fill` puts something on a shelf. */
export function rack(k, h, levels, post, board, fill, d = 0.9) {
  for (const x of [-0.95, 0.95]) for (const z of [-d / 2, d / 2]) k.box(0.07, h, 0.07, post, x, 0, z);
  for (let i = 0; i < levels; i++) { const y = 0.12 + (i * (h - 0.3)) / Math.max(1, levels - 1); k.box(1.94, 0.05, d, board, 0, y, 0); fill?.(k, y + 0.05, i); }
}
export function books(R, density = 0.9) {
  return (k, y) => { for (const z of [-0.2, 0.2]) for (let x = -0.85; x < 0.8; x += 0.28) if (R() < density) k.box(0.24, R(0.2, 0.32), 0.22, book[Math.floor(R(0, 4.99))], x + 0.12, y, z); };
}
export function boxes(R, density = 0.75, max = 0.42) {
  const kinds = [C.paleWood, C.paper, C.wood, C.rust];
  return (k, y) => { for (const x of [-0.6, 0.02, 0.62]) if (R() < density) k.box(R(0.36, 0.54), R(0.2, max), R(0.4, 0.7), kinds[Math.floor(R(0, 3.99))], x, y, R(-0.08, 0.08), { ry: R(-0.12, 0.12) }); };
}
export function pipeRun(D, types, { y = 2.4, r = 0.08, material = C.rust, colour = null, every = 1 } = {}) {
  for (const [cell, s] of D.spots(types, { floor: '.,*BOFMSNA' })) {
    if ((cell.row + cell.col) % every) continue;
    const k = D.kit.wall(cell.row, cell.col, SIDE[s]);
    const h = Math.min(y, cell.top - cell.y - 0.25);
    k.tube(r, r, 2, material, 0, h, 0.18, { rz: Math.PI / 2, sides: 6 });
    if (colour) k.tube(r * 0.6, r * 0.6, 2, colour, 0, h - 0.22, 0.14, { rz: Math.PI / 2, sides: 5 });
    if ((cell.row * 3 + cell.col) % 3 === 0) k.box(0.05, 0.34, 0.2, C.dark, 0.3, h - 0.24, 0.1);
  }
}
/** A dark stain of a puddle that catches the light. */
const wet = paint(0x1a2422, { roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.7, depthWrite: false });
export function puddle(k, size = 1) { k.mesh(new THREE.CircleGeometry(size, 9), wet, 0, 0.02, 0, { rx: -Math.PI / 2, shadow: false }).scale.set(1, 0.7, 1); }
export function papers(k, R) { for (let i = 0; i < 4; i++) k.sheet(0.21, 0.3, C.paper, R(-0.6, 0.6), 0.016 + i * 0.002, R(-0.6, 0.6), R(0, 6)); }
export function stool(k, top = C.red) { k.tube(0.18, 0.18, 0.06, top, 0, 0.5, 0); k.tube(0.03, 0.03, 0.5, C.steel); k.tube(0.16, 0.18, 0.03, C.steel); }
export const near = (monster, x, z, range) => Math.max(0, 1 - Math.hypot(monster.x - x, monster.z - z) / range);

/** A tuft of grass: five bent blades, seen from either side. */
export const tuft = (() => { let g = null; return () => { if (g) return g; g = new THREE.BufferGeometry(); const v = [], n = []; for (let i = 0; i < 5; i++) { const a = i * 2.4, x = Math.cos(a), z = Math.sin(a), h = 0.35 + (i % 3) * 0.13; v.push(x * 0.05 - z * 0.035, 0, z * 0.05 + x * 0.035, x * 0.05 + z * 0.035, 0, z * 0.05 - x * 0.035, x * 0.24, h, z * 0.24); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(30), 2)); return g; }; })();
let silver = null;
/** Old mirror glass: no true reflection, just a cold sheen with the silvering gone in places. */
export function mirrorGlass() {
  if (silver) return silver;
  const canvas = document.createElement('canvas'), rand = scatter(555); canvas.width = 64; canvas.height = 96; const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 64, 96); for (const [t, c] of [[0, '#8fa4ac'], [0.3, '#c4d4d8'], [0.42, '#5f747c'], [0.7, '#9cb0b6'], [1, '#46565e']]) g.addColorStop(t, c); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 96);
  for (let i = 0; i < 60; i++) { const edge = rand() < 0.7; ctx.fillStyle = `rgba(24,20,14,${rand(0.2, 0.7)})`; ctx.fillRect(edge ? (rand() < 0.5 ? rand(0, 7) : rand(57, 64)) : rand(0, 64), rand(0, 96), rand(1, 4), rand(1, 5)); }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter;
  return (silver = new THREE.MeshStandardMaterial({ map, roughness: 0.08, metalness: 0.55, emissive: 0x9fb8c0, emissiveMap: map, emissiveIntensity: 0.16 }));
}
/** The things the Strays need, in every map: mirrors, a stove, troughs of water, high perches and somewhere to hide a body. */
export function strayProps(D) {
  const { strays } = D.map; if (!strays) return;
  const on = (q) => D.kit.wall(q.row, q.col, SIDE[q.side]);
  for (const q of strays.mirrors) { const k = on(q); k.box(0.96, 1.66, 0.07, C.darkWood, 0, 0.62, 0.04); k.mesh(new THREE.PlaneGeometry(0.8, 1.5), mirrorGlass(), 0, 1.45, 0.082, { shadow: false }); k.box(0.3, 0.1, 0.06, C.brass, 0, 2.26, 0.05); }
  if (strays.hearth) { const k = on(strays.hearth); k.box(1.1, 0.12, 0.8, C.stone, 0, 0, 0.4); k.box(0.8, 0.85, 0.55, C.black, 0, 0.14, 0.32); k.box(0.42, 0.34, 0.03, glow(0xff7024, 2.2), 0, 0.34, 0.605); for (const x of [-0.12, 0, 0.12]) k.box(0.025, 0.34, 0.03, C.black, x, 0.34, 0.625); k.tube(0.09, 0.09, 1.5, C.dark, 0, 0.98, 0.2); k.box(0.94, 0.05, 0.65, C.dark, 0, 0.98, 0.32); k.tube(0.1, 0.08, 0.05, C.bone, 0.25, 1.03, 0.35); }
  for (const q of strays.water) { const k = on(q); k.box(1.5, 0.62, 0.66, C.stone, 0, 0, 0.34); k.box(1.28, 0.03, 0.46, paint(0x16343a, { roughness: 0.04, metalness: 0.4, transparent: true, opacity: 0.95 }), 0, 0.6, 0.34); k.box(0.06, 0.8, 0.06, C.rust, 0, 0.5, 0.06); k.box(0.05, 0.05, 0.26, C.rust, 0, 1.24, 0.18); }
  for (const q of strays.perches) {
    const c = D.at(q.row, q.col), h = c.sky ? 4.6 : Math.min(6, c.top - c.y), k = D.kit.at(c.x, c.y, c.z);
    if (c.sky) { k.box(0.16, h, 0.16, C.darkWood, 0.92, 0, 0.92); k.box(1.9, 0.14, 0.14, C.darkWood, 0.1, h - 0.2, 0.92); k.box(0.8, 0.06, 0.5, C.wood, 0.3, h - 0.05, 0.92); } else if (h > 3.5) k.box(2, 0.2, 0.22, C.darkWood, 0, h - 0.5, 0); else { k.box(1.1, 0.05, 1.1, C.darkWood, 0, h - 0.045, 0); k.box(0.92, 0.055, 0.92, C.black, 0, h - 0.05, 0); }
    k.box(0.015, 0.7, 0.015, C.rope, 0, h - 0.9, c.sky ? 0.92 : 0);
  }
  for (const q of strays.bodies) { const c = D.at(q.row, q.col), s = SIDES.filter(([a, b]) => D.level.blocksMovement(D.at(q.row + a, q.col + b))), k = D.kit.at(c.x + (s[0]?.[1] ?? 0) * 0.5, c.y, c.z + (s[0]?.[0] ?? 0) * 0.5, s[0]?.[1] ? 0 : Math.PI / 2); for (const [z, w, h] of [[-0.55, 0.5, 0.16], [0, 0.62, 0.24], [0.5, 0.46, 0.14]]) k.box(w, h, 0.62, C.cloth, D.R(-0.06, 0.06), 0, z, { ry: D.R(-0.2, 0.2), rz: D.R(-0.08, 0.08) }); }
}
const PINE = { trunk: null };
/** Every 'T' that anyone could see, as instances: a trunk and three skirts of needles, or bare and dead. */
export function pines(D, { snow = false, dead = 0.12, reach = 2, scale = 1 } = {}) {
  PINE.trunk ??= new THREE.CylinderGeometry(0.1, 0.24, 1, 5, 1, true); PINE.skirt ??= new THREE.ConeGeometry(1, 1, 6, 1, true); PINE.branch ??= new THREE.CylinderGeometry(0.02, 0.05, 1, 4);
  const trunks = [], skirts = [], tops = [], branches = [];
  const { level } = D;
  for (const cell of level.find('T')) {
    let seen = false;
    for (let r = -reach; r <= reach && !seen; r++) for (let c = -reach; c <= reach; c++) { const n = level.at(cell.row + r, cell.col + c); if (n && cell.col + c >= 0 && cell.col + c < level.cols && !'T#^v<>'.includes(n.char)) { seen = true; break; } }
    if (!seen) continue;
    const h = D.R(5.2, 8.6) * scale, x = cell.x + D.R(-0.35, 0.35), z = cell.z + D.R(-0.35, 0.35), y = cell.y;
    trunks.push(placed(x, y + h * 0.42, z, D.R(0, 6), h * 0.17, h * 0.86, h * 0.17));
    if (D.chance(dead)) { for (let i = 0; i < 5; i++) { const m = new THREE.Object3D(); m.position.set(x, y + h * D.R(0.35, 0.8), z); m.rotation.set(D.R(0.7, 1.3), D.R(0, 6.28), 0, 'YXZ'); m.scale.set(1, D.R(1, 2), 1); m.translateY(m.scale.y / 2); m.updateMatrix(); branches.push(m.matrix.clone()); } continue; }
    for (const [f, w, t] of [[0.36, 1.45, 0.36], [0.58, 1.15, 0.34], [0.82, 0.75, 0.34]]) (snow && f > 0.5 ? tops : skirts).push(placed(x, y + h * f, z, D.R(0, 6), w * scale * D.R(0.9, 1.1), h * t, w * scale));
  }
  const kit = D.kit;
  kit.many(PINE.trunk, paint(0x41301f), trunks); kit.many(PINE.branch, paint(0x3a3026), branches, false);
  const needles = (c) => paint(c, { side: THREE.DoubleSide, roughness: 1 });
  kit.many(PINE.skirt, needles(snow ? 0x3a4d46 : 0x24392a), skirts); kit.many(PINE.skirt, needles(0xb4c2cc), tops);
}
/** Caps and corner posts for the one-cell sheds that hold a locker outdoors. */
export function huts(D, roof = C.darkWood, trim = C.wood) {
  for (const [r, c] of D.map.extra.huts ?? []) {
    const cell = D.at(r, c), top = Math.max(3.05, cell.zone?.outerTop ?? 2.8), k = D.kit.at(cell.x, cell.y, cell.z);
    k.box(2.4, 0.14, 2.4, roof, 0, top, 0); k.box(1.5, 0.12, 2.5, roof, 0, top + 0.14, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.14, top, 0.14, trim, x * 0.99, 0, z * 0.99);
  }
}
