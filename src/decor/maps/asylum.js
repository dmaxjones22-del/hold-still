// Thornfield Asylum. Its own idea: bell boards, like servants' bells. Each lamp is one part of the building, and the lit one
// is where it is.
import { C, THREE, boxes, books, chair, glow, near, paint, papers, puddle, rack, table } from '../toolkit.js';
import { planMapDoors } from '../../furniture/doors.js';

export function dressAsylum(D, scene) {
  const { kit, level, map, R } = D;
  scene.background.setHex(0x080a0b); kit.world.group.add(new THREE.HemisphereLight(0xc4d4d0, 0x1c2024, 0.36));
  // Iron doors standing open, each with a slot, and a sill to pour salt along.
  D.doorPlans ??= planMapDoors(level);
  for (const d of map.doors) {
    const k = kit.cell(d.row, d.col, d.axis === 'ns' ? 0 : Math.PI / 2);
    for (const x of [-0.94, 0.94]) k.box(0.12, 2.4, 2.02, C.dark, x);
    k.box(2, 0.12, 2.02, C.dark, 0, 2.28, 0);
    k.box(1.76, 0.03, 0.4, C.wood, 0, 0, 0);
    const plan = D.doorPlans.get(`${d.row},${d.col}`);
    if (plan?.kind === 'swing' && ['cell', 'dayroom', 'hydro'].includes(d.type) && (d.row * 7 + d.col) % 3) {
      plan.hasLeaf = true;
      const g = k.at(plan.hingeSide * 0.91, 0, plan.swingSide * 0.96, 0);
      const s = plan.swingSide;
      g.box(0.07, 2.2, 1.42, C.steel, 0, 0, s * 0.71);
      g.box(0.09, 0.14, 0.45, C.black, 0, 1.45, s * 0.71);
      g.box(0.12, 0.1, 0.2, C.brass, 0, 1, s * 1.24);
    }
  }
  // Boards.
  const zoneOf = (x, z) => Math.min(2, Math.floor((x / (level.cols * 2)) * 3)) + (z > level.rows ? 3 : 0), labels = ['N WEST', 'NORTH', 'N EAST', 'S WEST', 'SOUTH', 'S EAST'];
  const boards = D.hang(['entry', 'dayroom', 'ward', 'cell', 'office', 'chapel', 'hydro', 'treatment'], { max: 13, gap: 13 }, (k) => { k.box(1.9, 0.85, 0.08, C.darkWood, 0, 1.45, 0.04); k.box(1.98, 0.05, 0.12, C.brass, 0, 2.3, 0.06); labels.forEach((t, i) => { const x = -0.6 + (i % 3) * 0.6, y = i < 3 ? 1.95 : 1.55; k.sign(t, 0.5, 0.13, x, y, 0.085, { back: '#c4b890', ink: '#241810' }); k.tube(0.05, 0.05, 0.03, C.brass, x, y + 0.19, 0.09, { rx: Math.PI / 2 }); }); });
  const lamps = D.swarm(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial(), boards.length * 6), bells = D.swarm(new THREE.ConeGeometry(0.07, 0.11, 7), C.brass, boards.length);
  D.tick((dt, t, m) => { const lit = zoneOf(m.x, m.z); boards.forEach((b, i) => { const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), fx = -b.side[1], fz = -b.side[0]; for (let j = 0; j < 6; j++) { const o = -0.6 + (j % 3) * 0.6; lamps.put(i * 6 + j, b.x + rx * o + fx * 0.12, b.y + (j < 3 ? 2.14 : 1.74), b.z + rz * o + fz * 0.12); lamps.tint(i * 6 + j, 0xff5030, j === lit ? 1.4 + Math.sin(t * 6) * 0.8 : 0.12); } const n = near(m, b.x, b.z, 14); bells.put(i, b.x + fx * 0.14, b.y + 2.42, b.z + fz * 0.14, { ry: b.yaw, rz: Math.sin(t * 30) * 0.6 * n }); }); });
  // Cells: bed, bucket, scratches; padded rooms are bare; everything else has its bit of furniture.
  D.hang(['cell', 'ward'], { max: 26, gap: 3 }, (k, c, i) => { if (i % 3 === 0) { k.box(0.8, 0.55, 0.05, C.black, 0, 1.75, 0.02); k.box(0.7, 0.45, 0.02, glow(0x4a6074, 0.5), 0, 1.8, 0.04); for (let x = -0.3; x <= 0.31; x += 0.15) k.box(0.035, 0.55, 0.04, C.dark, x, 1.75, 0.07); } else if (i % 3 === 1) for (let j = 0; j < 4; j++) { for (let q = 0; q < 4; q++) k.box(0.015, 0.2, 0.005, C.black, -0.6 + j * 0.34 + q * 0.05, 1.1 + (j % 2) * 0.3, 0.004); k.box(0.26, 0.015, 0.005, C.black, -0.52 + j * 0.34, 1.19 + (j % 2) * 0.3, 0.005, { rz: 0.4 }); } else { k.box(0.34, 0.03, 0.1, C.dark, 0, 0.9, 0.06); for (const x of [-0.12, 0.12]) { k.box(0.02, 0.5, 0.02, C.steel, x, 0.42, 0.1); k.mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 7), C.steel, x, 0.38, 0.1); } } });
  D.litter('cell', 12, (k) => { k.tube(0.16, 0.12, 0.26, C.steel); }, { gap: 5 }); D.litter('padded', 4, (k) => { k.box(0.6, 0.14, 0.5, C.white, 0, 0, 0, { ry: 1 }); k.box(0.9, 0.06, 0.1, C.white, 0.2, 0.05, 0.2); for (const x of [-0.2, 0.1, 0.4]) k.box(0.05, 0.08, 0.13, C.darkWood, x, 0.06, 0.2); }, { gap: 6 });
  D.props('%', 'store', (k) => rack(k, 2.1, 4, C.dark, C.wood, boxes(R))); D.props('=', 'office', (k) => { k.box(1.6, 0.76, 0.8, C.darkWood); k.box(0.3, 0.2, 0.4, C.paper, 0.4, 0.76, 0); }); D.hang('office', { max: 4 }, (k) => rack(k.at(0, 0, 0.22), 2, 5, C.darkWood, C.wood, books(R, 0.8), 0.36));
  D.props('=', 'treatment', (k) => { k.box(0.8, 0.12, 1.9, C.black, 0, 0.7, 0); k.box(0.5, 0.7, 0.6, C.steel); for (const z of [-0.6, 0, 0.6]) k.box(0.86, 0.05, 0.08, C.rust, 0, 0.82, z); k.box(0.5, 1, 0.4, C.white, 0.85, 0, -0.6); for (const x of [0.75, 0.95]) k.tube(0.05, 0.05, 0.03, C.red, x, 0.7, -0.38, { rx: Math.PI / 2 }); });
  D.props('=', 'dayroom', (k) => { k.tube(0.6, 0.6, 0.05, C.wood, 0, 0.7, 0, { sides: 10 }); k.tube(0.06, 0.2, 0.7, C.dark); for (const a of [0, 1.6, 3.1, 4.7]) if (R() < 0.8) chair(k.at(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95, a + Math.PI + R(-0.4, 0.4)), C.teal); });
  D.props('=', 'hydro', (k) => { k.box(1.9, 0.75, 1.1, C.white); k.box(1.7, 0.04, 0.9, paint(0x20343a, { roughness: 0.05 }), 0, 0.72, 0); if (R() < 0.6) k.box(1.95, 0.05, 0.8, C.cloth, 0.2, 0.77, 0); k.box(0.04, 0.4, 0.04, C.chrome, 0.85, 0.75, -0.4); }); D.litter('hydro', 4, (k) => puddle(k, 1));
  D.props('=', 'chapel', (k, c) => { const o = D.owner.get(c).at; if (c.row === o[0]) { k.box(1.9, 0.95, 0.8, C.darkWood); k.box(2, 0.05, 0.95, C.cloth, 0, 0.95, 0); k.box(0.1, 1.2, 0.07, C.brass, 0, 1.2, -0.7); k.box(0.7, 0.1, 0.07, C.brass, 0, 1.9, -0.7); for (const x of [-0.6, -0.35, 0.4, 0.65]) { k.tube(0.04, 0.04, 0.2, C.bone, x, 1, 0); k.ball(0.035, glow(0xffb050, 3), x, 1.25, 0); } kit.light(0xff9a40, 7, 8, c.x, 1.8, c.z + 0.7, 'fire'); } else { k.box(2, 0.08, 0.45, C.wood, 0, 0.42, 0); k.box(2, 0.9, 0.07, C.wood, 0, 0, 0.25); } });
  D.props('=', 'entry', (k) => { for (const x of [-0.6, 0, 0.6]) chair(k.at(x, 0, 0), C.green); }); D.litter(['cell', 'entry', 'ward', 'dayroom', 'office'], 18, (k) => papers(k, R), { gap: 4 }); D.litter(['dayroom', 'entry'], 2, (k) => { k.box(0.5, 0.06, 0.5, C.black, 0, 0.48, 0); k.box(0.5, 0.5, 0.05, C.black, 0, 0.55, -0.26); for (const s of [-1, 1]) k.tube(0.3, 0.3, 0.04, C.rubber, s * 0.31, 0.3, -0.1, { rz: Math.PI / 2, sides: 10 }); }, { gap: 5 }); void table;
}
