// Leaves room on every map for the Strays that need something from it: mirrors for The Reflection, a hearth for the Domovoi,
// water for the Kappa, high perches for The Puppeteer, and places to lie the Krasue's body. It only marks spots; it never
// changes the grid, and nothing here gets in the way of walking.
import { random, STEP } from './plan.js';

const SOLID = '#^v<>CHP=%T-|~X';

export function addStrays(map) {
  const { grid } = map, R = random((map.seed ?? 1) * 6151 + 17), at = (r, c) => grid[r]?.[c] ?? '#';
  const start = grid.map((row, r) => [r, row.indexOf('S')]).find(([, c]) => c >= 0);
  const written = new Set(map.scrawls.map(([r, c, s]) => `${r},${c},${s}`)), vents = new Set((map.vents ?? []).map((v) => `${v.row},${v.col}`));
  const floor = [], walls = [];
  grid.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== '.') return;
    if (STEP.some(([a, b]) => '+/X'.includes(at(r + a, c + b))) || Math.hypot(r - start[0], c - start[1]) < 4) return;
    const solid = STEP.filter(([a, b]) => SOLID.includes(at(r + a, c + b)));
    floor.push([r, c, solid.length]);
    if (!vents.has(`${r},${c}`)) for (const s of STEP) if (at(r + s[0], c + s[1]) === '#' && !written.has(`${r},${c},${s}`)) walls.push([r, c, s]);
  }));
  const used = [];
  const take = (list, n, gap, good = () => true) => {
    const out = [];
    for (const spread of [gap, gap / 2, 1]) for (const q of R.shuffle(list)) {
      if (out.length >= n) return out;
      if (good(q) && !used.some(([r, c]) => r === q[0] && c === q[1]) && !out.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < spread)) { out.push(q); used.push(q); }
    }
    return out;
  };
  const wall = ([row, col, side]) => ({ row, col, side }), spot = ([row, col]) => ({ row, col });
  const mirrors = take(walls, 5, 9).map(wall), [hearth] = take(walls, 1, 1).map(wall), water = take(walls, 2, 14).map(wall);
  const perches = take(floor, 5, 11, (q) => q[2] < 2).map(spot), bodies = take(floor, 4, 11, (q) => q[2] >= 2).map(spot);
  map.strays = { mirrors, hearth, water, perches, bodies };
  return map;
}
