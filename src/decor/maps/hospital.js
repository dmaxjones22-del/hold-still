// Mercy Ward, one storey at a time. Its own idea: call lights over every door, which go red when something is close to them.
import { nightSky } from '../sky.js';
import { C, CELL, SIDES, THREE, barrel, books, boxes, chair, crate, glass, glow, near, paint, papers, pipeRun, puddle, rack, stool, table } from '../toolkit.js';
import { DEPARTMENTS } from '../../maps/gen/mercyWard.js';
import { planMapDoors } from '../../furniture/doors.js';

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
  const { kit, map, R, level } = D;
  const storey = map.name, below = storey === 'basement', roof = storey === 'roof';
  scene.background.setHex(0x0b1214);
  if (roof) nightSky(kit.world, scene, 'cool', { fog: 0.017, strength: 1.5 });
  else kit.world.group.add(new THREE.HemisphereLight(below ? 0xb8b8a4 : 0xc4dcd2, below ? 0x241c14 : 0x1c2824, below ? 0.34 : 0.42));
  const frames = Object.fromEntries(Object.entries(DEPARTMENTS).map(([k, d]) => [k, paint(d.colour)]));

  // Doors: department colours, and names over the ones that open onto a corridor.
  D.doorPlans ??= planMapDoors(level);
  for (const d of map.doors) {
    const colour = frames[d.type] ?? C.dark, door = kit.cell(d.row, d.col, d.axis === 'ns' ? 0 : Math.PI / 2);
    for (const z of [-0.98, 0.98]) { for (const x of [-0.94, 0.94]) door.box(0.12, 2.4, 0.16, colour, x, 0, z); door.box(2, 0.12, 0.16, colour, 0, 2.28, z); }
    if (d.type === 'morgue' || d.type === 'laundry' || d.type === 'kitchen') for (let x = -0.8; x <= 0.8; x += 0.2) door.box(0.18, D.R(1.6, 2.1), 0.02, glass(0xaec2b8, 0.42), x, 0.25, D.R(-0.05, 0.05)); // strip curtain
    else if (d.type !== 'courtyard' && d.type !== 'stairs') {
      const plan = D.doorPlans.get(`${d.row},${d.col}`);
      if (plan?.kind === 'swing') {
        plan.hasLeaf = true;
        door.box(0.06, 2.15, 1.42, paint(0x8b9484), plan.hingeSide * 0.91, 0, plan.swingSide * (0.96 + 0.71));
      }
    }
  }
  const lit = map.doors.filter((d) => d.face);
  for (const d of lit) {
    const door = kit.cell(d.row, d.col, d.axis === 'ns' ? (d.face > 0 ? 0 : Math.PI) : (d.face > 0 ? Math.PI / 2 : -Math.PI / 2));
    const dept = DEPARTMENTS[d.type], top = D.at(d.row, d.col).top, lift = Math.min(0, top - 3.3 + 0.12);
    if (dept) door.sign(dept.label, 1.5, 0.28, 0, 2.62 + lift, 1.02, { back: `#${dept.colour.toString(16).padStart(6, '0')}`, ink: '#f0ecd8' });
    else door.sign('STAIRS', 1.5, 0.28, 0, 2.62 + lift, 1.02, { back: '#1f6b3c', ink: '#f0ecd8', lit: 0.8 });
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
  const shaft = D.room('courtyard') ?? D.room('well');
  if (shaft) { const [r0, c0, r1, c1] = shaft.at, x = (c0 + c1 + 1), z = (r0 + r1 + 1); kit.light(0x9fc4e8, 26, 24, x, storey === 'ground' ? 5.4 : 1.2, z); }
  if (map.tree) {
  const [tr, tc] = map.tree, tree = kit.cell(tr, tc);
  tree.box(1.9, 0.5, 1.9, C.stone); tree.box(1.6, 0.06, 1.6, paint(0x2c2418), 0, 0.48, 0); tree.tube(0.09, 0.3, 6.8, C.darkWood, 0, 0.4, 0, { sides: 6 });
  for (let i = 0; i < 16; i++) { const a = i * 2.4, l = R(1, 2.6); tree.mesh(new THREE.CylinderGeometry(0.02, 0.08, l, 4), C.darkWood, Math.cos(a) * l * 0.38, R(2.4, 7), Math.sin(a) * l * 0.38, { rz: -Math.cos(a) * 0.9, rx: Math.sin(a) * 0.9 }); }
  }
  D.props('=', 'courtyard', (k) => { k.box(1.7, 0.08, 0.5, C.wood, 0, 0.42, 0); for (const x of [-0.7, 0.7]) k.box(0.12, 0.42, 0.45, C.stone, x, 0, 0); });
  D.hang(['courtyard'], { max: 14 }, (k) => { for (let i = 0; i < 5; i++) k.box(R(0.2, 0.5), R(0.8, 3.4), 0.06, paint(0x2f4426), R(-0.8, 0.8), 0, 0.05); });

  // Corridors: bumper rails, cracked lights, abandoned trolleys, dead lifts.
  D.hang(['hall', 'service'], { max: 130 }, (k, cell, i) => { k.box(2, 0.1, 0.06, below ? C.yellow : C.darkWood, 0, 0.86, 0.06); if (i % 7 === 3) k.box(0.3, 0.5, 0.16, C.red, 0, 1.2, 0.1); });
  D.litter(['hall', 'service'], 9, (k, c) => (c.col % 2 ? wheelchair(k) : drip(k)), { gap: 13 });
  D.litter(['hall', 'lobby', 'ward', 'records', 'office', 'balcony', 'emergency'], 26, (k) => papers(k, R), { gap: 7 });
  D.litter(['hall', 'service', 'laundry', 'courtyard', 'morgue', 'boiler', 'roof'], 18, (k) => puddle(k, R(0.6, 1.2)), { gap: 8 });
  const lifts = D.hang(below ? 'service' : roof ? 'lifts' : ['lobby', 'balcony'], { max: 2, gap: 4 }, (k) => { k.box(1.9, 2.5, 0.1, C.steel, 0, 0, 0.02); k.box(1.5, 2.25, 0.04, C.black, 0, 0.05, 0.07); k.sign('LIFT', 0.7, 0.22, 0, 2.7, 0.06, { back: '#141414', ink: '#d06030', lit: 0.7 }); });
  const leaves = lifts.flatMap((l) => [-1, 1].map((s) => ({ l, s, group: D.mover(l.x, l.y, l.z, l.yaw, (k) => k.box(0.74, 2.24, 0.05, C.chrome, 0, 0.05, 0.13)) })));
  D.tick((dt, time) => leaves.forEach(({ l, s, group }, i) => { const g = 0.38 + Math.max(0, Math.sin(time * 0.5 + (i >> 1) * 2)) * 0.34; group.position.set(l.x + Math.cos(l.yaw) * s * g, l.y, l.z - Math.sin(l.yaw) * s * g); }));

  // Theatre: table, great lamp on its arm, instrument trays, gallery rail with a row of seats behind it.
  let first = true;
  D.props('=', 'theatre', (k, cell) => {
    const [tableRow, tableCol] = D.room('theatre').table;
    if (cell.row === tableRow && Math.abs(cell.col - tableCol) < 1) {
      k.box(0.8, 0.12, 1.95, C.black, 0, 0.86, 0); k.box(0.4, 0.86, 0.5, C.chrome); k.box(0.7, 0.05, 1.2, C.cloth, 0, 0.98, 0.2);
      const big = D.mover(cell.x, 0, cell.z, 0, (g) => { g.tube(0.05, 0.05, 2.4, C.chrome, 0, 2.4, 0); g.tube(0.2, 0.75, 0.2, C.white, 0, 2.2, 0, { sides: 12 }); g.tube(0.62, 0.62, 0.03, glow(0xe8f4e0, 1.3), 0, 2.17, 0, { sides: 12 }); });
      kit.light(0xe4f4dc, 9, 7, cell.x, 2, cell.z, 'flicker');
      D.tick((dt, time) => { big.rotation.x = Math.sin(time * 0.7) * 0.03; big.rotation.z = Math.cos(time * 0.9) * 0.02; });
    } else if (first) { first = false; k.box(1.3, 1.5, 0.7, C.white); k.tube(0.2, 0.2, 0.05, C.black, 0.2, 1.1, 0.36, { rx: Math.PI / 2 }); for (const x of [-0.4, -0.1]) k.tube(0.09, 0.09, 1, C.green, x, 0.2, 0.42); } else { table(k, 1.6, 0.9, 0.8, C.chrome, C.chrome); for (let x = -0.6; x < 0.7; x += 0.17) k.box(0.03, 0.02, 0.24, C.steel, x, 0.91, 0); }
  });
  D.props('%', 'theatre', (k, cell) => { if (cell.col % 2) { k.box(1.2, 1.7, 0.6, C.white); k.box(1, 1.3, 0.03, glass(0x9cc0c4, 0.4), 0, 0.3, 0.32); for (const y of [0.4, 0.8, 1.2]) for (let x = -0.4; x < 0.5; x += 0.2) k.tube(0.05, 0.05, R(0.1, 0.24), [C.brass, C.white, C.blue][Math.round(Math.abs(x * 5)) % 3], x, y, 0.36); } else { k.box(0.8, 1.3, 0.7, C.steel); k.box(0.7, 0.5, 0.3, C.black, 0, 1.3, 0); k.box(0.5, 0.34, 0.02, glow(0x60c8a0, 0.6), 0, 1.38, 0.16); drip(k.at(0.7, 0, 0.2)); } });
  D.props('%', 'morgue', (k) => { k.box(1.7, 2.1, 0.9, C.steel); for (const y of [0.1, 1.1]) { k.box(1.5, 0.9, 0.05, C.chrome, 0, y, 0.46); k.box(0.3, 0.06, 0.08, C.black, 0, y + 0.4, 0.5); } });
  D.props('%', 'playroom', (k) => { for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) k.box(0.1, 1.7, 0.1, C.red, x, 0, z); k.box(1.7, 0.1, 1.7, C.blue, 0, 0.9, 0); k.box(1.9, 0.1, 1.9, C.yellow, 0, 1.7, 0); });
  // Whatever was left in the corridors, in reception and on the balcony when everyone went.
  D.props('=', ['hall', 'service'], (k, cell) => { const wall = SIDES.findIndex(([a, b]) => D.at(cell.row + a, cell.col + b)?.char === '#'), g = k.at(0, 0, 0, [0, Math.PI, Math.PI / 2, -Math.PI / 2][Math.max(0, wall)]), n = (cell.row * 3 + cell.col) % 5; if (n === 0) gurney(g.at(0, 0, -0.35, Math.PI / 2)); else if (n === 1) { for (const x of [-0.6, 0, 0.6]) chair(g.at(x, 0, -0.55), C.teal); } else if (n === 2) { g.box(1.1, 0.9, 0.55, C.steel, 0, 0.12, -0.5); for (let i = 0; i < 5; i++) g.box(0.22, 0.16, 0.3, [C.white, C.cloth, C.paper][i % 3], -0.4 + i * 0.2, 1.02, -0.5); } else if (n === 3) { g.box(1.5, 0.5, 0.7, C.wood, 0, 0, -0.4); g.box(1.1, 0.4, 0.6, C.paleWood, 0.1, 0.5, -0.4, { ry: 0.1 }); g.box(0.5, 0.3, 0.4, C.paper, -0.1, 0.9, -0.4, { ry: 0.4 }); } else { wheelchair(g.at(-0.3, 0, -0.3, 0.5)); drip(g.at(0.5, 0, -0.5)); } });
  D.props('=', 'balcony', (k, cell) => { if (cell.col % 2) { k.box(1.8, 0.4, 0.7, C.red, 0, 0.1, 0); k.box(1.8, 0.5, 0.16, C.red, 0, 0.5, -0.3); } else { k.box(0.9, 0.5, 0.9, C.stone); for (let i = 0; i < 9; i++) k.box(0.04, R(0.5, 1.3), 0.1, C.darkWood, R(-0.3, 0.3), 0.45, R(-0.3, 0.3), { rz: R(-0.4, 0.4), rx: R(-0.4, 0.4) }); } });
  D.props('%', ['lobby', 'balcony'], (k, cell) => { if (cell.col % 2) { k.box(0.7, 3.3, 0.7, C.white); k.box(0.8, 1.1, 0.8, C.darkWood); k.box(0.82, 0.12, 0.82, C.brass, 0, 1.1, 0); } else { k.box(1.6, 2, 0.12, C.darkWood, 0, 0.1, 0); for (const z of [-0.08, 0.08]) { k.box(1.4, 1.3, 0.02, C.paper, 0, 0.6, z); for (let y = 0.8; y < 1.8; y += 0.2) k.box(1, 0.05, 0.01, C.black, 0, y, z * 1.2); } } });
  D.props('=', 'scrub', (k) => { k.box(1.9, 0.2, 0.7, C.chrome, 0, 0.75, 0); k.box(1.7, 0.02, 0.5, C.black, 0, 0.945, 0); for (const x of [-0.5, 0.5]) { k.box(0.04, 0.4, 0.04, C.chrome, x, 0.9, -0.3); k.box(0.04, 0.04, 0.25, C.chrome, x, 1.28, -0.2); } k.box(0.1, 0.75, 0.1, C.steel); });

  // Intensive care: monitors that pick up a pulse when nobody's heart should be beating there.
  const curtains = [paint(0x5b8c88), paint(0x7d8f5e), paint(0x4f7a9a)];
  D.props('%', ['icu', 'ward', 'emergency', 'triage', 'patient'], (k, cell) => { const yaw = D.at(cell.row, cell.col - 1)?.char === 'H' || D.at(cell.row, cell.col + 1)?.char === 'H'; const g = k.at(0, 0, 0, yaw ? Math.PI / 2 : 0); g.tube(0.02, 0.02, 2, C.chrome, 0, 2.25, 0, { rz: Math.PI / 2 }); for (let x = -0.95; x < 0.95; x += 0.19) g.box(0.19, 1.95, 0.05, curtains[cell.col % 3], x + 0.09, 0.28, (Math.round(x * 10) % 2 ? 0.05 : -0.05)); });
  const beds = D.cells(['icu', 'emergency'], 'H'), screens = D.swarm(new THREE.PlaneGeometry(0.34, 0.05), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), beds.length);
  beds.forEach((b, i) => { const k = kit.at(b.x + 0.72, 0, b.z - 0.7); k.box(0.36, 1.2, 0.36, C.white); k.box(0.42, 0.34, 0.22, C.black, 0, 1.2, 0); screens.put(i, b.x + 0.72, 1.37, b.z - 0.58); drip(kit.at(b.x - 0.75, 0, b.z - 0.5)); });
  D.tick((dt, time, m) => beds.forEach((b, i) => { const n = near(m, b.x, b.z, 16); const beat = n ? Math.max(0, Math.sin(time * (3 + n * 12) + i)) ** 6 : 0; screens.put(i, b.x + 0.72, 1.37, b.z - 0.58, { sx: 1, sy: 0.35 + beat * 4 }); screens.tint(i, n ? 0xff5040 : 0x40d080, 0.6 + beat); }));
  D.props('=', ['icu', 'nurses', 'triage', 'emergency', 'lobby'], (k, cell) => {
    const back = D.type(cell) === 'lobby' && cell.row > 31;
    if (back) { for (const x of [-0.62, 0, 0.62]) chair(k.at(x, 0, 0, cell.row === 33 ? 0 : Math.PI), cell.col % 3 ? C.teal : C.red); return; }
    k.box(2, 1.02, 0.5, paint(0x5c6a5a), 0, 0, 0.2); k.box(2, 0.07, 0.95, C.paleWood, 0, 1.02, 0.05); if (cell.col % 3 === 0) { k.box(0.5, 0.36, 0.08, C.black, 0, 1.12, 0); } else if (cell.col % 3 === 1) { k.box(0.24, 0.1, 0.32, C.paper, 0.3, 1.09, 0); k.box(0.24, 0.04, 0.32, C.red, -0.3, 1.09, 0.1); }
  });

  // Mortuary: a wall of drawers, one of them open.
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

  // Laundry: sheets on lines, breathing.
  const sheets = D.cells('laundry', '%');
  const cloth = D.swarm(new THREE.PlaneGeometry(1.9, 1.9, 3, 1), paint(0xa8a390, { side: THREE.DoubleSide, roughness: 1 }), sheets.length, true);
  sheets.forEach((c, i) => { D.done.add(c); const k = kit.at(c.x, 0, c.z); k.tube(0.015, 0.015, 2, C.rope, 0, 2.3, 0, { rz: Math.PI / 2, sides: 4 }); cloth.put(i, c.x, 1.33, c.z); cloth.tint(i, [0xffffff, 0xd8d0c0, 0xffe0dc][c.col % 3]); if (c.col % 4 === 0) { k.box(0.8, 0.5, 0.6, C.steel, 0, 0.1, 0.5); k.box(0.7, 0.2, 0.5, C.cloth, 0, 0.55, 0.5); } });
  D.tick((dt, time, m) => sheets.forEach((c, i) => { const n = near(m, c.x, c.z, 5); cloth.put(i, c.x, 1.33, c.z, { rx: Math.sin(time * 0.9 + c.col * 0.7 + c.row) * (0.05 + n * 0.4) }); }));
  D.hang('laundry', { max: 5, gap: 2 }, (k) => { k.box(1.1, 1.2, 0.7, C.white, 0, 0, 0.36); k.tube(0.32, 0.32, 0.06, C.chrome, 0, 0.62, 0.72, { rx: Math.PI / 2, sides: 12 }); k.tube(0.25, 0.25, 0.07, C.black, 0, 0.62, 0.725, { rx: Math.PI / 2, sides: 12 }); });
  D.hang(['ward', 'icu', 'patient', 'nurses'], { max: 24, gap: 5 }, (k, c, i) => { if (i % 2) { k.box(0.9, 0.6, 0.03, C.paper, 0, 1.3, 0.02); k.box(0.5, 0.05, 0.01, C.red, 0, 1.6, 0.04); } else { k.box(0.5, 0.4, 0.05, C.white, 0, 1.4, 0.03); k.tube(0.05, 0.05, 0.2, C.green, 0.15, 1.45, 0.08); } });
  D.litter('lobby', 2, (k) => { k.tube(0.3, 0.22, 0.5, C.stone); for (let i = 0; i < 6; i++) k.box(0.05, 0.9, 0.05, C.darkWood, Math.cos(i) * 0.12, 0.4, Math.sin(i) * 0.12, { rz: Math.cos(i) * 0.4, rx: Math.sin(i) * 0.4 }); }, { gap: 8 });

  // Years of neglect: ceiling tiles down with their cables hanging, service pipes, radiators, notices, bags and broken glass.
  const indoors = ['hall', 'lobby', 'balcony', 'ward', 'icu', 'emergency', 'triage', 'nurses', 'canteen', 'records', 'office', 'playroom', 'pharmacy', 'solarium'];
  D.litter([...indoors, 'service', 'bedstore'], 46, (k, cell) => {
    const h = (cell.open ? 3.3 : cell.top - cell.y) - 0.02;
    if (!cell.open) { k.box(0.98, 0.03, 0.98, C.black, 0, h, 0); k.box(0.94, 0.03, 0.94, C.paper, 0.2, h - 0.34, 0.1, { rx: 0.5, rz: 0.3 }); for (let i = 0; i < 3; i++) k.box(0.02, R(0.3, 1.1), 0.02, i ? C.black : C.red, R(-0.4, 0.4), h - R(0.4, 1), R(-0.4, 0.4), { rz: R(-0.2, 0.2) }); }
    for (let i = 0; i < 5; i++) k.box(R(0.1, 0.4), 0.03, R(0.1, 0.35), C.paper, R(-0.7, 0.7), 0, R(-0.7, 0.7), { ry: R(0, 3) });
  }, { gap: 5 });
  D.litter(['lobby', 'balcony', 'canteen', 'bedstore', 'ward', 'playroom', 'boiler', 'stores'], 34, (k, cell) => { const n = (cell.row * 5 + cell.col * 3) % 6; if (n === 0) { k.ball(0.32, C.black, 0, 0.26, 0); k.ball(0.26, C.black, 0.4, 0.2, 0.2); } else if (n === 1) { k.box(0.42, 0.05, 0.42, C.red, 0, 0.2, 0, { rz: 1.4 }); k.box(0.42, 0.42, 0.04, C.red, 0.2, 0, 0, { rx: 1.2 }); } else if (n === 2) wheelchair(k); else if (n === 3) { k.box(0.5, 0.3, 0.36, C.wood); k.box(0.52, 0.06, 0.38, C.darkWood, 0, 0.26, 0); } else if (n === 4) papers(k, R); else { k.tube(0.2, 0.16, 0.42, C.steel); papers(k, R); } }, { gap: 4 });
  D.hang([...indoors, 'service'], { max: 60, gap: 4 }, (k, cell, i) => {
    if (i % 4 === 0) { k.box(1.3, 0.7, 0.16, C.white, 0, 0.12, 0.12); for (let x = -0.55; x < 0.6; x += 0.18) k.box(0.05, 0.62, 0.05, C.steel, x, 0.16, 0.21); } // radiator
    else if (i % 4 === 1) { k.box(1.3, 0.9, 0.05, C.wood, 0, 1.15, 0.03); for (let j = 0; j < 6; j++) k.box(R(0.16, 0.3), R(0.2, 0.32), 0.01, [C.paper, C.white, C.yellow][j % 3], -0.45 + (j % 3) * 0.42, 1.22 + (j > 2 ? 0.42 : 0), 0.06, { rz: R(-0.1, 0.1) }); }
    else if (i % 4 === 2) { k.box(0.5, 0.36, 0.42, C.white, 0, 0.78, 0.22); k.box(0.38, 0.03, 0.3, C.black, 0, 1.12, 0.24); k.box(0.04, 0.2, 0.04, C.chrome, 0, 1.12, 0.08); k.box(0.42, 0.52, 0.03, glass(0x9ab0b4, 0.6), 0, 1.4, 0.02); }
    else { k.box(0.75, 1.05, 0.02, C.paper, 0, 1.15, 0.02); k.box(0.6, 0.3, 0.01, [C.red, C.teal, C.blue][i % 3], 0, 1.78, 0.035); k.box(0.5, 0.05, 0.01, C.black, 0, 1.5, 0.035); k.box(0.4, 0.05, 0.01, C.black, 0, 1.38, 0.035); }
  });
  if (!roof) pipeRun(D, 'hall', { y: 3.05, r: 0.07, material: C.steel, colour: C.rust });

  // Balcony, courtyard edge and roof edge: a rail wherever the floor stops. Seen from below too.
  for (const cell of level.cells) if (cell.char === '~') for (const [dr, dc] of SIDES) {
    const next = level.at(cell.row + dr, cell.col + dc);
    if (!next || '~#='.includes(next.char)) continue;
    const k = kit.at(cell.x + dc * 1.06, next.y, cell.z + dr * 1.06, dr ? 0 : Math.PI / 2);
    k.box(2.05, 0.16, 0.16, roof ? C.stone : C.darkWood, 0, 0, 0); k.box(2.05, 0.06, 0.1, C.chrome, 0, 1.02, 0);
    for (let x = -0.9; x < 1; x += 0.3) k.box(0.03, 0.88, 0.03, C.dark, x, 0.15, 0);
  }
  const hole = D.room('hole') ?? (storey === 'ground' ? { at: map.open.filter(([r]) => r > 30).reduce(([a, b, c, d], [r, q]) => [Math.min(a, r), Math.min(b, q), Math.max(c, r), Math.max(d, q)], [99, 99, 0, 0]) } : null);
  if (hole && hole.at[0] < 99) {
    // A chandelier on a long chain, hanging through the hole between the two floors.
    const [r0, c0, r1, c1] = hole.at, x = c0 + c1 + 1, z = r0 + r1 + 1, up = storey === 'ground' ? 4 : 0;
    kit.light(0xe8d8a8, 15, 13, x, up + 0.4, z, 'flicker');
    if (!up) { const big = D.mover(x, 3.2, z, 0, (k) => { k.box(0.04, 2.4, 0.04, C.dark, 0, -2.4, 0); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.box(1.1, 0.05, 0.05, C.brass, Math.cos(a) * 0.55, -2.4, Math.sin(a) * 0.55, { ry: -a }); if (i % 3) k.ball(0.09, glow(0xffe8b0, 1.8), Math.cos(a) * 1.1, -2.28, Math.sin(a) * 1.1); else k.ball(0.09, C.black, Math.cos(a) * 1.1, -2.28, Math.sin(a) * 1.1); } }); D.tick((dt, time) => { big.rotation.x = Math.sin(time * 0.8) * 0.035; big.rotation.z = Math.cos(time * 0.6) * 0.03; }); }
  }

  // Stairs: handrails on both walls, and the number of the floor you are on.
  for (const cell of level.cells) if (cell.ramp && !cell.phantom) {
    const { ramp } = cell, rowwise = ramp.axis === 'row', slope = (ramp.to - ramp.from) / ((rowwise ? ramp.at[2] - ramp.at[0] + 1 : ramp.at[3] - ramp.at[1] + 1) * CELL), y = level.heightAt(cell.x, cell.z);
    for (const [dr, dc] of SIDES) { if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue; const k = kit.at(cell.x + dc * 0.92, y, cell.z + dr * 0.92, rowwise ? 0 : Math.PI / 2); k.box(0.06, 0.06, 2.16, C.chrome, 0, 0.95, 0, { rx: (rowwise ? -1 : 1) * Math.atan(slope) * (rowwise ? 1 : -1) * 1 }); k.box(0.05, 0.95, 0.05, C.dark, 0, 0, 0); }
  }
  const level3 = { basement: 'B', ground: 'G', wards: '1', roof: 'R' }[storey];
  D.hang('stairs', { gap: 7, max: 8, floor: ',' }, (k) => { k.tube(0.42, 0.42, 0.04, C.white, 0, 1.75, 0.04, { rx: Math.PI / 2, sides: 16 }); k.sign(level3, 0.5, 0.5, 0, 1.75, 0.05, { back: '#1f6b3c', ink: '#f0ecd8' }); });

  // Below stairs: pipes along every wall, boilers with a fire still in them, a generator hall.
  if (below) {
    pipeRun(D, ['service', 'boiler', 'workshop'], { y: 2.5, r: 0.1, material: C.rust, colour: C.steel }); pipeRun(D, 'service', { y: 2.05, r: 0.05, material: C.green, every: 2 });
    const seen = new Set();
    D.props('%', 'boiler', (k, cell) => {
      if (seen.has(cell)) return;
      const four = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => D.at(cell.row + a, cell.col + b)); for (const c of four) { seen.add(c); D.done.add(c); }
      const b = kit.at(cell.x + 1, cell.y, cell.z + 1);
      b.tube(1.45, 1.45, 3.6, C.rust, 0, 1.55, 0, { rx: Math.PI / 2, sides: 14 }); for (const z of [-1.3, 0, 1.3]) b.tube(1.52, 1.52, 0.14, C.dark, 0, 1.55, z, { rx: Math.PI / 2, sides: 14 });
      b.box(2.4, 0.4, 3.6, C.stone); b.box(0.9, 0.7, 0.12, C.dark, 0, 0.75, 1.82); b.box(0.62, 0.22, 0.05, glow(0xff6a20, 2.2), 0, 0.95, 1.9); b.tube(0.24, 0.24, 0.08, C.white, 0.6, 2.1, 1.84, { rx: Math.PI / 2, sides: 10 }); b.tube(0.28, 0.28, 1, C.dark, 0, 2.6, -0.8);
    });
    const fires = [...seen].filter((c, i) => i % 4 === 0).filter((c, i) => i % 2 === 0).slice(0, 2); for (const c of fires) kit.light(0xff7a30, 9, 8, c.x + 1, 1, c.z + 4, 'fire');
    D.props('=', 'boiler', (k) => { k.box(1.6, 0.7, 1.2, C.steel); k.tube(0.3, 0.3, 1.2, C.green, 0, 0.95, 0, { rz: Math.PI / 2 }); k.tube(0.32, 0.32, 0.05, C.red, 0.75, 1.1, 0.3, { rz: Math.PI / 2 }); });
  }
  // The generator hall.
  D.props('=', 'switch', (k, cell) => { k.box(2, 0.95, 0.8, C.steel); k.box(2, 0.5, 0.3, C.dark, 0, 0.95, -0.22); for (let x = -0.8; x < 0.9; x += 0.32) { k.tube(0.1, 0.1, 0.04, C.paper, x, 1.2, -0.05, { rx: Math.PI / 2 }); k.ball(0.035, (cell.col + Math.round(x * 3)) % 3 ? C.black : glow(0xd0a030, 1.6), x, 1, 0.15); } });
  D.props('%', 'switch', (k) => { k.box(1.7, 2.3, 0.9, C.steel); for (const x of [-0.45, 0.45]) { k.box(0.75, 2, 0.04, C.dark, x, 0.15, 0.46); k.box(0.3, 0.2, 0.03, C.yellow, x, 1.4, 0.49); } });
  D.hang('switch', { max: 9, gap: 3 }, (k) => { k.box(1.2, 1.5, 0.22, C.steel, 0, 0.7, 0.1); for (let i = 0; i < 6; i++) k.box(0.1, 0.2, 0.08, C.black, -0.4 + (i % 3) * 0.4, 1 + (i > 2 ? 0.5 : 0), 0.24); k.sign('DANGER', 0.7, 0.2, 0, 2.02, 0.23, { back: '#c09a30', ink: '#141414' }); });
  D.props('=', 'kitchen', (k, cell) => { k.box(2, 0.9, 1.1, C.steel); k.box(2, 0.05, 1.2, C.chrome, 0, 0.9, 0); if (cell.col % 3 === 0) { for (const x of [-0.5, 0.4]) { k.tube(0.26, 0.24, 0.32, C.chrome, x, 0.95, 0, { sides: 9 }); } } else if (cell.col % 3 === 1) for (let x = -0.7; x < 0.8; x += 0.24) k.tube(0.11, 0.11, R(0.04, 0.22), C.white, x, 0.95, R(-0.3, 0.3)); });
  D.props('%', 'kitchen', (k) => { k.box(1.7, 2.2, 1.2, C.white); k.box(0.05, 1.7, 0.05, C.chrome, 0.1, 0.3, 0.63); k.box(1.72, 0.03, 0.02, C.black, 0, 1.4, 0.61); });
  D.props('=', 'canteen', (k, cell) => { const counter = D.at(cell.row, cell.col - 1)?.char === '=' || D.at(cell.row, cell.col + 1)?.char === '='; if (counter) { k.box(2, 1, 0.8, C.steel); k.box(2, 0.05, 1, C.chrome, 0, 1, 0); k.box(2, 0.5, 0.03, glass(0xb0c8c4, 0.25), 0, 1.05, 0.3); } else { table(k, 1.2, 0.74, 0.8, C.paleWood); for (const z of [-0.72, 0.72]) stool(k.at(R(-0.3, 0.3), 0, z)); } });
  D.props(['%'], ['records', 'stores'], (k, cell) => rack(k, 2.5, 5, C.steel, C.steel, D.type(cell) === 'records' ? books(R, 0.85) : boxes(R, 0.8)));
  D.props('=', 'workshop', (k) => { k.box(1.9, 0.1, 0.9, C.wood, 0, 0.82, 0); for (const x of [-0.8, 0.8]) k.box(0.1, 0.82, 0.8, C.darkWood, x, 0, 0); k.box(0.3, 0.2, 0.3, C.dark, 0.5, 0.92, 0); k.box(0.5, 0.05, 0.08, C.rust, -0.4, 0.92, 0.1, { ry: 0.5 }); });
  D.hang('workshop', { max: 3, gap: 3 }, (k) => { k.box(1.7, 1, 0.05, C.wood, 0, 1.1, 0.03); for (let i = 0; i < 7; i++) k.box(0.05, R(0.25, 0.5), 0.05, i % 2 ? C.steel : C.rust, -0.7 + i * 0.23, 1.3, 0.08); });
  D.props('=', 'office', (k) => { k.box(1.9, 0.74, 0.9, C.wood); k.box(0.3, 0.3, 0.3, C.black, 0.4, 0.74, 0); papers(k.at(-0.4, 0.75, 0), () => 0.1); chair(k.at(0, 0, 0.9, Math.PI), C.green); });
  D.props('=', 'playroom', (k, cell) => { if (cell.col % 3 === 0) { k.box(1.1, 0.4, 0.7, C.red); k.box(0.9, 0.3, 0.5, C.yellow, 0, 0.4, 0); } else if (cell.col % 3 === 1) { table(k, 1.2, 0.5, 0.9, C.blue, C.yellow); for (let i = 0; i < 5; i++) k.box(0.12, 0.12, 0.12, [C.red, C.green, C.yellow][i % 3], R(-0.4, 0.4), 0.5, R(-0.3, 0.3), { ry: R(0, 3) }); } else { for (const z of [-0.4, 0.4]) k.tube(0.03, 0.5, 0.06, C.wood, 0, 0.05, z, { rx: Math.PI / 2 }); k.box(0.9, 0.35, 0.25, C.paleWood, 0, 0.45, 0); k.box(0.25, 0.5, 0.2, C.paleWood, 0.45, 0.7, 0); } });
  D.hang('playroom', { max: 6, gap: 3 }, (k, c, i) => { k.box(0.9, 0.7, 0.03, C.paper, 0, 1.1, 0.02); for (let j = 0; j < 3; j++) k.box(0.18, R(0.2, 0.42), 0.01, [C.red, C.blue, C.green, C.black][(i + j) % 4], -0.26 + j * 0.26, 1.18, 0.04); });
  D.props('%', 'anaesthetics', (k) => { for (const x of [-0.6, -0.2, 0.2, 0.6]) { k.tube(0.13, 0.13, 1.5, x < 0 ? C.green : C.black, x, 0, 0); k.tube(0.05, 0.05, 0.2, C.brass, x, 1.5, 0); } k.box(1.8, 0.08, 0.6, C.steel, 0, 0.9, 0); });
  D.props('=', 'anaesthetics', (k) => gurney(k));
  D.litter('balcony', 5, (k) => { for (const x of [-0.5, 0.1]) chair(k.at(x, 0, 0, R(-0.4, 0.4)), C.red); }, { gap: 5 });
  D.litter(['emergency', 'triage', 'xray', 'bedstore'], 5, (k) => gurney(k), { gap: 6 });

  // Up top: duct runs, a water tank, washing left out, aerials, and the town's lights far below.
  if (roof) {
    kit.light(0xb8d0ec, 30, 34, 52, 9, 20); kit.light(0xff3018, 7, 12, 90, 5, 10, 'blink');
    D.props('=', 'roof', (k, cell) => { if (cell.col % 3 === 0) { k.box(1.5, 0.9, 1.5, C.steel); k.tube(0.55, 0.55, 0.12, C.dark, 0, 0.9, 0, { sides: 12 }); for (let i = 0; i < 4; i++) k.box(1, 0.03, 0.1, C.black, 0, 1.03, 0, { ry: i * Math.PI / 4 }); } else if (cell.col % 3 === 1) { k.box(1.9, 0.7, 0.9, C.steel, 0, 0.35, 0); for (const x of [-0.7, 0.7]) k.box(0.1, 0.35, 0.8, C.dark, x, 0, 0); } else { k.box(1.4, 0.3, 1.4, C.stone); k.box(1.2, 0.2, 1.2, glass(0xa8c8d0, 0.35), 0, 0.3, 0); } });
    D.props('%', 'roof', (k, cell) => { if (cell.col % 2) { for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) k.box(0.1, 1.4, 0.1, C.rust, x, 0, z); k.tube(0.95, 0.95, 1.8, C.wood, 0, 1.4, 0, { sides: 12 }); k.tube(0.02, 1.05, 0.6, C.dark, 0, 3.2, 0, { sides: 12 }); for (const y of [1.6, 2.4]) k.tube(0.98, 0.98, 0.06, C.rust, 0, y, 0, { sides: 12 }); } else { k.box(1.6, 2, 1.5, C.steel); for (let y = 0.3; y < 1.9; y += 0.18) k.box(1.4, 0.05, 0.05, C.dark, 0, y, 0.77); k.tube(0.3, 0.3, 1, C.steel, 0, 2, 0); } });
    D.hang('roof', { max: 90 }, (k, cell) => { const edge = cell.row === 1 || cell.col === 1 || cell.row === level.rows - 2 || cell.col === level.cols - 2; if (edge) k.box(2.05, 0.12, 0.5, C.stone, 0, 1.08, -0.1); else if (cell.col % 2) k.tube(0.06, 0.06, 2.9, C.rust, 0.6, 0, 0.1); });
    const cloths = D.cells('roof', '.').filter((c) => c.row > 27 && c.row < 34 && c.col % 5 === 2 && c.row % 2 === 0).slice(0, 14), lines = D.swarm(new THREE.PlaneGeometry(1.8, 1.7, 3, 1), paint(0xb0aa98, { side: THREE.DoubleSide, roughness: 1 }), cloths.length, true);
    cloths.forEach((c, i) => { lines.put(i, c.x, 1.95, c.z); lines.tint(i, [0xffffff, 0xd8d0c0][i % 2]); kit.at(c.x, 0, c.z).box(2.2, 0.02, 0.02, C.rope, 0, 2.8, 0); for (const s of [-1, 1]) kit.at(c.x + s * 1.05, 0, c.z).box(0.05, 2.85, 0.05, C.dark); });
    D.tick((dt, time, m) => cloths.forEach((c, i) => { const n = near(m, c.x, c.z, 6); lines.put(i, c.x, 1.95, c.z, { rx: Math.sin(time * 1.3 + i) * (0.16 + n * 0.5) }); }));
    const { rows, cols } = level, town = [], shine = [];
    for (let i = 0; i < 90; i++) { const a = R(0, 6.28), far = R(70, 118), h = R(4, 15), x = cols + Math.cos(a) * far, z = rows + Math.sin(a) * far, m = new THREE.Object3D(); m.position.set(x, -12 + h / 2, z); m.scale.set(R(6, 14), h, R(6, 14)); m.updateMatrix(); town.push(m.matrix.clone()); if (i % 2) { m.position.set(cols + Math.cos(a) * (far - 9), -12 + R(2, h), rows + Math.sin(a) * (far - 9)); m.scale.set(0.5, 0.5, 0.5); m.updateMatrix(); shine.push(m.matrix.clone()); } }
    kit.many(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x070b10, fog: false }), town, false); kit.many(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xc89a50, fog: false }), shine, false);
    kit.sheet(500, 500, new THREE.MeshBasicMaterial({ color: 0x05080c, fog: false }), cols, -12.2, rows);
    D.props('%', 'plant', (k, cell) => { if (cell.col % 2) { k.box(1.6, 1.7, 1.5, C.steel); k.tube(0.5, 0.5, 0.1, C.black, 0, 1.1, 0.76, { rx: Math.PI / 2, sides: 12 }); k.tube(0.4, 0.4, 1.2, C.steel, 0, 1.7, 0); } else { k.tube(0.8, 0.8, 2.3, C.white, 0, 0, 0, { sides: 12 }); k.tube(0.1, 0.1, 0.7, C.rust, 0, 2.3, 0); } }); pipeRun(D, ['plant', 'lifts'], { y: 2.5, r: 0.09, material: C.steel, colour: C.red });
    const wheels = [];
    D.props('%', 'lifts', (k, cell) => { k.box(1.6, 0.5, 1.6, C.stone); k.box(1.2, 0.7, 0.7, C.green, 0, 0.5, -0.3); wheels.push(D.mover(cell.x, cell.y + 1.25, cell.z + 0.4, 0, (g) => { g.tube(0.62, 0.62, 0.14, C.dark, 0, 0, 0, { rx: Math.PI / 2, sides: 14 }); for (let i = 0; i < 3; i++) g.box(1.1, 0.08, 0.18, C.rust, 0, -0.04, 0, { rz: i * Math.PI / 3 }); })); });
    D.tick((dt, time) => wheels.forEach((w, i) => { w.rotation.z += dt * Math.max(0, Math.sin(time * 0.3 + i * 2)) * 2.4; }));
    D.props('=', 'lifts', (k) => { k.box(1.2, 1.1, 0.6, C.steel); k.ball(0.05, glow(0xff4020, 1.8), 0.3, 0.9, 0.32); });
    D.props('=', 'solarium', (k, cell) => { if (cell.col % 2) { k.box(1.7, 0.12, 0.62, C.cloth, 0, 0.36, 0); k.box(0.12, 0.7, 0.62, C.cloth, -0.85, 0.36, 0, { rz: 0.4 }); for (const x of [-0.7, 0.7]) k.box(0.05, 0.36, 0.55, C.chrome, x, 0, 0); } else { k.box(1.3, 0.5, 0.9, C.stone); for (let i = 0; i < 9; i++) k.box(0.05, R(0.4, 1.1), 0.2, paint(0x3f5a30), R(-0.5, 0.5), 0.45, R(-0.3, 0.3), { rz: R(-0.5, 0.5), ry: R(0, 3) }); } });
    for (const cell of D.cells('solarium', 'T')) { const k = kit.at(cell.x, cell.y, cell.z); k.box(0.9, 0.6, 0.9, C.stone); k.tube(0.06, 0.1, 1.8, C.wood, 0, 0.5, 0); for (let i = 0; i < 8; i++) k.box(1, 0.02, 0.24, paint(0x4a6636), Math.cos(i) * 0.4, 2.2 - (i % 3) * 0.12, Math.sin(i) * 0.4, { ry: -i, rz: -0.4 }); }
  }
  void barrel; void crate;
}
