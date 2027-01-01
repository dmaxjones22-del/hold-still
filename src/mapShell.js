// Floors, walls and ceilings for maps divided into zones. Each zone names its own surfaces and heights, so one map can
// hold a barn, a farmhouse and a field. See Level.shapeRooms for how zones and ramps are read from a map.
import * as THREE from 'three';
import { CELL, SIDES } from './level.js';
import { surface } from './mapSurfaces.js';

const OUTSIDE_WALL = 3.2;
const DOOR_FRAME = 3; // lockers and the exit bring their own wall up to this height
const STEPS_PER_CELL = 5;
const DEFAULT_ZONE = { floor: 'slab', wall: 'cladding', ceiling: 'blockwork', outer: 'claddingOut', outerTop: OUTSIDE_WALL, steps: 'slab', skirt: 'cladding' };
const zoneOf = (cell) => ({ ...DEFAULT_ZONE, ...cell?.zone });

const placer = new THREE.Object3D();
function matrixAt(x, y, z, rotX = 0, rotY = 0, rotZ = 0) {
  placer.position.set(x, y, z);
  placer.rotation.set(rotX, rotY, rotZ);
  placer.updateMatrix();
  return placer.matrix.clone();
}

export function buildZonedShell(world) {
  const { level } = world;
  const batches = new Map();
  const add = (kind, name, height, matrix, lift = 0) => {
    const key = `${kind}/${name}/${height.toFixed(2)}/${lift.toFixed(2)}`;
    if (!batches.has(key)) batches.set(key, { kind, name, height, lift, matrices: [] });
    batches.get(key).matrices.push(matrix);
  };
  const neighbour = ({ row, col }, [dr, dc]) =>
    (row + dr < 0 || col + dc < 0 || row + dr >= level.rows || col + dc >= level.cols ? null : level.at(row + dr, col + dc));
  /** A wall panel on one side of a cell, facing into it. */
  const panel = (cell, [dr, dc], from, to, name) => {
    if (to - from < 0.02) return;
    add('wall', name, to - from, matrixAt(cell.x + dc * (CELL / 2), (from + to) / 2, cell.z + dr * (CELL / 2), 0, Math.atan2(-dc, -dr)), from - cell.y);
  };
  const lockerAt = new Map(level.lockers.map((locker) => [level.cellAt(locker.x - locker.dirX, locker.z - locker.dirZ), locker.front]));

  for (const cell of level.cells) {
    if (!world.isRoom(cell.row, cell.col) || cell.phantom) continue;
    const { x, y, z, ramp } = cell;
    const zone = zoneOf(cell);
    const turn = zone.grain ? 0 : ((cell.row * 7 + cell.col * 3) % 4) * (Math.PI / 2);

    if (ramp) {
      const rise = level.rampHeight(ramp, x + 1, z + 1) - level.rampHeight(ramp, x - 1, z - 1);
      for (let i = 0; i < STEPS_PER_CELL; i++) {
        const along = ((i + 0.5) / STEPS_PER_CELL - 0.5) * CELL;
        const height = level.rampHeight(ramp, x + (ramp.axis === 'col' ? along : 0), z + (ramp.axis === 'row' ? along : 0)) - y + Math.abs(rise) / STEPS_PER_CELL / 2;
        add('step', zone.steps ?? zone.floor, height, matrixAt(
          x + (ramp.axis === 'col' ? along : 0), y + height / 2, z + (ramp.axis === 'row' ? along : 0), 0, ramp.axis === 'col' ? Math.PI / 2 : 0,
        ));
      }
    } else if (cell.char !== '~') add('floor', zone.floor, 0, matrixAt(x, y, z, -Math.PI / 2, 0, turn));
    if (!cell.sky && !cell.open) add('ceiling', zone.ceiling, 0, matrixAt(x, cell.top, z, Math.PI / 2, 0, turn));

    for (const side of SIDES) {
      const next = neighbour(cell, side);
      if (!next) continue;
      if (world.isRoom(next.row, next.col)) {
        // A drop down from a platform, then the wall above a lower ceiling.
        const nextZone = zoneOf(next);
        if (next.y > y) panel(cell, side, y, next.y, nextZone.skirt ?? nextZone.wall);
        const roof = cell.sky ? nextZone.outerTop ?? OUTSIDE_WALL : cell.top;
        if (!next.sky && next.top < roof) panel(cell, side, next.top, roof, cell.sky ? nextZone.outer : zone.wall);
        continue;
      }
      const framed = next.char === 'X' || lockerAt.get(next) === cell;
      const from = framed ? y + DOOR_FRAME : y;
      const borderZone = zoneOf(next);
      if (cell.sky) panel(cell, side, from, borderZone.outerTop ?? OUTSIDE_WALL, borderZone.outer ?? borderZone.wall);
      else panel(cell, side, from, cell.top, zone.wall);
    }
  }

  for (const { kind, name, height, lift, matrices } of batches.values()) {
    let geometry;
    if (kind === 'step') geometry = new THREE.BoxGeometry(CELL, height, CELL / STEPS_PER_CELL);
    else {
      geometry = new THREE.PlaneGeometry(CELL, kind === 'wall' ? height : CELL);
      if (kind === 'wall') {
        // Textures cover 3 m from the floor up unless the surface says otherwise, so tall walls repeat them and short ones show the foot.
        const cover = surface(name).userData.wallMetres ?? 3;
        const uv = geometry.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * height + lift) / cover);
      }
    }
    const mesh = new THREE.InstancedMesh(geometry, surface(name), matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = kind !== 'floor';
    mesh.receiveShadow = true;
    world.group.add(mesh);
  }
}
