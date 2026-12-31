import { CELL } from '../level.js';

const RANGE = 5;

/**
 * Static boxes for floor + nearby walls/props around a point, from the map grid.
 * Used by ragdolls so bodies do not fall through or clip walls.
 */
export function mapColliderBoxes(level, x, z, range = RANGE) {
  const boxes = [];
  if (!level) return boxes;
  const here = level.cellAt(x, z);
  const row0 = here?.row ?? Math.floor(z / CELL);
  const col0 = here?.col ?? Math.floor(x / CELL);
  const span = Math.ceil(range / CELL) + 1;
  const floorY = level.heightAt(x, z);
  boxes.push({
    kind: 'floor',
    x, y: floorY - 0.05, z,
    hx: range + 2, hy: 0.05, hz: range + 2,
  });
  for (let dr = -span; dr <= span; dr++) {
    for (let dc = -span; dc <= span; dc++) {
      const cell = level.at(row0 + dr, col0 + dc);
      if (!cell || !level.blocksMovement(cell)) continue;
      const cx = (col0 + dc + 0.5) * CELL;
      const cz = (row0 + dr + 0.5) * CELL;
      const y = cell.y ?? 0;
      const top = Math.min(cell.top ?? 3, y + 3.2);
      const hy = Math.max(0.2, (top - y) / 2);
      boxes.push({
        kind: 'wall',
        x: cx, y: y + hy, z: cz,
        hx: CELL / 2, hy, hz: CELL / 2,
        char: cell.char,
      });
    }
  }
  return boxes;
}

export function boxContains(box, px, py, pz, pad = 0) {
  return Math.abs(px - box.x) <= box.hx + pad
    && Math.abs(py - box.y) <= box.hy + pad
    && Math.abs(pz - box.z) <= box.hz + pad;
}
