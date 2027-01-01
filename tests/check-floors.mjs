// Holds every map to the floor and section format (docs/FLOORS.md). Run with: node tests/check-floors.mjs [seeds] [map]
import assert from 'node:assert/strict';
import { Level } from '../src/level.js';
import { GENERATORS } from '../src/maps/gen/index.js';
import { distribute, floorMap, MISSION_PIECES, floorProblems, fromFloor, toFloor } from '../src/maps/gen/floors.js';

const [seeds = 3, only] = process.argv.slice(2);
let bad = 0;
for (const [id, make] of Object.entries(GENERATORS)) {
  if (only && !only.split(',').includes(id)) continue;
  const why = new Map(); let shape = '';
  for (let seed = 1; seed <= seeds; seed++) {
    const map = make(seed), plain = JSON.parse(JSON.stringify(floorMap(map))), problems = floorProblems(map);
    for (const cell of new Level(map).cells) if (!Number.isFinite(cell.y) || !Number.isFinite(cell.top) || cell.y > 40) { problems.push(`no height at ${cell.row},${cell.col}`); break; }
    if ('#^v<>CHP=%T-|~X'.includes(map.grid[map.title.row][map.title.col])) problems.push('the title camera is in a prop');
    // Every floor loads by itself in the real Level, and passes its height rules there.
    plain.floors.forEach((floor, i) => {
      const grid = [...floor.grid];
      if (i) { const free = grid.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' && ![[0, 1], [1, 0], [0, -1], [-1, 0]].some(([a, b]) => '^v<>+/'.includes(grid[r + a]?.[c + b] ?? '#')) ? [[r, c]] : []))); 'SXP'.split('').forEach((ch, k) => { const [r, c] = free[k]; grid[r] = grid[r].slice(0, c) + ch + grid[r].slice(c + 1); }); }
      const level = new Level({ ...plain, ...floor, id, theme: plain.theme, grid });
      for (const cell of level.floor) {
        if (cell.top - cell.y < (plain.connectors.some(({ a, b }) => [a, b].some((q) => q.floor === i && q.cell[0] === cell.row && q.cell[1] === cell.col)) && plain.layout === 'floors' ? 2.4 : 1.9)) problems.push(`${floor.id}: low ceiling at ${cell.row},${cell.col}`);
        for (const [dr, dc] of [[0, 1], [1, 0]]) { const next = level.at(cell.row + dr, cell.col + dc); if (level.floor.includes(next) && Math.abs(level.heightAt(cell.x + dc * 0.99, cell.z + dr * 0.99) - level.heightAt(cell.x + dc * 1.01, cell.z + dr * 1.01)) > 0.45) problems.push(`${floor.id}: ledge at ${cell.row},${cell.col}`); }
      }
    });
    for (const { floor, cell } of [map.spawns.player, map.spawns.monster, ...map.floors.flatMap((f, floor) => f.objectiveAnchors.map((q) => ({ floor, cell: q.cell })))]) { const [r, c] = fromFloor(map, { floor, cell }); assert.deepEqual(toFloor(map, r, c), { floor, cell }); assert(!'#%=T'.includes(map.grid[r][c])); }
    if (seed === 1) assert.equal(JSON.stringify(floorMap(make(1))), JSON.stringify(floorMap(map)), `${id}: the same seed gave another map`);
    for (const p of problems) why.set(p, (why.get(p) ?? 0) + 1);
    shape ||= `${plain.layout}: ${plain.floors.map((f) => `${f.id} ${f.grid.length}x${f.grid[0].length}`).join(', ')}; opens ${plain.progression.unlockOrder.join('>')}; ${plain.connectors.length} connectors; too few pieces: ${Object.keys(MISSION_PIECES).filter((m) => distribute(map, m).short).join(' ') || 'none'}`;
    if (problems.length) bad++;
  }
  console.log(`${why.size ? 'BAD ' : 'ok  '}${id.padEnd(11)}${shape}`);
  for (const [p, n] of [...why].slice(0, 6)) console.log(`      ${n}x ${p}`);
}
process.exitCode = bad ? 1 : 0;
