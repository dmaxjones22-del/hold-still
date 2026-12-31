// Things that stand very still: marble figures, shop dummies and stuffed animals. All of them cheap, all a little wrong.
import { C, THREE, glow, paint } from './toolkit.js';

const marble = paint(0xa8a89e, { roughness: 0.7 }), wax = paint(0xb89880, { roughness: 0.4 }), eye = paint(0x0a0806, { roughness: 0.05 });
const bone = (k, m, [x, y, z], [u, v, w], r, r2 = r) => { const a = new THREE.Vector3(x, y, z), b = new THREE.Vector3(u, v, w), d = b.clone().sub(a), mesh = k.mesh(new THREE.CylinderGeometry(r2, r, d.length(), 5), m, (x + u) / 2, (y + v) / 2, (z + w) / 2); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };

/** A standing figure about 1.75 m tall. `pose` 0 to 5; `robe` hides the legs. */
export function figure(k, m, pose = 0, { robe = false, head = m, y = 0 } = {}) {
  const g = k.at(0, y, 0);
  if (robe) g.tube(0.2, 0.36, 1.05, m, 0, 0, 0, { sides: 7 }); else for (const s of [-1, 1]) bone(g, m, [s * 0.12, 0, s * 0.04], [s * 0.1, 0.92, 0], 0.07, 0.1);
  g.tube(0.23, 0.17, 0.55, m, 0, 0.9, 0, { sides: 7 }); g.tube(0.07, 0.08, 0.12, head, 0, 1.44, 0, { sides: 5 }); g.ball(0.145, head, 0, 1.66, 0.02, { rx: [0, 0.4, -0.35, 0.1, 0.5, 0][pose], rz: [0, 0.2, 0, -0.4, 0, 0.3][pose] });
  const arm = (s, elbow, hand) => { bone(g, m, [s * 0.24, 1.4, 0], elbow, 0.06, 0.05); bone(g, m, elbow, hand, 0.05, 0.035); };
  const A = [
    [[-0.34, 1.1, 0.02], [-0.3, 0.82, 0.08], [0.34, 1.1, 0.02], [0.3, 0.82, 0.08]], [[-0.3, 1.15, 0.2], [-0.06, 1.62, 0.24], [0.3, 1.15, 0.2], [0.06, 1.62, 0.24]], [[-0.4, 1.6, 0], [-0.3, 1.95, 0.1], [0.4, 1.15, 0.1], [0.3, 0.95, 0.3]],
    [[-0.3, 1.2, 0.26], [-0.2, 1.3, 0.6], [0.3, 1.2, 0.26], [0.2, 1.3, 0.6]], [[-0.26, 1.14, 0.18], [0.04, 1.2, 0.26], [0.26, 1.14, 0.18], [-0.04, 1.12, 0.28]], [[-0.55, 1.36, 0], [-0.85, 1.42, 0.1], [0.55, 1.36, 0], [0.85, 1.42, 0.1]],
  ][pose];
  arm(-1, A[0], A[1]); arm(1, A[2], A[3]);
}
/** Marble on a plinth. */
export function statue(k, pose, broken = false) {
  k.box(0.9, 0.12, 0.9, C.stone); k.box(0.72, 0.62, 0.72, marble, 0, 0.12, 0); k.box(0.86, 0.1, 0.86, marble, 0, 0.74, 0);
  if (broken) { k.tube(0.2, 0.32, 0.7, marble, 0, 0.84, 0, { sides: 7 }); k.ball(0.15, marble, 0.6, 0.14, 0.5); } else figure(k, marble, pose, { robe: pose % 2 === 0, y: 0.84 });
}
export function mannequin(k, pose, coat = C.cloth) { k.tube(0.26, 0.3, 0.05, C.darkWood); figure(k, coat, pose, { head: wax, y: 0.05 }); for (const s of [-1, 1]) k.ball(0.02, eye, s * 0.05, 1.73, 0.16); }

const fur = { deer: 0x7a5a38, bear: 0x44301f, wolf: 0x5e5a54, boar: 0x3c3028, fox: 0x9a5226, elk: 0x5c4630, lion: 0xa07c44, gorilla: 0x24211f };
const shape = { // body length, height, thickness, neck, snout
  deer: [1, 0.95, 0.24, 0.55, 0.24], bear: [1.3, 0.85, 0.42, 0.3, 0.26], wolf: [0.85, 0.65, 0.2, 0.28, 0.28], boar: [0.95, 0.55, 0.3, 0.12, 0.34], fox: [0.6, 0.38, 0.13, 0.16, 0.2], elk: [1.4, 1.3, 0.34, 0.6, 0.36], lion: [1.25, 0.8, 0.28, 0.34, 0.24], gorilla: [0.7, 0.8, 0.4, 0.2, 0.14],
};
/** A stuffed animal, nose toward +Z, on a mounted board. */
export function beast(k, kind, { board = true } = {}) {
  const m = paint(fur[kind]), [L, H, T, N, S] = shape[kind], g = k.at(0, board ? 0.1 : 0, 0);
  if (board) k.box(T * 2 + 0.5, 0.1, L + 0.9, C.darkWood);
  const body = g.mesh(new THREE.CylinderGeometry(T, T * 0.9, L, 7), m, 0, H, 0, { rx: Math.PI / 2 }); body.scale.set(0.85, 1, 1.05);
  for (const s of [-1, 1]) for (const z of [-0.4, 0.4]) { bone(g, m, [s * T * 0.62, 0, z * L * 1.02], [s * T * 0.6, H, z * L], T * 0.2, T * 0.36); }
  const top = [0, H + N, L / 2 + N * 0.45]; bone(g, m, [0, H + T * 0.2, L / 2 - 0.05], top, T * 0.62, T * 0.42); g.ball(T * 0.62, m, ...top); bone(g, m, top, [0, top[1] - 0.06, top[2] + S + T * 0.4], T * 0.44, T * 0.22);
  for (const s of [-1, 1]) { g.ball(0.028, eye, s * T * 0.42, top[1] + 0.05, top[2] + T * 0.46); g.box(0.05, T * 0.5, 0.03, m, s * T * 0.42, top[1] + T * 0.4, top[2] - 0.03, { rz: -s * 0.4 }); }
  if (kind === 'deer' || kind === 'elk') { const q = kind === 'elk' ? 1.7 : 1; for (const s of [-1, 1]) { const r = [s * 0.06, top[1] + 0.12, top[2] - 0.04], e = [s * 0.32 * q, top[1] + 0.5 * q, top[2] - 0.12]; bone(g, C.bone, r, e, 0.025, 0.015); for (const t of [0.35, 0.65, 1]) bone(g, C.bone, [r[0] + (e[0] - r[0]) * t, r[1] + (e[1] - r[1]) * t, r[2]], [r[0] + (e[0] - r[0]) * t + s * 0.05, r[1] + (e[1] - r[1]) * t + 0.2 * q, r[2] + 0.14], 0.016, 0.008); } }
  if (kind === 'boar') for (const s of [-1, 1]) bone(g, C.bone, [s * 0.07, top[1] - 0.08, top[2] + S], [s * 0.11, top[1] + 0.06, top[2] + S + 0.05], 0.02, 0.008);
  if (kind === 'lion') g.ball(T * 1.35, paint(0x5e3c1e), 0, top[1] - 0.05, top[2] - 0.14);
  if (['wolf', 'fox', 'lion'].includes(kind)) bone(g, m, [0, H + 0.05, -L / 2], [0, H - 0.25, -L / 2 - 0.45], 0.05, 0.03);
}
export function bird(k, m = C.dark, wings = 0) { k.mesh(new THREE.IcosahedronGeometry(0.12, 0), m, 0, 0.2, 0).scale.set(0.85, 0.9, 1.5); k.ball(0.075, m, 0, 0.35, 0.14); k.tube(0, 0.025, 0.09, C.yellow, 0, 0.34, 0.24, { rx: Math.PI / 2, sides: 4 }); for (const s of [-1, 1]) { k.box(0.02, 0.1, 0.02, C.yellow, s * 0.04, 0, 0); if (wings) k.box(0.55, 0.02, 0.2, m, s * 0.32, 0.26, -0.02, { rz: s * wings }); } k.box(0.09, 0.02, 0.2, m, 0, 0.18, -0.22); }
export function showcase(k, w, h, d, glass, base = C.darkWood) { k.box(w, 0.8, d, base); k.box(w, 0.04, d, C.brass, 0, 0.8, 0); k.box(w - 0.04, h, d - 0.04, glass, 0, 0.84, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.04, h, 0.04, C.brass, x * (w / 2 - 0.02), 0.84, z * (d / 2 - 0.02)); k.box(w, 0.06, d, C.brass, 0, 0.84 + h, 0); }
void glow;
