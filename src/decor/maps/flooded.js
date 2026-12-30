// Blackwater Pump Station. Its own idea: the water. Rings spread from wherever it is standing, so you can read the floor.
import { C, THREE, barrel, glass, glow, metal, paint, pipeRun, table } from '../toolkit.js';

const iron = metal(0x4c6660);
export function valve(k, r = 0.28, m = C.red) { k.mesh(new THREE.TorusGeometry(r, 0.03, 4, 10), m, 0, 0, 0); for (let i = 0; i < 3; i++) k.box(r * 2, 0.03, 0.03, m, 0, -0.015, 0, { rz: (i * Math.PI) / 3 }); }

export function dressFlooded(D, scene) {
  const { kit, level, world, R } = { ...D, kit: D.kit, level: D.level, world: D.world, R: D.R };
  scene.background.setHex(0x04100e);
  world.group.add(new THREE.HemisphereLight(0x90c8b8, 0x0c1c18, 0.42));

  // Water over everything; the sump is full to its brim.
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128; const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2c5a50'; ctx.fillRect(0, 0, 128, 128); ctx.strokeStyle = 'rgba(170,220,200,.4)'; for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.ellipse(R(0, 128), R(0, 128), R(5, 20), R(2, 6), 0, 0, R(3, 6)); ctx.stroke(); }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const water = new THREE.MeshStandardMaterial({ map, color: 0x86b8a8, transparent: true, opacity: 0.5, roughness: 0.08, metalness: 0.35, depthWrite: false }); world.water = map;
  for (const c of level.cells) if (!'#^v<>X'.includes(c.char)) kit.sheet(2, 2, water, c.x, c.y < -0.1 || c.char === '/' ? -0.3 : 0.05, c.z);

  // Pipes round every ring, thick ones, with valves and leaks.
  pipeRun(D, 'ring', { y: 2.45, r: 0.17, material: iron, colour: C.rust }); pipeRun(D, ['pumps', 'filters', 'turbine', 'entry'], { y: 2.7, r: 0.12, material: C.rust });
  D.hang('ring', { max: 16, gap: 8 }, (k, c, i) => { k.tube(0.2, 0.2, 2.6, iron, 0, 0, 0.25); for (const y of [0.5, 1.9]) k.tube(0.27, 0.27, 0.1, C.dark, 0, y, 0.25); valve(k.at(0, 1.25, 0.52), 0.3, i % 3 ? C.red : C.yellow); });
  D.hang('ring', { max: 26, gap: 5 }, (k) => { for (let i = 0; i < 4; i++) k.box(R(0.1, 0.5), R(0.1, 0.9), 0.05, paint(0x2c4a34), R(-0.8, 0.8), 0, 0.03); });

  // Pumps, turbine, filters, control desk.
  D.props('%', ['pumps', 'sump', 'ring'], (k, c) => { if (D.type(c) === 'sump') { k.box(1.3, 5, 1.3, C.stone); for (const y of [1, 2.6]) k.box(1.4, 0.14, 1.4, C.dark, 0, y, 0); return; } k.box(1.7, 0.4, 1.7, C.stone); k.tube(0.6, 0.7, 1.2, C.teal, 0, 0.4, 0, { sides: 10 }); k.tube(0.4, 0.6, 0.4, C.teal, 0, 1.6, 0, { sides: 10 }); k.tube(0.16, 0.16, 1.4, C.steel, 0, 2, 0); k.tube(0.2, 0.2, 1, iron, 0.6, 0.8, 0, { rz: Math.PI / 2 }); });
  D.cells('turbine', '%').forEach((c, i) => { D.done.add(c); if (i !== 1) return; const k = kit.at(c.x, 0, c.z); k.box(5.6, 0.5, 1.8, C.stone); k.tube(0.95, 0.95, 4.6, C.teal, 0, 1.4, 0, { rz: Math.PI / 2, sides: 12 }); for (const x of [-2, 0, 2]) k.tube(1.03, 1.03, 0.2, C.dark, x, 1.4, 0, { rz: Math.PI / 2, sides: 12 }); k.box(0.5, 0.3, 0.3, glow(0xd05020, 1), 0, 2.3, 0.3); });
  D.props('=', 'filters', (k) => { k.box(1.8, 0.9, 2, C.stone); k.box(1.5, 0.04, 1.8, paint(0x243c30, { roughness: 0.1 }), 0, 0.88, 0); for (const x of [-0.45, 0, 0.45]) k.box(0.05, 0.05, 1.9, C.rust, x, 0.95, 0); });
  D.props('=', 'control', (k, c) => { k.box(2, 0.85, 0.8, C.teal); k.box(2, 0.5, 0.1, C.teal, 0, 0.85, -0.3, { rx: -0.35 }); for (let x = -0.8; x < 0.85; x += 0.27) k.box(0.1, 0.1, 0.05, glow([0xd04020, 0x40a060, 0xd0a030][(c.col + Math.round(x * 4)) & 1 ? 0 : (c.col % 2) + 1], 1.2), x, 1.05, -0.2, { rx: -0.35 }); k.box(0.05, 0.2, 0.05, C.black, 0.3, 0.85, 0.2, { rx: 0.4 }); });
  const fans = D.hang(['pumps', 'filters', 'turbine', 'control', 'sump'], { max: 7, gap: 5 }, (k) => { k.box(1.7, 1.7, 0.06, C.black, 0, 0.75, 0.01); k.mesh(new THREE.TorusGeometry(0.78, 0.1, 5, 14), C.rust, 0, 1.6, 0.1); });
  for (const f of fans) { const g = D.mover(f.x, f.y + 1.6, f.z, f.yaw, (k) => { k.ball(0.13, C.dark, 0, 0, 0.12); for (let i = 0; i < 5; i++) k.box(0.2, 0.66, 0.03, iron, Math.sin(i * 1.257) * 0.36, Math.cos(i * 1.257) * 0.36 - 0.33, 0.1, { rz: -i * 1.257, ry: 0.35 }); }); const spin = R(0.5, 1.6); D.tick((dt) => { g.rotateZ(dt * spin); }); }

  // Things that float.
  const floats = D.cells(['ring', 'sump'], '.').filter(() => D.chance(0.05)).slice(0, 14).map((c, i) => ({ c, g: D.mover(c.x, c.y < 0 ? -0.3 : 0.05, c.z, R(0, 6), (k) => (i % 3 ? k.box(0.9, 0.06, 0.2, C.wood, 0, -0.02, 0) : barrel(k.at(0, 0, 0), C.rust, 0.5, 0.2))), p: R(0, 6) }));
  D.tick((dt, time) => floats.forEach(({ c, g, p }) => { g.position.set(c.x + Math.sin(time * 0.17 + p) * 0.6, (c.y < 0 ? -0.3 : 0.03) + Math.sin(time * 1.1 + p) * 0.025, c.z + Math.cos(time * 0.13 + p) * 0.6); g.rotation.y += dt * 0.06; }));

  // Ripples.
  const N = 7, rings = D.swarm(new THREE.RingGeometry(0.93, 1, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc8fff0, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }), N);
  const wave = Array.from({ length: N }, (_, i) => ({ x: 0, z: 0, age: i * 0.7 })), LIFE = N * 0.7;
  D.tick((dt, time, m) => wave.forEach((w, i) => { w.age += dt; if (w.age >= LIFE) { w.age -= LIFE; w.x = m.x; w.z = m.z; } const t = w.age / LIFE, y = level.heightAt(w.x, w.z); rings.put(i, w.x, y < -0.1 ? -0.28 : 0.07 + i * 0.001, w.z, { s: w.x ? 0.3 + t * 9 : 0.0001, sy: 1 }); rings.tint(i, 0x9fe8d4, (1 - t) ** 1.5); }));

  D.props('=', 'entry', (k) => table(k, 1.6, 0.8, 0.8)); D.hang('entry', { max: 2, gap: 5 }, (k) => { k.sign('DEEP WATER\nNO ENTRY', 1.3, 0.6, 0, 1.8, 0.05, { back: '#b08a24', ink: '#14140c' }); });
  D.hang('ring', { max: 5, gap: 16 }, (k) => { k.mesh(new THREE.TorusGeometry(0.34, 0.09, 6, 12), C.red, 0, 1.5, 0.1); for (const a of [0, 1.57, 3.14, 4.71]) k.box(0.2, 0.2, 0.21, C.white, Math.cos(a) * 0.34, 1.4 + Math.sin(a) * 0.34, 0.1); });
  void glass;
}
