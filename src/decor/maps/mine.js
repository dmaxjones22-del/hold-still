// Red Hollow Mine. Its own idea: canaries. They hop on their perches until it comes close, and then they drop.
import { C, THREE, barrel, boxes, crate, glow, near, paint, placed, puddle, rack, table } from '../toolkit.js';

export function dressMine(D, scene) {
  const { kit, level, map, R } = D;
  scene.background.setHex(0x0a0604);
  kit.world.group.add(new THREE.HemisphereLight(0xd8a878, 0x1c120a, 0.4));

  // Break up the square walls: boulders along every foot, corner and brow.
  const rock = [[], [], []];
  for (const cell of level.cells) {
    if ('#^v<>'.includes(cell.char)) continue;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#' || D.walls.has(`${cell.row},${cell.col},${dr},${dc}`)) continue;
      const cab = cell.char === 'F';
      for (let i = 0; i < (cab ? 1 : 2); i++) { const s = R(0.3, 0.62), along = R(-0.95, 0.95); rock[Math.floor(R(0, 2.99))].push(placed(cell.x + dc * 1.02 + (dr ? along : 0), cell.y + R(0, 0.3), cell.z + dr * 1.02 + (dc ? along : 0), R(0, 6), s * 1.2, s, s)); }
      if (R() < 0.65) { const s = R(0.4, 0.8), along = R(-0.8, 0.8); rock[Math.floor(R(0, 2.99))].push(placed(cell.x + dc * 1.1 + (dr ? along : 0), cell.top - R(0.05, 0.35), cell.z + dr * 1.1 + (dc ? along : 0), R(0, 6), s * 1.3, s * 0.8, s)); }
      if (R() < 0.35 && !cab) { const s = R(0.35, 0.6), along = R(-0.8, 0.8); rock[Math.floor(R(0, 2.99))].push(placed(cell.x + dc * 1.12 + (dr ? along : 0), cell.y + R(0.8, 2.2), cell.z + dr * 1.12 + (dc ? along : 0), R(0, 6), s, s * 1.2, s)); }
    }
  }
  const lump = new THREE.IcosahedronGeometry(1, 0);
  [0x5c4836, 0x4c3c2e, 0x6a5038].forEach((c, i) => kit.many(lump, paint(c, { flatShading: true, roughness: 1 }), rock[i], false));

  // Pit props across tunnels: two posts and a cap wherever rock closes in on both sides.
  for (const cell of level.floor) {
    const wall = (r, c) => level.at(r, c)?.char === '#';
    const ew = wall(cell.row, cell.col - 1) && wall(cell.row, cell.col + 1), ns = wall(cell.row - 1, cell.col) && wall(cell.row + 1, cell.col);
    if ((!ew && !ns) || (cell.row + cell.col) % 2) continue;
    const k = kit.at(cell.x, cell.y, cell.z, ew ? 0 : Math.PI / 2), h = Math.min(2.7, cell.top - 0.2);
    for (const s of [-1, 1]) k.box(0.2, h, 0.2, C.wood, s * 0.84, 0, 0, { rz: s * 0.04 }); k.box(2, 0.22, 0.24, C.wood, 0, h - 0.1, 0); if (R() < 0.3) k.box(0.05, 0.3, 0.05, C.rope, R(-0.4, 0.4), h - 0.4, 0);
  }

  // Rails and a cart that never quite stops.
  const line = map.extra.rail.map(([r, c]) => level.at(r, c));
  line.forEach((cell, i) => {
    const next = line[i + 1] ?? cell, prev = line[i - 1] ?? cell, bend = prev.row !== next.row && prev.col !== next.col, yaw = prev.col !== next.col ? Math.PI / 2 : 0;
    const k = kit.at(cell.x, 0, cell.z, bend ? Math.PI / 4 : yaw);
    for (const z of [-0.7, 0, 0.7]) k.box(1.3, 0.05, 0.2, C.darkWood, 0, 0, z); for (const x of [-0.38, 0.38]) k.box(0.06, 0.07, 2.02, C.steel, x, 0.05, 0);
  });
  const cart = D.mover(line[0].x, 0, line[0].z, 0, (k) => { k.box(0.95, 0.62, 1.4, C.rust, 0, 0.36, 0); k.box(0.8, 0.04, 1.25, C.black, 0, 0.98, 0); for (const x of [-0.38, 0.38]) for (const z of [-0.45, 0.45]) k.tube(0.17, 0.17, 0.08, C.dark, x, 0.24, z, { rz: Math.PI / 2 }); for (let i = 0; i < 6; i++) k.ball(0.17, C.stone, Math.cos(i * 2) * 0.24, 1.02, Math.sin(i * 1.7) * 0.4); });
  D.tick((dt, time) => { const span = line.length - 1.001, p = (Math.sin(time * 0.09) * 0.5 + 0.5) * span, i = Math.floor(p), f = p - i, a = line[i], b = line[i + 1]; cart.position.set(a.x + (b.x - a.x) * f, 0, a.z + (b.z - a.z) * f); cart.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); });

  // The shaft: a black square, its fence, the headframe and a cage on a rope.
  const [pr, pc] = map.extra.pit[0], pit = kit.cell(pr, pc), hole = level.at(pr, pc);
  for (const c of D.cells('shaft', '=')) if (Math.abs(c.row - pr) < 2 && Math.abs(c.col - pc) < 2) { D.done.add(c); D.whole([c]); }
  pit.box(5, 0.03, 5, new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0, 0);
  for (const s of [-1, 1]) { pit.box(5.6, 0.3, 0.35, C.darkWood, 0, 0, s * 2.6); pit.box(0.35, 0.3, 5.6, C.darkWood, s * 2.6, 0, 0); for (const y of [0.6, 1.05]) { pit.box(5.6, 0.09, 0.07, C.wood, 0, y, s * 2.75); pit.box(0.07, 0.09, 5.6, C.wood, s * 2.75, y, 0); } for (const t of [-1, 1]) { pit.box(0.26, 5.6, 0.26, C.wood, s * 2.5, 0, t * 2.5); } for (const x of [-1, 0, 1]) { pit.box(0.12, 1.1, 0.12, C.wood, x * 1.8, 0, s * 2.75); pit.box(0.12, 1.1, 0.12, C.wood, s * 2.75, 0, x * 1.8); } pit.box(5.4, 0.26, 0.26, C.wood, 0, 5.3, s * 2.5); }
  pit.box(0.26, 0.26, 5.2, C.wood, 0, 5.3, 0);
  const cage = D.mover(hole.x, 0, hole.z, 0, (k) => { k.box(0.03, 6, 0.03, C.steel, 0, 2.2, 0); for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) k.box(0.07, 2.2, 0.07, C.rust, x, 0, z); k.box(1.5, 0.08, 1.5, C.rust); k.box(1.5, 0.08, 1.5, C.rust, 0, 2.15, 0); k.ball(0.1, glow(0xffa040, 2.5), 0, 1.9, 0); });
  D.tick((dt, time) => { cage.position.y = Math.sin(time * 0.23) * 2.1 - 1.1; cage.rotation.y = Math.sin(time * 0.4) * 0.2; });
  kit.light(0xff9440, 14, 13, hole.x, 3.4, hole.z, 'fire');

  // Crystals glow, the lake shines.
  const gem = [glow(0x4a9a8c, 0.9), glow(0x3a7a9c, 0.8)], shard = new THREE.ConeGeometry(0.2, 1, 5);
  const cluster = (k, n, s) => { for (let i = 0; i < n; i++) { const a = i * 2.4, h = R(0.5, 1.5) * s; k.mesh(shard, gem[i % 2], Math.cos(a) * 0.4 * s, h * 0.4, Math.sin(a) * 0.4 * s, { rz: -Math.cos(a) * 0.4, rx: Math.sin(a) * 0.4 }).scale.set(s, h, s); } };
  D.props('=%', 'crystal', (k) => cluster(k, 9, 1.5)); D.hang('crystal', { max: 9 }, (k) => cluster(k.at(0, 0, 0.2), 4, R(0.6, 1))); const cr = D.cells('crystal', '=%.')[0]; if (cr) kit.light(0x5fc4b0, 11, 12, cr.x, 1.6, cr.z);
  const water = paint(0x1c4040, { transparent: true, opacity: 0.72, roughness: 0.05, metalness: 0.4, depthWrite: false });
  for (const c of D.cells('lake')) if (!'#^v<>'.includes(c.char)) kit.sheet(2, 2, water, c.x, 0.05, c.z);
  D.props('%', ['cavern', 'lake'], (k) => { k.tube(0.3, 0.75, 1.9, C.stone, 0, 0, 0, { sides: 6 }); k.tube(0.8, 0.28, 1.8, C.stone, 0, 2.6, 0, { sides: 6 }); k.tube(0.32, 0.32, 1, C.stone, 0, 1.75, 0, { sides: 6 }); });

  // Camp and stores.
  let n = 0;
  D.props('=', ['camp', 'store', 'cavern'], (k) => { if (n++ % 2) { k.box(1.9, 0.5, 0.8, C.wood, 0, 0.1, 0); k.box(1.8, 0.12, 0.7, C.cloth, 0, 0.6, 0); k.box(0.4, 0.14, 0.6, C.paper, -0.65, 0.7, 0); } else { table(k, 1.6, 0.75, 0.9, C.wood, C.darkWood); k.box(0.16, 0.24, 0.16, C.brass, 0.3, 0.75, 0); k.box(0.1, 0.12, 0.1, glow(0xffa040, 2.5), 0.3, 0.8, 0); k.box(0.3, 0.02, 0.4, C.paper, -0.3, 0.75, 0); } });
  D.hang(['store', 'powder'], { max: 4, gap: 2 }, (k) => rack(k.at(0, 0, 0.4), 1.8, 3, C.darkWood, C.wood, boxes(R), 0.6));
  D.hang('powder', { max: 3, gap: 2 }, (k) => { crate(k.at(0, 0, 0.5), 0.8, 0.6); k.box(0.5, 0.2, 0.02, C.red, 0, 0.2, 0.93); });
  D.hang(['stope', 'entry', 'camp', 'shaft'], { max: 9, gap: 4 }, (k) => { for (const x of [-0.2, 0.15]) { k.box(0.05, 1.2, 0.05, C.wood, x, 0, 0.35, { rx: -0.22, rz: x }); k.box(0.5, 0.05, 0.06, C.steel, x, 1.12, 0.2, { rz: x }); } });
  D.litter(['store', 'camp', 'entry', 'powder'], 6, (k) => barrel(k, C.wood, 0.85, 0.3), { gap: 4 }); D.litter(['cavern', 'stope'], 5, (k) => puddle(k, 0.9), { gap: 4 });

  // Canary cages.
  const cages = D.hang(['entry', 'shaft', 'camp', 'cavern', 'stope', 'crystal', 'lake', 'store', 'powder'], { max: 13, gap: 9 }, (k) => { k.box(0.06, 0.06, 0.7, C.wood, 0, 2.3, 0.35); k.box(0.02, 0.4, 0.02, C.steel, 0, 1.95, 0.62); k.box(0.4, 0.04, 0.4, C.brass, 0, 1.42, 0.62); k.box(0.4, 0.04, 0.4, C.brass, 0, 1.92, 0.62); for (const x of [-0.18, -0.06, 0.06, 0.18]) for (const z of [-0.18, 0.18]) { k.box(0.012, 0.5, 0.012, C.brass, x, 1.44, 0.62 + z); k.box(0.012, 0.5, 0.012, C.brass, z, 1.44, 0.62 + x); } k.box(0.36, 0.015, 0.015, C.wood, 0, 1.6, 0.62); });
  const birds = D.swarm(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0x9a7010, roughness: 0.8 }), cages.length), drop = cages.map(() => 0);
  D.tick((dt, time, m) => cages.forEach((c, i) => { const n = near(m, c.x, c.z, 13); drop[i] += ((n > 0 ? 1 : 0) - drop[i]) * Math.min(1, dt * (n > 0 ? 9 : 0.5)); const hop = drop[i] < 0.1 ? Math.max(0, Math.sin(time * 5 + i * 2)) * 0.04 : 0; birds.put(i, c.x - c.side[1] * 0.6, 1.68 - drop[i] * 0.18 + hop, c.z - c.side[0] * 0.6, { ry: time * 0.6 + i, rz: drop[i] * 1.6, sx: 1, sy: 0.85, sz: 1.35 }); }));
}
