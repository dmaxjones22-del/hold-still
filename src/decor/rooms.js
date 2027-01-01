// Furniture and warnings for the rooms that maps/gen/grow.js adds. PROPS builds one prop on one cell; WARNINGS are each
// map's own sign that something is close, for the floors its hand-made dressing does not reach.
import * as THREE from 'three';
import { ROOMS } from '../maps/gen/roomKinds.js';
import { nightSky } from './sky.js';
import { figure, mannequin, statue } from './posed.js';
import { C, SIDES, barrel, books, boxes, chair, crate, glass, glow, mirrorGlass, near, paint, papers, pipeRun, puddle, rack, stool, surface, table } from './toolkit.js';

const hay = paint(0xa88a40), leaf = paint(0x465a30), snow = paint(0xc4d0da, { flatShading: true }), rock = paint(0x5c5a54, { flatShading: true }), pumpkin = paint(0xb0662a), black = C.black;
const legs = (k, w, d, h, m = C.dark) => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.07, h, 0.07, m, x * (w / 2 - 0.06), 0, z * (d / 2 - 0.06)); };
const skull = (k, x, y, z) => { k.ball(0.13, C.bone, x, y, z); k.box(0.03, 0.04, 0.03, black, x - 0.045, y, z + 0.11); k.box(0.03, 0.04, 0.03, black, x + 0.045, y, z + 0.11); };
const dial = (k, x, y, z, r = 0.16) => k.tube(r, r, 0.05, C.paper, x, y, z, { rx: Math.PI / 2, sides: 10 });

/** (k, R, i, D, cell): draws round the middle of a cell, facing south. */
export const PROPS = {
  trolley(k, R) { k.box(1.1, 0.06, 0.6, C.steel, 0, 0.8, 0); k.box(1.1, 0.05, 0.6, C.steel, 0, 0.25, 0); legs(k, 1.1, 0.6, 0.8); for (let i = 0; i < 4; i++) k.box(0.2, R(0.1, 0.3), 0.2, [C.paper, C.cloth, C.red][i % 3], -0.4 + i * 0.26, 0.86, R(-0.15, 0.15)); },
  cabinet(k) { k.box(1.3, 2, 0.6, C.wood); for (const x of [-0.32, 0.32]) { k.box(0.6, 1.8, 0.03, C.darkWood, x, 0.1, 0.31); k.ball(0.03, C.brass, x * 0.3, 1, 0.35); } },
  crates(k, R) { crate(k, 1.1, 0.8); k.box(0.7, 0.5, 0.7, C.paleWood, R(-0.15, 0.15), 0.8, 0, { ry: R(-0.4, 0.4) }); },
  crateStack(k, R) { crate(k, 1.6, 1.1); crate(k.at(R(-0.1, 0.1), 1.1, 0, 0.1), 1.3, 0.9); k.box(0.7, 0.4, 0.6, C.paper, 0, 2, 0); },
  rack(k, R) { rack(k, 2.2, 4, C.dark, C.wood, boxes(R, 0.8)); },
  pump(k) { k.box(1.4, 0.3, 1, C.stone); k.tube(0.4, 0.4, 1, C.green, 0, 0.75, 0, { rz: Math.PI / 2 }); k.tube(0.14, 0.14, 0.9, C.rust, 0.4, 0.8, 0); dial(k, -0.2, 1.25, 0.1); },
  tank(k) { k.tube(0.8, 0.8, 2.1, C.rust, 0, 0.1, 0, { sides: 12 }); for (const y of [0.4, 1.1, 1.8]) k.tube(0.83, 0.83, 0.07, C.dark, 0, y, 0, { sides: 12 }); k.tube(0.1, 0.1, 0.8, C.steel, 0.3, 2.2, 0); dial(k, 0, 1.45, 0.83); },
  coal(k, R) { for (let i = 0; i < 7; i++) k.ball(R(0.2, 0.42), paint(0x1a1a1c, { flatShading: true }), R(-0.6, 0.6), R(0.05, 0.3), R(-0.6, 0.6)); k.box(0.05, 1.1, 0.05, C.wood, 0.5, 0.1, 0.3, { rz: 0.5 }); },
  props(k) { for (const x of [-0.75, 0.75]) k.box(0.22, 2.7, 0.22, C.darkWood, x, 0, 0); k.box(1.9, 0.24, 0.26, C.wood, 0, 2.5, 0); k.box(0.12, 1.2, 0.12, C.wood, -0.45, 1.75, 0, { rz: -0.8 }); k.box(0.12, 1.2, 0.12, C.wood, 0.45, 1.75, 0, { rz: 0.8 }); k.box(1.5, 0.9, 0.12, C.darkWood, 0, 0, 0); },
  valve(k) { k.tube(0.16, 0.16, 1.8, C.rust, 0, 0.45, 0, { rz: Math.PI / 2 }); k.box(0.5, 0.5, 0.5, C.dark, 0, 0.2, 0); k.mesh(new THREE.TorusGeometry(0.3, 0.045, 5, 12), C.red, 0, 0.98, 0, { rx: Math.PI / 2 }); k.tube(0.03, 0.03, 0.4, C.steel, 0, 0.62, 0); },
  puddle(k, R) { k.tube(0.95, 1, 0.24, C.stone, 0, 0, 0, { sides: 12 }); k.tube(0.82, 0.82, 0.02, paint(0x10262a, { roughness: 0.04, metalness: 0.4 }), 0, 0.23, 0, { sides: 12 }); k.ball(0.1, rock, R(-0.4, 0.4), 0.26, 0.3); },
  column(k, R, i, D, cell) { const h = Math.min(3.6, cell.top - cell.y); k.box(0.86, h, 0.86, C.stone); k.box(1.04, 0.3, 1.04, C.stone); k.box(1.04, 0.24, 1.04, C.stone, 0, h - 0.24, 0); },
  bones(k, R) { for (let i = 0; i < 9; i++) k.box(0.06, 0.06, R(0.3, 0.6), C.bone, R(-0.5, 0.5), R(0, 0.3), R(-0.5, 0.5), { ry: R(0, 3), rx: R(-0.3, 0.3) }); for (let i = 0; i < 3; i++) skull(k, R(-0.4, 0.4), R(0.15, 0.35), R(-0.3, 0.4)); },
  boneshelf(k, R) { rack(k, 2.1, 4, C.stone, C.stone, (s, y) => { for (let x = -0.75; x < 0.8; x += 0.3) if (R() < 0.8) skull(s, x, y + 0.13, 0.15); }, 0.6); },
  bucket(k) { k.tube(0.22, 0.17, 0.34, C.steel, 0.3, 0, 0.2); k.box(0.9, 0.42, 0.5, C.wood, -0.2, 0, -0.4); },
  bars(k) { for (let x = -0.95; x <= 0.96; x += 0.19) k.tube(0.022, 0.022, 2.4, C.dark, x, 0, 0, { sides: 5 }); for (const y of [0.2, 1.2, 2.3]) k.box(1.96, 0.07, 0.07, C.rust, 0, y, 0); },
  basket(k, R) { k.box(1.1, 0.65, 0.7, C.rope); for (let i = 0; i < 4; i++) k.box(R(0.3, 0.6), 0.14, 0.5, i % 2 ? C.cloth : C.white, R(-0.2, 0.2), 0.6 + i * 0.08, 0, { ry: R(-0.4, 0.4) }); },
  washer(k) { k.box(1.3, 1.6, 1, C.white); k.tube(0.42, 0.42, 0.08, C.chrome, 0, 0.85, 0.52, { rx: Math.PI / 2, sides: 12 }); k.tube(0.32, 0.32, 0.1, black, 0, 0.85, 0.53, { rx: Math.PI / 2, sides: 12 }); },
  bench(k, R) { k.box(1.8, 0.1, 0.9, C.wood, 0, 0.8, 0); legs(k, 1.8, 0.9, 0.8, C.darkWood); k.box(0.3, 0.2, 0.25, C.dark, 0.6, 0.9, 0); for (let i = 0; i < 4; i++) k.box(0.05, 0.05, R(0.2, 0.45), C.steel, -0.6 + i * 0.28, 0.9, 0, { ry: R(-0.8, 0.8) }); },
  toolwall(k, R) { k.box(1.8, 2, 0.12, C.wood, 0, 0.2, 0); for (let i = 0; i < 9; i++) k.box(0.06, R(0.3, 0.6), 0.06, i % 2 ? C.steel : C.rust, -0.75 + (i % 5) * 0.38, i > 4 ? 0.6 : 1.4, 0.1); for (const x of [-0.8, 0.8]) k.box(0.1, 0.3, 0.6, C.darkWood, x, 0, 0); },
  papers(k, R) { k.box(0.7, 0.5, 0.5, C.paper, 0, 0, 0); k.box(0.6, 0.4, 0.45, C.paleWood, 0.1, 0.5, 0, { ry: 0.3 }); papers(k, R); },
  files(k) { for (const x of [-0.5, 0, 0.5]) { k.box(0.48, 1.4, 0.65, C.steel, x, 0, 0); for (const y of [0.1, 0.42, 0.74, 1.06]) { k.box(0.42, 0.28, 0.02, C.dark, x, y, 0.33); k.box(0.14, 0.03, 0.04, C.chrome, x, y + 0.17, 0.35); } } },
  barrel(k) { barrel(k, C.wood, 1, 0.42); barrel(k.at(0.65, 0, 0.35), C.wood, 0.9, 0.36); },
  wine(k) { k.box(1.9, 2.1, 0.6, C.darkWood); for (let y = 0.2; y < 2; y += 0.3) for (let x = -0.75; x < 0.8; x += 0.3) k.tube(0.05, 0.08, 0.3, C.green, x, y + 0.05, 0.25, { rx: Math.PI / 2, sides: 6 }); },
  sacks(k, R) { for (const [x, y, z] of [[-0.35, 0, 0], [0.35, 0, 0.05], [0, 0, 0.45], [0, 0.42, 0.1]]) k.mesh(new THREE.IcosahedronGeometry(0.4, 1), C.cloth, x, y + 0.28, z, { ry: R(0, 3) }).scale.set(1, 0.75, 0.8); },
  jars(k, R) { rack(k, 2.1, 5, C.darkWood, C.wood, (s, y) => { for (let x = -0.8; x < 0.85; x += 0.22) if (R() < 0.85) s.tube(0.08, 0.08, R(0.14, 0.24), [C.red, C.green, C.brass, C.bone][Math.floor(R(0, 3.9))], x, y, 0, { sides: 6 }); }, 0.6); },
  boilerpot(k) { k.tube(0.75, 0.6, 1.2, C.brass, 0, 0.5, 0, { sides: 12 }); k.tube(0.1, 0.7, 0.6, C.brass, 0, 1.7, 0, { sides: 12 }); k.tube(0.06, 0.06, 1.2, C.brass, 0.5, 2.2, 0, { rz: 1.2 }); k.box(1.2, 0.5, 1.2, C.stone); k.box(0.4, 0.2, 0.05, glow(0xff6a20, 1.8), 0, 0.15, 0.62); },
  tomb(k, R) { k.box(1.1, 0.75, 1.9, C.stone); k.box(1.25, 0.14, 2, C.stone, R(-0.12, 0.12), 0.75, 0, { ry: R(-0.12, 0.12) }); k.box(0.12, 0.03, 1, C.dark, 0, 0.9, 0); k.box(0.6, 0.03, 0.12, C.dark, 0, 0.9, -0.2); },
  angel(k, R, i) { k.box(0.9, 0.5, 0.9, C.stone); statue(k.at(0, 0.5, 0), i % 6, R() < 0.35); },
  pew(k) { k.box(1.9, 0.08, 0.45, C.wood, 0, 0.42, 0); k.box(1.9, 0.95, 0.07, C.wood, 0, 0, 0.25); for (const x of [-0.92, 0.92]) k.box(0.08, 0.9, 0.55, C.darkWood, x, 0, 0); },
  altar(k) { k.box(1.8, 1, 0.8, C.stone); k.box(1.9, 0.05, 0.95, C.cloth, 0, 1, 0); k.box(0.1, 1, 0.08, C.brass, 0, 1.05, -0.2); k.box(0.55, 0.1, 0.08, C.brass, 0, 1.65, -0.2); for (const x of [-0.7, -0.45, 0.45, 0.7]) { k.tube(0.04, 0.05, 0.24, C.bone, x, 1.05, 0); k.ball(0.04, glow(0xffb050, 3), x, 1.34, 0); } },
  rubble(k, R) { for (let i = 0; i < 6; i++) k.ball(R(0.2, 0.45), rock, R(-0.6, 0.6), R(0.05, 0.25), R(-0.6, 0.6), { ry: R(0, 3) }); },
  rubbleheap(k, R) { for (let i = 0; i < 12; i++) k.ball(R(0.35, 0.7), rock, R(-0.6, 0.6), R(0.1, 1.9) * (1 - i / 20), R(-0.6, 0.6), { ry: R(0, 3) }); k.box(0.1, 2.4, 0.1, C.rust, 0.2, 0.4, 0, { rz: 0.5 }); },
  cart(k, R) { k.box(1.1, 0.7, 1.5, C.rust, 0, 0.35, 0); k.box(0.95, 0.05, 1.35, black, 0, 1.02, 0); for (const x of [-0.45, 0.45]) for (const z of [-0.5, 0.5]) k.tube(0.2, 0.2, 0.08, C.dark, x, 0.2, z, { rz: Math.PI / 2 }); for (let i = 0; i < 5; i++) k.ball(0.22, rock, R(-0.3, 0.3), 1.08, R(-0.5, 0.5)); for (const x of [-0.45, 0.45]) k.box(0.06, 0.06, 2, C.steel, x, 0, 0); },
  powder(k) { for (const [x, z] of [[-0.4, -0.2], [0.4, -0.2], [0, 0.4]]) { barrel(k.at(x, 0, z), C.red, 0.8, 0.3); k.box(0.3, 0.16, 0.01, C.paper, x, 0.35, z + 0.31); } },
  crystal(k, R) { for (let i = 0; i < 7; i++) k.mesh(new THREE.ConeGeometry(R(0.1, 0.22), R(0.7, 1.5), 5), glow([0x5a9ab0, 0x7a6ab8][i % 2], 0.55), R(-0.5, 0.5), 0.5, R(-0.5, 0.5), { rx: R(-0.5, 0.5), rz: R(-0.5, 0.5) }); k.ball(0.5, rock, 0, 0.1, 0); },
  stalagmite(k, R, i, D, cell) { const h = Math.min(3, cell.top - cell.y); k.mesh(new THREE.ConeGeometry(0.75, h * 0.72, 7), rock, 0, h * 0.36, 0); k.mesh(new THREE.ConeGeometry(0.4, 1.2, 6), rock, 0.55, 0.6, 0.3); k.mesh(new THREE.ConeGeometry(0.6, h * 0.45, 7), rock, 0, h - h * 0.22, 0, { rx: Math.PI }); },
  winch(k) { for (const x of [-0.8, 0.8]) k.box(0.2, 2.2, 0.8, C.wood, x, 0, 0); k.tube(0.4, 0.4, 1.4, C.rope, 0, 1.2, 0, { rz: Math.PI / 2, sides: 10 }); for (const x of [-0.72, 0.72]) k.tube(0.6, 0.6, 0.08, C.rust, x, 1.2, 0, { rz: Math.PI / 2, sides: 12 }); },
  table(k, R) { table(k, 1.6, 0.76, 0.9, C.wood, C.darkWood); for (const z of [-0.72, 0.72]) stool(k.at(R(-0.4, 0.4), 0, z)); for (let i = 0; i < 3; i++) k.tube(0.07, 0.06, 0.12, C.white, R(-0.6, 0.6), 0.76, R(-0.3, 0.3)); },
  rocks(k, R) { for (let i = 0; i < 5; i++) k.ball(R(0.3, 0.6), rock, R(-0.5, 0.5), R(0, 0.3), R(-0.5, 0.5), { ry: R(0, 3) }); },
  boat(k) { const hull = k.mesh(new THREE.CylinderGeometry(0.85, 0.35, 0.8, 8, 1, true), C.teal, 0, 0.45, 0); hull.scale.set(0.85, 1, 1.15); hull.material.side = THREE.DoubleSide; for (const z of [-0.4, 0.3]) k.box(1.3, 0.05, 0.25, C.wood, 0, 0.6, z); k.box(0.06, 1.9, 0.06, C.wood, 0.3, 0.6, 0, { rz: 0.5 }); k.box(0.2, 0.4, 1.7, C.darkWood, 0, 0, 0); },
  lobster(k, R) { for (const [x, y] of [[-0.4, 0], [0.4, 0], [0, 0.45]]) { k.box(0.7, 0.05, 0.6, C.wood, x, y, 0); for (const a of [-0.3, 0, 0.3]) k.mesh(new THREE.TorusGeometry(0.3, 0.02, 4, 8, Math.PI), C.rope, x, y + 0.05, a); } k.ball(0.16, C.red, R(-0.4, 0.4), 0.15, 0.6); },
  planks(k, R) { for (let i = 0; i < 6; i++) k.box(0.24, 0.08, R(1, 1.8), C.darkWood, R(-0.4, 0.4), i * 0.08, R(-0.1, 0.1), { ry: R(-0.5, 0.5) }); },
  relay(k, R) { k.box(1.7, 2.1, 0.8, C.steel); for (let y = 0.3; y < 1.9; y += 0.3) for (const x of [-0.6, -0.2, 0.2, 0.6]) if (R() < 0.7) k.box(0.05, 0.05, 0.02, glow([0x40c060, 0xd04020, 0xd0a030][Math.floor(R(0, 2.9))], 1.6), x, y, 0.41); },
  console(k, R) { k.box(1.8, 0.85, 0.8, C.steel); k.box(1.8, 0.4, 0.25, C.dark, 0, 0.85, -0.25); for (let x = -0.7; x < 0.8; x += 0.28) dial(k, x, 1.05, -0.1, 0.1); for (let i = 0; i < 6; i++) k.box(0.06, 0.05, 0.06, [C.red, C.yellow, C.green][i % 3], R(-0.7, 0.7), 0.85, R(0, 0.3)); },
  desk(k, R) { table(k, 1.2, 0.72, 0.6, C.wood, C.dark); chair(k.at(R(-0.1, 0.1), 0, 0.62, Math.PI + R(-0.4, 0.4)), C.wood); k.box(0.3, 0.04, 0.22, [C.red, C.blue, C.green][Math.floor(R(0, 2.9))], R(-0.3, 0.3), 0.72, 0); },
  labbench(k, R) { k.box(1.8, 0.85, 0.8, C.darkWood); k.box(1.9, 0.05, 0.9, black, 0, 0.85, 0); for (let i = 0; i < 5; i++) k.tube(0.03, R(0.06, 0.12), R(0.16, 0.34), glass([0x70b080, 0xb09050, 0x8090c0][i % 3], 0.5), -0.7 + i * 0.32, 0.9, R(-0.2, 0.2)); k.tube(0.03, 0.03, 0.6, C.chrome, 0.75, 0.9, 0); },
  skeleton(k, R, i) { k.tube(0.3, 0.32, 0.06, C.darkWood); k.tube(0.02, 0.02, 1.9, C.steel, 0, 0.05, -0.12); figure(k, C.bone, i % 4); },
  easel(k, R) { for (const x of [-0.35, 0.35]) k.box(0.06, 1.7, 0.06, C.wood, x, 0, 0, { rz: -x * 0.25 }); k.box(0.9, 0.7, 0.05, C.paper, 0, 0.8, 0.05); k.box(R(0.2, 0.6), 0.36, 0.01, [C.red, black, C.blue][Math.floor(R(0, 2.9))], R(-0.1, 0.1), 0.95, 0.085); stool(k.at(0, 0, 0.7)); },
  sofa(k, R, i) { const m = [C.red, C.green, C.blue][i % 3]; k.box(1.8, 0.42, 0.85, m); k.box(1.8, 0.95, 0.2, m, 0, 0, -0.42); for (const x of [-0.9, 0.9]) k.box(0.18, 0.62, 0.85, m, x); },
  lockers(k) { for (const x of [-0.63, -0.21, 0.21, 0.63]) { k.box(0.4, 1.9, 0.5, C.teal, x, 0, 0); for (const y of [1.45, 1.55, 1.65]) k.box(0.24, 0.03, 0.02, black, x, y, 0.255); } },
  sewing(k) { table(k, 1.2, 0.72, 0.6, C.wood, C.rust); k.box(0.45, 0.08, 0.2, black, 0, 0.72, 0); k.box(0.08, 0.3, 0.1, black, 0.18, 0.76, 0); k.box(0.42, 0.08, 0.1, black, 0, 1.02, 0); k.box(0.6, 0.02, 0.5, C.red, -0.25, 0.73, 0.1); },
  mannequin(k, R, i) { mannequin(k, i % 6, [C.cloth, C.blue, C.red, C.green][i % 4]); },
  bench2(k) { k.box(1.8, 0.08, 0.4, C.wood, 0, 0.42, 0); for (const x of [-0.75, 0.75]) k.box(0.08, 0.42, 0.36, C.dark, x, 0, 0); },
  books(k, R) { rack(k, 2.2, 5, C.darkWood, C.wood, books(R, 0.85), 0.6); },
  nightstand(k) { k.box(0.5, 0.6, 0.45, C.wood); k.tube(0.1, 0.16, 0.2, C.cloth, 0, 0.8, 0); k.tube(0.03, 0.05, 0.22, C.brass, 0, 0.6, 0); },
  wardrobe(k) { k.box(1.5, 2.1, 0.75, C.darkWood); k.box(0.03, 1.8, 0.03, black, 0, 0.15, 0.38); k.box(1.6, 0.12, 0.85, C.wood, 0, 2.1, 0); for (const x of [-0.1, 0.1]) k.ball(0.035, C.brass, x, 1.1, 0.41); },
  stove(k, R) { k.box(1.6, 0.88, 0.7, C.white); k.box(1.64, 0.05, 0.75, black, 0, 0.88, 0); k.box(0.6, 0.4, 0.02, C.dark, -0.35, 0.25, 0.36); for (const x of [-0.45, 0.3]) k.tube(0.18, 0.16, R(0.15, 0.3), C.steel, x, 0.93, 0); },
  fridge(k) { k.box(0.95, 1.85, 0.85, C.white); k.box(0.03, 0.7, 0.05, C.chrome, 0.34, 0.8, 0.45); k.box(0.97, 0.03, 0.02, black, 0, 1.35, 0.43); },
  bathtub(k) { k.box(0.95, 0.6, 1.8, C.white, 0, 0.1, 0); k.box(0.75, 0.03, 1.55, paint(0x2a3a38, { roughness: 0.1 }), 0, 0.66, 0); for (const x of [-0.35, 0.35]) k.box(0.05, 0.3, 0.05, C.chrome, x * 0.4, 0.7, -0.85); },
  screen(k) { for (const [x, a] of [[-0.62, 0.35], [0, -0.35], [0.62, 0.35]]) { k.box(0.64, 1.6, 0.03, C.cloth, x, 0.2, 0, { ry: a }); k.box(0.04, 1.8, 0.04, C.chrome, x - 0.31, 0, 0); } },
  tv(k) { k.box(1.2, 0.5, 0.5, C.darkWood); k.box(0.8, 0.62, 0.5, black, 0, 0.5, 0); k.box(0.62, 0.46, 0.02, glow(0x6a8a98, 0.6), 0, 0.58, 0.26); for (const s of [-1, 1]) k.box(0.02, 0.6, 0.02, C.chrome, s * 0.15, 1.1, 0, { rz: s * -0.4 }); },
  toybox(k, R) { k.box(1, 0.5, 0.6, C.blue); for (let i = 0; i < 7; i++) k.box(0.2, 0.2, 0.2, [C.red, C.yellow, C.green][i % 3], R(-0.4, 0.4), 0.42 + R(0, 0.2), R(-0.2, 0.2), { ry: R(0, 3), rx: R(0, 1) }); k.ball(0.18, C.rope, 0.55, 0.18, 0.45); k.ball(0.12, C.rope, 0.55, 0.44, 0.45); },
  dollhouse(k) { k.box(1.2, 0.4, 0.6, C.wood); k.box(1.1, 0.9, 0.5, C.white, 0, 0.4, 0); for (const s of [-1, 1]) k.box(0.75, 0.06, 0.6, C.red, s * 0.28, 1.45, 0, { rz: -s * 0.6 }); for (const x of [-0.3, 0.3]) for (const y of [0.5, 0.92]) k.box(0.3, 0.28, 0.02, glow(0xd8a850, 0.5), x, y, 0.255); },
  trunk(k, R) { k.box(1.1, 0.55, 0.6, C.darkWood); k.box(1.14, 0.2, 0.64, C.wood, 0, 0.55, 0); for (const x of [-0.4, 0.4]) k.box(0.08, 0.78, 0.66, C.brass, x, 0, 0); if (R() < 0.5) k.box(0.7, 0.35, 0.4, C.red, 0, 0.75, 0, { ry: 0.2 }); },
  chair2(k) { k.box(0.6, 0.5, 0.6, C.steel); k.box(0.6, 0.9, 0.12, C.cloth, 0, 0.5, -0.28); for (const x of [-0.36, 0.36]) { k.box(0.1, 0.1, 0.55, C.wood, x, 0.8, 0); k.box(0.16, 0.05, 0.08, C.rubber, x, 0.9, 0.15); } k.tube(0.16, 0.18, 0.12, C.steel, 0, 1.5, -0.2); k.box(0.02, 0.8, 0.02, C.red, 0.1, 1.6, -0.25); },
  slab(k, R) { k.box(0.85, 0.08, 1.9, C.chrome, 0, 0.85, 0); k.box(0.3, 0.85, 0.5, C.steel); if (R() < 0.6) k.box(0.55, 0.2, 1.5, C.cloth, 0, 0.93, 0); },
  drawers(k) { k.box(1.8, 2.1, 0.7, C.steel); for (const y of [0.08, 0.75, 1.42]) { k.box(1.6, 0.6, 0.05, C.chrome, 0, y, 0.35); k.box(0.3, 0.05, 0.07, black, 0, y + 0.3, 0.4); } },
  pallet(k, R) { for (const z of [-0.6, 0, 0.6]) k.box(1.5, 0.05, 0.25, C.paleWood, 0, 0.12, z); for (const x of [-0.6, 0, 0.6]) k.box(0.12, 0.12, 1.4, C.wood, x, 0, 0); for (let i = 0; i < 4; i++) k.box(0.65, R(0.35, 0.55), 0.6, C.paleWood, i % 2 ? 0.36 : -0.36, 0.17, i > 1 ? 0.34 : -0.34); },
  carcass(k) { k.box(1.6, 0.08, 0.08, C.steel, 0, 2.3, 0); for (const x of [-0.5, 0.35]) { k.box(0.03, 0.3, 0.03, C.steel, x, 2, 0); k.mesh(new THREE.IcosahedronGeometry(0.34, 1), paint(0x7a3a34), x, 1.35, 0).scale.set(0.8, 1.9, 0.7); } for (const x of [-0.8, 0.8]) k.box(0.08, 2.4, 0.08, C.steel, x, 0, 0); },
  truck(k) { k.box(1.8, 1.5, 1.8, C.blue, 0, 0.6, 0); k.box(1.6, 0.6, 0.05, glass(0x90a8b0, 0.4), 0, 1.4, 0.92); k.box(1.9, 0.25, 1.9, C.dark, 0, 0.4, 0); for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.6]) k.tube(0.4, 0.4, 0.24, C.rubber, x, 0.4, z, { rz: Math.PI / 2, sides: 10 }); for (const x of [-0.6, 0.6]) k.tube(0.13, 0.13, 0.04, C.paper, x, 0.8, 0.92, { rx: Math.PI / 2 }); },
  conveyor(k) { k.box(2, 0.12, 0.9, C.rubber, 0, 0.72, 0); for (const z of [-0.5, 0.5]) k.box(2, 0.2, 0.07, C.yellow, 0, 0.68, z); for (const x of [-0.7, 0.7]) k.box(0.1, 0.7, 0.8, C.steel, x, 0, 0); },
  turnstile(k) { k.box(0.32, 1, 1.5, C.steel, -0.75, 0, 0); k.box(0.32, 1, 1.5, C.steel, 0.75, 0, 0); for (let i = 0; i < 3; i++) k.box(0.95, 0.05, 0.05, C.chrome, -0.1, 0.78, 0, { rx: i * 2.1, rz: 0.12 }); k.box(0.1, 0.06, 0.02, glow(0xd03018, 2), -0.75, 0.8, 0.77); },
  counter(k, R) { k.box(1.9, 0.95, 0.8, C.wood); k.box(2, 0.06, 0.9, C.darkWood, 0, 0.95, 0); for (let x = -0.7; x < 0.8; x += 0.24) k.box(0.2, 0.04, 0.28, [C.red, C.paper, C.blue][Math.floor(R(0, 2.9))], x, 1.01, 0); },
  casing(k, R, i) { k.box(1.5, 0.8, 0.9, C.darkWood); k.box(1.4, 0.7, 0.8, glass(0xa8c0b8, 0.22), 0, 0.8, 0); k.box(1.5, 0.06, 0.9, C.brass, 0, 1.5, 0); if (i % 3 === 0) for (const x of [-0.4, 0, 0.4]) skull(k, x, 0.95, 0); else if (i % 3 === 1) for (let x = -0.5; x < 0.6; x += 0.25) k.box(0.12, R(0.1, 0.4), 0.12, [C.brass, C.stone, C.red][Math.floor(R(0, 2.9))], x, 0.8, 0); else { k.box(1, 0.05, 0.5, C.red, 0, 0.82, 0); k.box(0.7, 0.05, 0.08, C.steel, 0, 0.88, 0, { ry: 0.5 }); } },
  armour(k, R, i) { k.box(0.9, 0.3, 0.9, C.darkWood); figure(k, C.steel, i % 4, { y: 0.3 }); k.tube(0.03, 0.03, 2.4, C.wood, 0.55, 0.3, 0.1); k.mesh(new THREE.ConeGeometry(0.08, 0.35, 5), C.steel, 0.55, 2.8, 0.1); },
  bigclock(k) { k.box(0.8, 2.2, 0.5, C.darkWood); k.box(0.5, 1, 0.03, glass(0xa8b8b0, 0.3), 0, 0.3, 0.26); k.tube(0.3, 0.3, 0.05, C.paper, 0, 1.75, 0.27, { rx: Math.PI / 2, sides: 14 }); k.box(0.03, 0.22, 0.02, black, 0, 1.75, 0.31); k.box(0.16, 0.03, 0.02, black, 0.07, 1.74, 0.31); k.tube(0.09, 0.09, 0.03, C.brass, 0, 0.55, 0.2, { rx: Math.PI / 2 }); },
  mirror(k) { k.box(1.3, 2.1, 0.1, C.brass, 0, 0.1, 0); for (const s of [-1, 1]) k.mesh(new THREE.PlaneGeometry(1.1, 1.9), mirrorGlass(), 0, 1.15, s * 0.06, { ry: s < 0 ? Math.PI : 0, shadow: false }); k.box(1.4, 0.1, 0.6, C.darkWood); },
  billiard(k) { k.box(1.9, 0.18, 1.1, C.darkWood, 0, 0.72, 0); k.box(1.75, 0.03, 0.95, C.green, 0, 0.9, 0); legs(k, 1.8, 1, 0.72, C.wood); for (const x of [-0.4, 0.1, 0.3]) k.ball(0.045, C.red, x, 0.97, x * 0.5); },
  skis(k) { k.box(1.8, 0.1, 0.1, C.wood, 0, 1.5, 0); for (const x of [-0.85, 0.85]) k.box(0.1, 1.6, 0.4, C.darkWood, x, 0, 0); for (let x = -0.7; x < 0.8; x += 0.18) k.box(0.09, 1.9, 0.03, [C.red, C.blue, C.yellow, C.paleWood][Math.abs(Math.round(x * 6)) % 4], x, 0.05, 0.12, { rx: -0.08 }); },
  lens(k) { k.box(1.2, 0.6, 1.2, C.dark); for (const y of [0.7, 1, 1.3, 1.6, 1.9]) k.tube(0.6 - Math.abs(y - 1.3) * 0.4, 0.6 - Math.abs(y - 1.3) * 0.4, 0.22, glass(0xc8e0d8, 0.4), 0, y, 0, { sides: 12 }); k.ball(0.16, glow(0xffe8a0, 2), 0, 1.35, 0); k.tube(0.5, 0.5, 0.1, C.brass, 0, 2.15, 0, { sides: 12 }); },
  nets(k, R) { for (const x of [-0.85, 0.85]) k.box(0.1, 2.3, 0.1, C.wood, x, 0, 0); k.box(1.8, 0.08, 0.08, C.wood, 0, 2.2, 0); for (let x = -0.8; x < 0.85; x += 0.16) k.box(0.02, R(1.4, 1.9), 0.02, C.rope, x, 0.3, R(-0.05, 0.05)); for (const y of [0.6, 1, 1.4, 1.8]) k.box(1.7, 0.02, 0.02, C.rope, 0, y, 0); for (const x of [-0.5, 0.3]) k.ball(0.14, C.green, x, 0.5, 0.05); },
  hay(k, R) { for (let y = 0; y < 4; y++) for (const z of [-0.5, 0.1]) k.box(1.4, 0.48, 0.55, hay, y % 2 ? 0.15 : -0.1, y * 0.5, z + R(-0.04, 0.04)); },
  churn(k) { k.tube(0.26, 0.36, 0.9, C.wood, -0.3, 0, 0); k.box(0.05, 0.7, 0.05, C.wood, -0.3, 0.9, 0); for (const z of [-0.3, 0.3]) k.tube(0.2, 0.22, 0.6, C.steel, 0.4, 0, z); },
  lowtable(k) { k.box(1.5, 0.08, 0.9, C.darkWood, 0, 0.32, 0); legs(k, 1.5, 0.9, 0.32, C.darkWood); for (const [x, z] of [[-0.6, 0.75], [0.6, 0.75], [0, -0.75]]) k.box(0.45, 0.1, 0.45, C.red, x, 0, z); k.tube(0.12, 0.1, 0.16, C.teal, 0, 0.4, 0); },
  paperscreen(k) { for (const [x, a] of [[-0.62, 0.3], [0, -0.3], [0.62, 0.3]]) { k.box(0.62, 1.8, 0.02, C.paper, x, 0.05, 0, { ry: a }); for (const y of [0.05, 0.65, 1.25, 1.85]) k.box(0.64, 0.05, 0.05, C.darkWood, x, y, 0, { ry: a }); k.box(0.05, 1.9, 0.05, C.darkWood, x + 0.31, 0, 0); } },
  woodtub(k) { k.tube(0.8, 0.75, 0.8, C.wood, 0, 0, 0, { sides: 12 }); k.tube(0.7, 0.7, 0.02, paint(0x1c3032, { roughness: 0.05 }), 0, 0.72, 0, { sides: 12 }); for (const y of [0.15, 0.6]) k.tube(0.82, 0.82, 0.05, C.rope, 0, y, 0, { sides: 12 }); },
  loom(k) { for (const x of [-0.8, 0.8]) for (const z of [-0.4, 0.4]) k.box(0.1, 1.7, 0.1, C.wood, x, 0, z); for (const y of [0.7, 1.6]) for (const z of [-0.4, 0.4]) k.box(1.7, 0.08, 0.08, C.wood, 0, y, z); for (let x = -0.65; x < 0.7; x += 0.09) k.box(0.012, 0.012, 0.85, C.white, x, 0.95, 0); k.box(1.3, 0.02, 0.4, C.red, 0, 0.97, 0.2); },
  dollrow(k, R) { k.box(1.8, 0.4, 0.8, C.red); k.box(1.8, 0.4, 0.4, C.red, 0, 0.4, -0.2); for (let i = 0; i < 7; i++) { const x = -0.7 + (i % 4) * 0.46, y = i > 3 ? 0.8 : 0.4, z = i > 3 ? -0.2 : 0.2; k.tube(0.04, 0.12, 0.24, [C.teal, C.white, black][i % 3], x, y, z); k.ball(0.07, C.white, x, y + 0.3, z); k.box(0.12, 0.05, 0.1, black, x, y + 0.34, z - 0.02); } },
  plinth(k, R) { k.box(0.9, R(0.6, 0.95), 0.9, C.stone); k.ball(0.26, C.stone, R(-0.1, 0.1), 1.05, 0); k.box(0.5, 0.16, 0.3, C.stone, 0.6, 0, 0.6, { ry: 0.7 }); },
  pots(k, R) { for (let i = 0; i < 5; i++) { const x = R(-0.6, 0.6), z = R(-0.6, 0.6), s = R(0.14, 0.28); k.tube(s, s * 0.7, s * 1.6, paint(0x9a5a38), x, 0, z); for (let j = 0; j < 4; j++) k.box(0.03, R(0.2, 0.6), 0.08, leaf, x + R(-0.1, 0.1), s * 1.5, z + R(-0.1, 0.1), { rz: R(-0.5, 0.5) }); } },
  // ---- out of doors
  pumpkin(k, R) { for (let i = 0; i < 3; i++) { const s = R(0.2, 0.36), x = R(-0.6, 0.6), z = R(-0.6, 0.6); k.ball(s, pumpkin, x, s * 0.8, z); k.box(0.05, 0.12, 0.05, C.green, x, s * 1.7, z); } for (let i = 0; i < 4; i++) k.box(0.4, 0.02, 0.3, leaf, R(-0.7, 0.7), 0.08, R(-0.7, 0.7), { ry: R(0, 3), rz: 0.2 }); },
  sunflower(k, R) { for (let i = 0; i < 4; i++) { const x = R(-0.7, 0.7), z = R(-0.6, 0.6), h = R(1.3, 1.9); k.box(0.05, h, 0.05, leaf, x, 0, z); k.tube(0.2, 0.2, 0.05, C.darkWood, x, h, z + 0.06, { rx: 1.2, sides: 9 }); k.tube(0.32, 0.32, 0.03, paint(0xb08a28), x, h, z + 0.03, { rx: 1.2, sides: 9 }); k.box(0.4, 0.02, 0.16, leaf, x, h * 0.5, z, { rz: 0.4 }); } },
  scarecrow(k) { k.box(0.12, 2.2, 0.12, C.wood); k.box(1.8, 0.09, 0.09, C.wood, 0, 1.55, 0); k.box(0.6, 0.85, 0.3, C.blue, 0, 0.9, 0.05); for (const x of [-0.6, 0.6]) k.box(0.65, 0.22, 0.2, C.blue, x, 1.46, 0.03); k.ball(0.23, C.rope, 0, 1.98, 0.05); k.tube(0.4, 0.4, 0.04, C.darkWood, 0, 2.13, 0.03, { sides: 9 }); k.tube(0.15, 0.23, 0.28, C.darkWood, 0, 2.15, 0.03); },
  bale(k) { k.tube(0.6, 0.6, 1, hay, 0, 0.6, 0, { rz: Math.PI / 2, sides: 11 }); for (const x of [-0.25, 0.25]) k.tube(0.61, 0.61, 0.03, C.rope, x, 0.6, 0, { rz: Math.PI / 2, sides: 11 }); },
  haystack(k) { k.tube(0.75, 0.95, 1.4, hay, 0, 0, 0, { sides: 10 }); k.tube(0.05, 0.8, 1, hay, 0, 1.4, 0, { sides: 10 }); k.box(0.05, 1.8, 0.05, C.wood, 0.7, 0.2, 0.4, { rz: 0.5 }); },
  cartwood(k) { k.box(1.2, 0.1, 1.8, C.wood, 0, 0.7, 0); for (const x of [-0.6, 0.6]) { k.box(0.06, 0.5, 1.8, C.wood, x, 0.8, 0); k.mesh(new THREE.TorusGeometry(0.55, 0.06, 5, 12), C.darkWood, x * 1.15, 0.6, 0, { ry: Math.PI / 2 }); } for (let i = 0; i < 5; i++) k.box(0.25, 1.2, 0.25, C.darkWood, -0.4 + i * 0.2, 0.8, 0, { rx: Math.PI / 2 }); },
  trough(k) { k.box(1.7, 0.5, 0.7, C.steel, 0, 0.1, 0); k.box(1.5, 0.03, 0.5, black, 0, 0.56, 0); },
  rosebed(k, R) { k.box(1.8, 0.3, 1, C.stone); for (let i = 0; i < 9; i++) { const x = R(-0.7, 0.7), z = R(-0.35, 0.35), h = R(0.4, 0.8); k.box(0.03, h, 0.03, leaf, x, 0.25, z, { rz: R(-0.3, 0.3) }); k.ball(0.08, i % 3 ? C.red : C.white, x, h + 0.3, z); } },
  snowrock(k, R) { for (let i = 0; i < 4; i++) k.ball(R(0.35, 0.65), snow, R(-0.4, 0.4), R(0, 0.25), R(-0.4, 0.4)); },
  snowman(k) { k.ball(0.65, snow, 0, 0.5, 0); k.ball(0.46, snow, 0, 1.3, 0); k.ball(0.32, snow, 0, 1.9, 0); for (const x of [-0.1, 0.1]) k.ball(0.04, black, x, 1.96, 0.28); k.mesh(new THREE.ConeGeometry(0.05, 0.3, 5), pumpkin, 0, 1.88, 0.42, { rx: Math.PI / 2 }); for (const s of [-1, 1]) k.box(0.8, 0.04, 0.04, C.darkWood, s * 0.75, 1.35, 0, { rz: s * 0.4 }); k.tube(0.26, 0.26, 0.3, black, 0, 2.15, 0); },
  snowtree(k, R, i) { if (i % 6 === 0) { PROPS.snowman(k, R); return; } k.tube(0.1, 0.24, 2.2, C.darkWood, 0, 0, 0, { sides: 6 }); for (let j = 0; j < 4; j++) k.mesh(new THREE.ConeGeometry(0.95 - j * 0.2, 0.8, 7), j % 2 ? leaf : snow, 0, 1 + j * 0.5, 0); k.ball(0.5, snow, 0.3, 0.1, 0.2); },
  sledge(k) { for (const x of [-0.35, 0.35]) { k.box(0.05, 0.05, 1.7, C.steel, x, 0, 0); for (const z of [-0.5, 0.5]) k.box(0.05, 0.3, 0.05, C.wood, x, 0.03, z); } for (const x of [-0.3, -0.1, 0.1, 0.3]) k.box(0.15, 0.05, 1.5, C.red, x, 0.33, 0); },
  foghorn(k) { k.box(1.2, 1, 1.2, C.stone); k.mesh(new THREE.CylinderGeometry(0.7, 0.12, 1.5, 10, 1, true), C.red, 0, 1.6, 0.4, { rx: Math.PI / 2 }).material.side = THREE.DoubleSide; k.box(0.3, 0.8, 0.3, C.dark, 0, 1, -0.3); },
  ribs(k) { for (const z of [-0.7, -0.2, 0.3, 0.8]) k.mesh(new THREE.TorusGeometry(0.85, 0.07, 5, 9, Math.PI), C.bone, 0, 0.9, z); for (const x of [-0.85, 0.85]) for (const z of [-0.7, -0.2, 0.3, 0.8]) k.box(0.13, 0.95, 0.13, C.bone, x, 0, z); k.tube(0.12, 0.12, 1.9, C.bone, 0, 1.75, 0, { rx: Math.PI / 2 }); },
  rice(k, R) { k.box(1.96, 0.03, 1.96, paint(0x20302e, { roughness: 0.05, metalness: 0.3 })); for (let i = 0; i < 12; i++) k.box(0.03, R(0.4, 0.8), 0.06, leaf, -0.75 + (i % 4) * 0.5, 0, -0.6 + Math.floor(i / 4) * 0.6, { rz: R(-0.2, 0.2) }); },
  stonelantern(k) { k.tube(0.3, 0.36, 0.2, C.stone, 0, 0, 0, { sides: 6 }); k.tube(0.13, 0.16, 0.8, C.stone, 0, 0.2, 0, { sides: 6 }); k.box(0.45, 0.4, 0.45, C.stone, 0, 1, 0); k.box(0.24, 0.24, 0.47, glow(0xffa040, 1.4), 0, 1.08, 0); k.tube(0.08, 0.5, 0.3, C.stone, 0, 1.4, 0, { sides: 6 }); },
  bamboo(k, R) { for (let i = 0; i < 9; i++) { const x = R(-0.7, 0.7), z = R(-0.7, 0.7); k.tube(0.05, 0.06, R(4, 5.5), paint(0x5a7038), x, 0, z, { sides: 5, rz: 0 }); for (let j = 0; j < 3; j++) k.box(0.6, 0.02, 0.1, leaf, x + R(-0.3, 0.3), R(2.6, 4.4), z, { ry: R(0, 3), rz: 0.4 }); } },
  stall(k, R, i) { k.box(1.8, 0.9, 0.8, C.wood); for (const x of [-0.88, 0.88]) for (const z of [-0.6, 0.6]) k.box(0.08, 2.3, 0.08, C.darkWood, x, 0, z); for (let x = -0.8; x < 1; x += 0.4) k.box(0.4, 0.06, 1.6, Math.round(x * 5) % 4 ? C.white : [C.red, C.blue, C.green][i % 3], x, 2.3, 0, { rx: 0.15 }); for (let x = -0.7; x < 0.8; x += 0.25) k.ball(0.09, [C.red, C.yellow, C.green][Math.floor(R(0, 2.9))], x, 0.98, R(-0.2, 0.2)); },
  torii(k) { const red = paint(0x8a3020); for (const x of [-0.8, 0.8]) k.tube(0.11, 0.13, 2.8, red, x, 0, 0); k.box(2.3, 0.16, 0.22, red, 0, 2.8, 0); k.box(1.9, 0.12, 0.14, red, 0, 2.3, 0); k.box(1.2, 0.5, 0.5, C.stone); },
  cage(k) { k.box(1.9, 0.5, 1.9, C.red, 0, 0.3, 0); k.box(1.9, 0.2, 1.9, C.yellow, 0, 2.5, 0); for (let i = -0.9; i <= 0.91; i += 0.2) for (const z of [-0.9, 0.9]) { k.tube(0.02, 0.02, 1.7, C.dark, i, 0.8, z, { sides: 4 }); k.tube(0.02, 0.02, 1.7, C.dark, z, 0.8, i, { sides: 4 }); } for (const x of [-0.9, 0.9]) for (const z of [-0.6, 0.6]) k.tube(0.3, 0.3, 0.1, C.yellow, x * 1.05, 0.3, z, { rz: Math.PI / 2, sides: 9 }); k.box(1.4, 0.1, 1.2, hay, 0, 0.8, 0); },
  trailer(k, R, i) { k.box(1.95, 1.9, 1.9, [C.teal, C.paper, C.red][i % 3], 0, 0.5, 0); k.box(1.98, 0.25, 1.95, C.white, 0, 1.4, 0); k.box(0.7, 0.55, 0.04, glow(0xd8a050, 0.7), 0.35, 1.5, 0.97); k.box(0.6, 1.5, 0.04, C.wood, -0.5, 0.55, 0.97); for (const z of [-0.5, 0.5]) for (const x of [-0.95, 0.95]) k.tube(0.32, 0.32, 0.14, C.rubber, x, 0.32, z, { rz: Math.PI / 2, sides: 9 }); },
  burnttree(k, R) { k.tube(0.08, 0.32, 2.6, black, 0, 0, 0, { sides: 6 }); for (let i = 0; i < 4; i++) k.mesh(new THREE.CylinderGeometry(0.02, 0.07, 1.1, 4), black, Math.cos(i * 1.7) * 0.4, R(1.6, 2.5), Math.sin(i * 1.7) * 0.4, { rz: -Math.cos(i * 1.7), rx: Math.sin(i * 1.7) }); },
  logs(k, R) { for (const [x, y] of [[-0.35, 0.2], [0.05, 0.2], [0.42, 0.2], [-0.15, 0.52], [0.24, 0.52]]) k.tube(0.19, 0.19, R(1.4, 1.8), C.darkWood, x, y, 0, { rx: Math.PI / 2, sides: 7 }); },
  tent(k, R, i) { const m = [C.green, C.blue, C.red][i % 3]; for (const s of [-1, 1]) k.box(0.04, 1.75, 1.9, m, s * 0.48, 0, 0, { rz: s * 0.55 }); k.gable(1.8, 1.5, m, 0, 0, -0.95); k.box(0.05, 1.6, 0.05, C.wood, 0, 0, 0.95); k.box(0.9, 0.12, 1.5, C.cloth, 0, 0, 0); },
  monolith(k, R) { k.box(R(0.8, 1.2), R(2, 2.8), 0.55, rock, 0, 0, 0, { rz: R(-0.1, 0.1), ry: R(-0.3, 0.3) }); for (let i = 0; i < 3; i++) k.ball(0.25, rock, R(-0.6, 0.6), 0.08, R(-0.5, 0.5)); k.box(0.3, 0.3, 0.02, C.dark, 0, 1.3, 0.3); },
  cross(k, R) { k.box(0.14, 1, 0.12, C.white, 0, 0, 0, { rz: R(-0.12, 0.12) }); k.box(0.6, 0.13, 0.12, C.white, 0, 0.62, 0); k.ball(0.2, C.steel, 0, 1.05, 0); k.box(0.7, 0.12, 1.3, surface('soil'), 0, 0, 0.7); },
  tombstone(k, R) { k.box(0.8, R(0.7, 1.1), 0.18, C.stone, 0, 0, -0.4, { rz: R(-0.15, 0.15), rx: R(-0.1, 0.1) }); k.box(0.9, 0.14, 1.4, surface('soil'), 0, 0, 0.35); if (R() < 0.4) k.tube(0.05, 0.05, 0.14, glow(0xc8803a, 0.8), 0.25, 0.14, 0.1); },
  peatstack(k, R) { for (let y = 0; y < 5; y++) for (let x = -0.5; x < 0.6; x += 0.34) k.box(0.3, 0.17, 0.9, C.darkWood, x + (y % 2) * 0.08, y * 0.18, 0, { ry: R(-0.08, 0.08) }); k.box(0.06, 1.2, 0.06, C.wood, 0.8, 0, 0.3, { rz: 0.3 }); },
};

/**
 * What tells you it is close. `spots` picks walls ('wall'), or open floor ('floor'); `make` builds the still part; `parts`
 * is the shape that reacts, drawn as one swarm; `act` places part `i` given how near it is (0..1).
 */
const plane = (w, h) => new THREE.PlaneGeometry(w, h), basic = (lit) => (lit ? new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }) : new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
const bulb = (on, off, mode) => (s, i, q, n, t) => { const lit = mode === 'out' ? 1 - Math.min(1, n * 1.8) : n; s.put(i, q.x + Math.sin(q.yaw) * q.out, q.y + q.h + (q.bob ? Math.sin(t * 2 + i) * q.bob : 0), q.z + Math.cos(q.yaw) * q.out, { ry: q.yaw, s: 1 }); s.tint(i, lit > 0.35 ? on : off, lit > 0.35 ? 1.6 + Math.sin(t * 9 + i) * 0.2 : 0.25); };
const needle = (speed) => (s, i, q, n, t) => { s.put(i, q.x + Math.sin(q.yaw) * q.out, q.y + q.h, q.z + Math.cos(q.yaw) * q.out, { ry: q.yaw, rz: speed ? -t * (0.1 + n * speed) : 1.9 - n * 3.8 + Math.sin(t * 30 + i) * n * 0.12, s: 1 }); s.tint(i, n > 0.55 ? 0xc02010 : 0x181818, 1); };
const shiver = (k = 1) => (s, i, q, n, t) => { s.put(i, q.x + Math.sin(q.yaw) * q.out + Math.sin(t * 41 + i) * 0.05 * n * k, q.y + q.h + Math.abs(Math.sin(t * 17 + i)) * 0.07 * n * k, q.z + Math.cos(q.yaw) * q.out, { ry: q.yaw + Math.sin(t * 23 + i) * 0.4 * n * k, rz: Math.sin(t * 19 + i) * 0.3 * n * k, s: 1 }); };
const candle = { at: 'wall', n: 26, h: 1.52, out: 0.2, make: (k) => { k.box(0.3, 0.05, 0.26, C.stone, 0, 1.3, 0.14); k.tube(0.04, 0.05, 0.16, C.bone, 0, 1.35, 0.2); }, part: () => new THREE.OctahedronGeometry(0.06), act: bulb(0xffa040, 0x201008, 'out') };
export const WARNINGS = {
  original: { solid: true, at: 'wall', n: 26, h: 1.6, out: 0.13, make: (k) => { k.tube(0.24, 0.24, 0.1, C.brass, 0, 1.6, 0.06, { rx: Math.PI / 2, sides: 14 }); k.tube(0.2, 0.2, 0.02, C.paper, 0, 1.6, 0.115, { rx: Math.PI / 2, sides: 14 }); k.tube(0.04, 0.04, 1.3, C.brass, 0, 0, 0.08); }, part: () => plane(0.03, 0.17).translate(0, 0.07, 0), act: needle(0) },
  school: { solid: true, at: 'wall', n: 24, h: 2.2, out: 0.12, make: (k) => { k.tube(0.3, 0.3, 0.08, C.darkWood, 0, 2.2, 0.05, { rx: Math.PI / 2, sides: 16 }); k.tube(0.26, 0.26, 0.02, C.paper, 0, 2.2, 0.095, { rx: Math.PI / 2, sides: 16 }); }, part: () => plane(0.03, 0.22).translate(0, 0.09, 0), act: needle(26) },
  mine: { at: 'wall', n: 22, h: 1.72, out: 0.34, make: (k) => { for (let i = 0; i < 8; i++) k.tube(0.008, 0.008, 0.42, C.dark, Math.cos(i * 0.785) * 0.18, 1.6, 0.34 + Math.sin(i * 0.785) * 0.18, { sides: 4 }); k.tube(0.19, 0.19, 0.03, C.wood, 0, 1.58, 0.34); k.tube(0.03, 0.19, 0.14, C.dark, 0, 2.02, 0.34); k.box(0.04, 0.04, 0.4, C.wood, 0, 2.18, 0.18); }, part: () => new THREE.IcosahedronGeometry(0.075, 0), act: (s, i, q, n, t) => { q.fell = n > 0.3 ? 1 : Math.max(0, (q.fell ?? 0) - 0.002); s.put(i, q.x + Math.sin(q.yaw) * 0.34, q.y + (q.fell > 0 ? 1.64 : 1.78 + Math.abs(Math.sin(t * 3 + i)) * 0.02), q.z + Math.cos(q.yaw) * 0.34, { rz: q.fell > 0 ? 1.5 : 0, s: 1, sy: 1.3 }); s.tint(i, 0xd8b030, q.fell > 0 ? 0.4 : 1); } },
  flooded: { at: 'floor', n: 60, h: 0.03, out: 0, make: (k) => puddle(k, 0.8), part: () => new THREE.RingGeometry(0.8, 0.9, 16).rotateX(-Math.PI / 2), act: (s, i, q, n, t) => { const p = (t * 1.4 + i * 0.37) % 1; s.put(i, q.x, q.y + 0.035, q.z, { s: n ? 0.15 + p * 0.95 : 0.0001 }); s.tint(i, 0x9cc8c8, (1 - p) * n * 1.5); } },
  forest: { at: 'floor', n: 70, h: 1.3, out: 0.4, bob: 0.3, part: () => new THREE.OctahedronGeometry(0.035), act: bulb(0xc8e060, 0x101408, 'out') },
  warehouse: { at: 'ceiling', n: 34, h: 0, out: 0, make: null, part: () => new THREE.BoxGeometry(1.4, 0.06, 0.2), act: (s, i, q, n) => { s.put(i, q.x, q.ceiling - 0.12, q.z, { s: 1 }); s.tint(i, n > 0.1 ? 0xf0f8e0 : 0x384038, n > 0.1 ? 2.2 : 0.5); } },
  farm: { solid: true, at: 'wall', n: 24, h: 1.75, out: 0.12, make: (k) => { k.box(0.05, 0.05, 0.2, C.wood, 0, 2, 0.1); }, part: () => new THREE.ConeGeometry(0.1, 0.5, 5), act: (s, i, q, n, t) => { shiver(1.6)(s, i, q, n, t); s.tint(i, 0xb09040, 0.8); } },
  subway: { at: 'wall', n: 20, h: 2.25, out: 0.13, make: (k) => k.box(1.3, 0.42, 0.1, C.black, 0, 2.04, 0.06), part: () => plane(1.1, 0.24), act: (s, i, q, n, t) => { s.put(i, q.x + Math.sin(q.yaw) * 0.13, q.y + 2.25, q.z + Math.cos(q.yaw) * 0.13, { ry: q.yaw, s: 1, sx: 0.12 + (1 - n) * 0.88 }); s.tint(i, n > 0.4 ? 0xff4a2a : 0xffab30, n > 0.4 && Math.sin(t * 12) < 0 ? 0.3 : 1.2); } },
  lodge: candle, museum: { ...candle, make: (k) => { k.box(0.5, 0.06, 0.24, C.brass, 0, 2.06, 0.14); k.box(0.8, 0.6, 0.04, C.darkWood, 0, 1.35, 0.03); k.box(0.7, 0.5, 0.01, [C.red, C.blue, C.green][0], 0, 1.4, 0.055); }, h: 2.03, part: () => new THREE.BoxGeometry(0.44, 0.05, 0.08), act: (s, i, q, n, t) => { s.put(i, q.x + Math.sin(q.yaw) * 0.2, q.y + 2.03, q.z + Math.cos(q.yaw) * 0.2, { ry: q.yaw }); s.tint(i, 0xffe0a0, n && Math.sin(t * 44 + i * 3) > 0.6 - n ? 0.1 : 1.6); } },
  garden: candle, cemetery: candle,
  apartments: { solid: true, at: 'wall', n: 24, h: 2.35, out: 0.22, make: null, part: () => new THREE.BoxGeometry(1.5, 0.32, 0.36), act: (s, i, q, n, t) => { shiver(1.2)(s, i, q, n, t); s.tint(i, 0x7c8078, 0.8); } },
  lighthouse: { at: 'lamp', n: 60, h: 2.4, out: 0, make: null, part: () => new THREE.TetrahedronGeometry(0.05), act: (s, i, q, n, t) => { const a = t * (2 + (i % 5) * 0.4) + i * 2.4, r = 0.35 + (i % 4) * 0.12; s.put(i, q.x + Math.cos(a) * r, q.y + 2.45 + Math.sin(a * 1.7) * 0.3, q.z + Math.sin(a) * r, { ry: a, s: n > 0.05 ? 1.3 : i % 8 ? 0.0001 : 1 }); s.tint(i, 0xd8d0b0, 1); } },
  orphanage: { solid: true, at: 'floor', n: 34, h: 0.2, out: 0.3, make: null, part: () => new THREE.BoxGeometry(0.2, 0.36, 0.16), act: (s, i, q, n, t) => { shiver(2)(s, i, q, n, t); s.tint(i, [0xa04038, 0x3a6080, 0xb09038][i % 3], 0.9); } },
  carnival: { at: 'floor', n: 60, h: 2.7, out: 0.4, bob: 0.03, part: () => new THREE.OctahedronGeometry(0.07), act: bulb(0xffc060, 0x201408, 'out') },
  asylum: { at: 'wall', n: 24, h: 2, out: 0.12, make: (k) => { k.box(0.5, 0.36, 0.08, C.darkWood, 0, 1.82, 0.05); k.ball(0.09, C.brass, 0, 1.7, 0.1); }, part: () => new THREE.BoxGeometry(0.12, 0.12, 0.04), act: (s, i, q, n, t) => { s.put(i, q.x + Math.sin(q.yaw) * 0.12, q.y + 2, q.z + Math.cos(q.yaw) * 0.12, { ry: q.yaw }); s.tint(i, n ? 0xff3018 : 0x301810, n ? 0.6 + Math.sin(t * (6 + n * 20)) : 0.6); } },
  moor: { solid: true, at: 'floor', n: 16, h: 2.3, out: 0.6, make: (k) => { k.box(0.07, 2.3, 0.07, C.darkWood, 0, 0, 0.6); }, part: () => new THREE.ConeGeometry(0.12, 0.7, 4).rotateX(Math.PI / 2), act: (s, i, q, n, t, m) => { const x = q.x + Math.sin(q.yaw) * 0.6, z = q.z + Math.cos(q.yaw) * 0.6, far = Math.abs(m.x) > 1e4; s.put(i, x, q.y + 2.36, z, { ry: far ? t * 0.2 + i : Math.atan2(m.x - x, m.z - z) + Math.sin(t * 5 + i) * 0.08 }); s.tint(i, 0x6a6e70, 1); } },
  village: { at: 'wall', n: 26, h: 1.95, out: 0.3, make: (k) => k.box(0.04, 0.04, 0.32, C.darkWood, 0, 2.2, 0.16), part: () => new THREE.CylinderGeometry(0.12, 0.12, 0.32, 8), act: (s, i, q, n, t) => { shiver(0.9)(s, i, q, n, t); s.tint(i, n > 0.3 ? 0xff2814 : 0xffb060, 1.3); } },
};

/** How the light falls on the floors a map did not have before: [sky, ground, strength, lamp colour]. */
const AIR = { below: [0xb4b4a8, 0x241e18, 0.52], above: [0xc4ced0, 0x20242a, 0.56], open: [0xa8b8c8, 0x181c18, 0.4] };
const SHOUT = { below: 0xffc080, above: 0xe0ecd8 };

export function dressKinds(D, scene) {
  const { kit, map, level, R } = D, storey = map.storey === undefined ? null : map, extra = !!storey && !map.main;
  const mine = level.map.rooms.filter((it) => it.type[0] === '$'), kinds = [...new Set(mine.map((it) => it.type))];
  if (!kinds.length) return;
  if (extra) {
    const [sky, ground, strength] = map.base < 0 ? AIR.below : AIR.above;
    kit.world.group.add(new THREE.HemisphereLight(sky, ground, strength));
    if (kinds.includes('$air') || kinds.includes('$well')) nightSky(kit.world, scene, map.theme.style === 'lodge' ? 'snow' : 'cool', { fog: map.theme.fogDensity, strength: 0.7 });
  }
  let n = 0;
  for (const type of kinds) {
    const { low, tall } = ROOMS[type.slice(1)] ?? {};
    if (low) D.props('=', type, (k, cell) => { if (!map.windows.some((w) => w.row === cell.row && w.col === cell.col)) PROPS[low](k, R, n++, D, cell); });
    if (tall) D.props('%', type, (k, cell) => PROPS[tall](k, R, n++, D, cell));
  }
  D.rails(kinds, C.darkWood, C.wood, { heights: [0.5, 1] });

  // Door frames and names.
  for (const d of map.doors) {
    if (d.type?.[0] !== '$' && d.type !== 'stairs') continue;
    const cell = level.at(d.row, d.col); if (cell.char !== '+' || cell.phantom) continue;
    const label = d.type === 'stairs' ? 'STAIRS' : ROOMS[d.type.slice(1)]?.label, k = kit.cell(d.row, d.col, d.axis === 'ns' ? 0 : Math.PI / 2), h = Math.min(2.4, cell.top - cell.y), frame = map.base < 0 ? C.darkWood : C.wood;
    for (const z of [-0.98, 0.98]) { for (const x of [-0.94, 0.94]) k.box(0.12, h, 0.14, frame, x, 0, z); k.box(2, 0.12, 0.14, frame, 0, h - 0.12, z); }
    if (label) for (const [z, a] of [[1.04, 0], [-1.04, Math.PI]]) k.at(0, 0, z, a).sign(label, 1.3, 0.24, 0, h + 0.2, 0, { back: d.type === 'stairs' ? '#1f6b3c' : '#2a2a26', ink: '#e8e0c8', lit: d.type === 'stairs' ? 0.7 : 0 });
  }

  // Stairs and edges.
  for (const cell of level.cells) if (cell.ramp && !cell.phantom && D.type(cell) === 'stairs') {
    const { ramp } = cell, slope = (ramp.to - ramp.from) / ((ramp.at[2] - ramp.at[0] + 1) * 2), y = level.heightAt(cell.x, cell.z);
    for (const dc of [-1, 1]) if (level.at(cell.row, cell.col + dc)?.char === '#') { const k = kit.at(cell.x + dc * 0.92, y, cell.z); k.box(0.06, 0.06, 2.16, C.brass, 0, 0.95, 0, { rx: -Math.atan(slope) }); k.box(0.05, 0.95, 0.05, C.dark); }
  }
  if (map.storey !== undefined) D.hang('stairs', { gap: 7, max: 8, floor: ',' }, (k) => { k.tube(0.42, 0.42, 0.04, C.white, 0, 1.75, 0.04, { rx: Math.PI / 2, sides: 16 }); k.sign(map.base < 0 ? `B${map.base < -6 ? 2 : 1}` : map.base > 0 ? `${Math.round(map.base / 4)}` : 'G', 0.5, 0.5, 0, 1.75, 0.05, { back: '#1f6b3c', ink: '#f0ecd8' }); });
  for (const cell of level.cells) if (cell.char === '~') for (const [dr, dc] of SIDES) {
    const next = level.at(cell.row + dr, cell.col + dc);
    if (!next || '~#'.includes(next.char) || (next.char === '=' && map.windows.some((w) => w.row === next.row && w.col === next.col))) continue;
    const k = kit.at(cell.x + dc * 1.06, next.y, cell.z + dr * 1.06, dr ? 0 : Math.PI / 2);
    k.box(2.05, 0.18, 0.16, C.darkWood); k.box(2.05, 0.07, 0.1, C.wood, 0, 1, 0); for (let x = -0.9; x < 1; x += 0.3) k.box(0.035, 0.86, 0.035, C.dark, x, 0.16, 0);
  }

  // The building beyond the yard has a roof, and lights at its windows.
  if (map.building && map.main && !map.above) roof(kit, map.building, 3.3); if (map.air && !map.above) roof(kit, map.building, 3.3);

  // Clutter: rubbish underfoot, plaster down, pipes and pictures on the walls.
  const inside = kinds.filter((t) => !['$hole', '$air', '$well'].includes(t) && !(level.map.rooms.find((it) => it.type === t)?.area)), under = map.base < 0;
  D.litter(inside, 60, (k, cell) => { const q = (cell.row * 5 + cell.col * 3) % 6; if (q < 2) papers(k, R); else if (q === 2) puddle(k, R(0.5, 1)); else if (q === 3) for (let i = 0; i < 5; i++) k.box(R(0.1, 0.4), 0.05, R(0.1, 0.3), under ? rock : C.paper, R(-0.7, 0.7), 0, R(-0.7, 0.7), { ry: R(0, 3) }); else if (q === 4) { k.box(0.42, 0.05, 0.42, C.wood, 0, 0.2, 0, { rz: 1.4 }); k.box(0.42, 0.42, 0.04, C.wood, 0.2, 0, 0, { rx: 1.2 }); } else k.box(0.6, 0.03, 1.6, C.darkWood, 0, 0, 0, { ry: R(0, 3) }); }, { gap: 5 });
  if (under) pipeRun(D, inside.slice(0, 4), { y: 2.5, r: 0.08, material: C.rust, colour: C.dark, every: 2 });
  warn(D, map.id, inside.length ? inside : kinds);
  D.hang(inside, { max: 40, gap: 5 }, (k, c, i) => { if (i % 3 === 0) { k.box(0.7, 0.9, 0.05, C.darkWood, 0, 1.25, 0.03); k.box(0.56, 0.76, 0.01, [C.red, C.teal, C.paper][i % 4 % 3], 0, 1.32, 0.06); k.ball(0.1, C.bone, 0, 1.8, 0.05); } else if (i % 3 === 1) { k.box(1.2, 0.07, 0.3, C.wood, 0, 1.4, 0.16); for (let j = 0; j < 4; j++) k.tube(0.06, 0.06, R(0.12, 0.26), [C.brass, C.green, C.bone, C.red][j], -0.45 + j * 0.3, 1.47, 0.16, { sides: 6 }); } else { for (let j = 0; j < 4; j++) { k.box(0.04, 0.14, 0.12, C.brass, -0.45 + j * 0.3, 1.6, 0.06); if (R() < 0.6) k.box(0.24, R(0.5, 0.9), 0.1, [C.cloth, C.blue, C.darkWood][j % 3], -0.45 + j * 0.3, 0.85, 0.09); } } });

  // A warm light in a few of the rooms, so there is something to walk towards.
  const list = mine.filter((it) => !['$hole', '$air', '$well', '$hall', '$tunnel'].includes(it.type)), step = Math.max(1, Math.floor(list.length / 4));
  for (let i = 0, lit = 0; i < list.length && lit < (map.main ? 3 : 5); i += step, lit++) { const [r0, c0, r1, c1] = list[i].at, cell = level.at((r0 + r1) >> 1, (c0 + c1) >> 1); kit.light(under ? SHOUT.below : i % 2 ? SHOUT.above : SHOUT.below, 14, 13, cell.x, cell.y + 2.3, cell.z, i % 2 ? 'fire' : 'flicker'); }
}

function roof(kit, [r0, c0, r1, c1], y) {
  const w = (c1 - c0 + 1) * 2, d = (r1 - r0 + 1) * 2, x = c0 + c1 + 1, z = r0 + r1 + 1, run = Math.hypot(w / 2 + 0.6, 4);
  for (const s of [-1, 1]) kit.mesh(new THREE.BoxGeometry(run, 0.18, d + 1), C.darkWood, x + s * (w / 4 + 0.15), y + 2, z, { rz: -s * Math.atan2(4, w / 2 + 0.6) });
  for (const s of [-1, 1]) kit.at(x, y, z + s * (d / 2 - 0.03), s < 0 ? Math.PI : 0).gable(w, 4, C.wood, 0, 0, 0);
}

function warn(D, id, kinds) {
  const { kit, level, R } = D, spec = WARNINGS[id];
  if (!spec) return;
  let spots = [];
  if (spec.at === 'wall') spots = D.hang(kinds, { max: spec.n, gap: 6 }, (k) => spec.make?.(k)).map((s) => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw }));
  else if (spec.at === 'lamp') { const lamps = level.find('*').filter((c) => kinds.includes(D.type(c)) || kinds.includes('$hall')); for (let i = 0; i < spec.n && lamps.length; i++) { const c = lamps[i % lamps.length]; spots.push({ x: c.x, y: c.y, z: c.z, yaw: 0 }); } } else {
    const cells = D.cells(kinds, '.,').map((c) => [c, R()]).sort((a, b) => a[1] - b[1]), kept = [];
    for (const [c] of cells) { if (kept.length >= spec.n) break; if (kept.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 4)) continue; kept.push(c); }
    spots = kept.map((c) => { const q = { x: c.x + R(-0.5, 0.5), y: c.y, z: c.z + R(-0.5, 0.5), yaw: R(0, 6.28), ceiling: c.open ? c.y + 3.2 : Math.min(c.top, c.y + 5) }; if (spec.at === 'ceiling') Object.assign(q, { x: c.x, z: c.z }); if (spec.make) { const k = kit.at(q.x, q.y, q.z, q.yaw); k.group.userData.loose = true; spec.make(k); } return q; });
  }
  if (!spots.length) return;
  const swarm = D.swarm(spec.part(), basic(spec.solid), spots.length);
  swarm.mesh.userData.loose = true;
  spots.forEach((q) => { q.h = spec.h; q.out = spec.out; q.bob = spec.bob; });
  D.tick((dt, time, m) => spots.forEach((q, i) => spec.act(swarm, i, q, near(m, q.x, q.z, 10), time, m)));
}
