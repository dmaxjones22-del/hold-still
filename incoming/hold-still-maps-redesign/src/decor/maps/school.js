// St. Agnes School. Its own idea: every clock runs, slowly and wrong, until it is near. Then the hands race.
import { C, THREE, books, chair, crate, glass, glow, near, paint, papers, puddle, rack, table } from '../toolkit.js';
import { nightSky } from '../sky.js';

const board = paint(0x24382f), chalk = paint(0xb8c0b0, { emissive: 0x3a4038 });
const LINES = ['NOBODY LEAVES\nBEFORE THE BELL', 'I MUST NOT MOVE\nI MUST NOT MOVE\nI MUST NOT MOVE', '2 + 2 = 3', 'TODAY WE ARE\nVERY QUIET', 'REGISTER\n23 PRESENT  1 EXTRA'];

function desk(k, R) {
  k.box(0.7, 0.05, 0.5, C.paleWood, 0, 0.7, 0); k.box(0.66, 0.12, 0.44, C.darkWood, 0, 0.58, 0);
  for (const x of [-0.3, 0.3]) for (const z of [-0.2, 0.2]) k.box(0.04, 0.6, 0.04, C.steel, x, 0, z);
  if (R() < 0.85) chair(k.at(R(-0.05, 0.05), 0, 0.5, Math.PI + R(-0.3, 0.3)), C.wood, C.steel);
  if (R() < 0.4) k.box(0.2, 0.03, 0.28, C.paper, 0.1, 0.75, 0, { ry: R(-0.4, 0.4) });
}

export function dressSchool(D, scene) {
  const { kit, R } = D;
  if (D.room('playground')) nightSky(kit.world, scene, 'cool', { fog: D.map.theme.fogDensity, strength: 0.4 });
  kit.world.outdoorSkyFill = 0;
  scene.fog.color.setHex(0x0c0a07); if (!D.room('playground')) scene.background.setHex(0x0c0a07);
  kit.world.group.add(new THREE.HemisphereLight(0xe0d0a8, 0x2a2018, 0.36));
  D.doors({ gym: { frame: C.blue, leaf: C.blue }, canteen: { frame: C.teal, leaf: C.teal }, library: { frame: C.darkWood, leaf: C.wood, text: 'LIBRARY' }, washroom: { frame: C.white, leaf: C.white }, office: { frame: C.darkWood, leaf: C.wood, text: 'OFFICE' }, music: { frame: C.darkWood, leaf: C.wood, text: 'MUSIC' }, science: { frame: C.red, leaf: C.red, text: 'SCIENCE' } }, { frame: C.red, leaf: C.wood });

  // Classrooms: desks in pairs facing a board with something written on it.
  let line = Math.floor(R(0, 4.9));
  for (const it of D.rooms('classroom', 'science', 'library')) {
    const [r0, c0, r1, c1] = it.at, k = kit.at((c0 + c1 + 1), 0, r0 * 2, 0);
    if (it.type !== 'library') { k.box(4.4, 1.5, 0.08, C.wood, 0, 1, 0.05); k.box(4.2, 1.3, 0.02, board, 0, 1.1, 0.1); k.box(4.2, 0.05, 0.14, C.wood, 0, 1, 0.14); k.mesh(new THREE.PlaneGeometry(3.4, 1.1), k.sign(LINES[line++ % LINES.length], 3.4, 1.1, 0, 1.75, 0.1, { back: '#24382f', ink: '#c4ccba', font: 'Comic Sans MS, cursive' }).material, 0, 1.75, 0.135, { shadow: false }); }
    // A fan that still turns.
    const fan = D.mover(c0 + c1 + 1, (it.top ?? 3.4) - 0.5, r0 + r1 + 1, 0, (f) => { f.tube(0.08, 0.08, 0.3, C.dark, 0, 0.15, 0); for (let i = 0; i < 4; i++) f.at(0, 0, 0, i * Math.PI / 2).box(1.1, 0.02, 0.18, C.wood, 0.65, 0.12, 0); });
    D.tick((dt) => { fan.rotation.y += dt * 1.1; });
  }
  D.props('=', 'classroom', (k) => { desk(k.at(-0.42, 0, -0.1), R); desk(k.at(0.42, 0, -0.1), R); });
  D.props('=', 'science', (k, c) => { k.box(2, 0.9, 0.9, C.darkWood); k.box(2, 0.05, 1, C.black, 0, 0.9, 0); if (c.col % 2) { k.tube(0.03, 0.03, 0.4, C.chrome, 0, 0.95, 0); k.tube(0.02, 0.09, 0.2, glass(0x70c0a0, 0.6), 0.4, 0.95, 0.1); } else { k.tube(0.13, 0.13, 0.36, glass(0xb8c890, 0.5), 0, 0.95, 0); k.ball(0.08, C.bone, 0, 1.1, 0); } });
  D.props('%', 'library', (k) => rack(k, 2.2, 5, C.darkWood, C.wood, books(R, 0.88), 0.7));
  D.props('%', 'washroom', (k) => { for (const x of [-0.95, 0.95]) k.box(0.05, 1.9, 1.9, C.blue, x, 0.15, 0); k.box(0.45, 0.42, 0.6, C.white, 0, 0, -0.4); k.box(0.5, 0.45, 0.2, C.white, 0, 0.6, -0.8); });
  D.hang('washroom', { max: 4 }, (k) => { k.box(0.6, 0.2, 0.45, C.white, 0, 0.6, 0.22); k.box(0.7, 0.8, 0.02, C.steel, 0, 1.15, 0.02); });
  D.props('=', 'music', (k, c) => { if (c.col % 2) { k.box(1.5, 1.2, 0.6, C.black); k.box(1.4, 0.08, 0.35, C.bone, 0, 0.68, 0.42); for (let x = -0.6; x < 0.65; x += 0.13) k.box(0.05, 0.03, 0.2, C.black, x, 0.75, 0.36); } else { k.tube(0.45, 0.45, 0.5, C.red, 0, 0.3, 0, { sides: 12 }); k.tube(0.47, 0.47, 0.05, C.bone, 0, 0.8, 0, { sides: 12 }); } });
  D.props('=', 'office', (k) => { k.box(1.8, 0.75, 0.9, C.darkWood); k.box(0.3, 0.12, 0.4, C.paper, 0.4, 0.75, 0); k.box(0.2, 0.2, 0.25, C.black, -0.5, 0.75, 0); });

  // Assembly hall: rows of chairs facing the stage, torn curtains, court lines.
  D.rails('gym', C.dark, C.dark, { heights: [0.02] }); D.rails('stage', C.darkWood, C.darkWood, { heights: [0.25], thick: 0.1 });
  for (const c of D.cells('gym', '|')) { const k = kit.at(c.x, 0, c.z); k.box(0.12, 0.9, 2, C.darkWood); }
  const stageLeft = D.room('stage').at[1] < D.level.cols / 2, face = stageLeft ? -Math.PI / 2 : Math.PI / 2;
  D.props('=', 'gym', (k, c) => { const g = k.at(0, 0, 0, stageLeft ? -Math.PI / 2 : Math.PI / 2); for (const x of [-0.5, 0.5]) if (R() < 0.94) chair(g.at(x, 0, R(-0.1, 0.1), R(-0.12, 0.12)), C.wood, C.steel); if (c.col % 3 === 0) k.box(0.9, 0.02, 0.9, C.dark, 0, 0, 0); });
  const lip = D.cells('gym', '|')[0] ?? D.cells('stage')[0], velvet = paint(0x5c1a1c);
  for (const [z, n] of [[18 * 2, 7], [30 * 2 - 3.4, 7]]) for (let i = 0; i < n; i++) kit.box(0.14, R(3.6, 4.6), 0.46, velvet, lip.x + (i % 2 ? 0.1 : -0.05), 0.95, z + i * 0.48 + 0.2);
  kit.box(0.2, 0.7, 24, velvet, lip.x, 4.9, 48);
  const bell = D.mover(lip.x + (stageLeft ? 12 : -12), 5.2, 42, 0, (k) => { k.tube(0.02, 0.02, 1, C.rope, 0, -0.9, 0); k.ball(0.16, C.rope, 0, -0.95, 0); }); D.tick((dt, t) => { bell.rotation.x = Math.sin(t * 1.3) * 0.12; });
  void face;

  D.props('=', 'canteen', (k, c) => { if (c.row === 28) { k.box(2, 0.95, 0.8, C.steel); k.box(2, 0.05, 0.9, C.chrome, 0, 0.95, 0); k.box(2, 0.35, 0.03, glass(0xc0d0c8, 0.3), 0, 1.15, -0.35); if (c.col % 2) k.tube(0.2, 0.16, 0.2, C.dark, 0, 1, 0); return; } k.box(2, 0.06, 0.7, C.teal, 0, 0.7, 0); k.box(0.1, 0.7, 0.1, C.dark); for (const z of [-0.65, 0.65]) k.box(2, 0.05, 0.28, C.wood, 0, 0.42, z); if (R() < 0.5) k.box(0.4, 0.03, 0.28, C.red, R(-0.5, 0.5), 0.76, 0); });
  D.props('=', 'lobby', (k) => { k.box(2, 1.05, 0.6, C.wood); k.box(2.05, 0.06, 0.75, C.darkWood, 0, 1.05, 0); });

  // Playground: the swing, a climbing frame, hopscotch.
  D.props('=', 'playground', (k, c) => {
    if (c.col % 2 === 0) { for (const x of [-0.8, 0, 0.8]) for (const z of [-0.8, 0.8]) k.box(0.05, 2, 0.05, C.red, x, 0, z); for (const y of [0.6, 1.2, 1.95]) { for (const z of [-0.8, 0, 0.8]) k.box(1.6, 0.05, 0.05, C.yellow, 0, y, z); for (const x of [-0.8, 0, 0.8]) k.box(0.05, 0.05, 1.6, C.blue, x, y, 0); } return; }
    for (const x of [-1, 1]) { k.box(0.07, 2.6, 0.07, C.blue, x, 0, 0.4, { rx: 0.15 }); k.box(0.07, 2.6, 0.07, C.blue, x, 0, -0.4, { rx: -0.15 }); } k.box(2.2, 0.08, 0.08, C.blue, 0, 2.5, 0);
    const seat = D.mover(c.x, 2.5, c.z, 0, (s) => { for (const x of [-0.28, 0.28]) s.box(0.02, 1.95, 0.02, C.steel, x, -1.95, 0); s.box(0.62, 0.05, 0.26, C.wood, 0, -2, 0); });
    D.tick((dt, t, m) => { seat.rotation.x = Math.sin(t * 1.9) * (0.16 + near(m, c.x, c.z, 14) * 0.7); });
  });
  for (const it of D.rooms('playground')) { const x = it.at[1] * 2 + 4, z = it.at[2] * 2 - 5; for (let i = 0; i < 8; i++) { const k = kit.at(x + (i % 3 === 2 ? 0.5 : 0), 0, z + i * 0.55); for (const s of [-0.24, 0.24]) { k.sheet(0.03, 0.5, chalk, s, 0.014, 0); k.sheet(0.5, 0.03, chalk, 0, 0.014, s); } } }
  for (const t of D.cells('playground', 'T')) { const k = kit.at(t.x, 0, t.z); k.tube(0.12, 0.28, 3.4, C.darkWood, 0, 0, 0, { sides: 6 }); for (let i = 0; i < 9; i++) { const a = i * 2.4; k.mesh(new THREE.CylinderGeometry(0.02, 0.07, 1.8, 4), C.darkWood, Math.cos(a) * 0.65, 3 + (i % 3) * 0.4, Math.sin(a) * 0.65, { rz: -Math.cos(a) * 0.9, rx: Math.sin(a) * 0.9 }); } }

  // Corridor walls: drawings, pegs with one coat, trophy case, notices.
  const inks = [paint(0xb0522e), paint(0x2f5f86), paint(0x4e7a3a), paint(0xc09a30)];
  D.hang(['wing', 'hall', 'classroom'], { max: 34, gap: 3 }, (k, c, i) => {
    if (i % 4 === 0) { k.box(1.8, 0.08, 0.04, C.wood, 0, 1.3, 0.02); for (let x = -0.75; x < 0.8; x += 0.3) k.box(0.03, 0.03, 0.12, C.brass, x, 1.3, 0.08); if (i % 8 === 0) { k.box(0.34, 0.7, 0.14, inks[1], -0.45, 0.62, 0.12); k.box(0.44, 0.16, 0.12, inks[1], -0.45, 1.16, 0.12); } return; }
    for (let j = 0; j < 4; j++) { const x = -0.66 + j * 0.44, y = 1.15 + (j % 2) * 0.22; k.box(0.34, 0.26, 0.01, C.paper, x, y, 0.01, { rz: R(-0.12, 0.12) }); k.box(0.05, 0.14, 0.012, inks[(i + j) % 4], x, y + 0.04, 0.014); k.ball(0.045, inks[(i + j) % 4], x, y + 0.21, 0.008); k.box(0.14, 0.02, 0.012, inks[(i + j) % 4], x, y + 0.13, 0.014); }
  });
  D.hang('lobby', { max: 2 }, (k) => { k.box(1.8, 1.8, 0.4, C.darkWood, 0, 0.3, 0.2); k.box(1.6, 1.4, 0.03, glass(0xb0c8c0, 0.3), 0, 0.6, 0.41); for (const y of [0.7, 1.3]) for (const x of [-0.5, 0, 0.5]) { k.tube(0.09, 0.04, 0.22, C.brass, x, y, 0.42); } });

  const dial = paint(0xd0ccb4, { emissive: 0x55523e, emissiveIntensity: 0.8 });
  const clocks = D.hang(['hall', 'wing', 'classroom', 'gym', 'canteen', 'library', 'science', 'lobby'], { max: 18, gap: 9 }, (k) => { k.tube(0.3, 0.3, 0.08, C.black, 0, 2.55, 0.05, { rx: Math.PI / 2, sides: 14 }); k.tube(0.26, 0.26, 0.09, dial, 0, 2.55, 0.055, { rx: Math.PI / 2, sides: 14 }); for (let i = 0; i < 4; i++) k.box(0.025, 0.05, 0.01, C.black, Math.sin(i * 1.571) * 0.21, 2.525 + Math.cos(i * 1.571) * 0.21, 0.105); });
  const hands = D.swarm(new THREE.BoxGeometry(0.022, 0.2, 0.01).translate(0, 0.08, 0), new THREE.MeshBasicMaterial({ color: 0x181410 }), clocks.length * 2), turn = clocks.map(() => R(0, 40));
  D.tick((dt, time, m) => clocks.forEach((c, i) => { const n = near(m, c.x, c.z, 15); turn[i] -= dt * (0.05 + n * 16); const at = [c.x - c.side[1] * 0.105, c.y + 2.55, c.z - c.side[0] * 0.105]; hands.put(i * 2, ...at, { ry: c.yaw, rz: turn[i] }); hands.put(i * 2 + 1, ...at, { ry: c.yaw, rz: turn[i] / 12, sy: 0.62 }); }));

  D.litter(['classroom', 'wing', 'hall', 'library'], 18, (k) => papers(k, R), { gap: 4 });
  D.litter(['wing', 'hall'], 5, (k) => { k.box(0.36, 0.42, 0.2, inks[Math.floor(R(0, 3.9))], 0, 0, 0, { rx: 0.2 }); k.box(0.24, 0.2, 0.08, C.black, 0, 0.06, 0.13); }, { gap: 9 });
  D.litter(['washroom', 'gym'], 4, (k) => puddle(k, 0.8)); D.litter('gym', 3, (k) => k.ball(0.14, C.red, 0, 0.14, 0), { gap: 4 });
  void crate; void glow; void table;
}
