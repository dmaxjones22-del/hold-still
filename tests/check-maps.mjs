// Run with: node tests/check-maps.mjs
import assert from 'node:assert/strict';
import { Level, SIDES } from '../src/level.js';
import { MODE_ANCHOR_NEEDS, resolveModeAnchors } from '../src/modeAnchors.js';
import { MAPS, MONSTER_FOR_MAP } from '../src/maps.js';

const allowed = new Set('#.SMX^v<>CHPFBO*NA+/,=%T-|');
const facing = { '^': SIDES[0], v: SIDES[1], '<': SIDES[2], '>': SIDES[3] };
const label = (c) => c && (c.char + '(' + c.row + ',' + c.col + ')');

function bfs(level, start) {
  const distances = new Map([[start, 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (level.blocksMovement(next) || distances.has(next)) continue;
      distances.set(next, distances.get(cell) + 1);
      queue.push(next);
    }
  }
  return distances;
}

for (const map of Object.values(MAPS)) {
  const level = new Level(map);
  const name = map?.id ?? 'original';
  for (const cell of level.cells) {
    assert(allowed.has(cell.char), name + ': unknown character ' + label(cell));
    const border = cell.row === 0 || cell.col === 0 || cell.row === level.rows - 1 || cell.col === level.cols - 1;
    if (border) assert('#X^v<>%T-|'.includes(cell.char), name + ': open border at ' + label(cell));
  }
  const [start] = level.find('S');
  const [monster] = level.find('M');
  const [exit] = level.find('X');
  const [generator] = level.find('P');
  assert.equal(exit.row, level.rows - 1, name + ': exit must be in the south border');

  const fromPlayer = bfs(level, start);
  const fromMonster = bfs(level, monster);
  assert(!fromPlayer.has(exit), name + ': exit should start closed');
  for (const cell of level.floor) {
    assert(fromPlayer.has(cell), name + ': player cannot reach ' + label(cell));
    assert(fromMonster.has(cell), name + ': monster cannot reach ' + label(cell));
    if (cell !== monster) {
      const path = level.findPath(monster.x, monster.z, cell.x, cell.z);
      assert(path.length > 0 && path.at(-1) === cell, name + ': bad monster path to ' + label(cell));
      for (const step of path) assert(!level.blocksMovement(step), name + ': monster path crosses a solid cell');
    }
    assert(level.floor.some((other) => Math.hypot(other.x - cell.x, other.z - cell.z) > 2 &&
      Math.hypot(other.x - cell.x, other.z - cell.z) < 6), name + ': no search spot near ' + label(cell));
    assert(level.floor.some((other) => Math.hypot(other.x - cell.x, other.z - cell.z) > 22), name + ': map too small');
  }

  const cabinets = level.find('F');
  assert(cabinets.length >= 3, name + ': needs at least 3 fuse cabinets');
  for (const cabinet of cabinets) {
    assert(SIDES.some(([dr, dc]) => level.at(cabinet.row + dr, cabinet.col + dc)?.char === '#'),
      name + ': fuse cabinet has no wall ' + label(cabinet));
  }
  const neighbours = (cell) => SIDES.map(([dr, dc]) => level.at(cell.row + dr, cell.col + dc));
  assert(neighbours(generator).some((cell) => fromPlayer.has(cell)), name + ': generator unreachable');
  for (const locker of level.lockers) assert(fromPlayer.has(locker.front), name + ': locker unreachable');

  if (map) {
    for (const [row, col, [dr, dc]] of map.scrawls) {
      assert(fromPlayer.has(level.at(row, col)), name + ': writing is not in a reachable cell');
      assert.equal(level.at(row + dr, col + dc)?.char, '#', name + ': writing has no wall');
    }
    const x = (map.title.col + .5) * 2, z = (map.title.row + .5) * 2;
    assert(level.canWalk(x, z, x + 16, z, .35), name + ': title camera view is blocked');
    // Optional mode-anchor spots (dawn/getaway/evidence/beacons/supply/lockdown) must be walkable.
    for (const modeId of Object.keys(MODE_ANCHOR_NEEDS)) {
      const anchors = resolveModeAnchors(level, modeId);
      for (const { key, count } of MODE_ANCHOR_NEEDS[modeId]) {
        const raw = anchors[key];
        const list = key === 'safeRoom' ? [raw?.cell ?? raw] : [raw].flat();
        assert(list.length === count, name + ': ' + modeId + '.' + key + ' count');
        for (const spot of list) {
          assert(spot && fromPlayer.has(spot), name + ': ' + modeId + '.' + key + ' unreachable');
        }
      }
    }
  }

  level.exitOpen = true;
  const powered = bfs(level, start);
  assert(powered.has(exit), name + ': powered exit unreachable');
  const exitPath = level.findPath(monster.x, monster.z, exit.x, exit.z);
  assert.equal(exitPath.at(-1), exit, name + ': monster cannot path to open exit');
  level.exitOpen = false;

  console.log(name + ': OK — ' + fromPlayer.size + ' floor cells reachable by player and monster; ' +
    cabinets.length + ' fuse cabinets, ' + level.lockers.length + ' lockers, generator and exit reachable.');
}

assert.equal(new Level().rows, MAPS.original.grid.length, 'default should be the generated original map');
for (const id of Object.keys(MAPS)) {
  assert.ok(MONSTER_FOR_MAP[id], `${id}: missing MONSTER_FOR_MAP`);
}
