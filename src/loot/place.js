// Deterministic container placement against walls, plus display furniture for marked items.
import { CELL, SIDES } from '../level.js';
import { CONTAINER_TYPES } from './table.js';

const distance = (a, b) => Math.hypot((a.x ?? a.col * CELL) - (b.x ?? b.col * CELL), (a.z ?? a.row * CELL) - (b.z ?? b.row * CELL));

function walkFromStart(level) {
  const starts = level.find('S');
  const start = starts[0];
  const walked = new Map([[start, 0]]);
  const queue = [start];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (level.blocksMovement(next) || walked.has(next)) continue;
      walked.set(next, walked.get(cell) + 1);
      queue.push(next);
    }
  }
  return { start, walked };
}

function wallDir(level, cell) {
  return SIDES.find(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#') ?? null;
}

function themeBlob(level, cell) {
  const map = level.map;
  const z = cell.zone;
  return `${map?.id ?? 'original'} ${z?.wall ?? ''} ${z?.floor ?? ''} ${z?.ceiling ?? ''} ${z?.id ?? ''}`.toLowerCase();
}

/** Pick a container type from the cell's room/zone language. */
export function typeForCell(level, cell) {
  const blob = themeBlob(level, cell);
  const mapId = level.map?.id ?? 'original';
  const mix = cell.row * 7 + cell.col * 13;
  if (/shrine|chapel|altar|pew/.test(blob)) return mix % 2 ? 'chapel' : 'shrine';
  if (/freezer/.test(blob)) return 'fridge';
  if (/kitchen|pantry|mess|break/.test(blob)) return /pantry/.test(blob) ? 'pantry' : 'kitchen';
  if (/morgue|theatre/.test(blob)) return mix % 2 ? 'medicineCabinet' : 'firstAid';
  if (mapId === 'hospital' || mapId === 'original') {
    if (cell.char === 'H') return mix % 2 ? 'bedroom' : 'linenCloset';
    return ['medicineCabinet', 'firstAid', 'drawer', 'cabinet', 'linenCloset'][mix % 5];
  }
  if (/garage|workshop|dock|warehouse|slab|cladding/.test(blob) || mapId === 'warehouse') {
    if (/office|carpet/.test(blob)) return 'cabinet';
    return mix % 3 ? 'toolbox' : 'crate';
  }
  if (mapId === 'farm') return mix % 3 ? 'crate' : 'toolbox';
  if (mapId === 'lodge') {
    if (/carpet/.test(blob)) return 'bedroom';
    if (/snow|logsout/.test(blob)) return 'crate';
    return mix % 2 ? 'cabinet' : 'drawer';
  }
  if (mapId === 'school') return mix % 3 === 0 ? 'locker' : 'drawer';
  if (mapId === 'flooded' || mapId === 'subway') return mix % 2 ? 'crate' : 'toolbox';
  if (mapId === 'forest') return 'crate';
  if (cell.char === 'H') return 'bedroom';
  const types = Object.keys(CONTAINER_TYPES);
  return types[mix % types.length];
}

function wantedCount(level) {
  const floors = level.floor.filter((c) => c.char === '.' || c.char === ',').length;
  return Math.min(28, Math.max(10, Math.round(floors * 0.055)));
}

/**
 * Wall-hugging searchable containers. Does not occupy cell centres (offset toward the wall).
 */
export function planContainers(level, existing = []) {
  const { start, walked } = walkFromStart(level);
  const [monster] = level.find('M');
  const exits = level.find('X');
  const blocked = [
    ...existing,
    ...exits,
    ...level.find('SPMHFC'),
    ...(level.lockers ?? []).map((locker) => locker.front),
  ];
  const candidates = level.floor.filter((cell) => {
    if (!walked.has(cell) || walked.get(cell) < 2) return false;
    if (!'.+,'.includes(cell.char)) return false;
    if (!wallDir(level, cell)) return false;
    if (blocked.some((spot) => distance(spot, cell) < CELL * 1.15)) return false;
    // Keep corridors passable: skip cells with two opposite openings and no side room.
    const open = SIDES.filter(([dr, dc]) => !level.blocksMovement(level.at(cell.row + dr, cell.col + dc)));
    return open.length >= 1;
  });

  const scored = candidates.map((cell) => {
    const steps = walked.get(cell);
    const nearMonster = monster ? 1 / (1 + distance(cell, monster) / CELL) : 0;
    const deadEnd = SIDES.filter(([dr, dc]) => !level.blocksMovement(level.at(cell.row + dr, cell.col + dc))).length <= 1;
    const difficulty = Math.min(1, steps / 28 + nearMonster * 0.35 + (deadEnd ? 0.2 : 0));
    return { cell, difficulty, distStart: distance(cell, start) };
  });
  scored.sort((a, b) => b.distStart - a.distStart || b.difficulty - a.difficulty);

  const picked = [];
  const need = wantedCount(level);
  for (const entry of scored) {
    if (picked.length >= need) break;
    if (picked.some((p) => distance(p.cell, entry.cell) < CELL * 2.4)) continue;
    const [dr, dc] = wallDir(level, entry.cell);
    const type = typeForCell(level, entry.cell);
    const spec = CONTAINER_TYPES[type];
    picked.push({
      type,
      cell: entry.cell,
      x: entry.cell.x + dc * 0.72,
      z: entry.cell.z + dr * 0.72,
      y: entry.cell.y,
      yaw: Math.atan2(-dc, -dr),
      difficulty: entry.difficulty,
      charmEligible: !!(spec.charmEligible && entry.difficulty > 0.55),
      dirX: dc,
      dirZ: dr,
    });
  }
  return picked;
}

export function displaySurfaceFor(kind) {
  if (kind === 'worklamp' || kind === 'battery' || kind === 'crowbar') return 'workbench';
  return 'table';
}
