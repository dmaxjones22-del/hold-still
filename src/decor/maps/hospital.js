// Mercy Ward. Its own idea: call lights over every door, which go red when something is close to them.
import { C, CELL, THREE, barrel, boxes, chair, crate, glass, glow, metal, near, paint, papers, puddle, rack, stool, table } from '../toolkit.js';
import { DEPARTMENTS } from '../../maps/gen/mercyWard.js';

function wheelchair(k) {
  k.box(0.5, 0.06, 0.5, C.black, 0, 0.48, 0); k.box(0.5, 0.5, 0.05, C.black, 0, 0.55, -0.26);
  for (const s of [-1, 1]) { k.tube(0.3, 0.3, 0.04, C.rubber, s * 0.31, 0.3, -0.1, { rz: Math.PI / 2, sides: 10 }); k.tube(0.09, 0.09, 0.04, C.rubber, s * 0.24, 0.09, 0.35, { rz: Math.PI / 2 }); k.box(0.04, 0.04, 0.5, C.chrome, s * 0.27, 0.72, 0); k.box(0.12, 0.03, 0.2, C.chrome, s * 0.13, 0.14, 0.42); }
}
function gurney(k) {
  k.box(0.7, 0.1, 1.9, C.cloth, 0, 0.8, 0); k.box(0.74, 0.05, 1.95, C.chrome, 0, 0.74, 0);
  for (const x of [-0.3, 0.3]) for (const z of [-0.8, 0.8]) { k.box(0.04, 0.7, 0.04, C.chrome, x, 0.06, z); k.tube(0.06, 0.06, 0.04, C.rubber, x, 0.06, z, { rz: Math.PI / 2 }); }
  k.box(0.62, 0.16, 1.1, C.white, 0, 0.9, 0.2);
}
function drip(k) { k.tube(0.02, 0.02, 1.8, C.chrome); k.tube(0.22, 0.22, 0.03, C.chrome); k.box(0.3, 0.02, 0.02, C.chrome, 0, 1.78, 0); k.box(0.13, 0.22, 0.05, glass(0xc8b070, 0.6), 0.12, 1.52, 0); }

export function dressHospital(D, scene) {
  const { kit, map, R } = D;
  scene.background.setHex(0x0b1214);
  kit.world.group.add(new THREE.HemisphereLight(0xc4dcd2, 0x1c2824, 0.42));
  const frames = Object.fromEntries(Object.entries(DEPARTMENTS).map(([k, d]) => [k, paint(d.colour)]));

  // Doors: department colours, and names over the ones that open onto a corridor.
  for (const d of map.doors) {
    const colour = frames[d.type] ?? C.dark, door = kit.cell(d.row, d.col, d.axis === 'ns' ? 0 : Math.PI / 2);
    for (const z of [-0.98, 0.98]) { for (const x of [-0.94, 0.94]) door.box(0.12, 2.4, 0.16, colour, x, 0, z); door.box(2, 0.12, 0.16, colour, 0, 2.28, z); }
    if (d.type === 'morgue' || d.type === 'laundry') for (let x = -0.8; x <= 0.8; x += 0.2) door.box(0.18, D.R(1.6, 2.1), 0.02, glass(0xaec2b8, 0.42), x, 0.25, D.R(-0.05, 0.05)); // strip curtain
    else if (d.type !== 'courtyard') door.box(0.06, 2.15, 1.5, paint(0x8b9484), 0.9, 0, 0.1);
  }
  const lit = map.doors.filter((d) => d.face);
  for (const d of lit) {
    const door = kit.cell(d.row, d.col, d.axis === 'ns' ? (d.face > 0 ? 0 : Math.PI) : (d.face > 0 ? Math.PI / 2 : -Math.PI / 2));
    door.sign(DEPARTMENTS[d.type].label, 1.5, 0.28, 0, 2.62, 1.02, { back: `#${DEPARTMENTS[d.type].colour.toString(16).padStart(6, '0')}`, ink: '#f0ecd8' });
    door.box(0.2, 0.12, 0.1, C.black, 0, 2.84, 1.02);
  }
  const lamps = D.swarm(new THREE.BoxGeometry(0.16, 0.1, 0.12), new THREE.MeshBasicMaterial(), lit.length);
  const spots = lit.map((d, i) => {
    const c = D.at(d.row, d.col), dx = d.axis === 'ew' ? d.face * 1.08 : 0, dz = d.axis === 'ns' ? d.face * 1.08 : 0;
    lamps.put(i, c.x + dx, 2.9, c.z + dz); lamps.tint(i, 0x2a4a38); return [c.x, c.z];
  });
  D.tick((dt, time, m) => spots.forEach(([x, z], i) => { const n = near(m, x, z, 11); lamps.tint(i, n ? 0xff2010 : 0x3f8f62, n ? (Math.sin(time * (4 + n * 14)) > 0 ? 2.4 : 0.15) : 0.55); }));

  // Painted lines from reception to the main departments, side by side.
  map.lines.forEach(({ type, path }, lane) => {
    const off = (lane - (map.lines.length - 1) / 2) * 0.2, mat = paint(DEPARTMENTS[type].colour, { roughness: 0.5 });
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], y = 0.012 + lane * 0.002;
      if (map.grid[a[0]][a[1]] === '/' || map.grid[b[0]][b[1]] === '/') continue;
      const x = (a[1] + b[1] + 1) * CELL / 2 + off, z = (a[0] + b[0] + 1) * CELL / 2 + off;
      kit.sheet(a[0] === b[0] ? 2.12 : 0.12, a[0] === b[0] ? 0.12 : 2.12, mat, x, y, z);
    }
  });

  // Courtyard: dead tree, ivy, rain-stained benches, moonlight.
  D.windows({ sill: 0.8, head: 2.6, inside: paint(0x4c5a52), outside: paint(0x5a3a30), pane: glass(0x9cc4c8, 0.16) });
  const [tr, tc] = map.tree, tree = kit.cell(tr, tc);
  tree.box(1.9, 0.5, 1.9, C.stone); tree.box(1.6, 0.06, 1.6, paint(0x2c2418), 0, 0.48, 0); tree.tube(0.14, 0.3, 3.4, C.darkWood, 0, 0.4, 0, { sides: 6 });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, l = R(1, 2.1); tree.mesh(new THREE.CylinderGeometry(0.02, 0.08, l, 4), C.darkWood, Math.cos(a) * l * 0.38, R(2.4, 4), Math.sin(a) * l * 0.38, { rz: -Math.cos(a) * 0.9, rx: Math.sin(a) * 0.9 }); }
  const cc = D.at(tr, tc); kit.light(0x9fc4e8, 16, 15, cc.x, 5.4, cc.z);
  D.props('=', 'courtyard', (k) => { k.box(1.7, 0.08, 0.5, C.wood, 0, 0.42, 0); for (const x of [-0.7, 0.7]) k.box(0.12, 0.42, 0.45, C.stone, x, 0, 0); });
  D.hang('courtyard', { max: 14 }, (k) => { for (let i = 0; i < 5; i++) k.box(R(0.2, 0.5), R(0.8, 3.4), 0.06, paint(0x2f4426), R(-0.8, 0.8), 0, 0.05); });

  // Corridors: bumper rails, cracked lights, abandoned trolleys, dead lifts.
  D.hang(['hall', 'service'], { max: 60 }, (k, cell, i) => { k.box(2, 0.1, 0.06, C.darkWood, 0, 0.86, 0.06); if (i % 7 === 3) k.box(0.3, 0.5, 0.16, C.red, 0, 1.2, 0.1); });
  D.litter('hall', 5, (k, c) => (c.col % 2 ? wheelchair(k) : drip(k)), { gap: 13 });
  D.litter(['hall', 'lobby', 'ward', 'records'], 14, (k) => papers(k, R), { gap: 7 });
  D.litter(['hall', 'laundry', 'courtyard', 'morgue'], 9, (k) => puddle(k, R(0.6, 1.2)), { gap: 8 });
  const lifts = D.hang('lobby', { max: 2, gap: 4 }, (k) => { k.box(1.9, 2.5, 0.1, C.steel, 0, 0, 0.02); k.box(1.5, 2.25, 0.04, C.black, 0, 0.05, 0.07); k.sign('LIFT', 0.7, 0.22, 0, 2.7, 0.06, { back: '#141414', ink: '#d06030', lit: 0.7 }); });
  const leaves = lifts.flatMap((l) => [-1, 1].map((s) => ({ l, s, group: D.mover(l.x, l.y, l.z, l.yaw, (k) => k.box(0.74, 2.24, 0.05, C.chrome, 0, 0.05, 0.13)) })));
  D.tick((dt, time) => leaves.forEach(({ l, s, group }, i) => { const g = 0.38 + Math.max(0, Math.sin(time * 0.5 + (i >> 1) * 2)) * 0.34; group.position.set(l.x + Math.cos(l.yaw) * s * g, l.y, l.z - Math.sin(l.yaw) * s * g); }));

  // Theatre: table, great lamp on its arm, instrument trays, gallery rail with a row of seats behind it.
  D.rails(['theatre', 'gallery'], C.chrome, C.chrome, { y: () => 0.9 });
  const th = D.room('theatre'), [r0, c0, r1, c1] = th.at;
  let first = true;
  D.props('=', 'theatre', (k, cell) => {
    if (cell.row === 5) {
      k.box(0.8, 0.12, 1.95, C.black, 0, 0.86, 0); k.box(0.4, 0.86, 0.5, C.chrome); k.box(0.7, 0.05, 1.2, C.cloth, 0, 0.98, 0.2);
      const big = D.mover(cell.x, 0, cell.z, 0, (g) => { g.tube(0.05, 0.05, 2.4, C.chrome, 0, 2.4, 0); g.tube(0.2, 0.75, 0.2, C.white, 0, 2.2, 0, { sides: 12 }); g.tube(0.62, 0.62, 0.03, glow(0xe8f4e0, 1.3), 0, 2.17, 0, { sides: 12 }); });
      kit.light(0xe4f4dc, 9, 7, cell.x, 2, cell.z, 'flicker');
      D.tick((dt, time) => { big.rotation.x = Math.sin(time * 0.7) * 0.03; big.rotation.z = Math.cos(time * 0.9) * 0.02; });
    } else if (first) { first = false; k.box(1.3, 1.5, 0.7, C.white); k.tube(0.2, 0.2, 0.05, C.black, 0.2, 1.1, 0.36, { rx: Math.PI / 2 }); for (const x of [-0.4, -0.1]) k.tube(0.09, 0.09, 1, C.green, x, 0.2, 0.42); } else { table(k, 1.6, 0.9, 0.8, C.chrome, C.chrome); for (let x = -0.6; x < 0.7; x += 0.17) k.box(0.03, 0.02, 0.24, C.steel, x, 0.91, 0); }
  });
  for (let c = Math.min(c0, c1) + 2; c < Math.max(c0, c1) - 1; c += 1) chair(kit.at((c + 0.5) * CELL, 0.9, 1.35 * CELL - 1.1, 0), C.red);
  void r0; void r1;
  D.props('=', 'scrub', (k) => { k.box(1.9, 0.2, 0.7, C.chrome, 0, 0.75, 0); k.box(1.7, 0.02, 0.5, C.black, 0, 0.945, 0); for (const x of [-0.5, 0.5]) { k.box(0.04, 0.4, 0.04, C.chrome, x, 0.9, -0.3); k.box(0.04, 0.04, 0.25, C.chrome, x, 1.28, -0.2); } k.box(0.1, 0.75, 0.1, C.steel); });

  // Intensive care: monitors that pick up a pulse when nobody's heart should be beating there.
  const curtains = [paint(0x5b8c88), paint(0x7d8f5e), paint(0x4f7a9a)];
  D.props('%', ['icu', 'ward'], (k, cell) => { const yaw = D.at(cell.row, cell.col - 1)?.char === 'H' || D.at(cell.row, cell.col + 1)?.char === 'H' || D.type(cell) === 'icu'; const g = k.at(0, 0, 0, yaw ? Math.PI / 2 : 0); g.tube(0.02, 0.02, 2, C.chrome, 0, 2.25, 0, { rz: Math.PI / 2 }); for (let x = -0.95; x < 0.95; x += 0.19) g.box(0.19, 1.95, 0.05, curtains[cell.col % 3], x + 0.09, 0.28, (Math.round(x * 10) % 2 ? 0.05 : -0.05)); });
  const beds = D.cells('icu', 'H'), screens = D.swarm(new THREE.PlaneGeometry(0.34, 0.05), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), beds.length);
  beds.forEach((b, i) => { const k = kit.at(b.x + 0.72, 0, b.z - 0.7); k.box(0.36, 1.2, 0.36, C.white); k.box(0.42, 0.34, 0.22, C.black, 0, 1.2, 0); screens.put(i, b.x + 0.72, 1.37, b.z - 0.58); drip(kit.at(b.x - 0.75, 0, b.z - 0.5)); });
  D.tick((dt, time, m) => beds.forEach((b, i) => { const n = near(m, b.x, b.z, 16); const beat = n ? Math.max(0, Math.sin(time * (3 + n * 12) + i)) ** 6 : 0; screens.put(i, b.x + 0.72, 1.37, b.z - 0.58, { sx: 1, sy: 0.35 + beat * 4 }); screens.tint(i, n ? 0xff5040 : 0x40d080, 0.6 + beat); }));
  D.props('=', ['icu', 'nurses', 'lobby'], (k, cell) => {
    const back = D.type(cell) === 'lobby' && cell.row > 29;
    if (back) { for (const x of [-0.62, 0, 0.62]) chair(k.at(x, 0, 0, cell.row === 31 ? 0 : Math.PI), cell.col % 3 ? C.teal : C.red); return; }
    k.box(2, 1.02, 0.5, paint(0x5c6a5a), 0, 0, 0.2); k.box(2, 0.07, 0.95, C.paleWood, 0, 1.02, 0.05); if (cell.col % 3 === 0) { k.box(0.5, 0.36, 0.08, C.black, 0, 1.12, 0); } else if (cell.col % 3 === 1) { k.box(0.24, 0.1, 0.32, C.paper, 0.3, 1.09, 0); k.box(0.24, 0.04, 0.32, C.red, -0.3, 1.09, 0.1); }
  });

  // Mortuary: a wall of drawers, one of them open.
  D.rails('morgue', C.chrome, C.chrome);
  D.hang('morgue', { max: 14 }, (k, cell, i) => { for (const y of [0.08, 0.78, 1.48]) { k.box(1.9, 0.66, 0.12, C.steel, 0, y, 0.04); k.box(0.26, 0.05, 0.08, C.black, 0, y + 0.32, 0.12); k.box(0.3, 0.12, 0.02, C.paper, -0.6, y + 0.45, 0.11); } if (i === 0) { k.box(0.8, 0.06, 1.6, C.chrome, 0, 0.8, 0.8); k.box(0.78, 0.6, 0.06, C.steel, 0, 0.8, 1.6); k.box(0.62, 0.16, 1.4, C.cloth, 0, 0.86, 0.75); } });
  D.props('=', 'morgue', (k, cell) => { k.box(0.9, 0.08, 1.95, C.chrome, 0, 0.85, 0); k.box(0.3, 0.85, 0.3, C.steel); if (cell.col % 2) k.box(0.6, 0.18, 1.6, C.cloth, 0, 0.93, 0); });

  // X-ray, wards and private rooms.
  D.props('=', 'xray', (k) => { gurney(k); k.box(0.12, 2.6, 0.12, C.dark, 0.9, 0, 0); k.box(1.1, 0.1, 0.1, C.dark, 0.45, 2.1, 0); k.tube(0.12, 0.2, 0.4, C.white, 0, 1.75, 0); });
  D.props('%', 'xray', (k) => { k.box(1.6, 2.1, 0.1, C.dark); k.box(1.3, 0.7, 0.02, glass(0x7aa890, 0.5), 0, 1.2, 0.06); });
  D.hang('xray', { max: 4 }, (k, cell, i) => { k.box(1.2, 0.8, 0.08, C.white, 0, 1.3, 0.04); k.box(1.1, 0.7, 0.02, glow(0xa8c8e0, i ? 0.8 : 0.25), 0, 1.35, 0.09); for (let j = 0; j < 5; j++) k.box(0.34, 0.035, 0.01, C.black, 0, 1.45 + j * 0.1, 0.105); k.box(0.05, 0.56, 0.01, C.black, 0, 1.41, 0.106); });
  D.props('=', ['ward', 'patient'], (k, cell) => { if (D.type(cell) === 'patient') { k.box(0.8, 0.9, 0.6, C.paleWood); k.box(0.2, 0.3, 0.2, C.black, 0, 0.9, 0); return; } k.box(2, 1.3, 0.16, paint(0x8d9a82)); k.box(2, 0.06, 0.3, C.wood, 0, 1.3, 0); });
  for (const b of D.cells(['ward', 'patient'], 'H')) if (D.chance(0.7)) { const k = kit.at(b.x + 0.75, 0, b.z - 0.6); k.box(0.4, 0.6, 0.4, C.white); k.box(0.12, 0.16, 0.12, C.blue, 0, 0.6, 0); }

  // Chapel, pharmacy, records.
  const candles = [];
  D.props('=', 'chapel', (k, cell) => {
    if (cell.row <= D.owner.get(cell).at[0]) { k.box(1.8, 0.95, 0.7, C.darkWood); k.box(2, 0.05, 0.85, C.cloth, 0, 0.95, 0); k.box(0.1, 1.1, 0.06, C.brass, 0, 1.1, -0.2); k.box(0.6, 0.1, 0.06, C.brass, 0, 1.75, -0.2); for (const x of [-0.7, -0.45, 0.45, 0.7]) { k.tube(0.04, 0.04, 0.2, C.bone, x, 1, 0); k.ball(0.04, glow(0xffb050, 3), x, 1.25, 0); } candles.push(cell); } else { k.box(1.9, 0.08, 0.45, C.wood, 0, 0.42, 0); k.box(1.9, 0.9, 0.07, C.wood, 0, 0, 0.25); }
  });
  for (const c of candles) kit.light(0xff9a40, 6, 7, c.x, 1.6, c.z + 0.5, 'fire');
  D.props('%', 'pharmacy', (k) => rack(k, 2.1, 5, C.white, C.white, (s, y) => { for (let x = -0.8; x < 0.85; x += 0.2) if (R() < 0.7) s.tube(0.06, 0.06, R(0.12, 0.26), [C.brass, C.white, C.blue, C.red][Math.floor(R(0, 3.9))], x, y, R(-0.2, 0.2), { sides: 6 }); }));
  D.props('=', 'pharmacy', (k) => { k.box(1.9, 1, 0.7, C.white); k.box(0.3, 0.2, 0.3, C.black, 0.4, 1, 0); });
  D.props('%', 'records', (k) => rack(k, 2.5, 6, C.steel, C.steel, (s, y) => { for (let x = -0.85; x < 0.8; x += 0.14) if (R() < 0.82) s.box(0.11, R(0.24, 0.32), 0.6, [C.paper, C.paleWood, C.cloth, C.red][Math.floor(R(0, 3.3))], x, y, 0, { rz: R() < 0.12 ? 0.2 : 0 }); }));

  // Laundry: sheets on lines, breathing.
  const sheets = D.cells('laundry', '%');
  const cloth = D.swarm(new THREE.PlaneGeometry(1.9, 1.9, 3, 1), paint(0xa8a390, { side: THREE.DoubleSide, roughness: 1 }), sheets.length, true);
  sheets.forEach((c, i) => { D.done.add(c); const k = kit.at(c.x, 0, c.z); k.tube(0.015, 0.015, 2, C.rope, 0, 2.3, 0, { rz: Math.PI / 2, sides: 4 }); cloth.put(i, c.x, 1.33, c.z); cloth.tint(i, [0xffffff, 0xd8d0c0, 0xffe0dc][c.col % 3]); if (c.col % 4 === 0) { k.box(0.8, 0.5, 0.6, C.steel, 0, 0.1, 0.5); k.box(0.7, 0.2, 0.5, C.cloth, 0, 0.55, 0.5); } });
  D.tick((dt, time, m) => sheets.forEach((c, i) => { const n = near(m, c.x, c.z, 5); cloth.put(i, c.x, 1.33, c.z, { rx: Math.sin(time * 0.9 + c.col * 0.7 + c.row) * (0.05 + n * 0.4) }); }));
  D.hang('laundry', { max: 5, gap: 2 }, (k) => { k.box(1.1, 1.2, 0.7, C.white, 0, 0, 0.36); k.tube(0.32, 0.32, 0.06, C.chrome, 0, 0.62, 0.72, { rx: Math.PI / 2, sides: 12 }); k.tube(0.25, 0.25, 0.07, C.black, 0, 0.62, 0.725, { rx: Math.PI / 2, sides: 12 }); });
  D.hang(['ward', 'icu', 'patient', 'nurses'], { max: 12, gap: 5 }, (k, c, i) => { if (i % 2) { k.box(0.9, 0.6, 0.03, C.paper, 0, 1.3, 0.02); k.box(0.5, 0.05, 0.01, C.red, 0, 1.6, 0.04); } else { k.box(0.5, 0.4, 0.05, C.white, 0, 1.4, 0.03); k.tube(0.05, 0.05, 0.2, C.green, 0.15, 1.45, 0.08); } });
  D.litter('lobby', 2, (k) => { k.tube(0.3, 0.22, 0.5, C.stone); for (let i = 0; i < 6; i++) k.box(0.05, 0.9, 0.05, C.darkWood, Math.cos(i) * 0.12, 0.4, Math.sin(i) * 0.12, { rz: Math.cos(i) * 0.4, rx: Math.sin(i) * 0.4 }); }, { gap: 8 });
  void barrel; void boxes; void crate; void metal; void stool;
}
