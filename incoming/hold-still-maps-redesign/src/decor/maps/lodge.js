// Kestrel Ski Lodge. Its own idea: footprints. Out in the snow it leaves a trail that takes a while to fill in.
import { C, CELL, THREE, barrel, books, chair, crate, glass, glow, huts, near, paint, pines, placed, rack, surface, table } from '../toolkit.js';
import { farGround, nightSky } from '../sky.js';

export function dressLodge(D, scene) {
  const { kit, level, map, world, R } = { kit: D.kit, level: D.level, map: D.map, world: D.world, R: D.R };
  nightSky(world, scene, 'snow', { fog: map.theme.fogDensity, strength: 1.1 });
  farGround(kit, 'snow', -0.82, 45, 23);
  pines(D, { snow: true, reach: 3, dead: 0.16 }); huts(D, paint(0xb4c2cc), C.darkWood);
  world.group.add(new THREE.HemisphereLight(0xe0b888, 0x241a14, 0.2));

  // Snowfall, handled by World.update; only over the slope.
  const flakes = new Float32Array(900 * 3), z0 = 22 * CELL; for (let i = 0; i < 900; i++) flakes.set([R(0, level.cols * CELL), R(-0.8, 14), R(z0, level.rows * CELL)], i * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(flakes, 3)); const snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe8f0, size: 0.07, transparent: true, opacity: 0.8 })); snow.frustumCulled = false; world.group.add(snow);
  D.tick((dt, time) => { for (let i = 0; i < 900; i++) { flakes[i * 3 + 1] -= dt * (0.8 + (i % 5) * 0.2); flakes[i * 3] += Math.sin(time * 0.6 + i) * dt * 0.4; if (flakes[i * 3 + 1] < -0.8) flakes[i * 3 + 1] = 12; } geo.attributes.position.needsUpdate = true; });

  // Footprints.
  const N = 90, feet = D.swarm(new THREE.CircleGeometry(0.16, 7).rotateX(-Math.PI / 2).scale(0.75, 1, 1.5), new THREE.MeshBasicMaterial({ color: 0x5c6c80, transparent: true, opacity: 0.75, depthWrite: false }), N), trail = Array.from({ length: N }, () => ({ age: 99, x: 0, z: 0, ry: 0 })); let next = 0, last = null, foot = 1;
  D.tick((dt, time, m) => { const c = level.cellAt(m.x, m.z); if (!last) last = { x: m.x, z: m.z }; const dx = m.x - last.x, dz = m.z - last.z; if (Math.hypot(dx, dz) > 0.75) { const a = Math.atan2(dx, dz); if (c?.sky && c.zone?.floor === 'snow') { foot = -foot; Object.assign(trail[next], { age: 0, x: m.x + Math.cos(a) * 0.2 * foot, z: m.z - Math.sin(a) * 0.2 * foot, ry: a, y: level.heightAt(m.x, m.z) }); next = (next + 1) % N; } last = { x: m.x, z: m.z }; } trail.forEach((f, i) => { f.age += dt; feet.put(i, f.x, (f.y ?? 0) + 0.02 + i * 0.0001, f.z, { ry: f.ry, s: f.age < 45 ? 1.25 - f.age / 60 : 0.0001 }); }); });

  // Great hall: hearth, chimney, beams, antlers, sofas.
  const [hr, hc] = map.extra.hearth[0], hearth = kit.cell(hr, hc, 0, hr + 1, hc), hx = level.at(hr, hc).x, hz = level.at(hr, hc).z + 1; D.cells('hall', '%').forEach((c) => { if (Math.abs(c.col - hc) < 2 && c.row - hr < 2 && c.row >= hr) D.done.add(c); });
  const stone = surface('stone'); hearth.box(6, 0.5, 4, stone); for (const s of [-1, 1]) hearth.box(1.2, 2, 3.4, stone, s * 2.2, 0.5, 0); hearth.box(6, 0.7, 3.8, stone, 0, 2.3, 0); hearth.box(2.6, 5.2, 2.2, stone, 0, 3, 0); for (let i = 0; i < 5; i++) hearth.tube(0.13, 0.13, 1.8, C.darkWood, 0, 0.66 + (i > 2 ? 0.24 : 0), (i % 3) * 0.4 - 0.4, { rz: Math.PI / 2, sides: 6 });
  const flames = D.swarm(new THREE.ConeGeometry(0.22, 1, 4).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), 10), blaze = [kit.light(0xff8a3c, 26, 17, hx, 1.5, hz + 2.6), kit.light(0xff8a3c, 18, 15, hx, 1.5, hz - 2.6)]; let heat = 1;
  D.tick((dt, time, m) => { heat += ((near(m, hx, hz, 13) ? 0.18 : 1) - heat) * Math.min(1, dt * 1.5); for (let i = 0; i < 10; i++) { flames.put(i, hx - 0.9 + (i % 5) * 0.45, 0.7, hz + (i > 4 ? 0.35 : -0.35), { ry: i, s: 1, sy: (0.5 + Math.abs(Math.sin(time * 6 + i * 1.7)) * 0.8) * heat }); flames.tint(i, i % 3 ? 0xff8a30 : 0xffd070, 0.5 + heat); } blaze.forEach((l, i) => { l.intensity = (i ? 18 : 26) * heat * (0.82 + Math.sin(time * 11 + i) * 0.18); }); });
  const [a0, b0, a1, b1] = D.room('hall').at; for (let r = a0; r <= a1; r += 3) { const k = kit.at((b0 + b1 + 1), 0, r * 2 + 1); k.box((b1 - b0 + 1) * 2, 0.34, 0.34, C.darkWood, 0, 6.4, 0); for (const s of [-1, 1]) k.mesh(new THREE.BoxGeometry(0.26, 2.6, 0.26), C.darkWood, s * ((b1 - b0) - 0.6), 5.7, 0, { rz: s * 0.8 }); }
  D.props('=', 'hall', (k, c) => { if (c.row > hr + 2) { k.box(2, 0.42, 0.85, C.red); k.box(2, 0.9, 0.22, C.red, 0, 0, 0.42); k.box(0.45, 0.14, 0.4, C.yellow, 0.4, 0.42, 0.1, { rz: 0.3 }); } else { k.box(1.5, 0.45, 0.9, C.wood); k.box(0.3, 0.04, 0.4, C.red, 0.2, 0.45, 0); k.tube(0.05, 0.04, 0.1, C.white, -0.3, 0.45, 0); } });
  for (const s of [-1, 1]) kit.sheet(7, 4.4, surface('rug'), hx, 0.016, hz + s * 4.6);
  D.hang(['hall', 'landing'], { max: 9, gap: 4 }, (k, c, i) => { if (i % 3) { k.box(0.5, 0.6, 0.06, C.darkWood, 0, 1.7, 0.03); k.ball(0.16, C.bone, 0, 2, 0.16); for (const s of [-1, 1]) { k.box(0.05, 0.6, 0.05, C.bone, s * 0.26, 2.1, 0.14, { rz: -s * 0.7 }); k.box(0.04, 0.3, 0.04, C.bone, s * 0.4, 2.35, 0.14, { rz: s * 0.3 }); } } else { for (const s of [-1, 1]) k.box(0.1, 2, 0.04, C.red, 0, 0.9, 0.05, { rz: s * 0.35 }); } });

  // Upstairs.
  D.rails(['landing', 'hall', 'stairs'], C.darkWood, C.wood, { y: () => 3, heights: [0.5, 1], thick: 0.09 });
  for (const q of map.ramps) if (q.from === 3) for (const s of [-1, 1]) { const len = (q.at[2] - q.at[0] + 1) * 2; kit.mesh(new THREE.BoxGeometry(0.08, 0.08, Math.hypot(len, 3)), C.wood, q.at[1] * 2 + 1 + s * 0.92, 2.45, q.at[0] + q.at[2] + 1, { rx: Math.atan2(3, len) }); }
  D.props('%', 'guest', (k) => { k.box(1.6, 2, 0.8, C.darkWood); k.box(0.7, 1.8, 0.05, C.wood, 0.5, 0.1, 0.62, { ry: -0.8 }); }); for (const b of D.cells('guest', 'H')) { const k = kit.at(b.x + 0.8, 3, b.z - 0.6); k.box(0.45, 0.55, 0.45, C.wood); k.tube(0.05, 0.09, 0.2, C.brass, 0, 0.55, 0); k.tube(0.1, 0.18, 0.2, glow(0xd09040, 1), 0, 0.75, 0); }
  let room = 100; for (const d of map.doors) if (d.type === 'guest' && d.axis === 'ns') kit.cell(d.row, d.col).sign(String(++room), 0.4, 0.24, 1.4, 1.9, 1.02, { back: '#3a2818', ink: '#d0a850' });

  // Wings.
  D.props('%', 'boiler', (k, c) => { k.box(1.8, 0.3, 1.8, C.stone); k.tube(0.8, 0.8, 1.9, C.rust, 0, 0.3, 0, { sides: 11 }); k.tube(0.25, 0.25, 1.4, C.dark, 0, 2.1, 0); k.box(0.5, 0.35, 0.1, glow(0xff6a20, 2), 0, 0.7, 0.8); if (c.col % 2) kit.light(0xff8040, 7, 8, c.x, 1, c.z + 1.6, 'fire'); });
  const skis = [C.red, C.blue, C.yellow, C.green]; D.props('%', 'skis', (k) => { k.box(1.9, 0.1, 0.9, C.wood); k.box(1.9, 0.08, 0.1, C.wood, 0, 1.4, 0); for (let x = -0.85; x < 0.9; x += 0.21) if (R() < 0.85) k.box(0.09, R(1.7, 2.1), 0.03, skis[Math.floor(R(0, 3.9))], x, 0.1, R(0.06, 0.12), { rx: -0.05 }); for (const x of [-0.5, 0.2, 0.7]) k.box(0.16, 0.3, 0.34, C.black, x, 0.1, -0.3); });
  D.props('=', ['kitchen', 'games'], (k, c) => { if (D.type(c) === 'games') { const w = D.at(c.row, c.col + 1)?.char === '=' || D.at(c.row, c.col - 1)?.char === '='; k.box(2, 0.3, 1.5, C.darkWood, 0, 0.6, 0); k.box(1.98, 0.02, 1.3, C.green, 0, 0.9, 0); k.box(0.14, 0.6, 0.14, C.darkWood, w ? (c.col % 2 ? 0.8 : -0.8) : 0, 0, 0.5); for (let i = 0; i < 3; i++) k.ball(0.05, skis[i], R(-0.7, 0.7), 0.96, R(-0.5, 0.5)); return; } k.box(2, 0.9, 0.8, C.steel); k.box(2, 0.06, 0.9, C.chrome, 0, 0.9, 0); if (c.col % 2) k.tube(0.2, 0.2, 0.28, C.brass, 0.1, 0.96, 0); else k.box(0.3, 0.02, 0.5, C.wood, 0, 0.96, 0); });
  D.props('%', ['kitchen', 'games'], (k, c) => { if (D.type(c) === 'games') rack(k, 2.2, 5, C.darkWood, C.wood, books(R, 0.7), 0.6); else { k.box(1.7, 2.1, 0.9, C.chrome); k.box(0.04, 0.6, 0.06, C.black, 0.1, 1, 0.47); } });
  D.windows({ sill: 0.5, head: 2.5, inside: surface('logs'), outside: surface('logsOut'), pane: glass(0xa8c4d8, 0.2) }); D.doors({ guest: { frame: C.darkWood, leaf: C.wood } }, { frame: C.darkWood });

  // Deck, pond, lift.
  D.rails('deck', C.wood, C.wood, { heights: [0.5, 1], thick: 0.09 }); D.props('=', 'deck', (k) => { table(k, 1.6, 0.74, 0.8); for (const z of [-0.7, 0.7]) k.box(1.6, 0.06, 0.28, C.wood, 0, 0.42, z); k.box(1.62, 0.1, 0.82, paint(0xb4c2cc), 0, 0.74, 0); });
  const dk = D.room('deck').at; for (const r of [21]) kit.box((dk[3] - dk[1] + 1) * 2, 0.18, 3, paint(0xa8b8c4), (dk[1] + dk[3] + 1), 5, (r + 0.6) * 2, { rx: 0.12 });
  for (let c = dk[1]; c < dk[3]; c += 2) { kit.ball(0.07, glow([0xffa040, 0xd04030, 0x40a0c0][c % 3], 2), c * 2 + 1, 2.7, 24.4 * 2); } kit.box((dk[3] - dk[1] + 1) * 2, 0.02, 0.02, C.black, (dk[1] + dk[3] + 1), 2.78, 24.4 * 2); for (let c = dk[1]; c <= dk[3]; c += 8) kit.box(0.1, 2.8, 0.1, C.wood, c * 2 + 1, 0, 24.4 * 2);
  const [pr, pc] = map.extra.pond[0], pond = kit.cell(pr, pc); pond.mesh(new THREE.CircleGeometry(1, 18), paint(0x6d98ac, { roughness: 0.05, metalness: 0.35 }), 0, 0.03, 0, { rx: -Math.PI / 2, shadow: false }).scale.set(9, 5.4, 1); for (let i = 0; i < 9; i++) pond.box(R(1, 4), 0.005, 0.03, C.white, R(-5, 5), 0.035, R(-3, 3), { ry: R(0, 3) }); pond.mesh(new THREE.CircleGeometry(0.8, 9), C.black, 3, 0.045, 1.4, { rx: -Math.PI / 2, shadow: false });
  const [lr, lc] = map.extra.lift[0], lift = kit.cell(lr, lc); D.cells('lift', '%').forEach((c) => { if (c.row === lr) D.done.add(c); }); lift.box(5.6, 0.4, 1.8, C.stone); lift.box(0.7, 6.4, 0.7, C.steel); lift.box(5.4, 2.4, 1.6, C.blue, 0, 0.4, 0); lift.box(2, 0.8, 0.02, glass(0xa0c0d0, 0.5), 0, 1.4, 0.82); lift.sign('KESTREL LIFT', 3, 0.5, 0, 3.1, 0.84, { back: '#1d3a5a' });
  const px = level.at(lr, lc).x, pz = level.at(lr, lc).z, end = pz - 52; for (const s of [-1, 1]) kit.box(0.04, 0.04, 52, C.black, px + s * 1.6, 5.5, (pz + end) / 2); kit.box(4, 0.2, 0.3, C.steel, px, 5.5, pz);
  const seats = Array.from({ length: 8 }, () => D.mover(px, 5.4, pz, 0, (k) => { k.box(0.05, 1.7, 0.05, C.dark, 0, -1.7, 0); k.box(1.3, 0.07, 0.45, C.wood, 0, -2.4, 0.1); k.box(1.3, 0.5, 0.06, C.wood, 0, -2.3, -0.15); for (const x of [-0.6, 0.6]) k.box(0.04, 0.8, 0.04, C.dark, x, -2.4, -0.15); k.box(1.3, 0.05, 0.05, C.dark, 0, -1.7, -0.15); }));
  D.tick((dt, time) => seats.forEach((g, i) => { const p = (time * 0.02 + i / 8) % 1, up = p < 0.5, t = up ? p * 2 : 2 - p * 2; g.position.set(px + (up ? 1.6 : -1.6), 4.7 + 0.7, pz + (end - pz) * t); g.rotation.x = Math.sin(time * 1.3 + i) * 0.07; }));
  D.props('=', ['slope', 'lift', 'pond'], (k, c) => { if (c.col % 2) { k.ball(0.75, paint(0xc4d0da, { flatShading: true }), 0, 0.5, 0); k.ball(0.5, paint(0xc4d0da, { flatShading: true }), 0, 1.35, 0); k.ball(0.32, paint(0xc4d0da, { flatShading: true }), 0, 1.95, 0); for (const x of [-0.1, 0.1]) k.ball(0.04, C.black, x, 2, 0.3); k.box(0.05, 0.05, 0.4, C.red, 0, 1.92, 0.4); } else { k.tube(0.4, 0.5, 2, C.darkWood, 0, 0.35, 0, { rz: Math.PI / 2, sides: 8 }); k.box(1.8, 0.2, 0.6, paint(0xc4d0da), 0, 0.65, 0); } });
  const drift = []; for (const c of level.floor) if (c.sky && c.zone.floor === 'snow' && R() < 0.3) drift.push(placed(c.x + R(-0.8, 0.8), c.y - 0.12, c.z + R(-0.8, 0.8), R(0, 6), R(0.6, 1.5), R(0.15, 0.24), R(0.5, 1.1))); kit.many(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xccd8e4, roughness: 1, emissive: 0x1a2430 }), drift, false);
  D.litter('boiler', 2, (k) => barrel(k)); D.litter('landing', 2, (k) => { k.box(0.7, 0.5, 0.26, C.darkWood); }, { gap: 6 });
  void chair; void crate;
}
