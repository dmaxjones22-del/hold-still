// Dock 9 Warehouse. Its own idea: motion lights. Strips over the racks click on wherever something is walking.
import { C, CELL, THREE, barrel, boxes, chair, crate, glass, glow, metal, near, paint, papers, puddle, rack, table } from '../toolkit.js';
import { nightSky } from '../sky.js';

const blueSteel = metal(0x3d5a78), orange = metal(0xb06428), wrap = paint(0x9aa49c, { roughness: 0.35 });
function pallet(k, R, h = 1.4) { for (const z of [-0.5, 0, 0.5]) k.box(1.3, 0.12, 0.14, C.wood, 0, 0, z); k.box(1.3, 0.04, 1.2, C.wood, 0, 0.12, 0); k.box(1.2, h, 1.1, R() < 0.5 ? wrap : C.paleWood, 0, 0.16, 0); k.box(0.3, 0.2, 0.02, C.white, 0.2, 0.7, 0.57); }

export function dressWarehouse(D, scene) {
  const { kit, level, map, R } = D;
  nightSky(kit.world, scene, 'warm', { fog: map.theme.fogDensity, strength: 0.7 }); kit.world.outdoorSkyFill = 0;
  scene.fog.color.setHex(0x14100a);
  kit.world.group.add(new THREE.HemisphereLight(0xd0b080, 0x201810, 0.3));
  D.doors({ dock: { frame: C.yellow }, cold: { frame: C.chrome, leaf: C.white, text: 'COLD STORE' }, breakroom: { frame: C.dark, leaf: C.blue }, stairs: { frame: C.yellow } }, { frame: C.dark });

  // Racking, five shelves and 5.4 m tall, floor and yard alike.
  const racks = D.cells('floor', '%');
  const rackTop = (c) => (c.sky ? Math.min(5.4, level.wallHeight - 0.35) : 5.4);
  racks.forEach((c) => {
    D.done.add(c); const k = kit.cell(c.row, c.col, D.along(c)); const top = rackTop(c);
    for (const x of [-0.97, 0.97]) for (const z of [-0.5, 0.5]) k.box(0.09, top, 0.09, blueSteel, x, top / 2, z);
    for (const y of [0.15, 1.45, 2.75, 4.05].filter((h) => h < top - 0.2)) {
      for (const z of [-0.5, 0.5]) k.box(1.94, 0.12, 0.06, orange, 0, y, z);
      k.box(1.9, 0.03, 1, C.wood, 0, y + 0.1, 0);
      if (R() < 0.8) k.box(R(0.7, 1.7), R(0.5, 1), 0.9, [C.paleWood, wrap, C.wood, C.paper][Math.floor(R(0, 3.9))], R(-0.1, 0.1), y + 0.13, 0);
    }
  });
  const strips = racks.filter((c) => (c.row + c.col) % 2 === 0), tubes = D.swarm(new THREE.BoxGeometry(1.3, 0.07, 0.16), new THREE.MeshBasicMaterial(), strips.length), on = strips.map(() => 0);
  strips.forEach((c, i) => { const a = D.along(c); tubes.put(i, c.x + (a ? 0.75 : 0), 4.9, c.z + (a ? 0 : 0.75), { ry: a }); });
  const follow = kit.light(0xe8f4ff, 0, 15, 0, 4.6, 0); follow.parent.remove(follow); kit.world.group.add(follow);
  D.tick((dt, time, m) => {
    let best = 0, spot = null;
    strips.forEach((c, i) => { const n = near(m, c.x, c.z, 9); on[i] = n ? Math.min(1, on[i] + dt * 9) : Math.max(0, on[i] - dt * 0.35); tubes.tint(i, 0xe8f4ff, on[i] < 0.02 ? 0.05 : on[i] * (on[i] < 0.9 && Math.sin(time * 60 + i) > 0.3 ? 0.4 : 2.2)); if (n > best) { best = n; spot = c; } });
    if (spot) follow.position.set(spot.x, 4.6, spot.z); follow.intensity += ((spot ? 26 : 0) - follow.intensity) * Math.min(1, dt * 6);
  });
  D.props('=', 'floor', (k, c) => {
    if (c.row === 14) { k.box(2, 0.12, 1, C.rubber, 0, 0.72, 0); for (const z of [-0.55, 0.55]) k.box(2, 0.2, 0.07, C.yellow, 0, 0.68, z); for (const x of [-0.6, 0.6]) k.box(0.08, 0.7, 1, C.dark, x, 0, 0); return; }
    pallet(k, R, R(0.6, 1));
  });
  // The conveyor carries on by itself.
  const belts = []; { let run = []; for (let c = 1; c < level.cols; c++) { const cell = level.at(14, c); if (cell.char === '=') run.push(cell); else if (run.length) { belts.push(run); run = []; } } if (run.length) belts.push(run); }
  const parcels = belts.filter((b) => b.length > 2).flatMap((b) => Array.from({ length: Math.ceil(b.length / 2) }, (_, i) => ({ a: b[0].x - 0.8, len: b.length * 2 - 0.4, at: i * 4 + R(0, 1.5), z: b[0].z, s: R(0.4, 0.75) })));
  const parcel = D.swarm(new THREE.BoxGeometry(1, 0.8, 0.9), C.paleWood, parcels.length, true); D.tick((dt) => parcels.forEach((p, i) => { p.at = (p.at + dt * 0.45) % p.len; const e = Math.min(1, p.at * 2, (p.len - p.at) * 2); parcel.put(i, p.a + p.at, 0.84 + p.s * 0.4, p.z, { s: Math.max(0.001, p.s * e) }); }));
  // Overhead crane, creeping the length of the shed.
  const f = D.rooms('floor')[0].at, x0 = f[1] * 2, x1 = (f[3] + 1) * 2, z0 = f[0] * 2, z1 = (f[2] + 1) * 2;
  for (const z of [z0 + 0.5, z1 - 0.5]) kit.box(x1 - x0, 0.35, 0.3, C.yellow, (x0 + x1) / 2, 6.7, z);
  const crane = D.mover((x0 + x1) / 2, 0, (z0 + z1) / 2, 0, (k) => { k.box(0.7, 0.6, z1 - z0 - 1, C.yellow, 0, 6.9, 0); k.box(1.2, 0.7, 1.4, C.dark, 0, 6.3, 3); k.box(0.05, 1.8, 0.05, C.steel, 0, 4.6, 3); k.tube(0.18, 0.1, 0.5, C.red, 0, 4.2, 3); k.ball(0.12, glow(0xffa020, 3), 0.4, 6.25, 3); }); D.tick((dt, time) => { crane.position.x = (x0 + x1) / 2 + Math.sin(time * 0.05) * (x1 - x0) * 0.4; });
  for (let x = x0 + 6; x < x1; x += 10) for (const z of [z0 + 0.25, z1 - 0.25]) kit.box(0.4, 8, 0.4, C.dark, x, 0, z);
  D.rails('floor', C.dark, C.steel, { heights: [0.1, 0.8, 1.5, 2.2], thick: 0.05 });
  // Yellow lanes down the clear aisles, not over every tile.
  for (const c of level.floor) if (D.type(c) === 'floor' && (c.row === 13 || c.row === 15)) kit.sheet(2, 0.1, C.yellow, c.x, 0.013, c.z + (c.row === 13 ? -0.7 : 0.7));

  // Mezzanine.
  D.rails(['gallery', 'office'], C.yellow, C.yellow, { y: () => 3 });
  D.props('=', 'office', (k, c) => { table(k, 1.8, 0.76, 0.9, C.paleWood); k.box(0.5, 0.38, 0.06, C.black, 0, 0.8, -0.2); k.box(0.46, 0.32, 0.01, glow(0x3a6a80, c.col % 2 ? 1.2 : 0.1), 0, 0.83, -0.165); chair(k.at(0, 0, 0.7, Math.PI + R(-0.6, 0.6)), C.black); });
  D.hang('office', { max: 9, gap: 3 }, (k, c, i) => { if (i % 3 === 0) { k.box(0.5, 1.3, 0.6, C.steel, 0, 0, 0.32); for (const y of [0.3, 0.7, 1.1]) k.box(0.2, 0.03, 0.03, C.black, 0, y, 0.64); } else if (i % 3 === 1) k.sign('DAYS SINCE\nLAST ACCIDENT\n0', 1.1, 0.9, 0, 1.7, 0.04, { back: '#c8c4b0', ink: '#7a1c14' }); else { k.box(1.5, 1, 0.03, C.paleWood, 0, 1.1, 0.02); for (let j = 0; j < 7; j++) k.box(0.2, 0.26, 0.01, C.paper, -0.6 + j * 0.2, 1.25 + (j % 3) * 0.2, 0.045, { rz: R(-0.1, 0.1) }); } });
  for (const q of map.ramps) { const [a, b, c2] = q.at, len = (c2 - a + 1) * CELL; for (const s of [-1, 1]) kit.mesh(new THREE.BoxGeometry(0.06, 0.06, Math.hypot(len, 3)), C.yellow, (b + 0.5) * CELL + s * 0.94, 2.45, (a + c2 + 1), { rx: Math.atan2(q.from - q.to, len) }); }

  // Cold store and break room.
  D.props('%', 'cold', (k) => { k.box(0.08, 2.4, 0.08, C.chrome, -0.9, 0, 0); k.box(0.08, 2.4, 0.08, C.chrome, 0.9, 0, 0); k.box(1.9, 0.08, 0.08, C.chrome, 0, 2.4, 0); for (const x of [-0.55, 0, 0.55]) { k.box(0.02, 0.4, 0.02, C.steel, x, 2, 0); k.tube(0.2, 0.26, 1.5, paint(0x8a5148), x, 0.5, 0, { sides: 6 }); } });
  const mist = D.cells('cold', '.').filter((_, i) => i % 3 === 0), fog = D.swarm(new THREE.CircleGeometry(1.3, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fb4c0, transparent: true, opacity: 0.09, depthWrite: false }), mist.length); D.tick((dt, time) => mist.forEach((c, i) => fog.put(i, c.x + Math.sin(time * 0.2 + i) * 0.8, 0.2 + (i % 3) * 0.12, c.z + Math.cos(time * 0.17 + i) * 0.8, { s: 1 + Math.sin(time * 0.3 + i) * 0.2 })));
  D.props('=', 'breakroom', (k) => { table(k, 1.4, 0.75, 1, C.white); chair(k.at(0, 0, 0.8, Math.PI), C.red); chair(k.at(0.1, 0, -0.8, 0.2), C.red); k.tube(0.05, 0.04, 0.1, C.white, 0.3, 0.75, 0.1); });
  D.props('%', 'breakroom', (k, c) => { k.box(1, 1.95, 0.85, C.red); k.box(0.7, 1.2, 0.03, glow(0xb8d0c8, 1.1), -0.08, 0.6, 0.44); for (const y of [0.75, 1.1, 1.45]) for (const x of [-0.3, -0.1, 0.1]) k.tube(0.05, 0.05, 0.18, [C.blue, C.green, C.brass][Math.round(x * 5 + 2) % 3], x, y, 0.47); kit.light(0xb0d8d0, 5, 6, c.x, 1.3, c.z + 1); });

  // Yard: shipping containers, some stacked.
  const paints = [0x7a3426, 0x2f5470, 0x4c6240, 0xa07428, 0x5e5e5a].map((c) => metal(c)); D.cells('yard', '%').forEach((c) => D.done.add(c));
  map.extra.boxes.forEach(([r, col, high], i) => { const cs = [col, col + 1, col + 2].map((q) => (level.at(r, q).char === '%' ? level.at(r, q).x : level.at(r, col - 1).x)); const k = kit.at(Math.abs(cs[2] - cs[0]) > 4.1 ? level.at(r, col - 1).x : cs[1], 0, level.at(r, 0).z); for (let y = 0; y < high; y++) { const m = paints[(i + y * 2) % 5], b = k.at(y ? 0.2 : 0, y * 2.45, 0, y ? 0.03 : 0); b.box(5.9, 2.4, 1.9, m); for (let x = -2.7; x < 2.8; x += 0.45) for (const z of [-0.97, 0.97]) b.box(0.18, 2.1, 0.05, m, x, 0.15, z); for (const x of [-2.93, 2.93]) for (const z of [-0.93, 0.93]) b.box(0.12, 2.42, 0.12, C.dark, x, 0, z); if (i % 3 === 0) b.sign(['HARROW', 'KESTREL', 'DOCK 9'][i % 3], 2, 0.5, 0, 1.5, 0.98, { back: '#1c1c1c' }); } });
  D.litter('floor', 1, (k) => { k.box(1.1, 0.8, 1.7, C.yellow, 0, 0.3, 0); k.box(0.5, 0.1, 0.5, C.black, 0, 1.1, -0.1); for (const x of [-0.45, 0.45]) { for (const z of [-0.6, 0.6]) k.tube(0.26, 0.26, 0.2, C.rubber, x * 1.15, 0.26, z, { rz: Math.PI / 2 }); k.box(0.06, 1.2, 0.06, C.dark, x, 1.1, -0.7); k.box(0.06, 1.2, 0.06, C.dark, x, 1.1, 0.6); k.box(0.12, 2.2, 0.1, C.dark, x * 0.7, 0.1, 0.95); k.box(0.14, 0.05, 1.1, C.steel, x * 0.6, 0.15, 1.5); } k.box(1, 0.08, 1.4, C.dark, 0, 2.3, 0); });
  D.litter(['floor', 'yard'], 9, (k) => pallet(k.at(0, -0.02, 0), R, 0.02), { gap: 9 }); D.litter('yard', 7, (k) => puddle(k, 1.2), { gap: 7 }); D.litter(['yard', 'floor'], 6, (k) => { k.box(0.4, 0.04, 0.4, C.rubber); k.tube(0.04, 0.16, 0.6, C.red, 0, 0.04, 0); }, { gap: 8 }); D.litter('office', 5, (k) => papers(k, R));
  void barrel; void boxes; void crate; void glass; void rack;
}
