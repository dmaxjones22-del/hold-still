// Extra landmarks for zoned expansion maps — instanced where dense, anchored to grid cells.
import * as THREE from 'three';
import { CELL, SIDES } from '../level.js';

const wallH = (level) => level.wallHeight ?? 8;
const floorY = (cell) => cell?.y ?? 0;
const ceilY = (cell, level) => (cell?.top ?? wallH(level));

const rand = (() => {
  let s = 77;
  return (a = 0, b = 1) => {
    s = (s * 16807) % 2147483647;
    return a + ((s - 1) / 2147483646) * (b - a);
  };
})();

function matrixAt(x, y, z, rotY = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function instanced(geometry, material, matrices, parent) {
  if (!matrices.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
}

function anchorCell(level, key) {
  const spot = level.map?.anchors?.[key];
  if (!spot) return null;
  return level.at(spot.row, spot.col);
}

/** Props that read clearly in screenshot views; safe for pathing (decor only). */
export function enrichZonedVenue(world, root, add, style) {
  const { level } = world;
  if (style === 'warehouse') warehouseProps(world, level, root, add);
  else if (style === 'lodge') lodgeProps(level, root, add);
  else if (style === 'hospital') hospitalProps(level, root, add);
  else if (style === 'subway') subwayProps(level, root, add, world);
  else if (style === 'farm') farmProps(level, root, add, world);
  else if (style === 'forest') forestProps(level, root, add, world);
}

function warehouseProps(world, level, root, add) {
  const steel = mat(0x6a6860, { metalness: 0.55, roughness: 0.4 });
  const rust = mat(0x75432b, { metalness: 0.25 });
  const wood = mat(0x8a6a3a);
  const yellow = mat(0xc8a020);
  const dock = mat(0x7a7a78, { metalness: 0.45 });

  const uprights = [];
  const shelves = [];
  const boxes = [];
  for (const cell of level.cells) {
    if (cell.char !== '%') continue;
    const y0 = floorY(cell);
    // Open-air zones use sky ceiling height for collision — cap racks to indoor warehouse height.
    const indoorTop = wallH(level);
    const top = cell.sky ? Math.min(ceilY(cell, level), y0 + indoorTop) : ceilY(cell, level);
    const rackH = Math.max(2.5, Math.min(top - y0 - 0.35, indoorTop - 0.35));
    for (const side of [-0.82, 0.82]) {
      uprights.push(matrixAt(cell.x + side, y0 + rackH / 2, cell.z, 0, 1, rackH, 1));
    }
    for (const ly of [0.55, 1.45, 2.35, 3.25, 4.15, 5.05, 6.0]) {
      if (ly > rackH - 0.3) break;
      shelves.push(matrixAt(cell.x, y0 + ly, cell.z, 0, 1, 1, CELL * 0.88));
      if ((cell.row + Math.round(ly * 10)) % 2 === 0) {
        boxes.push(matrixAt(
          cell.x + rand(-0.35, 0.35), y0 + ly + 0.28, cell.z + rand(-0.35, 0.35),
          rand(0, 6), rand(0.55, 0.95), rand(0.45, 0.75), rand(0.55, 0.95),
        ));
      }
    }
  }
  instanced(new THREE.BoxGeometry(0.1, 4, 0.1), steel, uprights, root);
  instanced(new THREE.BoxGeometry(0.52, 0.06, 1.8), rust, shelves, root);
  instanced(new THREE.BoxGeometry(0.5, 0.42, 0.48), wood, boxes, root);

  for (const cell of level.floor) {
    if (cell.char !== '.' && cell.char !== ',') continue;
    if (cell.col % 2 === 1 || cell.row < 2 || cell.row > 28) continue;
    const stripe = add(new THREE.PlaneGeometry(0.14, CELL * 0.85), yellow, cell.x - 0.75, floorY(cell) + 0.018, cell.z);
    stripe.rotation.x = -Math.PI / 2;
  }

  for (const cell of level.floor) {
    if (cell.row < 24) continue;
    for (const [dr, dc] of SIDES) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue;
      if (cell.col % 6 !== 2) continue;
      const y0 = floorY(cell);
      add(new THREE.BoxGeometry(2.4, 2.6, 0.1), dock, cell.x, y0 + 1.3, cell.z + dr * (CELL / 2 - 0.06));
      add(new THREE.BoxGeometry(2.2, 0.35, 0.4), mat(0x1a1a1a), cell.x, y0 + 0.2, cell.z + dr * (CELL / 2 - 0.15));
      break;
    }
  }

  const veh = anchorCell(level, 'vehicle');
  if (veh) {
    const y = floorY(veh);
    add(new THREE.BoxGeometry(2.6, 1.6, 1.1), mat(0x8a9098), veh.x, y + 0.9, veh.z);
    add(new THREE.BoxGeometry(2.5, 0.12, 0.12), rust, veh.x, y + 0.25, veh.z - 0.5);
    for (const dx of [-1.0, 1.0]) {
      add(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 10), mat(0x111111), veh.x + dx, y + 0.22, veh.z + 0.45).rotation.z = Math.PI / 2;
    }
  }

  const [gen] = level.find('P');
  if (gen && gen.zone?.y >= 2) {
    const y = floorY(gen);
    add(new THREE.BoxGeometry(0.14, 2.8, 0.14), steel, gen.x - 1.2, y + 1.4, gen.z - 1.0);
    add(new THREE.BoxGeometry(0.14, 2.8, 0.14), steel, gen.x + 1.2, y + 1.4, gen.z - 1.0);
    for (let i = 0; i < 6; i++) {
      add(new THREE.BoxGeometry(0.35, 0.05, 1.1), wood, gen.x, y + 0.35 + i * 0.42, gen.z - 0.85);
    }
    add(new THREE.BoxGeometry(2.8, 1.0, 0.06), mat(0x88aacc, { transparent: true, opacity: 0.35 }), gen.x, y + 1.5, gen.z - 1.12);
  }

}

function lodgeProps(level, root, add) {
  const timber = mat(0x8a5a38);
  const fabric = mat(0x4a3a30);
  const stone = mat(0x5a5a58);
  const snow = mat(0xe8f0f8);
  const glass = mat(0xa8c8e8, { transparent: true, opacity: 0.28 });
  const h = wallH(level);

  const [gen] = level.find('P');
  if (gen) {
    const y = floorY(gen);
    for (const [dx, dz, col] of [[-2.2, 0, fabric], [2.0, 0.3, mat(0x5a4038)], [-0.8, -1.5, fabric]]) {
      add(new THREE.BoxGeometry(1.6, 0.55, 0.9), col, gen.x + dx, y + 0.28, gen.z + dz);
      add(new THREE.BoxGeometry(1.5, 0.7, 0.12), col, gen.x + dx, y + 0.6, gen.z + dz - 0.4);
    }
    add(new THREE.BoxGeometry(2.8, 1.0, 0.55), timber, gen.x + 4, y + 0.5, gen.z + 2);
    add(new THREE.BoxGeometry(0.9, 0.08, 0.4), mat(0x2a2a2a), gen.x + 3.2, y + 1.05, gen.z + 2.15);
  }

  const [desk] = level.find('O');
  if (desk && desk.row < 22) {
    const y = floorY(desk);
    add(new THREE.BoxGeometry(2.4, 1.0, 0.75), timber, desk.x, y + 0.5, desk.z);
    add(new THREE.BoxGeometry(2.0, 0.06, 0.6), mat(0x6a5040), desk.x, y + 1.02, desk.z + 0.05);
    add(new THREE.BoxGeometry(0.35, 0.55, 0.35), mat(0x222222), desk.x - 0.8, y + 1.35, desk.z + 0.2);
  }

  for (const cell of level.floor) {
    if (cell.row < 12 || cell.row > 18) continue;
    if (cell.col % 7 !== 3) continue;
    const y = floorY(cell);
    for (let i = 0; i < 4; i++) {
      add(new THREE.BoxGeometry(0.06, 1.6, 0.06), timber, cell.x - 0.4 + i * 0.22, y + 0.8, cell.z);
      add(new THREE.BoxGeometry(0.12, 0.04, 1.4), mat(0x666666), cell.x - 0.4 + i * 0.22, y + 0.45, cell.z);
    }
    add(new THREE.BoxGeometry(0.12, 0.2, 0.35), mat(0x333333), cell.x, y + 0.25, cell.z + 0.6);
  }

  for (const cell of level.floor) {
    if (cell.row < 13 || cell.row > 16) continue;
    const north = level.at(cell.row - 1, cell.col);
    if (north?.char !== '#' && north?.char !== 'T') continue;
    const y = floorY(cell);
    add(new THREE.BoxGeometry(1.6, 1.2, 0.06), glass, cell.x, y + 1.4, cell.z - CELL / 2 + 0.08);
    add(new THREE.BoxGeometry(1.7, 1.35, 0.08), snow, cell.x, y + 1.4, cell.z - CELL / 2 + 0.02);
  }

  if (gen) {
    const y = floorY(gen);
    add(new THREE.BoxGeometry(0.08, 0.65, 2.6), timber, gen.x - 5, y + 0.33, gen.z + 3);
    add(new THREE.BoxGeometry(0.08, 0.9, 0.08), timber, gen.x - 5, y + 0.6, gen.z + 1.2);
    add(new THREE.BoxGeometry(0.08, 0.7, 0.08), mat(0xc8b090), gen.x - 5.15, y + 1.15, gen.z + 1.35).rotation.z = 0.7;
  }
}

function hospitalProps(level, root, add) {
  const vinyl = mat(0x5a6860);
  const chrome = mat(0xb0b8b8, { metalness: 0.65 });
  const [start] = level.find('S');
  if (start) {
    const y = floorY(start);
    for (let i = 0; i < 5; i++) {
      add(new THREE.BoxGeometry(0.55, 0.5, 0.55), vinyl, start.x - 4 + i * 1.1, y + 0.25, start.z + 2);
      add(new THREE.BoxGeometry(0.5, 0.45, 0.08), vinyl, start.x - 4 + i * 1.1, y + 0.5, start.z + 2.22);
    }
  }
  for (const cell of level.floor) {
    for (const [dr, dc] of SIDES) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue;
      if ((cell.row + cell.col) % 9 !== 0) continue;
      const y = floorY(cell);
      const sign = add(new THREE.BoxGeometry(1.2, 0.35, 0.05), mat(0x102838, { emissive: 0x4080c0, emissiveIntensity: 0.8 }), 0, y + 2.3, 0);
      sign.position.set(cell.x + dc * (CELL / 2 - 0.05), y + 2.3, cell.z + dr * (CELL / 2 - 0.05));
      sign.rotation.y = Math.atan2(-dc, -dr);
      break;
    }
  }
  for (const bed of level.find('H')) {
    const y = floorY(bed);
    add(new THREE.BoxGeometry(1.7, 0.08, 0.7), chrome, bed.x, y + 0.55, bed.z);
  }
}

function subwayProps(level, root, add, world) {
  const rail = mat(0x444448, { metalness: 0.8 });
  const tie = mat(0x3a2a18);
  const stripe = mat(0xd0a820);
  const steel = mat(0x5a6068, { metalness: 0.55 });
  const seat = mat(0x2a3a48);

  for (const cell of level.cells) {
    if (cell.char !== ',' && cell.char !== '/') continue;
    const y = floorY(cell) + 0.02;
    add(new THREE.BoxGeometry(CELL * 0.9, 0.05, 0.14), tie, cell.x, y, cell.z);
    add(new THREE.BoxGeometry(0.05, 0.06, CELL * 0.85), rail, cell.x - 0.38, y + 0.04, cell.z);
    add(new THREE.BoxGeometry(0.05, 0.06, CELL * 0.85), rail, cell.x + 0.38, y + 0.04, cell.z);
  }

  for (const cell of level.floor) {
    if (cell.char !== '.' && cell.char !== '+') continue;
    if (cell.row < 8 || cell.row > 13) continue;
    const y = floorY(cell) + 0.18;
    add(new THREE.BoxGeometry(CELL * 0.92, 0.08, 0.22), steel, cell.x, y, cell.z - 0.82);
    const w = add(new THREE.PlaneGeometry(CELL * 0.88, 0.16), stripe, cell.x, y + 0.01, cell.z - 0.68);
    w.rotation.x = -Math.PI / 2;
  }

  const [m] = level.find('M');
  if (m) {
    const y = floorY(m);
    const cx = m.x;
    const cz = m.z;
    add(new THREE.BoxGeometry(11, 2.6, 2.6), steel, cx, y + 1.35, cz);
    add(new THREE.BoxGeometry(10.5, 0.22, 2.65), stripe, cx, y + 1.95, cz);
    for (const dx of [-4.5, -1.5, 1.5, 4.5]) {
      add(new THREE.BoxGeometry(1.4, 0.42, 0.5), seat, cx + dx, y + 0.5, cz - 0.7);
      add(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6), steel, cx + dx, y + 1.45, cz);
    }
    const head = new THREE.PointLight(0xffeecc, 14, 16, 1.5);
    head.position.set(cx - 5, y + 1.2, cz);
    world.group.add(head);
  }

  const [start] = level.find('S');
  if (start) {
    const y = floorY(start);
    for (const [dx, rot] of [[-1.2, 0], [1.2, Math.PI]]) {
      add(new THREE.BoxGeometry(0.12, 1.0, 0.8), steel, start.x + dx, y + 0.5, start.z - 1.5);
      add(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 10), chromeTurnstile(), start.x + dx, y + 0.55, start.z - 1.1).rotation.y = rot;
    }
  }

  for (const cell of level.floor) {
    if ((cell.col % 5) !== 2) continue;
    if (cell.row !== 10 && cell.row !== 12) continue;
    const y = floorY(cell);
    add(new THREE.CylinderGeometry(0.28, 0.28, ceilY(cell, level) - y - 0.3, 10), steel, cell.x, y + (ceilY(cell, level) - y) / 2, cell.z);
  }
}

function chromeTurnstile() {
  return mat(0xaaaaaa, { metalness: 0.7 });
}

function farmProps(level, root, add, world) {
  const barn = mat(0x8a2830);
  const dark = mat(0x3a2818);
  const wood = mat(0x6a4a28);
  const rust = mat(0x8a4a28, { metalness: 0.35 });

  world.outdoorSkyFill = Math.max(world.outdoorSkyFill ?? 0, 0.45);
  const moon = new THREE.DirectionalLight(0xe8e0d0, 0.55);
  moon.position.set(20, 35, -12);
  world.group.add(moon);

  const barnCx = 34 * CELL;
  const barnCz = 7.5 * CELL;
  add(new THREE.BoxGeometry(12, 5.5, 8), barn, barnCx, 2.75, barnCz);
  add(new THREE.BoxGeometry(10, 4, 0.15), dark, barnCx, 2.2, barnCz - 4.05);
  add(new THREE.BoxGeometry(3.2, 3.2, 0.12), dark, barnCx, 1.6, barnCz - 4.1);
  add(new THREE.BoxGeometry(12, 0.15, 8.2), dark, barnCx, 5.5, barnCz);
  add(new THREE.BoxGeometry(0.15, 3.5, 4), barn, barnCx - 5.8, 1.75, barnCz + 1);

  const siloX = 40 * CELL;
  const siloZ = 10 * CELL;
  add(new THREE.CylinderGeometry(1.5, 1.6, 7.5, 12), rust, siloX, 3.75, siloZ);
  add(new THREE.ConeGeometry(1.65, 1.3, 12), mat(0x6a6860, { metalness: 0.4 }), siloX, 8.2, siloZ);

  const [start] = level.find('S');
  if (start) {
    const y = floorY(start);
    add(new THREE.BoxGeometry(4, 3.2, 3.5), wood, start.x - 2, y + 1.6, start.z - 3);
    add(new THREE.BoxGeometry(3.6, 0.12, 0.9), wood, start.x - 2, y + 0.12, start.z - 4.2);
    for (const dx of [-1.4, 1.4]) {
      add(new THREE.BoxGeometry(0.14, 1.9, 0.14), wood, start.x - 2 + dx, y + 0.95, start.z - 4.5);
    }
  }

  const veh = anchorCell(level, 'vehicle');
  if (veh) {
    const y = floorY(veh);
    add(new THREE.BoxGeometry(1.4, 1.0, 2.2), mat(0x6a4020), veh.x, y + 0.75, veh.z);
    add(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10), mat(0x111111), veh.x - 0.6, y + 0.3, veh.z + 0.7).rotation.z = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 10), mat(0x111111), veh.x + 0.6, y + 0.45, veh.z - 0.7).rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(0.08, 0.6, 0.08), rust, veh.x + 0.2, y + 1.2, veh.z - 0.3);
  }

  const rows = [];
  for (const cell of level.floor) {
    if (cell.col < 3 || cell.col > 16 || cell.row < 16 || cell.row > 30) continue;
    if ((cell.row + cell.col) % 3 !== 0) continue;
    for (let i = 0; i < 2; i++) {
      rows.push(matrixAt(cell.x + rand(-0.5, 0.5), floorY(cell) + 0.75, cell.z + rand(-0.5, 0.5), rand(0, 6), 1, rand(0.85, 1.15), 1));
    }
  }
  instanced(new THREE.CylinderGeometry(0.03, 0.04, 1.4, 5), mat(0x7a8a32), rows, root);

  for (const cell of level.floor) {
    if (cell.char !== '|' && cell.char !== '-') continue;
    if ((cell.row + cell.col) % 4 !== 0) continue;
    const y = floorY(cell);
    add(new THREE.BoxGeometry(0.08, 0.9, 0.08), wood, cell.x, y + 0.45, cell.z);
    add(new THREE.BoxGeometry(0.06, 0.06, CELL * 0.9), wood, cell.x, y + 0.55, cell.z);
  }
}

function forestProps(level, root, add, world) {
  world.outdoorSkyFill = Math.max(world.outdoorSkyFill ?? 0, 0.22);
  const wood = mat(0x6a4a28);
  const pathMat = mat(0x5a5040);
  const needle = mat(0x4a5838);

  const [gen] = level.find('P');
  const [start] = level.find('S');
  if (gen) {
    const y = floorY(gen);
    add(new THREE.BoxGeometry(4.5, 0.12, 3.4), wood, gen.x, y + 0.06, gen.z);
    add(new THREE.BoxGeometry(4.2, 2.5, 0.14), wood, gen.x, y + 1.25, gen.z - 1.6);
    add(new THREE.BoxGeometry(0.14, 2.5, 3.0), wood, gen.x - 2.0, y + 1.25, gen.z);
    add(new THREE.BoxGeometry(0.14, 2.5, 3.0), wood, gen.x + 2.0, y + 1.25, gen.z);
    add(new THREE.BoxGeometry(4.8, 0.14, 3.6), mat(0x2a1e12), gen.x, y + 2.65, gen.z);
    add(new THREE.BoxGeometry(0.75, 0.55, 0.06), mat(0xffcc66, { emissive: 0xffaa33, emissiveIntensity: 1.6 }), gen.x + 1.0, y + 1.5, gen.z - 1.65);
  }

  if (start) {
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const px = start.x + ((gen?.x ?? start.x) - start.x) * t * 0.85;
      const pz = start.z + ((gen?.z ?? start.z) - start.z) * t * 0.85;
      const patch = add(new THREE.PlaneGeometry(1.4, 1.0), pathMat, px, floorY(start) + 0.025, pz);
      patch.rotation.x = -Math.PI / 2;
    }
  }

  for (const cell of level.floor) {
    if ((cell.row + cell.col) % 3 !== 0) continue;
    if (cell.row < 8 || cell.row > 32) continue;
    const litter = add(new THREE.PlaneGeometry(0.3, 0.18), needle, cell.x + rand(-0.6, 0.6), floorY(cell) + 0.03, cell.z + rand(-0.6, 0.6));
    litter.rotation.x = -Math.PI / 2;
  }

  for (const cell of level.find('C')) {
    const y = floorY(cell);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(new THREE.BoxGeometry(0.22, 0.12, 0.16), mat(0x2a1e12), cell.x + Math.cos(a) * 0.65, y + 0.06, cell.z + Math.sin(a) * 0.65);
    }
    const fire = new THREE.PointLight(0xff6622, 14, 9, 2);
    fire.position.set(cell.x, y + 0.5, cell.z);
    world.group.add(fire);
    world.atmosphereLights = world.atmosphereLights ?? [];
    world.atmosphereLights.push({ light: fire, base: 14, kind: 'fire' });
    break;
  }

  const tower = anchorCell(level, 'vehicle') ?? start;
  if (tower) {
    const y = floorY(tower);
    add(new THREE.CylinderGeometry(0.14, 0.22, 9.5, 6), mat(0x666666, { metalness: 0.5 }), tower.x + 8, y + 4.75, tower.z - 6);
    for (const dy of [2, 4.5, 7]) {
      add(new THREE.BoxGeometry(1.5, 0.06, 0.06), mat(0x555555), tower.x + 8, y + dy, tower.z - 6);
    }
    add(new THREE.SphereGeometry(0.2, 8, 6), mat(0xff1111, { emissive: 0xff0000, emissiveIntensity: 2 }), tower.x + 8, y + 9.6, tower.z - 6);
  }
}