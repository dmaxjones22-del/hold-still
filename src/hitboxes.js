// Fits the hitbox of every solid prop to what is really standing there. The grid only knows that a cell has a prop in it;
// how big that prop is depends on how the map was dressed, so this measures the models once they are in place and leaves
// the result on the cell as `box`: [west, north, east, south], in metres from the middle of the cell.
import * as THREE from 'three';
import { CELL, SIDES } from './level.js';

const FITTED = '=%T-|';
const HALF = CELL / 2;
/** Only what a body would walk into counts: not rugs and wires on the floor, nor anything overhead. */
const SHIN = 0.12;
const HEAD = 1.7;
/** Whatever only pokes this far into a cell belongs to the one next door. */
const SPILL = 0.15;
/** Two of the same thing closer together than this, in metres, are one: nobody fits between them anyway. */
const GAP = 0.7;
/** How far a prop at a drop reaches towards it, so that nobody can stand on the wrong side of the edge. */
const LEDGE = 0.7;
/** Even a curtain is this thick, half to each side, or a quick step could end up beyond it. */
const THIN = 0.12;

/** `roots` are what the dressing built, before it is merged. Loose litter on the floor is marked `userData.loose`.
 * `storey` is the group the storey hangs in, wherever it stands. */
export function fitHitboxes(level, roots, storey) {
  const windows = new Set((level.map.windows ?? []).map(({ row, col }) => `${row},${col}`));
  const found = new Map();
  for (const cell of level.cells) {
    if (!FITTED.includes(cell.char) || cell.phantom || level.whole?.has(cell) || windows.has(`${cell.row},${cell.col}`)) continue;
    found.set(cell, [HALF, HALF, -HALF, -HALF]);
  }
  measure(level, roots, found, storey);
  const measured = new Map([...found].map(([cell, box]) => [cell, [...box]]));
  for (const [cell, box] of found) {
    if (box[0] > box[2]) continue; // nothing there to measure, so the whole cell stays solid
    for (const side of [0, 1]) {
      const middle = (box[side] + box[side + 2]) / 2;
      box[side] = Math.max(-HALF, Math.min(box[side], middle - THIN));
      box[side + 2] = Math.min(HALF, Math.max(box[side + 2], middle + THIN));
    }
    for (const side of SIDES) {
      const [dr, dc] = side, edge = dr ? (dr < 0 ? 1 : 3) : (dc < 0 ? 0 : 2), way = dr + dc;
      const reach = isLedge(level, cell, side) ? LEDGE : joins(level, cell, side, measured) ? HALF : 0;
      if (reach) box[edge] = way * Math.max(reach, box[edge] * way);
    }
    cell.box = box;
  }
}

/** The cell next door, or nothing past the edge of the map. */
const nextTo = (level, cell, [dr, dc]) => (cell.col + dc < 0 || cell.col + dc >= level.cols ? undefined : level.at(cell.row + dr, cell.col + dc));

/** Where the floor drops away on one side, the prop is also what keeps people from walking up or falling off. */
function isLedge(level, cell, side) {
  const next = nextTo(level, cell, side);
  return !!next && !level.blocksMovement(next) && Math.abs(level.heightAt(next.x - side[1] * 0.99, next.z - side[0] * 0.99) - cell.y) > 0.45;
}

/** True if there should be no way through between a prop and the one next to it. */
function joins(level, cell, side, measured) {
  const next = nextTo(level, cell, side);
  if (!next) return true; // the edge of the map
  if (!level.blocksMovement(next)) return false;
  if (cell.char === 'T') return true; // the edge of the woods, solid from the trunk inwards
  if ('-|'.includes(cell.char) && '#%='.includes(next.char)) return true; // no hiding in the slot between a fence and a wall
  if (next.char === 'C') { const own = measured.get(cell), [dr, dc] = side, edge = dr ? (dr < 0 ? 1 : 3) : (dc < 0 ? 0 : 2); return !!own && HALF - own[edge] * (dr + dc) < 0.9; } // nor behind crates
  if (next.char !== cell.char) return false;
  if ('-|'.includes(cell.char) || (cell.char === '%' && cell.sky)) return true; // fences, corn and hedges
  const [dr, dc] = side, axis = dr ? 1 : 0, first = dr + dc < 0 ? next : cell, second = first === cell ? next : cell;
  const a = measured.get(first), b = measured.get(second);
  return !!a && !!b && CELL + b[axis] - a[axis + 2] < GAP;
}

function measure(level, roots, found, storey) {
  storey.updateWorldMatrix(true, false);
  const toPlan = storey.matrixWorld.clone().invert();
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], matrix = new THREE.Matrix4();
  const normal = new THREE.Vector3(), edge = new THREE.Vector3(), other = new THREE.Vector3();
  const add = (geometry, world) => {
    const flip = world.determinant() < 0 ? -1 : 1; // mirrored copies are wound the other way
    const position = geometry.getAttribute('position'), { index } = geometry, count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(world));
      const [a, b, c] = corners;
      const west = Math.min(a.x, b.x, c.x), east = Math.max(a.x, b.x, c.x), north = Math.min(a.z, b.z, c.z), south = Math.max(a.z, b.z, c.z);
      if (east - west > 8 || south - north > 8) continue; // ground and backdrops
      // A face belongs to what is behind it, which matters when a block fills its cell and its sides lie on the border.
      normal.crossVectors(edge.subVectors(b, a), other.subVectors(c, a)).normalize().multiplyScalar(flip * SPILL * 1.5);
      const low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y);
      for (let row = Math.floor((north - normal.z) / CELL); row <= Math.floor((south - normal.z) / CELL); row++) {
        for (let col = Math.floor((west - normal.x) / CELL); col <= Math.floor((east - normal.x) / CELL); col++) {
          const cell = col >= 0 && col < level.cols ? level.at(row, col) : null, box = cell && found.get(cell);
          if (!box || low > cell.y + HEAD || high < cell.y + SHIN) continue;
          const [w, n, e, s] = [west - cell.x, north - cell.z, east - cell.x, south - cell.z], inner = HALF - SPILL;
          if (w - normal.x > inner || n - normal.z > inner || e - normal.x < -inner || s - normal.z < -inner) continue;
          box[0] = Math.min(box[0], w); box[1] = Math.min(box[1], n); box[2] = Math.max(box[2], e); box[3] = Math.max(box[3], s);
        }
      }
    }
  };
  const visit = (object) => {
    if (object.userData.loose || !object.visible) return;
    if (object.isInstancedMesh) {
      for (let i = 0; i < object.count; i++) { object.getMatrixAt(i, matrix); add(object.geometry, matrix.premultiply(object.matrixWorld).premultiply(toPlan)); }
    } else if (object.isMesh) add(object.geometry, matrix.multiplyMatrices(toPlan, object.matrixWorld));
    object.children.forEach(visit);
  };
  for (const root of roots) {
    root.updateMatrixWorld(true);
    visit(root);
  }
}
