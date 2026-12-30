// Hidden charm spots: under beds, behind furniture, vents, high shelves, dark corners, dead ends, monster dens.
import { CELL, SIDES } from '../level.js';

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function walkFrom(level, start) {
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
  return walked;
}

function pushSpot(list, spot) {
  if (!spot || list.some((s) => between(s, spot) < 1.2)) return;
  list.push(spot);
}

/**
 * Candidate charm hiding places for a map. `difficulty` is 0..1 (rarer charms want higher).
 * Container slots flagged `charmEligible` are included as kind: 'container'.
 */
export function getCharmSpawnSpots(level, containers = []) {
  const [start] = level.find('S');
  const [monster] = level.find('M');
  const walked = start ? walkFrom(level, start) : new Map();
  const spots = [];

  for (const bed of level.find('H')) {
    pushSpot(spots, {
      kind: 'underBed',
      x: bed.x,
      y: bed.y + 0.12,
      z: bed.z + 0.35,
      difficulty: 0.48,
      hidden: true,
    });
  }

  for (const crate of level.find('C')) {
    pushSpot(spots, {
      kind: 'behindFurniture',
      x: crate.x,
      y: crate.y + 0.2,
      z: crate.z,
      difficulty: 0.42,
      hidden: true,
    });
  }

  for (const cell of level.floor) {
    if (!walked.has(cell)) continue;
    const open = SIDES.filter(([dr, dc]) => !level.blocksMovement(level.at(cell.row + dr, cell.col + dc)));
    const walls = SIDES.filter(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#');
    const steps = walked.get(cell);
    const far = Math.min(1, steps / 30);
    if (open.length <= 1 && walls.length >= 2) {
      pushSpot(spots, {
        kind: 'deadEnd',
        x: cell.x,
        y: cell.y + 0.08,
        z: cell.z,
        difficulty: 0.58 + far * 0.2,
        hidden: true,
      });
    }
    if (walls.length >= 2 && cell.char === '.') {
      pushSpot(spots, {
        kind: 'darkCorner',
        x: cell.x + (walls[0][1] ?? 0) * 0.7,
        y: cell.y + 0.06,
        z: cell.z + (walls[0][0] ?? 0) * 0.7,
        difficulty: 0.5 + far * 0.15,
        hidden: true,
      });
    }
    // High shelf / vent: corridor cells with a wall, raised.
    const corridor = open.length === 2 && walls.length >= 1;
    if (corridor && (cell.row + cell.col) % 5 === 0) {
      pushSpot(spots, {
        kind: 'vent',
        x: cell.x,
        y: cell.y + Math.min(2.4, (cell.top ?? 3) - 0.45),
        z: cell.z,
        difficulty: 0.72,
        hidden: true,
      });
      pushSpot(spots, {
        kind: 'highShelf',
        x: cell.x + (walls[0]?.[1] ?? 0) * 0.65,
        y: cell.y + 1.65,
        z: cell.z + (walls[0]?.[0] ?? 0) * 0.65,
        difficulty: 0.68,
        hidden: true,
      });
    }
  }

  if (monster) {
    for (const cell of level.floor) {
      if (between(cell, monster) > 3 && between(cell, monster) < 7 && walked.has(cell)) {
        pushSpot(spots, {
          kind: 'nearMonster',
          x: cell.x,
          y: cell.y + 0.05,
          z: cell.z,
          difficulty: 0.86,
          hidden: true,
        });
        if (spots.filter((s) => s.kind === 'nearMonster').length >= 4) break;
      }
    }
  }

  for (const c of containers) {
    if (!c.charmEligible) continue;
    pushSpot(spots, {
      kind: 'container',
      container: c,
      x: c.x,
      y: (c.y ?? 0) + 0.4,
      z: c.z,
      difficulty: Math.max(0.7, c.difficulty ?? 0.7),
      hidden: true,
    });
  }

  spots.sort((a, b) => b.difficulty - a.difficulty);
  return spots;
}

/**
 * Stub the charms PR wires. If charm code is already on main, it can replace this
 * by setting `globalThis.holdStillCharms.spawn` or exporting spawnCharm from src/charms.js.
 */
export function spawnCharm(spot, world = null) {
  const hosted = globalThis.holdStillCharms?.spawn;
  if (typeof hosted === 'function') return hosted(spot, world);
  return { kind: 'charm', stub: true, spot, mesh: null };
}
