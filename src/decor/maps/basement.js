// Hospital Basement. Its own idea: pressure gauges on the pipes, whose needles climb as the thing gets closer.
import { C, THREE, barrel, books, boxes, chair, crate, glow, near, paint, papers, pipeRun, puddle, rack, table } from '../toolkit.js';

export function dressBasement(D, scene) {
  const { kit, R } = D;
  scene.background.setHex(0x070908);
  kit.world.group.add(new THREE.HemisphereLight(0xb8c4b0, 0x201a14, 0.34));
  D.doors({ tunnel: { frame: C.rust, leaf: C.dark } }, { frame: C.darkWood, leaf: C.green });

  // Boilers: two cells by three each, riveted, with a fire door that breathes.
  const cells = D.cells('boiler', '%'); cells.forEach((c) => D.done.add(c));
  const cols = [...new Set(cells.map((c) => c.col))].sort((a, b) => a - b);
  const fires = [];
  for (const c0 of [cols[0], cols[2]]) {
    const cell = D.at(cells[0].row, c0), k = kit.at(cell.x + 1, 0, cell.z + 2);
    k.box(3.8, 0.4, 5.8, C.stone); k.tube(1.6, 1.6, 5.4, C.rust, 0, 2, 0, { rx: Math.PI / 2, sides: 12 });
    for (const z of [-2.2, -0.8, 0.8, 2.2]) k.tube(1.66, 1.66, 0.14, C.dark, 0, 2, z, { rx: Math.PI / 2, sides: 12 });
    k.box(1.3, 1, 0.16, C.black, 0, 0.7, 2.76); k.box(0.9, 0.5, 0.06, glow(0xff6a20, 2.4), 0, 0.95, 2.85); for (const x of [-0.3, 0, 0.3]) k.box(0.05, 0.5, 0.05, C.black, x, 0.95, 2.9);
    k.tube(0.45, 0.45, 2.4, C.dark, 0, 3.4, -1.6, { sides: 9 }); k.tube(0.12, 0.12, 2.2, C.brass, 0.9, 3.2, 1.4);
    fires.push(kit.light(0xff7a30, 13, 11, cell.x + 1, 1.3, cell.z + 6, 'fire'));
  }
  // A catwalk round the hall at 3 m, with a ladder: nobody can reach it, but something could be up there.
  const hall = D.room('boiler').at, [hx0, hz0, hx1, hz1] = [hall[1] * 2, hall[0] * 2, (hall[3] + 1) * 2, (hall[2] + 1) * 2];
  for (const z of [hz0 + 0.5, hz1 - 0.5]) { kit.box(hx1 - hx0, 0.08, 1, C.dark, (hx0 + hx1) / 2, 3.1, z); kit.box(hx1 - hx0, 0.05, 0.05, C.yellow, (hx0 + hx1) / 2, 4.1, z + (z < hz1 - 1 ? 0.48 : -0.48)); for (let x = hx0 + 1; x < hx1; x += 3) kit.box(0.05, 1, 0.05, C.yellow, x, 3.1, z + (z < hz1 - 1 ? 0.48 : -0.48)); }
  for (const x of [hx0 + 0.2, hx1 - 0.2]) for (let y = 0.3; y < 4; y += 0.4) kit.box(0.06, 0.05, 0.6, C.dark, x, y, hz0 + 2.2);

  // Pipes in the tunnel, valves, steam.
  pipeRun(D, 'tunnel', { y: 2.2, r: 0.12, material: C.rust, colour: C.steel }); pipeRun(D, ['store', 'workshop'], { y: 2.6, r: 0.07, material: C.dark });
  const vents = D.hang('tunnel', { max: 9, gap: 11 }, (k) => { k.tube(0.09, 0.09, 1.5, C.rust, 0.3, 0.6, 0.2); k.tube(0.2, 0.2, 0.04, C.red, 0.3, 1.2, 0.36, { rx: Math.PI / 2, sides: 8 }); k.tube(0.06, 0.1, 0.2, C.brass, 0, 0.8, 0.24, { rx: Math.PI / 2 }); });
  const N = 9, steam = D.swarm(new THREE.IcosahedronGeometry(0.26, 0), new THREE.MeshLambertMaterial({ color: 0xb8c0b8, transparent: true, opacity: 0.16, depthWrite: false }), vents.length * N);
  D.tick((dt, time) => vents.forEach((v, i) => { const on = (time * 0.21 + i * 0.37) % 1 < 0.4; for (let j = 0; j < N; j++) { const t = (time * 0.9 + j / N) % 1; steam.put(i * N + j, v.x - v.side[1] * (0.3 + t * 1.3), 0.85 + t * t * 1.2, v.z - v.side[0] * (0.3 + t * 1.3), { s: on ? 0.5 + t * 1.8 : 0.0001, ry: j }); } }));

  // Gauges.
  const face = paint(0xc8c4a8, { emissive: 0x4a4838, emissiveIntensity: 0.7 });
  const dials = D.hang(['tunnel', 'boiler', 'entry', 'store', 'files', 'cells', 'kitchen'], { max: 18, gap: 6 }, (k) => { k.tube(0.05, 0.05, 1.5, C.rust, 0, 0, 0.12); k.tube(0.27, 0.27, 0.12, C.brass, 0, 1.62, 0.14, { rx: Math.PI / 2, sides: 12 }); k.tube(0.23, 0.23, 0.13, face, 0, 1.62, 0.145, { rx: Math.PI / 2, sides: 12 }); k.box(0.07, 0.05, 0.02, C.red, 0.15, 1.7, 0.21); });
  const needles = D.swarm(new THREE.BoxGeometry(0.018, 0.19, 0.01).translate(0, 0.07, 0), new THREE.MeshBasicMaterial({ color: 0xa01810 }), dials.length), at = dials.map(() => 0);
  D.tick((dt, time, m) => dials.forEach((d, i) => { const goal = near(m, d.x, d.z, 18); at[i] += (goal - at[i]) * Math.min(1, dt * 3); const shake = at[i] > 0.05 ? Math.sin(time * 40 + i) * 0.09 * at[i] : 0; needles.put(i, d.x - d.side[1] * 0.225, 1.62, d.z - d.side[0] * 0.225, { ry: d.yaw, rz: 2.1 - at[i] * 4 + shake }); }));

  D.props('%', ['files', 'store'], (k, c) => rack(k, 2.3, D.type(c) === 'files' ? 5 : 4, C.dark, C.steel, D.type(c) === 'files' ? books(R, 0.8) : boxes(R)));
  D.props('=', 'workshop', (k, c) => { table(k, 2, 0.9, 0.9, C.wood, C.darkWood); if (c.col % 2) { k.box(0.3, 0.25, 0.2, C.blue, 0.3, 0.9, 0); k.box(0.5, 0.04, 0.05, C.steel, -0.4, 0.9, 0.1); } else k.box(0.5, 0.3, 0.3, C.red, 0, 0.9, 0); });
  D.hang('workshop', { max: 4 }, (k) => { k.box(1.7, 1, 0.04, C.paleWood, 0, 1.1, 0.02); for (let x = -0.7; x < 0.8; x += 0.23) { k.box(0.04, R(0.25, 0.5), 0.03, C.steel, x, 1.45, 0.06); k.box(0.1, 0.08, 0.04, C.dark, x, 1.4, 0.06); } });
  D.props('=', 'kitchen', (k, c) => { k.box(1.9, 0.9, 0.8, C.steel); k.box(2, 0.05, 0.9, C.chrome, 0, 0.9, 0); if (c.col % 2) k.tube(0.24, 0.24, 0.36, C.dark, 0, 0.95, 0); });
  D.props('%', 'washroom', (k) => { for (const x of [-0.95, 0.95]) k.box(0.05, 2, 1.8, C.teal, x, 0.15, 0); k.box(1.9, 0.9, 0.3, C.white, 0, 0, -0.7); k.box(0.45, 0.42, 0.6, C.white, 0, 0, -0.3); k.box(0.9, 1.8, 0.04, C.teal, 0.45, 0.2, 0.9, { ry: 0.5 }); });
  D.hang('washroom', { max: 3 }, (k) => { k.box(0.6, 0.2, 0.45, C.white, 0, 0.7, 0.22); k.box(0.7, 0.9, 0.02, C.steel, 0, 1.2, 0.02); });
  D.hang('cells', { max: 5 }, (k) => { for (let x = -0.8; x <= 0.8; x += 0.2) k.box(0.04, 2.6, 0.04, C.dark, x, 0, 0.12); k.box(1.8, 0.06, 0.06, C.dark, 0, 1.3, 0.12); });
  D.props('=', 'entry', (k) => { k.box(1.9, 0.08, 0.6, C.wood, 0, 0.45, 0); for (const x of [-0.8, 0.8]) k.box(0.08, 0.45, 0.5, C.dark, x); });
  D.litter('tunnel', 9, (k) => puddle(k, R(0.5, 0.9)), { gap: 7 }); D.litter(['files', 'entry', 'cells'], 10, (k) => papers(k, R), { gap: 4 });
  D.litter(['store', 'workshop', 'boiler', 'files'], 7, (k) => { barrel(k); if (R() < 0.4) barrel(k.at(0.7, 0, 0.1), C.blue); }, { gap: 6 });
  D.litter('cells', 3, (k) => chair(k, C.wood)); D.litter('store', 2, (k) => crate(k, 0.7, 0.6));
}
