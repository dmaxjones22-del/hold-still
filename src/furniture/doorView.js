import * as THREE from 'three';
import { Kit, paint, metal } from '../decor/kit.js';
import { bake } from '../bake.js';

export function buildDoorLeaves(world, plans) {
  const doors = [];
  for (const plan of plans.values()) {
    if (plan.kind !== 'swing' || !plan.hasLeaf || !plan.doorCell) continue;
    const c = plan.doorCell;
    const base = new THREE.Group();
    base.name = 'room-door';
    base.position.set(c.x, c.y, c.z);
    base.rotation.y = plan.door.axis === 'ns' ? 0 : Math.PI / 2;
    base.userData.loose = true;
    const pivot = new THREE.Group();
    pivot.position.set(plan.hingeX, 0, plan.hingeZ);
    base.add(pivot);
    const leaf = new THREE.Group();
    pivot.add(leaf);
    const k = new Kit(world, leaf);
    const h = Math.max(1.2, Math.min(2.22, c.top - c.y - 0.14));
    const material = plan.leafMaterial ?? paint(0x654a32);
    k.box(plan.length, h, 0.07, material, plan.length / 2, 0.01, 0);
    const trim = plan.asylum ? paint(0x555b59) : paint(0x3f2e22);
    for (const side of [-1, 1]) {
      for (const y of [0.18, h * 0.52]) {
        k.box(Math.max(0.1, plan.length - 0.28), h * 0.32, 0.025, trim, plan.length / 2, y, side * 0.045);
        k.box(Math.max(0.06, plan.length - 0.4), Math.max(0.08, h * 0.32 - 0.1), 0.03, material, plan.length / 2, y + 0.05, side * 0.052);
      }
    }
    k.box(0.1, 0.08, 0.2, metal(0xa88842), Math.max(0.08, plan.length - 0.16), 1.0, 0);
    bake(leaf, []);
    world.group.add(base);
    pivot.rotation.y = plan.swingSide ? 0 : 0;
    doors.push({ plan, pivot, leaf, localCell: c });
  }
  return doors;
}
