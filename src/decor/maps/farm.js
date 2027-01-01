// Harrow Farm. Its own idea: the corn moves where something is in it, and the scarecrows turn to face it.
import { C, CELL, THREE, barrel, books, chair, crate, glass, glow, huts, near, paint, pines, placed, rack, surface, table, tuft } from '../toolkit.js';
import { farGround, nightSky } from '../sky.js';

export function dressFarm(D, scene) {
  const { kit, level, map, R } = D;
  nightSky(kit.world, scene, 'warm', { fog: map.theme.fogDensity, strength: 1.35 });
  farGround(kit, 'grass', -0.02, 45);
  huts(D, C.rust, C.darkWood); D.rails('yard', C.wood, C.wood, { heights: [0.45, 0.85, 1.25], thick: 0.08 });

  // Corn: stalks in every solid corn cell. Those near the monster are moved each frame, and put back after.
  const corn = D.cells(['corn', 'heart'], '%'); corn.forEach((c) => D.done.add(c));
  const PER = 7, leaf = new THREE.BufferGeometry(); { const v = [], n = [], u = []; const quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) { v.push(...p); n.push(0, 0.6, 0.8); u.push(0, 0); } }; quad([-0.03, 0, 0], [0.03, 0, 0], [0.02, 2.5, 0], [-0.02, 2.5, 0]); for (let i = 0; i < 5; i++) { const y = 0.45 + i * 0.4, a = i * 2.2, x = Math.cos(a) * 0.46, z = Math.sin(a) * 0.46; quad([0, y, 0], [0, y + 0.07, 0], [x * 0.6, y + 0.36, z * 0.6], [x, y + 0.2, z]); } quad([-0.07, 1.4, 0.05], [0.07, 1.4, 0.05], [0.05, 1.75, 0.08], [-0.05, 1.75, 0.08]); leaf.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); leaf.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); }
  const stalks = D.swarm(leaf, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 1 }), corn.length * PER, true);
  const place = corn.flatMap((c) => Array.from({ length: PER }, () => ({ x: c.x + R(-0.72, 0.72), z: c.z + R(-0.72, 0.72), ry: R(0, 6), sy: R(0.85, 1.15) })));
  place.forEach((p, i) => { stalks.put(i, p.x, 0, p.z, { ry: p.ry, s: 1, sy: p.sy }); stalks.tint(i, [0x7a7440, 0x5f6a38, 0x8a7a48][i % 3]); });
  let stirred = new Set();
  D.tick((dt, time, m) => { const now = new Set(); corn.forEach((c, i) => { const n = near(m, c.x, c.z, 7); if (!n && !stirred.has(i)) return; if (n) now.add(i); for (let j = 0; j < PER; j++) { const k = i * PER + j, p = place[k]; stalks.put(k, p.x, 0, p.z, { ry: p.ry, s: 1, sy: p.sy, rx: Math.sin(time * 9 + k) * 0.28 * n, rz: Math.cos(time * 7 + k * 2) * 0.24 * n }); } }); stirred = now; });

  // Scarecrows.
  for (const [r, c] of map.extra.scarecrows) {
    const cell = level.at(r, c); D.done.add(cell); kit.box(0.12, 2.3, 0.12, C.wood, cell.x, 0, cell.z);
    const crow = D.mover(cell.x, 0, cell.z, 0, (k) => { k.box(1.9, 0.09, 0.09, C.wood, 0, 1.6, 0); k.box(0.6, 0.85, 0.3, C.red, 0, 0.95, 0.05); for (const x of [-0.6, 0.6]) k.box(0.7, 0.24, 0.22, C.red, x, 1.5, 0.03, { rz: x * 0.1 }); k.box(0.5, 0.3, 0.26, C.blue, 0, 0.68, 0.05); k.ball(0.24, C.rope, 0, 2.05, 0.05); k.tube(0.42, 0.42, 0.04, C.darkWood, 0, 2.2, 0.03, { sides: 9 }); k.tube(0.16, 0.24, 0.3, C.darkWood, 0, 2.22, 0.03); for (const x of [-0.09, 0.09]) k.box(0.06, 0.06, 0.04, C.black, x, 2.04, 0.26); k.box(0.2, 0.025, 0.04, C.black, 0, 1.94, 0.26); for (const x of [-0.98, 0.98]) for (let i = 0; i < 3; i++) k.box(0.02, 0.24, 0.02, C.rope, x + i * 0.04 - 0.04, 1.42, 0); });
    D.tick((dt, time, m) => { const want = Math.atan2(m.x - cell.x, m.z - cell.z); let d = (want - crow.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; crow.rotation.y += d * Math.min(1, dt * 0.9); });
  }

  // House and barn roofs, chimney, hay hoist.
  const span = ([a, b]) => ({ x: (a[1] + b[1] + 1), z: (a[0] + b[0] + 1), w: (Math.abs(b[1] - a[1]) + 1) * CELL, d: (b[0] - a[0] + 1) * CELL });
  const pitched = ({ x, z, w, d }, y, rise, m, end) => { const run = Math.hypot(d / 2 + 0.6, rise), k = kit.at(x, 0, z); for (const s of [-1, 1]) k.mesh(new THREE.BoxGeometry(w + 1, 0.16, run), m, 0, y + rise / 2, s * (d / 4 + 0.15), { rx: s * Math.atan2(rise, d / 2 + 0.6) }); for (const s of [-1, 1]) { const g = k.at(s * (w / 2 - 0.03), y, 0, s * Math.PI / 2); g.gable(d, rise, end, 0, 0, 0); } };
  pitched(span(map.extra.house), 3.35, 4.2, C.darkWood, surface('siding')); pitched(span(map.extra.barn), 6.4, 4.6, C.dark, surface('barnRed'));
  const hs = span(map.extra.house); kit.box(1.2, 6, 1.2, C.stone, hs.x + hs.w / 2 - 4, 3, hs.z - 3);
  const cellar = span(map.extra.cellar); kit.box(cellar.w + 0.4, 0.2, cellar.d + 0.4, surface('earth'), cellar.x, 2.4, cellar.z); for (let i = 0; i < 4; i++) kit.box(cellar.w - i * 2.4, 0.4, cellar.d - i * 3, paint(0x3a4426), cellar.x, 2.6 + i * 0.4, cellar.z);
  D.windows({ sill: 0.9, head: 2.1, inside: surface('wallpaper'), outside: surface('siding'), pane: glass(0xc8a060, 0.3) });
  D.doors({ house: { frame: C.white, leaf: C.green }, barn: { frame: C.white } }, { frame: C.darkWood, leaf: C.wood });

  // Rooms.
  D.props('=', 'kitchen', (k, c) => { if (c.row === D.owner.get(c).at[0]) { k.box(1.9, 0.9, 0.7, C.white, 0, 0, -0.5); k.box(2, 0.05, 0.8, C.wood, 0, 0.9, -0.5); if (c.col % 2) { k.box(0.9, 1, 0.8, C.black, 0, 0, -0.4); k.box(0.4, 0.2, 0.02, glow(0xff6a20, 1.8), 0, 0.3, 0.02); } } else { table(k, 1.8, 0.76, 1.1, C.wood, C.darkWood); for (const z of [-0.85, 0.85]) chair(k.at(R(-0.3, 0.3), 0, z, z > 0 ? Math.PI : 0), C.wood, C.darkWood); for (const x of [-0.5, 0.4]) k.tube(0.13, 0.13, 0.02, C.white, x, 0.76, 0.2); } });
  D.props('%', ['bedroom', 'parlour'], (k, c) => { if (D.type(c) === 'bedroom') { k.box(1.6, 2.1, 0.8, C.darkWood); k.box(0.03, 1.8, 0.03, C.black, 0, 0.15, 0.41); } else rack(k, 2.1, 5, C.darkWood, C.wood, books(R, 0.7), 0.6); });
  let baby = 0; D.props('=', 'nursery', (k, c) => { if (baby++) { for (let i = 0; i < 6; i++) k.box(0.3, 0.3, 0.3, [C.red, C.blue, C.yellow][i % 3], (i % 3) * 0.33 - 0.33, i > 2 ? 0.3 : 0, 0); return; } const cot = D.mover(c.x, 0.12, c.z, 0, (g) => { g.box(1.3, 0.1, 0.75, C.white, 0, 0.3, 0); for (const z of [-0.36, 0.36]) for (let x = -0.6; x <= 0.61; x += 0.2) g.box(0.03, 0.5, 0.03, C.white, x, 0.38, z); for (const z of [-0.36, 0.36]) g.box(1.3, 0.05, 0.05, C.white, 0, 0.88, z); for (const x of [-0.5, 0.5]) g.box(0.06, 0.08, 0.95, C.wood, x, 0, 0); }); D.tick((dt, time) => { cot.rotation.x = Math.sin(time * 1.6) * 0.09; }); });
  D.props('=', 'parlour', (k) => { k.box(1.8, 0.42, 0.85, C.green); k.box(1.8, 0.95, 0.2, C.green, 0, 0, -0.42); for (const x of [-0.9, 0.9]) k.box(0.2, 0.65, 0.85, C.green, x); });
  D.hang(['parlour', 'bedroom', 'kitchen', 'nursery'], { max: 9, gap: 2 }, (k) => { k.box(0.6, 0.75, 0.05, C.brass, 0, 1.4, 0.02); k.box(0.48, 0.62, 0.02, C.darkWood, 0, 1.465, 0.045); k.ball(0.1, C.bone, 0, 1.85, 0.04); });

  // Barn: hay everywhere, stalls, hanging tools, tractor.
  D.rails(['barn', 'loft'], C.wood, C.wood, { y: (c) => (D.type(c) === 'loft' ? 3 : 0), heights: [0.4, 0.8, 1.2], thick: 0.09 });
  const bale = (k, y = 0) => { k.box(1.1, 0.5, 0.55, paint(0xa88a40), 0, y, 0); for (const x of [-0.3, 0.3]) k.box(0.03, 0.52, 0.57, C.rope, x, y - 0.005, 0); };
  D.props('%', 'barn', (k) => { for (let y = 0; y < 4; y++) for (const z of [-0.55, 0, 0.55]) bale(k.at(y % 2 ? 0.2 : -0.15, 0, z), y * 0.5); });
  D.litter(['loft', 'barn'], 9, (k) => { bale(k); if (R() < 0.4) bale(k.at(0, 0, 0), 0.5); }, { gap: 3 });
  D.hang('barn', { max: 9, gap: 3 }, (k, c, i) => { if (i % 2) { k.box(0.05, 1.5, 0.05, C.wood, 0, 0.5, 0.1); for (const x of [-0.12, 0, 0.12]) k.box(0.02, 0.35, 0.02, C.steel, x, 1.95, 0.1); } else { k.mesh(new THREE.TorusGeometry(0.4, 0.05, 5, 10), C.darkWood, 0, 1.6, 0.1); for (const a of [0, 0.785, 1.57, 2.36]) k.box(0.76, 0.04, 0.04, C.darkWood, 0, 1.58, 0.1, { rz: a }); } });
  const lofted = D.rooms('barn')[0].at; for (let r = lofted[0]; r <= lofted[2]; r += 4) kit.box(Math.abs(lofted[3] - lofted[1] + 1) * 2, 0.25, 0.25, C.wood, (lofted[1] + lofted[3] + 1), 5.7, (r + 0.5) * 2);
  D.props('%', 'cellar', (k) => rack(k, 2, 4, C.darkWood, C.wood, (s, y) => { for (let x = -0.8; x < 0.85; x += 0.22) s.tube(0.08, 0.08, 0.2, [C.red, C.green, C.brass, C.bone][Math.floor(R(0, 3.9))], x, y, 0, { sides: 6 }); }));

  // Orchard, graves, well, windmill.
  for (const t of level.find('T')) { const k = kit.at(t.x, 0, t.z); k.tube(0.15, 0.28, 1.8, C.darkWood, 0, 0, 0, { sides: 6 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.mesh(new THREE.CylinderGeometry(0.03, 0.09, 1.5, 4), C.darkWood, Math.cos(a) * 0.5, 2.1, Math.sin(a) * 0.5, { rz: -Math.cos(a) * 0.9, rx: Math.sin(a) * 0.9 }); k.ball(R(0.6, 0.9), paint(0x3e4c26, { flatShading: true }), Math.cos(a) * 0.9, 2.7 + (i % 2) * 0.4, Math.sin(a) * 0.9); k.ball(0.08, C.red, Math.cos(a) * 1.2, 0.07, Math.sin(a) * 1.3); } }
  D.props('=', 'graves', (k) => { k.box(0.8, 0.9, 0.16, C.stone, 0, 0, -0.5, { rz: R(-0.12, 0.12) }); k.box(0.9, 0.14, 1.5, surface('soil'), 0, 0, 0.3); k.box(0.12, 0.2, 0.12, C.yellow, 0.2, 0.14, 0); });
  const [wr, wc] = map.extra.well[0], well = kit.cell(wr, wc); D.done.add(level.at(wr, wc)); well.tube(0.95, 1, 0.85, C.stone, 0, 0, 0, { sides: 10 }); well.tube(0.75, 0.75, 0.02, C.black, 0, 0.85, 0, { sides: 10 }); for (const x of [-0.9, 0.9]) well.box(0.13, 2.3, 0.13, C.wood, x); for (const s of [-1, 1]) well.mesh(new THREE.BoxGeometry(2.4, 0.08, 1), C.darkWood, 0, 2.45, s * 0.4, { rx: s * 0.6 }); const pail = D.mover(kit.level.at(wr, wc).x, 1.9, level.at(wr, wc).z, 0, (k) => { k.box(0.02, 0.8, 0.02, C.rope, 0, -0.6, 0); k.tube(0.16, 0.12, 0.3, C.steel, 0, -0.9, 0); }); D.tick((dt, t) => { pail.rotation.z = Math.sin(t * 1.4) * 0.12; });
  const [mr, mc] = map.extra.mill[0], mill = level.at(mr, mc); D.done.add(mill); for (const x of [-1, 1]) for (const z of [-1, 1]) kit.mesh(new THREE.BoxGeometry(0.12, 9, 0.12), C.steel, mill.x + x * 0.5, 4.4, mill.z + z * 0.5, { rz: x * 0.07, rx: -z * 0.07 }); for (const y of [2, 4, 6]) kit.box(1.5 - y * 0.12, 0.08, 1.5 - y * 0.12, C.dark, mill.x, y, mill.z);
  const vane = D.mover(mill.x, 9, mill.z + 0.4, 0, (k) => { k.ball(0.18, C.dark, 0, 0, 0); for (let i = 0; i < 10; i++) k.box(0.3, 1.5, 0.04, C.steel, Math.sin(i * 0.628) * 0.95, Math.cos(i * 0.628) * 0.95 - 0.75, 0, { rz: -i * 0.628, ry: 0.4 }); }); D.tick((dt, time) => { vane.rotation.z += dt * (0.7 + Math.sin(time * 0.2) * 0.5); });
  D.props('=', ['well', 'yard', 'orchard'], (k) => { k.box(1.8, 0.55, 0.7, C.steel, 0, 0.1, 0); k.box(1.6, 0.03, 0.5, C.black, 0, 0.62, 0); });
  D.props('%', 'yard', (k) => { k.tube(0.8, 0.8, 1.2, paint(0xa88a40), 0, 0.8, 0, { rx: Math.PI / 2, sides: 12 }); });
  const grass = []; for (const c of level.floor) { if (!c.sky || ['corn', 'heart', 'well'].includes(D.type(c))) continue; if (c.col >= (map.old ?? 99) && c.col % 2) continue; for (let i = 0; i < (c.col >= (map.old ?? 99) ? 1 : 2); i++) { const s = R(0.8, 1.6); grass.push(placed(c.x + R(-1, 1), 0, c.z + R(-1, 1), R(0, 6), s, s, s)); } } kit.many(tuft(), paint(0x5c6832, { roughness: 1, side: THREE.DoubleSide }), grass, false);
  D.litter('orchard', 3, (k) => barrel(k, C.wood)); D.litter('heart', 3, (k) => { k.ball(0.26, paint(0xb0662a), 0, 0.2, 0); k.box(0.05, 0.12, 0.05, C.green, 0, 0.42, 0); }, { gap: 1.5 }); D.litter('yard', 8, (k) => { k.ball(R(0.2, 0.32), paint(0xb0662a), 0, 0.2, 0); }, { gap: 6 });
  void crate; void pines;
}
