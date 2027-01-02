// Cells kept free of decorative furniture: objectives, mini games, spawns and connections between floors.
import { fromFloor } from '../maps/gen/floors.js';

export function reservedGameplayCells(level) {
  const map = level.map ?? {};
  const reserved = new Set();
  const add = (row, col) => {
    const cell = level.at(row, col);
    if (cell) reserved.add(cell);
  };
  const floorSpot = (q) => {
    if (q && Array.isArray(q.cell) && q.floor !== undefined) add(...fromFloor(map, q));
  };
  const walk = (v) => {
    if (Array.isArray(v) && v.length === 2 && v.every(Number.isInteger)) add(v[0], v[1]);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(map.anchors);
  if (map.miniGameStations) {
    for (const station of map.miniGameStations) {
      floorSpot(station);
      for (const a of station.anchors ?? []) floorSpot(a);
    }
    for (const floor of map.floors ?? []) for (const a of floor.objectiveAnchors ?? []) floorSpot({ floor: floor.index, cell: a.cell });
    for (const group of Object.values(map.spawns ?? {})) for (const q of [group].flat()) floorSpot(q);
    for (const c of map.connectors ?? []) for (const q of [c.a, c.b, ...(c.via ?? []), ...(c.shut ?? [])]) floorSpot(q);
  }
  return reserved;
}

/** Pass the gameplay cells to storey s, whose level only knows its own part of the map. */
export function markReservedGameplay(level, storeyLevel, index) {
  const offset = level.storeys && storeyLevel !== level ? index * level.map.stride : 0;
  const local = [];
  for (const cell of reservedGameplayCells(level)) {
    const col = cell.col - offset;
    if (col >= 0 && col < storeyLevel.cols) local.push({ row: cell.row, col });
  }
  storeyLevel.reservedGameplay = local;
}
