// The floor and section format (docs/FLOORS.md): the same map as `layout`, `floors`, `connectors`, `progression`,
// `mainObjective`, `miniGameStations` and `spawns`. The game itself walks the long grid; this is worked out from that grid.
// No Three.js, so it runs in Node tests.
//
//   MAPS.farm.floors[1].grid            one storey (or section) as its own closed grid
//   MAPS.farm.connectors                stairs between storeys, gates between sections
//   floorMap(MAPS.farm)                 a plain object in exactly the documented shape, floor 0 copied to the top level
//   distribute(MAPS.farm, 'keycard')    which anchors a mission uses, at least one on every floor where it has enough pieces
//   fromFloor(map, spot), toFloor(map, row, col)   between { floor, cell } and a cell of the long grid
import { STEP } from './plan.js';

const SOLID = '#^v<>CHP=%T-|~X', LOCKERS = '^v<>';
const key = (r, c) => `${r},${c}`;

const HIDDEN = 'BOAN', WAYS = [[0, 0], ...STEP];
/** The least every floor has to offer, and how many it gets where there is room. */
export const LEAST = { pickup: 3, cabinet: 1, station: 2, photo: 3, area: 1 };
const MOST = { area: 2, station: 3, photo: 5, pickup: 5 };

function dice(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: (list) => list[Math.floor(next() * list.length)] };
}

// ---------------------------------------------------------------- cutting the long grid up

const AREAS = {
  burnt: 'Burnt wood', campsite: 'Campsite', stonering: 'Stone ring', clearing: 'Clearing', cages: 'Animal cages', trailers: 'Trailers', games: 'Game stalls', swings: 'Swing rides',
  peat: 'Peat cuttings', sheeppens: 'Sheep pens', barrow: 'Barrow', wreckfield: 'Wreck field',
};
const LABELS = { hospital: { basement: 'Basement', ground: 'Ground floor', wards: 'Wards', roof: 'Roof' } };

/** Where every floor lies on the long grid: the one with the start first, what is beside it, then upwards, then downwards. */
function pieces(map) {
  const beside = (own, by, storey, elevation) => (map.sections ?? [{ id: 'ground', name: own.label ?? LABELS[map.id]?.ground ?? map.name, at: [0, 0, own.grid.length - 1, own.grid[0].length - 1] }])
    .map((it, i) => ({ ...it, name: it.name ?? AREAS[it.kind] ?? it.id, elevation, own, by, storey, whole: i === 0 }));
  if (!map.storeys) return beside(map, 0, 0, 0);
  const home = map.storeys.findIndex((it) => it.map.grid.some((line) => line.includes('S')));
  const others = map.storeys.map(({ base, name, map: own }, i) => ({
    id: name, name: own.label ?? LABELS[map.id]?.[name] ?? name, elevation: base, own, by: i * map.stride, storey: i, whole: true,
    // A storey that is only a building stops at that building's walls.
    at: own.air && own.building ? own.building : [0, 0, own.grid.length - 1, own.grid[0].length - 1],
  }));
  return [...beside(map.storeys[home].map, home * map.stride, home, map.storeys[home].base), ...others.slice(home + 1), ...others.slice(0, home).reverse()];
}

function clip(it, [r0, c0, r1, c1]) {
  const [a, b, c, d] = it.at;
  if (c < r0 || a > r1 || d < c0 || b > c1) return null;
  const at = [Math.max(a, r0) - r0, Math.max(b, c0) - c0, Math.min(c, r1) - r0, Math.min(d, c1) - c0];
  if (it.axis === undefined || it.from === undefined) return { ...it, at };
  // A slope that is cut keeps its angle.
  const [lo, hi, from, to] = it.axis === 'row' ? [a, c, at[0] + r0, at[2] + r0] : [b, d, at[1] + c0, at[3] + c0], size = hi - lo + 1;
  return { ...it, at, from: it.from + ((from - lo) / size) * (it.to - it.from), to: it.from + ((to + 1 - lo) / size) * (it.to - it.from) };
}

function cutOut(piece, index) {
  const { own, at } = piece, [r0, c0, r1, c1] = at, all = (list) => (list ?? []).map((it) => clip(it, at)).filter(Boolean);
  const inside = (r, c) => r >= r0 && r <= r1 && c >= c0 && c <= c1, holes = [];
  // Holes looking down on the storey below are listed; in the grid they are what you cannot walk on but can see over.
  const grid = own.grid.slice(r0, r1 + 1).map((line, r) => [...line.slice(c0, c1 + 1)].map((ch, c) => { if (ch !== '~') return ch; holes.push([r, c]); return '='; }).join(''));
  // A locker in the shared wall that opens the other way is only wall from here.
  grid.forEach((line, r) => [...line].forEach((ch, c) => { const [dr, dc] = STEP[LOCKERS.indexOf(ch)] ?? [0, 0]; if (grid[r + dr]?.[c + dc] === undefined) grid[r] = `${grid[r].slice(0, c)}#${grid[r].slice(c + 1)}`; }));
  const extra = piece.whole ? { ...own.extra } : {};
  void index;
  if (own.extra?.huts) extra.huts = own.extra.huts.filter(([r, c]) => inside(r, c)).map(([r, c]) => [r - r0, c - c0]);
  const spots = (list) => (list ?? []).filter((q) => inside(q.row, q.col)).map((q) => ({ ...q, row: q.row - r0, col: q.col - c0 }));
  const zones = all(own.zones), { at: whole, ...base } = zones[0];
  void whole;
  return {
    index, id: piece.id, name: piece.name, elevation: piece.elevation, origin: [r0, c0], grid, base, zones, ramps: all(own.ramps), rooms: all(own.rooms),
    doors: spots(own.doors), windows: spots(own.windows), scrawls: own.scrawls.filter(([r, c]) => inside(r, c)).map(([r, c, side, text]) => [r - r0, c - c0, side, text]),
    smears: own.smears.filter(([x, z]) => inside(Math.floor(z / 2), Math.floor(x / 2))).map(([x, z, turn]) => [x - c0 * 2, z - r0 * 2, turn]), holes, anchors: {}, extra, objectiveAnchors: [],
  };
}

// ---------------------------------------------------------------- walking about on one floor

const at = (floor, [r, c]) => floor.grid[r]?.[c] ?? '#';
const walkable = (floor, q) => !SOLID.includes(at(floor, q));
const around = (floor, [r, c]) => STEP.map(([dr, dc]) => [r + dr, c + dc]).filter((q) => walkable(floor, q));
function walk(floor, from) {
  const seen = new Map(from.map((q) => [key(...q), 0])), queue = [...from];
  for (const q of queue) for (const n of around(floor, q)) if (!seen.has(key(...n))) { seen.set(key(...n), seen.get(key(...q)) + 1); queue.push(n); }
  return seen;
}
const cells = (floor, test) => floor.grid.flatMap((line, r) => [...line].flatMap((ch, c) => (test(ch, r, c) ? [[r, c]] : [])));
const put = (floor, [r, c], ch) => { floor.grid[r] = floor.grid[r].slice(0, c) + ch + floor.grid[r].slice(c + 1); };

// ---------------------------------------------------------------- stairs and gates

/** Nothing lying, standing or hiding right where people come through. */
function clear(floor, q) {
  if (around(floor, q).length < 2) return false;
  return WAYS.every(([dr, dc]) => {
    const n = [q[0] + dr, q[1] + dc], ch = at(floor, n);
    if ((HIDDEN + 'FCHPSMX').includes(ch)) return false;
    return !walkable(floor, n) || !STEP.some(([a, b], i) => at(floor, [n[0] - a, n[1] - b]) === LOCKERS[i]);
  });
}

function staircases(floors, parts) {
  const out = [], holds = ({ at: [a, b, c, d] }, [r, k]) => r >= a && r <= c && k >= b && k <= d;
  parts.forEach((part, i) => {
    const above = new Set((part.own.phantoms ?? []).filter(([, , way]) => way === 1).map(([r, c]) => key(r, c)));
    for (const { type, at: [r0, c0, r1, c1] } of part.own.rooms) {
      if (type !== 'stairs' || !holds(part, [r0, c0]) || !holds(part, [r1, c1])) continue;
      const up = parts.findIndex((other) => other.storey === part.storey + 1 && holds(other, [r0, c0]) && holds(other, [r1, c1]));
      const tall = r1 - r0 > c1 - c0, ends = tall ? [[[r0, c0], [r0, c1]], [[r1, c0], [r1, c1]]] : [[[r0, c0], [r1, c0]], [[r0, c1], [r1, c1]]];
      const high = ends.findIndex((end) => end.every((q) => above.has(key(...q))));
      if (up < 0 || high < 0) continue;
      const foot = (n, end) => {
        const [a, b] = floors[n].origin, local = end.map(([r, c]) => [r - a, c - b]), door = (q) => STEP.map(([dr, dc]) => [q[0] + dr, q[1] + dc]).find((d) => at(floors[n], d) === '+');
        const cell = local.find(door) ?? local[0];
        put(floors[n], cell, '.'); // on the long grid landings are marked so that nothing spawns on them
        return { cell, door: door(cell) };
      };
      const low = foot(i, ends[1 - high]), top = foot(up, ends[high]);
      out.push({ kind: 'stairs', a: { floor: i, cell: low.cell }, b: { floor: up, cell: top.cell }, shut: [low.door && { floor: i, cell: low.door }, top.door && { floor: up, cell: top.door }].filter(Boolean) });
    }
  });
  return out;
}

/** Two sections share the row or column of cells between them. Every opening in it is a gate. */
function gates(floors, parts) {
  const out = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    if (parts[i].storey !== parts[j].storey) continue;
    const [p, q] = [parts[i].at, parts[j].at], r0 = Math.max(p[0], q[0]), c0 = Math.max(p[1], q[1]), r1 = Math.min(p[2], q[2]), c1 = Math.min(p[3], q[3]);
    if (r0 > r1 || c0 > c1 || (r0 !== r1 && c0 !== c1) || (r0 === r1 && c0 === c1)) continue;
    const down = c0 === c1, groups = [[]], step = down ? [0, 1] : [1, 0], local = (n, [r, c]) => [r - floors[n].origin[0], c - floors[n].origin[1]];
    for (let k = down ? r0 : c0; k <= (down ? r1 : c1); k++) { const it = down ? [k, c0] : [r0, k]; if (SOLID.includes(parts[i].own.grid[it[0]][it[1]])) groups.push([]); else groups.at(-1).push(it); }
    for (const group of groups) {
      // The first section is on the west or north side of the line. A gate is where the ground is clear on both sides of it.
      const side = (n, way) => { const all = group.map(([r, c]) => local(n, [r + step[0] * way, c + step[1] * way])).filter((cell) => at(floors[n], cell) === '.'); return all.find((cell) => clear(floors[n], cell)); };
      if (!group.length) continue;
      const a = side(i, -1), b = side(j, 1), cells2 = group.map((it) => ({ floor: i, cell: local(i, it) }));
      if (a && b) { const [r, c] = [a[0] + step[0], a[1] + step[1]]; out.push({ kind: 'gate', a: { floor: i, cell: a }, b: { floor: j, cell: b }, via: [{ floor: i, cell: [r, c] }], shut: cells2 }); }
    }
  }
  return out;
}

/** The cells within five steps of the exit. */
function byExit(floor) {
  const [r, c] = cells(floor, (ch) => ch === 'X')[0];
  return [...walk(floor, [[r - 1, c]])].filter(([, steps]) => steps <= 5).map(([k]) => k);
}

const fromPart = ({ at: [r0, c0] }, [r, c]) => [r + r0, c + c0];

// ---------------------------------------------------------------- the whole description

export function describeFloors(map) {
  const parts = pieces(map), floors = parts.map(cutOut), R = dice((map.seed ?? 1) * 7331 + [...map.id].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7));
  const links = [...gates(floors, parts), ...staircases(floors, parts)], joined = (a, b) => links.filter((q) => (q.a.floor === a && q.b.floor === b) || (q.a.floor === b && q.b.floor === a));

  // ---- the order floors open in: from each to one beside it if that can be done, and otherwise back to one that is open
  const orders = (done) => (done.length === floors.length ? [done] : floors.flatMap((_, i) => (!done.includes(i) && done.some((o) => joined(o, i).length) ? orders([...done, i]) : [])));
  const jumps = (list) => list.slice(1).filter((floor, n) => !joined(list[n], floor).length).length;
  const order = orders([0]).reduce((best, list) => (!best || jumps(list) < jumps(best) ? list : best), null) ?? [0];
  const guard = (floor) => `mg-${floors[floor].id}`, count = {};
  const connectors = links.map(({ kind, a, b, via, shut }) => {
    const pair = `${kind}-${floors[a.floor].id}-${floors[b.floor].id}`, n = (count[pair] = (count[pair] ?? 0) + 1), stairs = kind === 'stairs', later = order.indexOf(a.floor) > order.indexOf(b.floor) ? a.floor : b.floor;
    return {
      id: `${pair}-${n}`, kind, a, b, ...(via ? { via } : {}), nav: { bidirectional: true, players: true, monsters: true, strays: true, costMetres: stairs ? 6 : 2 },
      travelSeconds: stairs ? 2 : 0, noise: stairs ? 12 : 0, sense: { sound: stairs ? 0.5 : 0.8, sight: !stairs }, gate: { miniGameStation: guard(later) },
      // The cells to close while the gate is shut: the doors at both ends of a staircase, or the whole width of an opening.
      shut,
    };
  });
  const ends = floors.map((_, i) => connectors.flatMap(({ a, b, via = [] }) => [a, b, ...via]).filter((q) => q.floor === i).map((q) => q.cell));
  const start = cells(floors[0], (ch) => ch === 'S')[0], from = floors.map((floor, i) => walk(floor, i === 0 ? [start] : ends[i].slice(0, 1)));

  // ---- cells nothing may be put on
  const kept = floors.map((floor, i) => {
    const out = new Set(ends[i].flatMap((q) => WAYS.map(([dr, dc]) => key(q[0] + dr, q[1] + dc))));
    for (const q of connectors.flatMap((it) => it.shut)) { const [r, c] = [fromPart(parts[q.floor], q.cell), parts[i]]; if (q.floor === i || parts[q.floor].storey === c.storey) out.add(key(r[0] - c.at[0], r[1] - c.at[1])); }
    floor.grid.forEach((line, r) => [...line].forEach((ch, c) => {
      if (LOCKERS.includes(ch)) { const [dr, dc] = STEP[LOCKERS.indexOf(ch)]; out.add(key(r + dr, c + dc)); }
      if ('+/SX'.includes(ch)) for (const [dr, dc] of WAYS) out.add(key(r + dr, c + dc));
      if ('SM'.includes(ch)) out.add(key(r, c));
    }));
    return out;
  });
  const beside = [...walk(floors[0], [start]).keys()].slice(1, 14).map((k) => k.split(',').map(Number)).filter((q) => '.,'.includes(at(floors[0], q))).slice(0, 3);
  for (const q of beside) kept[0].add(key(...q));
  // The getaway car parks within a few steps of the exit, so that stays free as well.
  for (const k of byExit(floors[0])) kept[0].add(k);
  const bare = floors.map((floor, i) => cells(floor, (ch) => ch === '.').filter((q) => from[i].has(key(...q)) && !kept[i].has(key(...q)))), used = floors.map(() => []);
  /** Bare floor of the right sort, as far as it can be from everything placed so far. */
  const spot = (floor, type) => {
    const own = floors[floor], roomy = (q) => around(own, q).length >= 3, wall = (q) => STEP.some(([dr, dc]) => '#%'.includes(at(own, [q[0] + dr, q[1] + dc])));
    const wide = (q) => [-1, 0, 1].every((dr) => [-1, 0, 1].every((dc) => walkable(own, [q[0] + dr, q[1] + dc])));
    const left = bare[floor].filter((q) => !used[floor].some((o) => o[0] === q[0] && o[1] === q[1])), fit = { pickup: left.filter(wall), area: left.filter(wide) }[type] ?? left.filter(roomy);
    const list = fit.length > 3 || type === 'pickup' ? (fit.length ? fit : left) : left.filter(roomy);
    if (!list.length) return null;
    let best = null, score = -1;
    for (let k = 0; k < 40; k++) { const q = R.pick(list), d = Math.min(9, ...used[floor].map(([r, c]) => Math.abs(r - q[0]) + Math.abs(c - q[1]))) + R.next(); if (d > score) { best = q; score = d; } }
    used[floor].push(best);
    return best;
  };

  // ---- something waiting on every floor, and where a Stray may turn up
  const monster = cells(floors[0], (ch) => ch === 'M')[0], monsterPerFloor = [];
  floors.forEach((floor, i) => {
    if (i === 0 || !ends[i].length) return;
    const far = walk(floor, ends[i]), list = [...bare[i]].sort((a, b) => far.get(key(...b)) - far.get(key(...a))), cell = R.pick(list.slice(0, Math.max(1, Math.floor(list.length / 6))));
    put(floor, cell, 'M'); kept[i].add(key(...cell)); bare[i] = bare[i].filter((q) => q !== cell);
    monsterPerFloor.push({ floor: i, cell });
  });
  const strays = (floors.length > 1 ? order.slice(1) : [0]).slice(0, 3).map((floor) => ({ floor, cell: spot(floor, 'photo') }));

  // ---- a station on every floor. It opens the next one; the last is a spare.
  const miniGameStations = order.map((floor, n) => {
    const next = order[n + 1], id = next === undefined ? `mg-spare-${floors[floor].id}` : guard(next), ways = next === undefined ? [] : joined(floor, next).map((q) => (q.a.floor === floor ? q.a.cell : q.b.cell));
    let cell = null;
    if (ways.length) { // by the way through, if there is one from here
      const away = walk(floors[floor], ways), list = bare[floor].filter((q) => around(floors[floor], q).length >= 3 && !used[floor].some((o) => o.join() === q.join())).sort((a, b) => away.get(key(...a)) - away.get(key(...b)));
      if (list.length) used[floor].push(cell = R.pick(list.slice(0, 6)));
    }
    cell ??= spot(floor, 'station');
    const anchors = ['area', 'station', 'station', 'pickup', 'pickup', 'pickup'].map((type, i, all) => ({ id: `${id}-${type}-${all.slice(0, i + 1).filter((t) => t === type).length}`, type, floor, cell: spot(floor, type) })).filter((q) => q.cell);
    return { id, floor, cell, miniGames: [], serves: next === undefined ? { floor, purpose: 'optional' } : { floor: next, purpose: 'unlock' }, anchors };
  });

  // ---- places any mission can use, on every floor
  floors.forEach((floor, i) => {
    const add = (type, cell) => { if (cell) floor.objectiveAnchors.push({ id: `f${i}-${type}-${floor.objectiveAnchors.filter((q) => q.type === type).length + 1}`, type, cell }); };
    for (const type of ['area', 'station', 'photo', 'pickup']) for (let n = 0; n < MOST[type]; n++) add(type, spot(i, type));
    for (const q of cells(floor, (ch) => ch === 'F')) add('cabinet', q);
  });

  return {
    layout: map.theme.outdoor ? 'sections' : 'floors', floors, connectors,
    progression: { startFloor: 0, exit: { floor: 0, cell: cells(floors[0], (ch) => ch === 'X')[0] }, unlockOrder: order, unlock: order.slice(1).map((floor) => ({ floor, trigger: 'miniGame', miniGameStation: guard(floor) })) },
    mainObjective: { distribution: 'everyFloor' }, miniGameStations,
    spawns: { player: { floor: 0, cell: start }, coopExtra: beside.map((cell) => ({ floor: 0, cell })), monster: { floor: 0, cell: monster }, monsterPerFloor, strays },
    parts,
  };
}

// ---------------------------------------------------------------- handing a mission its places

/** What each mission needs, and on what sort of anchor. `home` is always on the start floor; `exit` is the way out itself. */
export const MISSION_PIECES = {
  fuses: [['fuses', 'cabinet', 3], ['generator', 'generator', 1]], keycard: [['keycard', 'pickup', 1], ['notes', 'pickup', 3]], radio: [['radio', 'pickup', 1], ['cradle', 'station', 1]],
  rescue: [['survivor', 'pickup', 1]], dawn: [], getaway: [['fuel', 'pickup', 2], ['keys', 'pickup', 1], ['vehicle', 'area', 1, 'home']], evidence: [['camera', 'pickup', 1, 'home'], ['anomalies', 'photo', 5]],
  beacons: [['beacons', 'station', 3], ['extract', 'exit', 1]], supply: [['medicine', 'pickup', 4], ['safeRoom', 'area', 1, 'home']], lockdown: [['breakers', 'station', 2], ['blastDoor', 'exit', 1]],
};

/**
 * Gives a mission its places from the map's seed: { spots: { key: [{ floor, cell, id }] }, floors: [those it reaches], short }.
 * `short` is how many floors are left with nothing because the mission has too few pieces. Nothing random, so all players agree.
 */
export function distribute(map, mission) {
  const { floors, progression } = described(map), R = dice((map.seed ?? 1) * 104729 + [...mission].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 3)), spots = {}, used = new Set(), reached = new Set();
  // What has to be on the start floor goes there anyway, so the rest starts with the other floors.
  const others = floors.map((_, i) => i).slice(1).map((i) => [R.next(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i), turn = [...others, 0];
  let n = 0;
  for (const [name, type, count, where] of MISSION_PIECES[mission] ?? []) {
    spots[name] = [];
    for (let k = 0; k < count; k++) {
      if (type === 'generator' || type === 'exit') {
        const cell = type === 'exit' ? [progression.exit.cell[0] - 1, progression.exit.cell[1]] : cells(floors[0], (ch) => ch === 'P')[0];
        spots[name].push({ floor: 0, cell, id: type }); reached.add(0);
        continue;
      }
      for (let tries = 0; tries <= turn.length; tries++) {
        const floor = where === 'home' ? 0 : turn[n++ % turn.length], left = floors[floor].objectiveAnchors.filter((q) => q.type === type && !used.has(q.id));
        if (!left.length) continue;
        const { id, cell } = R.pick(left);
        used.add(id); reached.add(floor); spots[name].push({ floor, cell, id });
        break;
      }
    }
  }
  return { spots, floors: [...reached].sort(), short: floors.length - reached.size };
}

/** The same thing for the game as it is, which wants cells of the long grid under `map.anchors`. */
function gameAnchors(map) {
  const out = {};
  for (const mission of Object.keys(MISSION_PIECES)) {
    if (mission === 'fuses' || mission === 'dawn') continue;
    // The car, the safe room, the blast door and the pick-up point are the game's own choice: they depend on the exit.
    out[mission] = Object.fromEntries(Object.entries(distribute(map, mission).spots).filter(([name]) => !['vehicle', 'safeRoom', 'blastDoor', 'extract'].includes(name)).map(([name, list]) => { const all = list.map((q) => fromFloor(map, q)); return [name, ['notes', 'fuel', 'anomalies', 'beacons', 'medicine', 'breakers'].includes(name) ? all : all[0]]; }));
  }
  return out;
}

/** Cabinets in the order they should be stocked: one from every other floor first, then the start floor. */
export function acrossFloors(map, list, cellOf) {
  const seen = new Set(), first = [], rest = [];
  for (const it of list) { const { row, col } = cellOf(it), floor = toFloor(map, row, col)?.floor ?? 0; if (floor === 0 || seen.has(floor)) rest.push([it, floor]); else { seen.add(floor); first.push(it); } }
  const home = rest.findIndex(([, floor]) => floor === 0);
  if (home > 0) rest.unshift(...rest.splice(home, 1));
  return [...first, ...rest.map(([it]) => it)];
}

const KEYS = ['layout', 'floors', 'connectors', 'progression', 'mainObjective', 'miniGameStations', 'spawns'], known = new WeakMap();
const described = (map) => { let it = known.get(map); if (!it) known.set(map, (it = describeFloors(map))); return it; };

/** Hangs the format on a map. The keys do not show up when the map is copied, so nothing that copies maps pays for them. */
export function withFloors(map) {
  for (const name of KEYS) Object.defineProperty(map, name, { configurable: true, enumerable: false, get: () => described(map)[name] });
  map.anchors = gameAnchors(map);
  return map;
}

/** A cell of the long grid as { floor, cell }. */
export function toFloor(map, row, col) {
  const { parts } = described(map), hits = parts.flatMap(({ at: [r0, c0, r1, c1], by }, floor) => { const c = col - by; return row >= r0 && row <= r1 && c >= c0 && c <= c1 ? [{ floor, cell: [row - r0, c - c0], edge: row === r0 || row === r1 || c === c0 || c === c1 }] : []; });
  const hit = hits.find((q) => !q.edge) ?? hits[0];
  return hit && { floor: hit.floor, cell: hit.cell };
}
/** And back: where { floor, cell } is on the long grid the game walks. */
export function fromFloor(map, { floor, cell: [r, c] }) { const { at: [r0, c0], by } = described(map).parts[floor]; return [r + r0, c + c0 + by]; }

/** Every { row, col } in something made for the long grid, with its floor. */
function placed(map, value) {
  if (Array.isArray(value)) return value.map((v) => placed(map, v));
  if (!value || typeof value !== 'object') return value;
  const out = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, placed(map, v)]));
  if (typeof value.row === 'number' && typeof value.col === 'number') { const q = toFloor(map, value.row, value.col); if (q) Object.assign(out, { floor: q.floor, row: q.cell[0], col: q.cell[1] }); }
  return out;
}

/** The map in the documented shape and nothing else, as plain data: ready for JSON, and floor 0 still loads by itself. */
export function floorMap(map) {
  const own = described(map), { id, name, description, generatorHint, theme, monster, seed, startYaw } = map, [ground] = own.floors;
  const out = { id, name, description, generatorHint, theme, monster, seed, startYaw, ...Object.fromEntries(KEYS.map((k) => [k, own[k]])), title: placed(map, map.title), strays: placed(map, map.strays) };
  if (map.vents) out.vents = placed(map, map.vents);
  if (map.musicBox) out.musicBox = toFloor(map, ...map.musicBox);
  if (map.reachIn) out.reachIn = placed(map, map.reachIn);
  for (const k of ['grid', 'zones', 'ramps', 'rooms', 'doors', 'windows', 'scrawls', 'smears', 'anchors', 'extra']) out[k] = ground[k];
  return out;
}

// ---------------------------------------------------------------- the checklist

/** Everything the format asks of a map that this one does not do. An empty list is a pass. */
export function floorProblems(map) {
  const out = [], own = described(map), { layout, floors, connectors, progression, mainObjective, miniGameStations: stations, spawns } = own;
  const say = (ok, text) => { if (!ok) out.push(text); }, ok = ({ floor, cell }) => floors[floor] && cell && walkable(floors[floor], cell);
  say(layout === (map.theme.outdoor ? 'sections' : 'floors'), `layout ${layout}`);
  say(floors.length >= 1 && floors.length <= 4, `${floors.length} floors`);
  say(new Set(floors.map((f) => f.id)).size === floors.length, 'two floors share an id');
  const openings = new Set(connectors.filter((q) => q.kind === 'gate').flatMap((q) => q.shut).map((q) => key(...fromFloor(map, q))));
  let cabinets = 0;
  floors.forEach((floor, i) => {
    const { grid } = floor, rows = grid.length, cols = grid[0].length, text = grid.join(''), n = (ch) => text.split(ch).length - 1, tell = (good, what) => say(good, `${floor.id}: ${what}`);
    tell(floor.index === i, 'wrong index');
    tell(grid.every((line) => line.length === cols), 'rows of different widths');
    tell(/^[#.SMX^v<>CHPFBOAN*+/,=%T|-]+$/.test(text), 'a character that is not in the legend');
    cells(floor, (ch, r, c) => (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) && !'#X^v<>%T-|=,'.includes(ch)).forEach((q) => tell(openings.has(key(...fromFloor(map, { floor: i, cell: q }))), `open border at ${q}`));
    for (const ch of 'SXP') tell(n(ch) === (i ? 0 : 1), `${n(ch)} of ${ch}`);
    tell(n('M') === 1, `${n('M')} of M`);
    tell(n('*') <= 8, `${n('*')} lamps`);
    tell([...LOCKERS].reduce((sum, ch) => sum + n(ch), 0) >= 2, 'fewer than 2 lockers');
    tell(n('F') >= 1, 'no cabinet');
    cabinets += n('F');
    cells(floor, (ch) => LOCKERS.includes(ch)).forEach((q) => { const [dr, dc] = STEP[LOCKERS.indexOf(at(floor, q))]; tell(walkable(floor, [q[0] + dr, q[1] + dc]), `locker at ${q} is blocked`); });
    cells(floor, (ch) => ch === 'F').forEach((q) => tell(STEP.some(([dr, dc]) => at(floor, [q[0] + dr, q[1] + dc]) === '#'), `cabinet at ${q} has no wall`));
    const origin = i ? connectors.flatMap(({ a, b }) => [a, b]).find((q) => q.floor === i)?.cell : spawns.player.cell;
    if (!origin) { tell(false, 'no way in'); return; }
    const seen = walk(floor, [origin]), lost = cells(floor, (ch) => !SOLID.includes(ch)).filter((q) => !seen.has(key(...q)));
    tell(!lost.length, `${lost.length} cells cut off, such as ${lost[0]}`);
    tell(floor.elevation >= -4.01 && floor.elevation <= 16, `elevation ${floor.elevation}`);
  });
  say(cabinets >= 3, `${cabinets} cabinets`);
  const [er, ec] = progression.exit.cell;
  say(progression.exit.floor === 0 && er === floors[0].grid.length - 1 && walkable(floors[0], [er - 1, ec]), 'the exit is not in the south wall');

  // ---- the ways between
  const reserved = new Set(), lay = (floor, q) => `${floor}/${q}`;
  for (const { id, kind, a, b, via = [], nav, sense, gate } of connectors) {
    for (const q of [a, b]) {
      say(ok(q) && at(floors[q.floor], q.cell) === '.' && clear(floors[q.floor], q.cell), `${id}: ${lay(q.floor, q.cell)} is not clear`);
      for (const [dr, dc] of WAYS) reserved.add(lay(q.floor, [q.cell[0] + dr, q.cell[1] + dc]));
    }
    say(via.every(ok), `${id}: the way through is blocked`);
    say(nav.bidirectional && nav.players && nav.monsters && nav.strays && nav.costMetres > 0, `${id}: not everyone can use it`);
    say(sense.sound > 0 && sense.sound <= 1 && sense.sight === (kind === 'gate'), `${id}: no senses`);
    say(stations.some((q) => q.id === gate?.miniGameStation), `${id}: its gate has no station`);
  }
  const { unlockOrder: order, unlock } = progression;
  say(order.length === floors.length && order[0] === 0 && new Set(order).size === order.length, `opens ${order}`);
  say(unlock.length === floors.length - 1, 'a floor has no lock');

  // ---- opened one floor at a time on the grid the game walks: whoever is loose gets into open floors and nowhere else
  const twins = new Map((map.twins ?? []).map(([r, c, real]) => [key(r, c), [r, real]])), first = fromFloor(map, spawns.player);
  const roam = (open) => {
    const closed = new Set(connectors.filter((q) => !open.has(q.a.floor) || !open.has(q.b.floor)).flatMap((q) => q.shut).map((q) => key(...fromFloor(map, q)))), seen = new Set([key(...first)]), queue = [first];
    for (const [r, c] of queue) for (const [dr, dc] of STEP) { const n = twins.get(key(r + dr, c + dc)) ?? [r + dr, c + dc], k = key(...n); if (seen.has(k) || closed.has(k) || SOLID.includes(map.grid[n[0]]?.[n[1]] ?? '#')) continue; seen.add(k); queue.push(n); }
    return seen;
  };
  const open = new Set();
  for (const floor of order) {
    if (floor) {
      const rule = unlock.find((q) => q.floor === floor), station = stations.find((q) => q.id === rule?.miniGameStation);
      say(rule?.trigger === 'miniGame' && station?.serves.floor === floor && station.serves.purpose === 'unlock', `floor ${floor}: nothing opens it`);
      say(station && [station, ...station.anchors].every((q) => open.has(q.floor)), `floor ${floor}: its mini game is behind its own gate`);
      say(connectors.some(({ a, b }) => (open.has(a.floor) && b.floor === floor) || (open.has(b.floor) && a.floor === floor)), `nothing leads to floor ${floor} when it opens`);
      say(connectors.filter(({ a, b }) => (open.has(a.floor) && b.floor === floor) || (open.has(b.floor) && a.floor === floor)).every((q) => q.gate.miniGameStation === rule?.miniGameStation), `floor ${floor} can be got into another way`);
    }
    open.add(floor);
    const seen = roam(open);
    floors.forEach((_, i) => {
      const { cell } = i ? spawns.monsterPerFloor.find((q) => q.floor === i) ?? {} : spawns.monster, there = cell && seen.has(key(...fromFloor(map, { floor: i, cell })));
      say(cell && Boolean(there) === open.has(i), `with ${[...open]} open, floor ${i} is ${there ? 'not shut' : 'out of reach'}`);
    });
  }

  // ---- places for missions and mini games
  say(mainObjective.distribution === 'everyFloor' && !('steps' in mainObjective), 'the map picks its own mission');
  const ids = new Set(), taken = new Set();
  for (const q of [spawns.player, spawns.monster, ...spawns.coopExtra, ...spawns.monsterPerFloor, ...spawns.strays]) { say(ok(q), 'a spawn is not on open floor'); taken.add(lay(q.floor, q.cell)); }
  const parking = new Set(floors[0].grid.join('').includes('X') ? byExit(floors[0]) : []);
  const check = ({ id, type, floor, cell }) => {
    say(type === 'cabinet' || floor !== 0 || !parking.has(key(...cell)), `${id} is where the car parks`);
    const own2 = floors[floor], ch = at(own2, cell), place = lay(floor, cell);
    say(!ids.has(id), `two of ${id}`); ids.add(id);
    say(ch === (type === 'cabinet' ? 'F' : '.'), `${id} is on ${ch}`);
    say(!taken.has(place), `${id} shares its cell`); taken.add(place);
    say(!reserved.has(place), `${id} is in the way of a connector`);
    say(type === 'cabinet' || !STEP.some(([dr, dc]) => at(own2, [cell[0] + dr, cell[1] + dc]) === '+'), `${id} is beside a door`);
    say(!STEP.some(([dr, dc], i) => at(own2, [cell[0] - dr, cell[1] - dc]) === LOCKERS[i]), `${id} is in front of a locker`);
    say(at(own2, [cell[0] + 1, cell[1]]) !== 'X', `${id} is in front of the exit`);
    if (['station', 'photo', 'area'].includes(type)) say(around(own2, cell).length >= 3, `${id} is cramped`);
  };
  floors.forEach((floor, i) => {
    for (const q of floor.objectiveAnchors) check({ ...q, floor: i });
    for (const [type, n] of Object.entries(LEAST)) { const have = floor.objectiveAnchors.filter((q) => q.type === type).length, need = floors.length > 1 ? n : { pickup: 4, cabinet: 3, station: 3, photo: 5, area: 1 }[type]; say(have >= need, `${floor.id}: ${have} ${type} anchors`); }
    say(stations.some((q) => q.floor === i), `${floor.id}: no mini-game station`);
  });
  for (const { id, floor, cell, miniGames, anchors } of stations) {
    check({ id, type: 'station', floor, cell });
    say(!miniGames.some((it) => it in MISSION_PIECES), `${id}: a mission is not a mini game`);
    for (const type of ['pickup', 'station', 'area']) say(anchors.some((q) => q.type === type), `${id}: no ${type}`);
    anchors.forEach(check);
  }
  for (const [mission, pieces2] of Object.entries(MISSION_PIECES)) {
    const { spots, short } = distribute(map, mission), n = pieces2.reduce((sum, [, , count]) => sum + count, 0);
    say(Object.values(spots).flat().length === n, `${mission}: a piece has nowhere to go`);
    say(short <= Math.max(0, floors.length - n), `${mission} misses ${short} floors`);
  }
  const paces = walk(floors[0], [spawns.player.cell]);
  say(paces.get(key(...spawns.monster.cell)) >= 14, `monster ${paces.get(key(...spawns.monster.cell))} steps from the start`);
  say(spawns.coopExtra.length === 3 && spawns.coopExtra.every((q) => ok(q) && paces.get(key(...q.cell)) <= 3), 'no room for the others at the start');
  say(spawns.monsterPerFloor.length === floors.length - 1 && spawns.strays.length >= 1, 'spawns');
  return out;
}
