// Line 4 Subway. Its own idea: the departure boards. The minutes are how far off it is from that board.
import { C, CELL, THREE, barrel, boxes, chair, crate, glass, glow, metal, paint, papers, pipeRun, puddle, rack, table } from '../toolkit.js';

const livery = metal(0x3c6a5e), cream = paint(0xb4b09a);
export function dressSubway(D, scene) {
  const { kit, level, map, R } = D;
  scene.background.setHex(0x060b12);
  kit.world.group.add(new THREE.HemisphereLight(0xa8bcd0, 0x141a22, 0.42));

  // Tracks: ballast, sleepers, running rails, and the live rail that spits when something steps by it.
  const track = level.cells.filter((c) => D.type(c) === 'track' && !'#^v<>'.includes(c.char)), rows = [...new Set(track.map((c) => c.row))];
  for (const c of track) if (c.row === rows[0]) { const k = kit.at(c.x, 0, c.z + 1); for (const x of [-0.7, 0, 0.7]) k.box(0.26, 0.07, 2.6, C.darkWood, x, 0, 0); for (const z of [-0.72, 0.72]) k.box(2, 0.13, 0.08, C.steel, 0, 0.05, z); k.box(2, 0.1, 0.1, C.rust, 0, 0.12, 1.5); }
  const live = track.filter((c) => c.row === rows[0]), sparks = D.swarm(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial(), 14), arc = kit.light(0x9fd0ff, 0, 9, 0, 0.6, 0); arc.parent.remove(arc); kit.world.group.add(arc);
  const lineZ = live[0].z + 2.5;
  D.tick((dt, time, m) => { const by = Math.abs(m.z - lineZ) < 5, on = by && Math.sin(time * 23) + Math.sin(time * 37) > 0.2; for (let i = 0; i < 14; i++) { const t = (time * 2.5 + i * 0.13) % 1; sparks.put(i, m.x + Math.sin(i * 5) * t * 1.4, 0.25 + t * (1.5 - t) * 1.2, lineZ + Math.cos(i * 7) * t, { s: on ? 1.6 - t : 0.0001 }); sparks.tint(i, i % 2 ? 0xbfe4ff : 0xffd890, 3); } arc.position.set(m.x, 0.6, lineZ); arc.intensity = on ? 16 : 0; });

  // Platforms: yellow edge, columns, benches, posters.
  D.rails('platform', C.steel, C.steel, { heights: [0.55, 1.05], thick: 0.05 });
  for (const c of D.cells('platform')) if ([11, 13, 17].includes(c.row) && !'#'.includes(c.char)) kit.sheet(2, 0.24, C.yellow, c.x, c.y + 0.014, c.z + (c.row === 13 ? 0.86 : -0.86));
  D.props('%', 'platform', (k, c) => { k.tube(0.42, 0.42, c.top - c.y, cream, 0, 0, 0, { sides: 10 }); k.tube(0.45, 0.45, 0.8, livery, 0, 0.05, 0, { sides: 10 }); k.tube(0.7, 0.44, 0.35, cream, 0, c.top - c.y - 0.35, 0, { sides: 10 }); k.sign('4', 0.5, 0.5, 0, 1.9, 0.44, { back: '#3c6a5e', ink: '#e8e4d0' }); });
  D.props('=', 'platform', (k) => { for (const z of [-0.12, 0.06, 0.24]) k.box(1.8, 0.05, 0.14, C.wood, 0, 0.44, z); k.box(1.8, 0.4, 0.05, C.wood, 0, 0.55, -0.26); for (const x of [-0.7, 0.7]) k.box(0.07, 0.95, 0.5, C.dark, x, 0, 0); });
  const ads = ['RIDE SAFE\nSTAND STILL', 'MERCY WARD\nWE NEVER CLOSE', 'KESTREL\nSKI LODGE', 'HAVE YOU\nSEEN HER?', 'LAST TRAIN\n23:58'];
  D.hang(['platform', 'passage', 'tickets', 'stairwell'], { max: 18, gap: 5 }, (k, c, i) => k.sign(ads[i % 5], 1.5, 1, 0, 1.7, 0.05, { back: ['#7a2f24', '#2c5566', '#b8b49c', '#c8c0a0', '#1e3a34'][i % 5], ink: i % 5 === 2 || i % 5 === 3 ? '#2a1c14' : '#e8e4d0', border: true }));

  // The train: four carriages, windowed sides, gangways, poles, seats and lights that give up.
  const tr = map.extra.train, row = tr[0][0], [a, b] = tr.map((t) => t[1]).sort((p, q) => p - q), z = level.at(row, a).z;
  for (const c of D.cells('train')) {
    if (c.row === row) { if ((c.col - a) % 3 === 1) { const k = kit.at(c.x, 1, c.z); k.tube(0.025, 0.025, 2.4, C.chrome, 0, 0, 0); } continue; }
    const s = c.row < row ? -1 : 1, k = kit.at(c.x, 1, c.z, s < 0 ? Math.PI : 0); D.done.add(c);
    if (c.char === '+') { for (const x of [-0.93, 0.93]) k.box(0.14, 2.4, 1.9, livery, x); k.box(2, 0.12, 1.9, livery, 0, 2.38, 0); k.box(0.7, 2.3, 0.06, livery, 0.62, 0, 0.92); k.sheet(1.8, 2, C.dark, 0, 0.01, 0); continue; }
    if (c.char !== '=') continue;
    k.box(2, 0.95, 0.12, livery, 0, -0.95, 0.9); k.box(2, 0.9, 0.12, livery, 0, 0, 0.9); k.box(2, 0.12, 0.13, cream, 0, 0.72, 0.905); k.box(2, 0.7, 0.12, livery, 0, 1.8, 0.9); k.box(2, 0.9, 0.03, glass(0x9ab0b8, 0.24), 0, 0.9, 0.9); k.box(0.12, 0.9, 0.12, livery, -0.94, 0.9, 0.9);
    k.box(2, 0.45, 0.55, C.red, 0, 0, -0.45); k.box(2, 0.6, 0.12, C.red, 0, 0.45, -0.12); k.box(2, 0.06, 1.8, C.steel, 0, 0, 0);
  }
  kit.box((b - a + 1) * 2 + 0.4, 0.3, 6, C.dark, (a + b + 1), 3.55, z); for (const x of [a * 2 + 0.05, (b + 1) * 2 - 0.05]) for (const s of [-1, 1]) kit.box(0.14, 2.5, 2, livery, x, 1, z + s * 2);
  for (const [r, c] of map.extra.joints ?? []) { const k = kit.cell(r, c); for (const s of [-1, 1]) k.box(0.2, 2.5, 0.35, C.rubber, 0, 0, s * 0.82); k.box(0.2, 0.3, 2, C.rubber, 0, 2.2, 0); }
  const cars = D.swarm(new THREE.BoxGeometry(1.5, 0.06, 0.24), new THREE.MeshBasicMaterial(), Math.floor((b - a) / 3)), dim = []; for (let i = 0; i < cars.mesh.count; i++) { cars.put(i, (a + 1.5 + i * 3) * 2 + 1, 3.44, z); dim.push(1); }
  const cabin = kit.light(0xd8ecd8, 10, 11, (a + b + 1), 3, z); cabin.parent.remove(cabin); kit.world.group.add(cabin);
  D.tick((dt, time, m) => { const inside = Math.abs(m.z - z) < 4; for (let i = 0; i < dim.length; i++) { const x = (a + 1.5 + i * 3) * 2 + 1, n = inside && Math.abs(m.x - x) < 9; cars.tint(i, 0xd8f0d8, n ? (Math.sin(time * 50 + i * 3) > 0.6 ? 1.4 : 0.05) : i % 4 === 1 ? 0.12 : 1.5); } cabin.intensity = inside && Math.sin(time * 50) < 0.4 ? 0.5 : 9; });

  // Departure boards.
  const boards = [];
  const board = (x, y, zz, yaw = 0) => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 72; const ctx = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex }), k = kit.at(x, y, zz, yaw); k.box(2.7, 0.86, 0.14, C.black, 0, -0.43, 0); for (const s of [-1, 1]) { k.mesh(new THREE.PlaneGeometry(2.5, 0.7), mat, 0, 0, s * 0.08, { ry: s < 0 ? Math.PI : 0, shadow: false }); k.box(0.04, 1, 0.04, C.dark, s, 0.4, 0); }
    boards.push({ x, z: zz, ctx, tex, last: null });
  };
  const mid = (level.cols * CELL) / 2; for (const x of [mid - 22, mid, mid + 22]) { board(x, 3.7, 12 * CELL + 1, Math.PI / 2); board(x + 6, 3.7, 19 * CELL, Math.PI / 2); } for (const x of [mid - 13, mid + 13]) board(x, 5.7, 27 * CELL);
  D.tick((dt, time, m) => { for (const q of boards) { const mins = Math.max(0, Math.round(Math.hypot(m.x - q.x, m.z - q.z) / 5) - 1), text = mins === 0 ? 'ARRIVING' : `${mins} MIN`; if (q.last === text) continue; q.last = text; const { ctx } = q; ctx.fillStyle = '#0c0a06'; ctx.fillRect(0, 0, 256, 72); ctx.fillStyle = mins < 2 ? '#ff4a2a' : '#ffab30'; ctx.font = 'bold 25px "Courier New", monospace'; ctx.textBaseline = 'middle'; ctx.fillText('LINE 4  NOT IN', 10, 20); ctx.fillText('SERVICE', 10, 50); ctx.textAlign = 'right'; ctx.fillText(text, 247, 50); ctx.textAlign = 'left'; q.tex.needsUpdate = true; } });

  // Ticket hall.
  D.props('=', 'tickets', (k) => { k.box(0.32, 1, 1.5, C.steel, -0.8, 0, 0); k.box(0.36, 0.06, 1.55, C.black, -0.8, 1, 0); k.box(0.1, 0.06, 0.02, glow(0xd03018, 2), -0.8, 0.8, 0.77); for (let i = 0; i < 3; i++) k.box(0.9, 0.05, 0.05, C.chrome, -0.2, 0.75, 0, { rx: i * 2.1, rz: 0.12 }); k.box(0.32, 1, 1.5, C.steel, 0.8, 0, 0); });
  D.props('%', 'tickets', (k, c) => { k.box(0.9, c.top - c.y, 0.9, cream); k.box(0.96, 1.1, 0.96, livery); });
  D.hang('tickets', { max: 5, gap: 5 }, (k, c, i) => { k.box(1, 1.9, 0.5, i % 2 ? C.blue : C.red, 0, 0, 0.25); k.box(0.7, 0.5, 0.02, glow(0x5a90a0, 0.9), 0, 1.15, 0.51); k.box(0.3, 0.1, 0.03, C.black, 0, 0.7, 0.51); });
  D.props('=', ['kiosk', 'control'], (k, c) => { if (D.type(c) === 'kiosk') { k.box(1.8, 0.95, 0.8, C.wood); for (let x = -0.7; x < 0.8; x += 0.24) k.box(0.2, 0.03, 0.28, [C.red, C.paper, C.blue][Math.floor(R(0, 2.9))], x, 0.95, 0.1); return; } k.box(1.9, 0.8, 0.9, C.steel); for (const x of [-0.55, 0.15]) { k.box(0.6, 0.45, 0.3, C.black, x, 0.85, -0.2); k.box(0.52, 0.36, 0.01, glow(0x486858, R(0.3, 1.4)), x, 0.89, -0.045); } });
  D.props('%', ['lost', 'stores'], (k) => rack(k, 2.2, 4, C.dark, C.steel, (s, y) => { for (const x of [-0.65, -0.1, 0.5]) { const p = R(); if (p < 0.35) s.box(0.5, 0.34, 0.22, [C.red, C.blue, C.darkWood][Math.floor(R(0, 2.9))], x, y, 0); else if (p < 0.6) { s.tube(0.16, 0.18, 0.1, C.black, x, y, 0); } else if (p < 0.8) s.box(0.12, 0.3, 0.12, C.bone, x, y, 0); } }));

  // Service rooms.
  D.props('%', 'relay', (k) => { k.box(1.7, 2.1, 0.8, C.steel); for (let y = 0.3; y < 1.9; y += 0.3) for (const x of [-0.6, -0.2, 0.2, 0.6]) if (R() < 0.8) k.box(0.05, 0.05, 0.02, glow([0x40c060, 0xd04020, 0xd0a030][Math.floor(R(0, 2.9))], 1.6), x, y, 0.41); });
  D.props('%', ['pump', 'crew', 'track'], (k, c) => { if (D.type(c) === 'crew') { k.box(0.9, 1.7, 0.7, C.white); k.box(0.03, 0.4, 0.05, C.black, 0.3, 0.9, 0.37); return; } k.tube(0.6, 0.7, 1.4, C.teal, 0, 0, 0, { sides: 10 }); k.tube(0.15, 0.15, 2, C.steel, 0, 1.3, 0); });
  D.props('=', 'crew', (k) => { table(k, 1.6, 0.76, 0.9, C.wood); chair(k.at(0, 0, 0.8, Math.PI + 0.3), C.red); k.tube(0.05, 0.04, 0.1, C.white, 0.2, 0.76, 0); });
  pipeRun(D, ['relay', 'pump', 'stores'], { y: 2.9, r: 0.09, material: C.rust }); pipeRun(D, 'track', { y: 3.6, r: 0.1, material: C.dark, colour: C.rust });
  D.doors({ train: null, relay: { frame: C.yellow, leaf: C.dark }, kiosk: { frame: C.dark, text: 'KIOSK' }, lost: { frame: C.dark, text: 'LOST PROPERTY' }, control: { frame: C.dark, text: 'STAFF ONLY' } }, { frame: C.dark, leaf: C.dark });
  for (const q of map.ramps) if (q.at[2] - q.at[0] > 2) { const [r0, c0, r1, c1] = q.at, len = (r1 - r0 + 1) * CELL, rise = q.to - q.from; for (const x of [c0 * 2 + 0.1, (c1 + 1) * 2 - 0.1, ...(c1 - c0 > 1 ? [(c0 + c1 + 1)] : [])]) kit.mesh(new THREE.BoxGeometry(0.06, 0.06, Math.hypot(len, rise)), C.brass, x, (q.from + q.to) / 2 + 0.95, (r0 + r1 + 1), { rx: -Math.atan2(rise, len) }); }
  D.litter(['track', 'pump'], 9, (k) => puddle(k, 1), { gap: 6 }); D.litter(['platform', 'tickets', 'train'], 18, (k) => papers(k, R), { gap: 4 }); D.litter('platform', 4, (k) => { k.box(0.5, 0.4, 0.24, C.darkWood); k.box(0.2, 0.05, 0.03, C.brass, 0, 0.4, 0); }, { gap: 9 });
  void barrel; void boxes; void crate;
}
