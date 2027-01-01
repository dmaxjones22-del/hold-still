// Puts storeys on top of each other. Each storey is an ordinary Plan of the same size; staircases take up the same cells
// on the two storeys they join. `stackMaps` lays the finished storeys side by side on one long grid, which is how
// Level keeps them apart (see Level.linkStoreys). No Three.js here, so generators run in Node tests.
import { STEP } from './plan.js';

/** Columns of rock between two storeys on the long grid. */
const GAP = 24;
const SOLID = '#^v<>CHP=%T-|~';
/** Along a staircase: the bottom landing and first steps belong to the lower storey, the rest to the upper one. */
const LOWER_PART = 3;

/**
 * A straight staircase from `lower` up to `upper`. `at` is its whole block of cells including a landing at each end, `axis`
 * the way it runs, `up` which way it climbs (1 = towards higher rows or columns). `exits` are the openings in its
 * walls: { lower: [row, col, axis], upper: [row, col, axis] }.
 */
export function stairs(lower, upper, { at, axis, up, rise, top, skin, exits }) {
  const [r0, c0, r1, c1] = at, length = axis === 'row' ? r1 - r0 + 1 : c1 - c0 + 1;
  /** How far up the stairs a cell is: 0 is the bottom landing. */
  const along = (r, c) => { const k = axis === 'row' ? r - r0 : c - c0; return up > 0 ? k : length - 1 - k; };
  const slice = (from, to) => {
    const [a, b] = up > 0 ? [from, to] : [length - 1 - to, length - 1 - from];
    return axis === 'row' ? [r0 + a, c0, r0 + b, c1] : [r0, c0 + a, r1, c0 + b];
  };
  for (const [plan, floor, door] of [[lower, 0, exits.lower], [upper, -rise, exits.upper]]) {
    for (let r = r0 - 1; r <= r1 + 1; r++) for (let c = c0 - 1; c <= c1 + 1; c++) plan.set(r, c, '#');
    plan.fill(at, ',');
    const ends = up > 0 ? [floor, floor + rise] : [floor + rise, floor];
    plan.ramp(slice(1, length - 2), axis, ...ends);
    plan.rooms.push({ type: 'stairs', at: [...at] });
    const ceiling = plan === lower ? rise + top : top;
    const zone = (where, y) => ({ at: where, y, top: ceiling, ...skin });
    plan.extra.zones = [...(plan.extra.zones ?? []), zone([...at], floor), zone(slice(0, 0), floor), zone(slice(length - 1, length - 1), floor + rise)];
    plan.extra.phantoms ??= []; plan.extra.open ??= []; plan.extra.steps ??= [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const mine = (along(r, c) < LOWER_PART) === (plan === lower);
      if (!mine) plan.extra.phantoms.push([r, c, plan === lower ? 1 : -1]);
      else if (plan === lower && along(r, c) > 0) plan.extra.open.push([r, c, ceiling, true]);
    }
    plan.door(...door, 'stairs');
  }
}

/** Opens a hole in the floor of `upper` over a room of `lower`. Under the open sky there is no ceiling to take away. */
export function well(lower, upper, at, rise, { sky = false } = {}) {
  const [r0, c0, r1, c1] = at;
  upper.fill(at, '~');
  if (!sky) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) (lower.extra.open ??= []).push([r, c, rise]);
}

/** Mirrors every storey, so they still line up. */
export function mirrorAll(plans) {
  for (const plan of plans) {
    const zones = plan.extra.zones ?? [];
    delete plan.extra.zones;
    plan.mirror();
    for (const { at } of zones) [at[1], at[3]] = [plan.cols - 1 - at[3], plan.cols - 1 - at[1]];
    plan.extra.zones = zones;
    for (const door of plan.doors) if (door.axis === 'ew' && door.face) door.face = -door.face;
  }
}

/** `storeys` are finished maps from the bottom up, each with its `base` height. `map` is everything about the whole. */
export function stackMaps(storeys, map) {
  const [{ grid }] = storeys, rows = grid.length, cols = grid[0].length, stride = cols + GAP;
  const shift = ([r0, c0, r1, c1], by) => [r0, c0 + by, r1, c1 + by];
  const out = { ...map, stride, holes: false, zones: [], ramps: [], rooms: [], doors: [], windows: [], scrawls: [], smears: [], twins: [], open: [] };
  const phantoms = storeys.map((storey) => new Set((storey.phantoms ?? []).map(([r, c]) => `${r},${c}`)));
  storeys.forEach((storey, i) => {
    const by = i * stride, { base } = storey;
    if (storey.grid.length !== rows || storey.grid[0].length !== cols) throw new Error(`${map.name}: storey ${i} is a different size`);
    if (storey.grid.some((row) => row.includes('~'))) out.holes = true;
    out.zones.push(...storey.zones.map((zone) => ({ ...zone, at: shift(zone.at, by), y: (zone.y ?? 0) + base, top: zone.top === undefined ? undefined : zone.top + base })));
    out.ramps.push(...storey.ramps.map((ramp) => ({ ...ramp, at: shift(ramp.at, by), from: ramp.from + base, to: ramp.to + base })));
    out.rooms.push(...storey.rooms.map((it) => ({ ...it, at: shift(it.at, by), storey: i })));
    for (const key of ['doors', 'windows']) out[key].push(...storey[key].map((it) => ({ ...it, col: it.col + by })));
    out.scrawls.push(...storey.scrawls.map(([r, c, side, text]) => [r, c + by, side, text]));
    out.smears.push(...storey.smears.map(([x, z, turn]) => [x + by * 2, z, turn]));
    out.open.push(...(storey.open ?? []).map(([r, c, top, lid]) => [r, c + by, top + base + (lid ? 0 : 2.9), lid]));
    for (const [r, c, up] of storey.phantoms ?? []) {
      const other = i + up;
      if (!storeys[other] || phantoms[other].has(`${r},${c}`)) throw new Error(`${map.name}: stairs at ${r},${c} lead nowhere`);
      out.twins.push([r, c + by, c + other * stride]);
    }
  });
  out.grid = Array.from({ length: rows }, (_, r) => storeys.map((storey) => storey.grid[r]).join('#'.repeat(GAP)));
  out.storeys = storeys.map((storey, i) => ({ base: storey.base, name: storey.name, map: { ...storey, part: true, storey: i, id: map.id, seed: map.seed, theme: { ...map.theme, ...storey.theme } } }));
  return out;
}

/** Walking distance from the start to everywhere, stairs included. */
export function walkStack(map) {
  const { grid } = map, twins = new Map(map.twins.map(([r, c, real]) => [`${r},${c}`, `${r},${real}`]));
  const row = grid.findIndex((line) => line.includes('S')), start = `${row},${grid[row].indexOf('S')}`;
  const seen = new Map([[start, 0]]), queue = [start];
  for (const key of queue) {
    const [r, c] = key.split(',').map(Number);
    for (const [dr, dc] of STEP) {
      const next = twins.get(`${r + dr},${c + dc}`) ?? `${r + dr},${c + dc}`;
      const [nr, nc] = next.split(',').map(Number), ch = grid[nr]?.[nc] ?? '#';
      if (seen.has(next) || SOLID.includes(ch) || ch === 'X') continue;
      seen.set(next, seen.get(key) + 1);
      queue.push(next);
    }
  }
  return seen;
}

/** Hands each storey the marks that were made on the long grid: mirrors, hearths, perches and so on. */
export function shareStrays(map) {
  if (!map.storeys) return map;
  map.storeys.forEach((storey, i) => {
    const from = i * map.stride, here = (q) => q && q.col >= from && q.col < from + map.stride, mine = (q) => ({ ...q, col: q.col - from });
    storey.map.strays = Object.fromEntries(Object.entries(map.strays).map(([key, value]) => [key, Array.isArray(value) ? value.filter(here).map(mine) : here(value) ? mine(value) : undefined]));
  });
  return map;
}
