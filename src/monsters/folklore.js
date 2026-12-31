// Shared bits for folklore mains and Strays: pleasing a Stray, outdoor cells, and a hearth/water pick.
import { noteStrayPleased } from '../progression/runStats.js';

export function pleaseStray(game, kind) {
  if (!game || game.banished?.includes(kind)) return false;
  noteStrayPleased(game);
  return game.banishWildcard?.(kind) ?? false;
}

/** Floor cells the Gashadokuro can stand on: map edge, or anything under open sky. */
export function outdoorFloor(level) {
  const edge = 1;
  return level.floor.filter((cell) => {
    if (level.outdoor) return true;
    return cell.row <= edge || cell.col <= edge
      || cell.row >= level.rows - 1 - edge || cell.col >= level.cols - 1 - edge;
  });
}

export function isOutdoorCell(level, x, z) {
  const cell = level.cellAt(x, z);
  if (!cell) return false;
  if (level.outdoor) return !level.blocksMovement(cell);
  const edge = 1;
  return cell.row <= edge || cell.col <= edge
    || cell.row >= level.rows - 1 - edge || cell.col >= level.cols - 1 - edge;
}

function cellAt(level, row, col) {
  return level.at(row, col) ?? level.floor[0];
}

/** Generator, then a lamp cell, then start — somewhere a house spirit would sit. */
export function hearthCell(level) {
  const marked = level.map?.strays?.hearth;
  if (marked) return cellAt(level, marked.row, marked.col);
  return level.find('P')[0] ?? level.find('*')[0] ?? level.find('M')[0] ?? level.floor[0];
}

/** Flooded/outdoor maps: any floor. Indoors: a far cell from start, treated as a trough. */
export function waterCell(level) {
  const troughs = level.map?.strays?.water;
  if (troughs?.length) return cellAt(level, troughs[0].row, troughs[0].col);
  const start = level.find('S')[0];
  if (level.outdoor || level.map?.id === 'flooded' || level.map?.theme?.water) {
    return level.floor.filter((c) => Math.hypot(c.x - start.x, c.z - start.z) > 6)[0] ?? level.floor[0];
  }
  return [...level.floor].sort((a, b) => Math.hypot(b.x - start.x, b.z - start.z) - Math.hypot(a.x - start.x, a.z - start.z))[0];
}

export function nearestFloor(level, at, pool = level.floor) {
  return pool.reduce((best, cell) => {
    const d = Math.hypot(cell.x - at.x, cell.z - at.z);
    return !best || d < best.d ? { cell, d } : best;
  }, null)?.cell ?? pool[0];
}
