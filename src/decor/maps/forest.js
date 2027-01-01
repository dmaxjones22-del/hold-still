// Blackpine Woods. Its own idea: fireflies. Every clearing has a cloud of them, and they go dark when something passes.
import { C, CELL, THREE, barrel, crate, glass, glow, huts, near, paint, pines, placed, surface, table, tuft } from '../toolkit.js';
import { farGround, nightSky } from '../sky.js';

export function dressForest(D, scene) {
  const { kit, level, map, R } = D;
  nightSky(kit.world, scene, 'cool', { fog: map.theme.fogDensity, strength: 1.15 });
  farGround(kit, 'needles', -0.02, 40);
  pines(D, { reach: 2, dead: 0.1 }); huts(D);

  // Creek water, stones, and planks where trails cross.
  const water = paint(0x24424c, { transparent: true, opacity: 0.66, roughness: 0.06, metalness: 0.4, depthWrite: false }), stones = [];
  for (const c of level.cells) if (c.y === -0.4) { kit.sheet(2, 2, water, c.x, -0.3, c.z); if (R() < 0.5) { const s = R(0.15, 0.4); stones.push(placed(c.x + R(-0.9, 0.9), -0.32, c.z + R(-0.9, 0.9), R(0, 6), s * 1.3, s * 0.7, s)); } }
  for (const c of D.cells(['woods', 'camp', 'stones', 'bus', 'graves', 'pond', 'start'], '.')) if (R() < 0.12) { const s = R(0.1, 0.34); stones.push(placed(c.x + R(-0.9, 0.9), 0, c.z + R(-0.9, 0.9), R(0, 6), s * 1.2, s * 0.7, s)); }
  kit.many(new THREE.IcosahedronGeometry(1, 0), paint(0x5a6058, { flatShading: true }), stones);

  // Undergrowth: ferns and grass on every stretch of open ground, thicker by the trees.
  const fern = [];
  for (const c of level.floor) { if (!c.sky || c.y || c.char === ',') continue; const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([a, b]) => level.at(c.row + a, c.col + b)?.char === 'T').length; for (let i = 0; i < 1 + edge * 3; i++) { const s = R(0.8, 1.7); fern.push(placed(c.x + R(-1, 1), 0, c.z + R(-1, 1), R(0, 6), s, s * R(0.7, 1.3), s)); } }
  kit.many(tuft(), paint(0x46603a, { roughness: 1, side: THREE.DoubleSide }), fern, false);
  const shroom = glow(0x4aa890, 0.9);
  D.litter('woods', 16, (k) => { for (let i = 0; i < 5; i++) { const x = R(-0.4, 0.4), z = R(-0.4, 0.4), h = R(0.08, 0.2); k.tube(0.02, 0.03, h, C.bone, x, 0, z, { sides: 4 }); k.tube(0.02, 0.09, 0.06, shroom, x, h, z, { sides: 6 }); } }, { gap: 7 });
  D.props('=', 'woods', (k) => { k.tube(0.42, 0.5, 2.1, C.darkWood, 0, 0.4, 0, { rz: Math.PI / 2, sides: 8 }); k.tube(0.3, 0.3, 2.12, C.black, 0, 0.42, 0, { rz: Math.PI / 2, sides: 8 }); k.box(1.4, 0.06, 0.4, paint(0x3d5230), 0, 0.82, 0); });

  // Ranger cabin: pitched roof, porch light, stove.
  D.windows({ sill: 0.9, head: 2.1, inside: surface('logs'), outside: surface('logsOut'), pane: glow(0xc08030, 0.45) });
  D.doors({}, { frame: C.darkWood, leaf: C.wood });
  const [r0, c0] = [map.extra.cabin[0][0], Math.min(...D.cells('cabin').map((c) => c.col)) - 1], roof = kit.at((c0 + 4.5) * CELL, 0, (r0 + 3.5) * CELL);
  for (const s of [-1, 1]) roof.mesh(new THREE.BoxGeometry(19.6, 0.14, 8.6), C.darkWood, 0, 4.35, s * 3.8, { rx: s * 0.36 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) roof.box(0.2, 0.52, 12.6 - i * 2.4, C.wood, s * 9, 2.8 + i * 0.5, 0);
  roof.box(0.9, 3.4, 0.9, C.stone, 5, 3.4, -3); D.props('=', 'cabin', (k, c) => { if (c.col % 2) { k.box(0.9, 0.8, 0.8, C.black, 0, 0.1, 0); k.box(0.5, 0.3, 0.04, glow(0xff7020, 2), 0, 0.3, 0.42); k.tube(0.1, 0.1, 2.8, C.dark, 0, 0.9, 0); kit.light(0xff8a3a, 8, 8, c.x, 1, c.z + 0.8, 'fire'); } else { table(k, 1.5, 0.76, 1, C.wood, C.darkWood); k.box(0.7, 0.01, 0.5, C.paper, 0, 0.765, 0); k.box(0.12, 0.3, 0.2, C.black, 0.5, 0.76, 0); } });

  // Lookout.
  const deck = D.room('tower').at, dx = (deck[1] + 1.5) * CELL, dz = (deck[0] + 1.5) * CELL, t = kit.at(dx, 0, dz);
  for (const s of [-1, 1]) for (const q of [-1, 1]) { t.box(0.3, 8, 0.3, C.wood, s * 3.6, 0, q * 3.6); t.mesh(new THREE.BoxGeometry(0.12, 8.4, 0.12), C.darkWood, s * 3.6, 2.4, 0, { rx: q * 1.0 }); }
  t.box(7.6, 0.16, 7.6, C.wood, 0, 4.8, 0); for (const s of [-1, 1]) t.mesh(new THREE.BoxGeometry(8.8, 0.12, 4.9), C.darkWood, 0, 8.7, s * 2.1, { rx: s * 0.42 });
  for (const s of [-1, 1]) for (const y of [5.5, 5.95]) { t.box(0.07, 0.07, 7.2, C.wood, s * 3.6, y, 0); if (s < 0) t.box(7.2, 0.07, 0.07, C.wood, 0, y, -3.6); else for (const q of [-1, 1]) t.box(2.4, 0.07, 0.07, C.wood, q * 2.4, y, 3.6); }
  const steps = level.map.ramps.find((q) => q.from === 5); for (const s of [-1, 1]) { const len = (steps.at[2] - steps.at[0] + 1) * CELL, z = (steps.at[0] + steps.at[2] + 1); for (const y of [0.55, 1]) kit.mesh(new THREE.BoxGeometry(0.07, 0.07, Math.hypot(len, 5)), C.wood, (steps.at[1] + 0.5) * CELL + s * 1.04, 2.5 + y, z, { rx: Math.atan2(5, len) }); for (let i = 0; i <= 6; i++) kit.box(0.09, 1.05, 0.09, C.wood, (steps.at[1] + 0.5) * CELL + s * 1.04, 5 - (5 * i) / 6, steps.at[0] * CELL + (len * i) / 6); }
  const beam = D.mover(dx, 7.7, dz, 0, (k) => { k.box(0.5, 0.4, 0.6, C.dark); k.box(0.4, 0.3, 0.04, glow(0xffe0a0, 3), 0, 0.05, 0.32); }); D.tick((dt, time) => { beam.rotation.y = time * 0.35; });

  // The clearings.
  const [fr, fc] = map.extra.fire[0], fire = level.at(fr, fc); for (let i = 0; i < 9; i++) kit.ball(0.2, C.stone, fire.x + Math.cos(i * 0.7) * 1.15, 0.1, fire.z + Math.sin(i * 0.7) * 1.15); kit.light(0xff7a2a, 16, 13, fire.x, 1.2, fire.z + 1.3, 'fire');
  const flames = D.swarm(new THREE.ConeGeometry(0.16, 0.6, 4).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: 0xff8a30 }), 6); D.tick((dt, time) => { for (let i = 0; i < 6; i++) flames.put(i, fire.x + Math.cos(i) * 0.95, 0.05, fire.z + Math.sin(i) * 0.95, { ry: i, s: 1, sy: 0.6 + Math.abs(Math.sin(time * 7 + i * 2)) * 0.8 }); });
  const canvas = [paint(0x8a6a34, { side: 2 }), paint(0x4e6a4a, { side: 2 }), paint(0x7a4030, { side: 2 })]; let tent = 0;
  D.props('=', 'camp', (k) => { const m = canvas[tent++ % 3], g = k.at(0, 0, 0, R(0, 6)); for (const s of [-1, 1]) g.mesh(new THREE.BoxGeometry(0.05, 1.75, 2.2), m, s * 0.48, 0.74, 0, { rz: s * 0.58 }); g.box(0.05, 1.5, 0.05, C.wood, 0, 0, 1); g.box(1.5, 0.04, 2, C.blue); });
  D.props('%', 'stones', (k) => { k.box(R(0.8, 1.2), R(2.3, 3.2), R(0.5, 0.7), C.stone, 0, -0.1, 0, { ry: R(-0.4, 0.4), rz: R(-0.08, 0.08) }); k.box(0.3, 0.5, 0.02, glow(0x5a9a90, 0.8), 0, 1.3, 0.38); });
  D.props('=', 'stones', (k, c) => { k.box(1.7, 0.7, 1.1, C.stone); k.box(1.9, 0.16, 1.3, C.stone, 0, 0.7, 0); k.ball(0.16, C.bone, 0, 1, 0); k.box(0.7, 0.02, 0.4, C.red, 0.3, 0.86, 0.2); kit.light(0x5fb8a8, 7, 9, c.x, 1.8, c.z); });
  const [br, bc] = map.extra.bus[0], bus = kit.cell(br, bc), shell = paint(0xa88a34); D.cells('bus', '%').forEach((c) => { if (c.row === br && Math.abs(c.col - bc) < 3) D.done.add(c); });
  bus.box(9.4, 1.2, 1.9, shell, 0, 0.45, 0); bus.box(9.2, 0.9, 1.8, C.black, 0, 1.6, 0); bus.box(9.4, 0.2, 1.9, shell, 0, 2.45, 0); for (let x = -4.4; x <= 4.5; x += 1.47) bus.box(0.14, 0.9, 1.92, shell, x, 1.6, 0); for (const x of [-3, 3]) for (const z of [-0.85, 0.85]) bus.tube(0.45, 0.45, 0.24, C.rubber, x, 0.42, z, { rx: Math.PI / 2, sides: 10 }); bus.box(0.05, 0.25, 0.3, glow(0xffd890, 1.6), 4.72, 0.8, 0.6); bus.sign('ST AGNES SCHOOL', 3.2, 0.3, 0, 1.3, 0.96, { back: '#a88a34', ink: '#1a1408' });
  D.props('=', 'graves', (k, c) => { k.box(0.8, 0.95, 0.16, C.stone, 0, 0, -0.5, { rz: R(-0.12, 0.12) }); k.box(0.9, 0.12, 1.5, paint(0x3a2e20), 0, 0, 0.3); if (c.col % 3 === 0) k.box(0.1, 0.5, 0.08, C.stone, 0, 0.95, -0.5); });
  const [qr, qc] = map.extra.pond[0]; D.cells('pond', '=').forEach((c) => { if (Math.abs(c.row - qr) < 2 && Math.abs(c.col - qc) < 3) { D.done.add(c); D.whole([c]); } }); const pond = kit.cell(qr, qc); pond.mesh(new THREE.CircleGeometry(1, 16), paint(0x122c30, { roughness: 0.03, metalness: 0.5 }), 0, 0.03, 0, { rx: -Math.PI / 2, shadow: false }).scale.set(4.9, 2.9, 1); for (let i = 0; i < 16; i++) { const a = i * 0.393; pond.ball(R(0.2, 0.45), C.stone, Math.cos(a) * 4.9, 0.05, Math.sin(a) * 2.9); if (i % 2) for (let j = 0; j < 4; j++) pond.box(0.03, R(0.7, 1.4), 0.03, C.green, Math.cos(a) * 4.5 + R(-0.2, 0.2), 0, Math.sin(a) * 2.6); } pond.box(1, 0.1, 2.4, C.wood, 2, 0.3, 2);
  D.litter('bus', 3, (k) => k.box(0.5, 0.3, 0.3, C.red), { gap: 3 }); D.litter('camp', 2, (k) => crate(k, 0.6, 0.5)); D.litter('start', 1, (k) => { k.box(0.12, 2.2, 0.12, C.wood); k.sign('BLACKPINE', 1.2, 0.35, 0, 1.8, 0.08); k.box(1.1, 0.24, 0.05, C.wood, 0.2, 1.2, 0.08); });
  for (const x of level.find('X')) { const g = kit.at(x.x, 0, x.z - 1); for (const s of [-1, 1]) g.box(0.4, 3.6, 0.4, C.wood, s * 1.4, 0, -0.1); g.box(4, 0.3, 0.4, C.wood, 0, 3.4, -0.1); }

  const clouds = [...['camp', 'stones', 'bus', 'graves', 'pond', 'start'].flatMap((q) => D.cells(q, '.').filter((_, i) => i % 9 === 4).slice(0, 4)), ...D.cells('woods', '.').filter((c) => (c.row * 7 + c.col * 3) % 23 === 0)].slice(0, 46);
  const PER = 7, flies = D.swarm(new THREE.OctahedronGeometry(0.035), new THREE.MeshBasicMaterial(), clouds.length * PER), bright = clouds.map(() => 1);
  D.tick((dt, time, m) => clouds.forEach((c, i) => { const n = near(m, c.x, c.z, 14); bright[i] += ((n ? 0 : 1) - bright[i]) * Math.min(1, dt * (n ? 5 : 0.4)); for (let j = 0; j < PER; j++) { const p = i * 3 + j * 1.9; flies.put(i * PER + j, c.x + Math.sin(time * 0.4 + p) * 1.7, 0.9 + Math.sin(time * 0.7 + p * 2) * 0.6, c.z + Math.cos(time * 0.33 + p) * 1.7, { s: 0.4 + bright[i] }); flies.tint(i * PER + j, 0xd8ff70, bright[i] * (0.4 + Math.max(0, Math.sin(time * 2 + p * 3)) * 2.2)); } }));
  void barrel; void glass;
}
