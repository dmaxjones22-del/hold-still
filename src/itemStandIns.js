// Plain stand-in pickups for items that have no model of their own yet. items.js only uses these for kinds it can't build.
import * as THREE from 'three';

const mat = (color, emissive = 0x000000) => new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.6 });
const box = (w, h, d, color, y, x = 0, z = 0) => [new THREE.BoxGeometry(w, h, d), color, x, y, z];
const tube = (r, h, color, y, top = r) => [new THREE.CylinderGeometry(top, r, h, 10), color, 0, y, 0];

const PARTS = {
  salt: [tube(0.07, 0.2, 0xd8d4c8, 0.1), tube(0.072, 0.07, 0x2f4a7a, 0.1), tube(0.05, 0.03, 0x8a8a86, 0.215)],
  crowbar: [box(0.62, 0.035, 0.035, 0x7a1f18, 0.04), box(0.05, 0.035, 0.12, 0x7a1f18, 0.04, 0.3, 0.05)],
  soulcandle: [tube(0.05, 0.18, 0xcfc3a0, 0.1), tube(0.09, 0.02, 0x4a3a2a, 0.01), tube(0.004, 0.04, 0x1a1a1a, 0.21)],
  handwarmer: [box(0.2, 0.04, 0.14, 0xa8482a, 0.04), box(0.14, 0.045, 0.05, 0xe0c090, 0.04)],
  airfreshener: [tube(0.045, 0.2, 0x4f8a7a, 0.1), tube(0.035, 0.05, 0xe8e8e0, 0.225)],
  walkietalkie: [box(0.1, 0.2, 0.05, 0x26302a, 0.1), box(0.015, 0.14, 0.015, 0x111111, 0.27, 0.03), box(0.06, 0.05, 0.055, 0x6a7a5a, 0.15)],
  sheet: [box(0.36, 0.09, 0.28, 0xb8b2a4, 0.05), box(0.3, 0.05, 0.24, 0xa8a294, 0.11)],
  smokebomb: [tube(0.06, 0.16, 0x4a5a3a, 0.08), tube(0.062, 0.03, 0xb8b060, 0.1), tube(0.02, 0.05, 0x333333, 0.185)],
  bandage: [tube(0.07, 0.09, 0xe4dfd2, 0.045), box(0.05, 0.02, 0.018, 0xa3170f, 0.095)],
};

export function buildStandIn(kind) {
  const group = new THREE.Group();
  if (kind === 'ducttape') {
    const roll = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.035, 6, 16), mat(0x8a8c8e));
    roll.rotation.x = Math.PI / 2;
    roll.position.y = 0.035;
    group.add(roll);
  }
  for (const [geometry, color, x, y, z] of PARTS[kind] ?? []) {
    const mesh = new THREE.Mesh(geometry, mat(color));
    mesh.position.set(x, y, z);
    group.add(mesh);
  }
  if (!group.children.length) group.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), mat(0x8a8272)));
  return group;
}
