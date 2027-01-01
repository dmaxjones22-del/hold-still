// Ashgrove Sculpture Garden. Its own idea: doves. They sit about the statues until it moves near them, and then they go up.
import { C, THREE, crate, glass, near, paint, papers, placed, rack, surface, tuft } from '../toolkit.js';
import { statue } from '../posed.js';
import { farGround, nightSky } from '../sky.js';

let leafy = null;
/** Clipped hedge: dark leaves over darker gaps. */
export function hedgeStuff() {
  if (leafy) return leafy;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64; const ctx = canvas.getContext('2d'); ctx.fillStyle = '#17220f'; ctx.fillRect(0, 0, 64, 64);
  let s = 77; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1100; i++) { const g = 34 + rand() * 40; ctx.fillStyle = `rgb(${g * 0.7 | 0},${g | 0},${g * 0.5 | 0})`; ctx.fillRect(rand() * 64 | 0, rand() * 64 | 0, 1 + rand() * 3, 1 + rand() * 2); }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  leafy = new THREE.MeshStandardMaterial({ map, roughness: 1 }); leafy.userData.metres = [1.6, 1.6]; return leafy;
}
export function hedge(k, cell, D, h = 2.5) { k.box(2, h, 2, hedgeStuff(), 0, 0, 0); if (D.chance(0.3)) k.box(D.R(0.6, 1.4), 0.16, D.R(0.6, 1.4), hedgeStuff(), D.R(-0.3, 0.3), h, D.R(-0.3, 0.3)); }

export function dressGarden(D, scene) {
  const { kit, level, map, R } = D;
  nightSky(kit.world, scene, 'cool', { fog: map.theme.fogDensity, strength: 1.3 }); farGround(kit, 'lawn', -0.02, 40);
  const quarters = ['knot', 'colonnade', 'parterre', 'grove'];
  // Hedges, except where a quarter is built of columns.
  const inner = (c) => { const at = D.owner.get(c).at; return c.row > at[0] && c.row < at[2] && c.col > at[1] && c.col < at[3]; };
  D.props('%', quarters, (k, c) => {
    if (D.type(c) !== 'colonnade' || !inner(c)) { k.group.rotation.y = 0; hedge(k, c, D, inner(c) ? 2.2 : 2.6); return; }
    k.box(1.3, 0.3, 1.3, C.stone); k.tube(0.42, 0.5, 3.2, surface('marble'), 0, 0.3, 0, { sides: 10 }); k.box(1.2, 0.26, 1.2, C.stone, 0, 3.5, 0);
    for (const [dr, dc] of [[0, 3], [3, 0]]) if (D.at(c.row + dr, c.col + dc)?.char === '%' && D.type(D.at(c.row + dr, c.col + dc)) === 'colonnade' && inner(D.at(c.row + dr, c.col + dc))) kit.box(dc ? 6 : 0.5, 0.4, dr ? 6 : 0.5, C.stone, c.x + dc, 3.76, c.z + dr);
  });
  const pool = map.extra.pool[0]; for (const c of level.cells) if (c.char === '=' && Math.abs(c.row - pool[0] + 0.5) < 1 && Math.abs(c.col - pool[1]) < 2) { D.done.add(c); D.whole([c]); }
  const p = kit.at(pool[1] * 2 + 1, 0, pool[0] * 2); p.tube(3.1, 3.2, 0.5, C.stone, 0, 0, 0, { sides: 14 }); p.tube(2.8, 2.8, 0.03, paint(0x1a3a40, { roughness: 0.04, metalness: 0.4 }), 0, 0.49, 0, { sides: 14 }); p.tube(0.24, 0.4, 1.4, C.stone, 0, 0.4, 0); p.tube(1, 0.3, 0.3, C.stone, 0, 1.7, 0, { sides: 10 });
  const drops = D.swarm(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0x9fc4d0, transparent: true, opacity: 0.6 }), 26); D.tick((dt, t) => { for (let i = 0; i < 26; i++) { const q = (t * 0.7 + i / 26) % 1, a = i * 2.4; drops.put(i, pool[1] * 2 + 1 + Math.cos(a) * q * 1.6, 2 + q * 1.2 - q * q * 2.7, pool[0] * 2 + Math.sin(a) * q * 1.6); } });
  // Statues: no two neighbours in the same pose, some facing the wrong way.
  const perched = []; let n = 0;
  D.props('=', [...quarters, 'walk'], (k, c) => { k.group.rotation.y = (Math.floor(R(0, 4)) * Math.PI) / 2 + R(-0.15, 0.15); statue(k, n++ % 6, R() < 0.08); if (n % 3 === 0) perched.push(c); });
  // Orangery.
  D.windows({ sill: 0.4, head: 3.6, inside: surface('limewash'), outside: surface('gardenWall'), pane: glass(0xa8c8c8, 0.18) }); D.doors({ orangery: { frame: C.white } }, { frame: C.darkWood, leaf: C.green });
  D.props('=', ['orangery'], (k, c) => { k.box(1.2, 0.7, 1.2, paint(0x9a5a38)); k.box(1.05, 0.04, 1.05, paint(0x2a2016), 0, 0.69, 0); k.tube(0.06, 0.09, 1.3, C.darkWood, 0, 0.7, 0, { sides: 5 }); const m = paint(c.col % 2 ? 0x3c5230 : 0x5a5a34, { flatShading: true }); for (let i = 0; i < 4; i++) k.ball(R(0.35, 0.6), m, R(-0.4, 0.4), R(2, 2.6), R(-0.4, 0.4)); if (c.col % 2) for (let i = 0; i < 4; i++) k.ball(0.07, paint(0xc07a28), R(-0.6, 0.6), R(1.9, 2.4), R(-0.6, 0.6)); });
  D.hang('orangery', { max: 14 }, (k) => { for (let i = 0; i < 4; i++) k.box(R(0.1, 0.4), R(0.8, 3), 0.05, paint(0x3a5030), R(-0.8, 0.8), 0, 0.04); });
  D.props('=', ['potting', 'stones'], (k, c) => { if (D.type(c) === 'stones') { k.box(1, 0.5, 0.9, C.stone); k.ball(0.3, C.stone, 0.1, 0.75, 0); k.box(0.3, 0.1, 0.12, C.steel, -0.3, 0.5, 0.3); } else { k.box(1.8, 0.85, 0.8, C.wood); for (const x of [-0.6, -0.1, 0.4]) k.tube(0.16, 0.11, 0.24, paint(0x9a5a38), x, 0.85, 0); } });
  D.hang(['potting', 'stones'], { max: 4, gap: 3 }, (k) => rack(k.at(0, 0, 0.35), 1.8, 3, C.darkWood, C.wood, null, 0.5));
  const grass = []; for (const c of D.cells(['knot', 'parterre', 'grove'], '.')) for (let i = 0; i < 2; i++) grass.push(placed(c.x + R(-1, 1), 0, c.z + R(-1, 1), R(0, 6), R(0.4, 0.8))); kit.many(tuft(), paint(0x46603a, { side: THREE.DoubleSide }), grass, false);
  D.litter('walk', 8, (k) => { for (let i = 0; i < 6; i++) k.box(R(0.1, 0.26), 0.02, R(0.1, 0.2), paint(0x6a4a28), R(-0.7, 0.7), 0.01, R(-0.7, 0.7), { ry: R(0, 3) }); }, { gap: 6 }); D.litter('stones', 2, (k) => crate(k, 0.6, 0.5)); D.litter('potting', 2, (k) => papers(k, R));
  // Doves, four to a perch.
  const homes = perched.slice(0, 26), doves = D.swarm(new THREE.OctahedronGeometry(0.11), new THREE.MeshStandardMaterial({ color: 0xc8ccd0, emissive: 0x3a4048, roughness: 1 }), homes.length * 4), up = homes.map(() => 0);
  D.tick((dt, t, m) => homes.forEach((c, i) => { const by = near(m, c.x, c.z, 9) > 0; up[i] = by ? Math.min(3, up[i] + dt) : up[i] > 0 ? (up[i] >= 3 ? 3.001 : Math.min(3, up[i] + dt)) : 0; if (!by && up[i] > 3 && Math.sin(t * 0.3 + i) > 0.97) up[i] = 0; for (let j = 0; j < 4; j++) { const a = j * 1.57 + i, f = up[i]; doves.put(i * 4 + j, c.x + Math.cos(a) * (0.55 + f * 2.6), (j ? 0.1 : 2.7) + f * f * 1.3 + f * 1.4, c.z + Math.sin(a) * (0.55 + f * 2.6), { ry: -a + Math.PI / 2, s: f > 2.9 ? 0.0001 : 1, sx: f ? 1 + Math.abs(Math.sin(t * 22 + j)) * 1.6 : 0.8, sy: 0.7, sz: 1.6 }); } }));
}
