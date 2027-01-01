// Makes a one-floor map into a bigger one with storeys. The map it is given stays as it is in the middle; a wing (or, out of
// doors, a strip of new places and a building beyond it) is added on the east side, and whole floors above and below.
// What goes where is written down per map in expand.js. No Three.js here, so it runs in Node tests.
import { floorProblems } from './floors.js';
import { Plan, STEP } from './plan.js';
import { ROOMS } from './roomKinds.js';
import { stackMaps, stairs, walkStack } from './stack.js';

const WING = 16;
const isRock = (ch) => ch === '#';

/** New room kinds are marked, so a map's own dressing never mistakes them for its own rooms. */
export const kindOf = (type) => (type?.[0] === '$' ? type.slice(1) : null);

// ---------------------------------------------------------------- ways of laying out a floor

function doorOut(p, it, dirs, n = 1) {
  const [r0, c0, r1, c1] = it.at, spots = [];
  for (const [dr, dc] of dirs) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (r + dr >= r0 && r + dr <= r1 && c + dc >= c0 && c + dc <= c1) continue;
    const [a, b] = [r + dr, c + dc], ends = dr ? [[a, b - 1], [a, b + 1]] : [[a - 1, b], [a + 1, b]];
    if (p.open(r, c) && isRock(p.at(a, b)) && p.open(a + dr, b + dc) && ends.every(([y, x]) => isRock(p.at(y, x)))) spots.push([a, b, dr ? 'ns' : 'ew']);
  }
  const chosen = [];
  for (const q of p.R.shuffle(spots)) { if (chosen.length >= n) break; if (chosen.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 4)) continue; chosen.push(q); p.door(q[0], q[1], q[2], it.type); }
}

const widths = (R, total, low, high) => { const out = []; let left = total; while (left > 0) { let w = R.int(low, high); if (left - w - 1 < low) w = left; out.push(Math.min(w, left)); left -= w + 1; } return out; };

const STYLES = {
  /** Halls running the length of the floor, with rooms two deep between them. */
  halls(p, [r0, c0, r1, c1], next, { halls = 2, low = 6, high = 11, hall = 'hall' }) {
    const { R } = p, rows = [], gap = Math.floor((r1 - r0 + 1) / halls);
    for (let i = 0; i < halls; i++) rows.push(r0 + Math.floor(gap * (i + 0.5)) + R.int(-1, 1));
    const lanes = rows.map((r) => p.room(`$${hall}`, [r, c0, r + 1, c1]));
    let top = r0; const rooms = [];
    for (let i = 0; i <= rows.length; i++) {
      const bottom = i < rows.length ? rows[i] - 2 : r1, deep = bottom - top + 1;
      const bands = deep > 11 ? [[top, top + (deep >> 1) - 1], [top + (deep >> 1) + 1, bottom]] : [[top, bottom]];
      for (const [a, b] of bands) if (b - a >= 2) { let c = c0; for (const w of widths(R, c1 - c0 + 1, low, high)) { const it = p.room(`$${next()}`, [a, c, b, c + w - 1]); rooms.push(it); c += w + 1; } }
      top = i < rows.length ? rows[i] + 3 : top;
    }
    for (const it of rooms) doorOut(p, it, [STEP[0], STEP[1]], it.at[3] - it.at[1] > 8 ? 2 : 1);
    p.connect(rooms, 0.35);
    for (const c of [c0 + R.int(0, 3), c1 - R.int(0, 3), (c0 + c1) >> 1]) for (let r = rows[0]; r <= rows.at(-1); r++) if (isRock(p.at(r, c)) || p.at(r, c) === '+') p.set(r, c, '.');
    void lanes;
  },
  /** Rooms opening into rooms, no corridor at all. */
  cells(p, [r0, c0, r1, c1], next, { low = 5, high = 8, tall = 5, extra = 0.45 }) {
    const { R } = p, rooms = [];
    for (let r = r0; r <= r1 - 2;) { const h = r1 - r - tall < 4 ? r1 - r + 1 : R.int(tall - 1, tall + 1); let c = c0; for (const w of widths(R, c1 - c0 + 1, low, high)) { rooms.push(p.room(`$${next()}`, [r, c, r + h - 1, c + w - 1])); c += w + 1; } r += h + 1; }
    p.connect(rooms, extra);
  },
  /** Caves: rough chambers joined by winding tunnels. */
  caves(p, [r0, c0, r1, c1], next, { chambers = 9, size = 3.4, hall = 'tunnel', width = 2 }) {
    const { R } = p, spots = [];
    p.room(`$${hall}`, [r0, c0, r1, c1], { carve: false });
    for (let i = 0; i < 400 && spots.length < chambers; i++) { const q = [R.int(r0 + 4, r1 - 4), R.int(c0 + 5, c1 - 5)]; if (spots.every((o) => Math.hypot((o[0] - q[0]) * 1.2, o[1] - q[1]) > 9)) spots.push(q); }
    for (const [r, c] of spots) { const s = size + R.next() * 1.4; p.blob(r, c, s, '.', 0.7); p.room(`$${next()}`, [Math.max(r0, Math.round(r - s)), Math.max(c0, Math.round(c - s)), Math.min(r1, Math.round(r + s)), Math.min(c1, Math.round(c + s))], { carve: false }); }
    const order = [...spots].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (let i = 1; i < order.length; i++) p.trail(order[i - 1], order[i], { width, wander: 0.3, only: '#' });
    for (let i = 0; i < 4; i++) p.trail(R.pick(spots), R.pick(spots), { width: 1, wander: 0.35, only: '#' });
    for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) if (p.at(r, c) === '.' && (r < r0 || c < c0 || r > r1 || (c > c1 && c < c1 + 3))) p.set(r, c, '#');
  },
  /** A few great halls with pillars, side rooms between them. */
  great(p, [r0, c0, r1, c1], next, { hall = 'hall' }) {
    const { R } = p, mid = (r0 + r1) >> 1, split = c0 + Math.floor((c1 - c0) * (0.42 + R.next() * 0.16));
    const big = [[r0, c0, mid - 4, split - 1], [r0, split + 1, mid - 4, c1], [mid + 5, c0, r1, split - 1], [mid + 5, split + 1, r1, c1]].map((at) => p.room(`$${next()}`, at));
    const cross = p.room(`$${hall}`, [mid - 1, c0, mid + 1, c1]), small = [];
    void cross;
    for (const r of [mid - 3, mid + 3]) for (const it of big) if (Math.abs((r < mid ? it.at[2] : it.at[0]) - r) === 1) { const c = R.int(it.at[1] + 2, it.at[3] - 4); for (let k = 0; k < 3; k++) for (const q of [r - 1, r, r + 1]) if (isRock(p.at(q, c + k))) p.set(q, c + k, '.'); const d = it.at[3] - c > c - it.at[1] ? it.at[3] - 2 : it.at[1] + 2; for (const q of [r - 1, r, r + 1]) if (isRock(p.at(q, d))) p.set(q, d, '.'); }
    p.connect(big, 1);
    void small;
  },
  /** Rings round a middle, like the galleries of a pumping station or a tower. */
  rings(p, [r0, c0, r1, c1], next, { hall = 'hall', step = 7 }) {
    const { R } = p; let at = [r0, c0, r1, c1], rooms = [];
    p.room(`$${hall}`, at, { carve: false });
    for (let i = 0; at[2] - at[0] > 5 && at[3] - at[1] > 5; i++) {
      const [a, b, c, d] = at;
      if (i % 2 === 0) { p.fill([a, b, a + 1, d]); p.fill([c - 1, b, c, d]); p.fill([a, b, c, b + 1]); p.fill([a, d - 1, c, d]); at = [a + 3, b + 3, c - 3, d - 3]; } else {
        const n = widths(R, d - b + 1, 6, 10); let x = b; for (const w of n) { rooms.push(p.room(`$${next()}`, [a, x, Math.min(a + step - 3, c), x + w - 1])); x += w + 1; }
        x = b; if (c - a > step * 2 - 3) for (const w of n) { rooms.push(p.room(`$${next()}`, [c - step + 3, x, c, x + w - 1])); x += w + 1; }
        at = [a + step - 1, b, c - step + 1, d];
      }
      if (i > 3) break;
    }
    for (const it of rooms) doorOut(p, it, STEP, 2);
    p.connect(rooms, 0.4);
  },
};

// ---------------------------------------------------------------- joining things up

function reach(p, from) { return p.walk(from); }

/** Cuts the shortest way through solid rock to every bit of floor that is cut off. `guard` is never cut. */
function joinAll(p, start, guard) {
  for (let round = 0; round < 40; round++) {
    const seen = reach(p, start);
    let lost = null;
    for (let r = 1; r < p.rows - 1 && !lost; r++) for (let c = 1; c < p.cols - 1; c++) if (p.open(r, c) && !seen.has(`${r},${c}`) && !guard.has(`${r},${c}`)) { lost = [r, c]; break; }
    if (!lost) return true;
    const back = new Map([[lost.join(), null]]), queue = [lost], body = [];
    let end = null;
    for (const at of queue) {
      const [r, c] = at;
      if (seen.has(at.join())) { end = at; break; }
      if (p.open(r, c)) body.push(at);
      for (const [dr, dc] of STEP) {
        const a = r + dr, b = c + dc, key = `${a},${b}`;
        if (a < 1 || b < 1 || a >= p.rows - 1 || b >= p.cols - 1 || back.has(key) || guard.has(key)) continue;
        if (!p.open(a, b) && !(isRock(p.at(a, b)) && !holdsSomething(p, a, b))) continue;
        // Never out of the rock onto ground that is higher or lower, nor off it.
        if (p.open(a, b) !== p.open(r, c) && Math.abs((p.open(a, b) ? p.heightOf?.(a, b) : p.heightOf?.(r, c)) ?? 0) > 0.05) continue;
        back.set(key, at); queue.push([a, b]);
      }
    }
    if (!end) { for (const [r, c] of body) p.set(r, c, '#'); continue; }
    for (let at = end; at; at = back.get(at.join())) if (isRock(p.at(...at))) p.set(at[0], at[1], '.');
  }
  return false;
}
/** A wall with a locker, a cabinet or writing on it stays where it is. */
function holdsSomething(p, r, c) {
  // Nor is rock cut beside raised or sunken ground: that would leave a ledge.
  if (p.heightOf && STEP.some(([dr, dc]) => p.open(r + dr, c + dc) && Math.abs(p.heightOf(r + dr, c + dc)) > 0.05 && !(p.gate && Math.abs(p.heightOf(r + dr, c + dc)) < 1))) return true;
  return STEP.some(([dr, dc]) => '^v<>FX/'.includes(p.at(r + dr, c + dc))) || p.scrawls.some(([a, b, [dr, dc]]) => a + dr === r && b + dc === c);
}

/** More ways between the old part and the wing, so nobody is cornered in either. */
function links(p, col, n, guard) {
  p.gate = true; // one cell of slope is allowed for here
  const options = [];
  for (let r = 2; r < p.rows - 2; r++) {
    if (!p.open(r, col)) continue;
    const cut = [];
    for (let c = col - 1; c > col - (p.far ?? 14) && c > 0; c--) {
      if (guard.has(`${r},${c}`)) break;
      const y = p.heightOf?.(r, c) ?? 0;
      // A step down to the old ground becomes a slope in the gateway.
      if (p.open(r, c)) { if (cut.length && (Math.abs(y) < 0.05 || (Math.abs(y) < 1 && cut.length === 1))) options.push([r, cut, y]); break; }
      if (!'#|=T%'.includes(p.at(r, c)) || holdsSomething(p, r, c)) break;
      cut.push([r, c]);
    }
  }
  // Not where somebody coming through would step on an item or bump into an open locker, if there is anywhere better.
  const messy = ([r]) => [[0, 0], ...STEP].some(([dr, dc]) => { const a = r + dr, b = col - 2 + dc; return 'BOANFCHPSMX'.includes(p.at(a, b)) || STEP.some(([er, ec], i) => p.at(a - er, b - ec) === '^v<>'[i]); });
  if (p.strip && options.filter((o) => !messy(o)).length >= 2) options.splice(0, Infinity, ...options.filter((o) => !messy(o)));
  const chosen = [];
  for (const [r, cut, y] of options.sort((a, b) => a[1].length - b[1].length || p.R.next() - 0.5)) { if (chosen.length >= n) break; if (chosen.some((o) => Math.abs(o - r) < 6)) continue; chosen.push(r); for (const [a, b] of cut) p.set(a, b, '.'); if (Math.abs(y) > 0.05) p.ramp([r, cut[0][1], r, cut[0][1]], 'col', y, 0); }
  p.gate = false;
  return chosen.length;
}

// ---------------------------------------------------------------- furniture

const LAY = {
  none() {},
  wall(p, [r0, c0, r1, c1]) { for (let c = c0; c <= c1; c += 2) { p.block(r0, c, c % 4 ? '%' : '='); if (r1 - r0 > 4) p.block(r1, c, c % 4 ? '=' : '%'); } },
  aisles(p, [r0, c0, r1, c1]) { for (let c = c0 + 1; c < c1; c += 3) { const hole = p.R.int(r0 + 1, r1 - 1); for (let r = r0 + 1; r < r1; r++) if (r !== hole) p.block(r, c, '%'); } },
  tables(p, [r0, c0, r1, c1]) { for (let r = r0 + 1; r < r1; r += 2) for (let c = c0 + 1 + (r % 4 ? 1 : 0); c < c1; c += 3) p.block(r, c, '='); for (let c = c0; c <= c1; c += 4) { p.block(r0, c, '%'); p.block(r1, c + 2, '%'); } },
  rows(p, [r0, c0, r1, c1]) { const m = (c0 + c1) >> 1; for (let r = r0 + 2; r <= r1 - 1; r += 2) for (let c = c0 + 1; c < c1; c++) if (Math.abs(c - m) > 0) p.block(r, c, '='); p.block(r0, m, '%'); },
  beds(p, [r0, c0, r1, c1]) { for (let c = c0 + 1; c <= c1; c += 3) { p.block(r0, c, 'H'); p.block(r0, c + 1, '='); if (r1 - r0 > 4) p.block(r1, c, 'H'); } p.block(r1, c1, '%'); },
  centre(p, [r0, c0, r1, c1]) { const r = (r0 + r1) >> 1, c = (c0 + c1) >> 1; p.block(r, c, '='); p.block(r, c + 1, '='); p.block(r0, c0, '%'); p.block(r0, c1, '%'); p.block(r1, c0, '='); p.block(r1, c1, '%'); for (let k = c0 + 2; k < c1 - 1; k += 3) { p.block(r0, k, k % 2 ? '%' : '='); if (r1 - r0 > 5) p.block(r1, k, '='); } },
  pillars(p, [r0, c0, r1, c1]) { for (let r = r0 + 2; r < r1; r += 4) for (let c = c0 + 2; c < c1; c += 5) p.block(r, c, '%'); for (let i = 0; i < ((r1 - r0 + 1) * (c1 - c0 + 1)) / 12; i++) p.block(p.R.int(r0, r1), p.R.int(c0, c1), '='); },
  scatter(p, [r0, c0, r1, c1]) { const n = ((r1 - r0 + 1) * (c1 - c0 + 1)) / 7; for (let i = 0; i < n; i++) p.block(p.R.int(r0, r1), p.R.int(c0, c1), i % 3 ? '=' : '%'); },
  hall(p, [r0, c0, r1, c1]) { const n = (r1 - r0 + c1 - c0) / 4; for (let i = 0; i < n; i++) { const r = p.R.int(r0, r1), c = p.R.int(c0, c1); if (p.onWall(r, c)) p.block(r, c, i % 4 ? '=' : '%'); } },
  crop(p, [r0, c0, r1, c1]) { for (let r = r0 + 1; r < r1; r += 2) for (let c = c0 + 1; c < c1; c++) if ((c - c0) % 7 !== 3 && p.R.chance(0.66)) p.block(r, c, '='); },
  trees(p, [r0, c0, r1, c1]) { for (let r = r0 + 1; r < r1; r += 3) for (let c = c0 + 1 + (r % 2); c < c1; c += 3) if (p.R.chance(0.85)) p.block(r, c, 'T'); },
};

// ---------------------------------------------------------------- putting it together

const picker = (R, kinds) => { let bag = []; return () => { if (!bag.length) bag = R.shuffle(kinds); return bag.pop(); }; };

/** `make` builds the map as it was; `spec` says what grows round it. */
export function grow(id, make, spec, seed) {
  let why = [];
  for (let attempt = 0; attempt < 30; attempt++) {
    const map = make(seed + attempt * 7001), out = attemptGrowth(id, map, spec, seed, (seed * 7919 + attempt * 104729 + 11) >>> 0);
    if (out.map) return out.map;
    why = out.why;
  }
  throw new Error(`${spec.name ?? id}, seed ${seed}: ${why.slice(0, 4).join(', ')}`);
}

function attemptGrowth(id, map, spec, seed, dice) {
  const rows = map.grid.length, old = map.grid[0].length, strip = spec.strip ?? 0, wing = spec.floors?.length || spec.wing ? WING : 1;
  const cols = old + strip + wing, W = old + strip, home = spec.floors?.findIndex((f) => f === 'main') ?? 0, floors = spec.floors ?? ['main'];
  const rise = spec.rise ?? 4, top = spec.top ?? 3.2;
  const plans = floors.map((f, i) => Object.assign(new Plan((dice + i * 65537) >>> 0, rows, cols), { floor: f, guard: new Set() }));
  const main = plans[home], { R } = main, tall = [], deep = [];

  // ---- the floor there was
  map.grid.forEach((line, r) => [...line].forEach((ch, c) => { main.g[r][c] = ch; }));
  Object.assign(main, { rooms: [...map.rooms], doors: [...map.doors], windows: [...map.windows], ramps: [...map.ramps], scrawls: map.scrawls.map((s) => [...s]) });
  map.grid.forEach((line, r) => [...line].forEach((ch, c) => { if ('^v<>'.includes(ch)) { main.lockers.push([r, c]); const [dr, dc] = { '^': [-1, 0], v: [1, 0], '<': [0, -1], '>': [0, 1] }[ch]; main.keep.add(`${r + dr},${c + dc}`); } }));
  const zoneAt = (r, c) => map.zones.findLast(({ at }) => r >= at[0] && r <= at[2] && c >= at[1] && c <= at[3]);
  main.heightOf = (r, c) => (c < old ? zoneAt(r, c)?.y ?? 0 : 0);
  main.keep.add(`${map.title.row},${map.title.col}`);
  main.strip = strip > 0;
  main.far = spec.edge === '=' ? 30 : 14;
  for (const z of map.zones.slice(1)) { if ((z.top ?? 0) > rise + 1) tall.push(z); else if ((z.y ?? 0) < -0.9) deep.push(z); }

  // ---- the strip out of doors, and the wing
  const w = { hall: [1, W + 3, rows - 2, W + 4], a: [W, W + 1], b: [W + 6, W + 7], east: cols - 2 };
  if (strip) {
    for (let r = 0; r < rows; r++) for (let c = old; c < cols; c++) main.g[r][c] = spec.edge;
    main.room(spec.ground, [0, old, rows - 1, cols - 1], { carve: false, top: undefined });
    if (spec.fence) { for (let c = old; c < cols; c++) { main.g[0][c] = '-'; main.g[rows - 1][c] = '-'; } for (let r = 1; r < rows - 1; r++) main.g[r][cols - 1] = '|'; }
    main.fill([1, old, rows - 2, W - 2]);
    const parts = R.shuffle(spec.areas).slice(0, 3), cuts = [1, 1 + Math.floor((rows - 3) / 3), 1 + Math.floor(((rows - 3) * 2) / 3), rows - 1];
    parts.forEach((kind, i) => { const at = [cuts[i], old + 1, cuts[i + 1] - 2, W - 3]; main.room(`$${kind}`, at, { top: undefined, area: true }); });
const beyond = [{ id: 'ground', name: spec.label ?? map.name, at: [0, 0, rows - 1, old - 1] }];
    // One level: each area is a section of its own. With storeys, the whole strip is one, as long as that makes no more than four.
    if (floors.length === 1) map.sections = [...beyond, ...parts.map((kind, i) => ({ id: parts.indexOf(kind) === i ? kind : `${kind}${i}`, kind, at: [cuts[i] - 1, old - 1, i === 2 ? rows - 1 : cuts[i + 1] - 1, cols - 1] }))];
    else if (floors.length < 4) map.sections = [...beyond, { id: 'grounds', name: spec.beyond, at: [0, old - 1, rows - 1, cols - 1] }];
    // Between one area and the next: something to go round, with two gaps in it.
    for (const r of [cuts[1] - 1, cuts[2] - 1]) { const gaps = [R.int(old + 2, old + 5), R.int(W - 8, W - 5)]; for (let c = old + 1; c < W - 2; c++) if (gaps.every((g) => c < g || c > g + 1)) main.set(r, c, spec.divide ?? '='); }
  }
  const building = strip && wing > 1 ? [2, W - 1, rows - 3, cols - 1] : null;
  const wingRooms = (p, kinds, hasB) => {
    const next = picker(p.R, kinds), first = building ? 4 : 1, last = building ? rows - 5 : rows - 2, mid = (first + last) >> 1;
    p.room(`$${p.floor === 'main' ? spec.wingHall ?? 'hall' : p.floor.hall ?? spec.wingHall ?? 'hall'}`, [first, w.hall[1], last, w.hall[3]]);
    const rooms = [[first, first + 8], [first + 10, mid - 1], [mid + 1, last - 10], [last - 8, last]].filter(([a, b]) => b - a > 1).map(([a, b], i) => p.room(`$${next()}`, [a, hasB && (i === 0 || b === last) ? W + 9 : W + 6, b, w.east]));
    for (const it of rooms) doorOut(p, it, [STEP[2]], 1);
    p.connect(rooms, 1);
  };
  const shaft = { up: building ? [5, rows - 12] : [2, rows - 9] };
  const taken = (i, side) => floors.some((_, k) => k + 1 < floors.length && (k === i || k + 1 === i) && (k % 2 === 0) === (side === 'a'));

  plans.forEach((p, i) => {
    if (wing > 1) {
      if (building) p.fill(p === main ? building : building, '#');
      wingRooms(p, p === main ? spec.wing ?? ['store'] : p.floor.wing ?? p.floor.kinds, taken(i, 'b'));
    }
    if (p === main) return;
    const { floor } = p, area = [1, 1, rows - 2, (building ? W - 3 : old - 2) - (building ? 0 : 0)];
    if (building && i > home) { p.air = true; return; }
    STYLES[floor.style](p, area, picker(p.R, floor.kinds), floor);
  });

  // ---- what a new floor has to make room for on the old one
  for (const [i, p] of plans.entries()) {
    if (p === main) continue;
    if (i === home + 1 && !p.air) for (const z of tall) {
      const [a, b, c, d] = z.at, at = [Math.max(1, a), Math.max(1, b), Math.min(rows - 2, c), Math.min(cols - 2, d)];
      const inside = (r, k) => main.at(r, k) !== '#' && zoneAt(r, k) === z;
      const walk = [at[0] + 1 + R.int(1, Math.max(1, at[2] - at[0] - 3)), at[1] + 1 + R.int(1, Math.max(1, at[3] - at[1] - 3))];
      for (let r = at[0]; r <= at[2]; r++) for (let k = at[1]; k <= at[3]; k++) {
        if (!inside(r, k)) continue;
        const bridge = (r === walk[0] || k === walk[1]) && (at[2] - at[0] > 4 && at[3] - at[1] > 4) && !'P'.includes(main.at(r, k)) && (z.y ?? 0) < 0.05;
        p.set(r, k, bridge ? ',' : '~');
        (main.extra.open ??= []).push(bridge ? [r, k, rise - 0.18, true] : [r, k, rise]);
      }
      p.rooms.push({ type: '$hole', at, top: Math.max(2.9, z.top - rise) });
      p.holes = true;
    }
    if (i === home - 1) for (const z of deep) { const [a, b, c, d] = z.at; p.fill([a - 1, b - 1, c + 1, d + 1].map((v, k) => Math.max(0, Math.min(v, k % 2 ? cols - 1 : rows - 1))), '#'); }
    if (i === home + 1) for (const it of map.zones) if (it.top > rise - 0.15 && !tall.includes(it)) (main.lids ??= []).push(it);
  }
  // Ceilings that would come up through the floor above are brought down below it.
  if (plans[home + 1] && !plans[home + 1].air) for (let r = 0; r < rows; r++) for (let c = 0; c < old; c++) { const z = zoneAt(r, c); if (main.at(r, c) !== '#' && (main.lids ?? []).includes(z)) (main.extra.open ??= []).push([r, c, rise - 0.18, true]); }

  // ---- stairs
  const skin = { floor: spec.skin[0], wall: spec.skin[1], ceiling: spec.skin[2] ?? 'wardCeiling', steps: spec.skin[0], skirt: spec.skin[1], outer: spec.outer ?? spec.skin[1], outerTop: 3 };
  for (let i = 0; i + 1 < plans.length; i++) for (const r of shaft.up) {
    const side = i % 2 ? 'b' : 'a', [c0, c1] = w[side], wall = side === 'a' ? W + 2 : W + 5, up = R.chance(0.5) ? 1 : -1, at = [r, c0, r + 6, c1];
    const end = (low) => [low === (up > 0) ? r : r + 6, wall, 'ew'];
    stairs(plans[i], plans[i + 1], { at, axis: 'row', up, rise, top, skin, exits: { lower: end(true), upper: end(false) } });
    for (const p of [plans[i], plans[i + 1]]) for (let a = r - 1; a <= r + 7; a++) for (let b = c0 - 1; b <= c1 + 1; b++) if (p.at(a, b) !== '+') p.guard.add(`${a},${b}`);
  }

  // ---- one connected floor each, with more than one way across
  for (const p of plans) {
    if (p.air) { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (r < building[0] || r > building[2] || c < building[1]) p.set(r, c, '~'); p.rooms.unshift({ type: '$air', at: [0, 0, rows - 1, W - 2], top: undefined }, { type: '$air', at: [0, 0, 1, cols - 1], top: undefined }, { type: '$air', at: [rows - 2, 0, rows - 1, cols - 1], top: undefined }); p.holes = true; }
    const start = p === main ? main.find('S') : wing > 1 ? [rows >> 1, W + 3] : null;
    if (building && p === main) {
      const [b0, b1, b2] = building; // front doors and windows
      for (const r of R.shuffle([b0 + 12, (b0 + b2) >> 1, b2 - 12]).slice(0, 2)) for (let c = b1; c < W + 3; c++) if (!p.guard.has(`${r},${c}`)) p.set(r, c, c === b1 ? '+' : '.'); else break;
    }
    if (strip && p === main && links(p, old, 5, p.guard) < 2) return { why: ['no gates to the old part'] };
    if (!joinAll(p, start, p.guard)) return { why: ['will not join up'] };
    if (!p.air && (p !== main || !strip)) links(p, W + 3, 3, p.guard);
  }

  // ---- nothing is put down where one section opens into the next
  if (strip) {
    const leave = (r, c) => { for (const [dr, dc] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2], [0, 2], [-2, 0], [2, 0]]) main.keep.add(`${r + dr},${c + dc}`); };
    for (let r = 1; r < rows - 1; r++) if (main.open(r, old - 1)) leave(r, old - 1);
    if (floors.length === 1) for (const { at } of map.sections.slice(2)) for (let c = old; c < cols - 1; c++) if (main.open(at[0], c)) leave(at[0], c);
  }

  // ---- furniture, lights, hiding places, fuses
  let cabinets = 0;
  plans.forEach((p, i) => {
    for (const it of [...p.rooms]) { const kind = kindOf(it.type); if (kind && ROOMS[kind]) { it.top = 'top' in it ? it.top : (p === main ? top : p.floor.top ?? top); (LAY[ROOMS[kind].lay] ?? LAY.none)(p, it.at); } }
    const own = [...new Set(p.rooms.map((it) => it.type).filter((t) => kindOf(t) && ROOMS[kindOf(t)] && !['$hole', '$air'].includes(t)))], places = p.R.shuffle(own);
    if (!places.length) return;
    if (p !== main) { p.lamp(p.rooms.filter((it) => own.includes(it.type)).slice(-1)[0]); const list = p.R.shuffle(p.rooms.filter((it) => own.includes(it.type) && !it.area)); for (let k = 0, n = 0; k < list.length && n < 4; k++) if (p.free(list[k]).length > 5) { p.lamp(list[k]); n++; } }
    // Each section of an open-air map has to stand on its own: somewhere to hide, and a fuse.
    if (strip && p === main) for (const it of p.rooms.filter((q) => q.area)) { if (p.hut(it, true)) cabinets++; p.hut(it); p.hut(it); }
    for (let k = 0; k < (p === main ? 4 : 8); k++) if (!p.locker(places[k % places.length], 6) && strip && p === main) p.hut(places[k % places.length]);
    cabinets += p.cabinets([...places, ...places].slice(0, p === main ? 2 : 4));
    p.each('B', places.slice(0, 4)); p.each('O', [...places, ...places].slice(1, 6)); if (i % 2) p.each('A', places.slice(0, 1)); else p.each('N', places.slice(-1));
    p.drop('C', places, { solid: true }); p.drop('C', places, { solid: true });
    for (const text of (p === main ? spec.words : p.floor.words) ?? []) p.scrawl(places, text);
  });

  // ---- finished storeys
  const surfaces = (p, it) => { const kind = kindOf(it.type), room = ROOMS[kind] ?? {}, own = p === main ? spec : { ...spec, ...p.floor }, s = own.skins?.[kind] ?? room.skin ?? own.skin; return { floor: s[0], wall: s[1] ?? own.skin[1], ceiling: s[2] ?? own.skin[2] ?? 'wardCeiling' }; };
  const finished = plans.map((p, i) => {
    const base = { ...map.zones[0], at: [0, 0, rows - 1, cols - 1], ...(p === main ? {} : { y: 0, top, floor: p.floor.skin?.[0] ?? spec.skin[0], wall: p.floor.skin?.[1] ?? spec.skin[1], ceiling: p.floor.skin?.[2] ?? spec.skin[2] ?? 'wardCeiling', skirt: spec.skin[1], steps: spec.skin[0], lamp: 3.1, outer: spec.outer ?? spec.skin[1], outerTop: 3.2 }) };
    const rooms = p.rooms.filter((it) => kindOf(it.type)).map((it) => ({ ...base, at: it.at, y: 0, top: it.top, lamp: 3.1, ...(kindOf(it.type) === 'hole' || kindOf(it.type) === 'air' ? { floor: spec.skin[0], wall: kindOf(it.type) === 'hole' ? map.zones[0].wall : spec.skin[1] } : surfaces(p, it)), outer: spec.outer ?? base.outer, outerTop: base.outerTop ?? 3.2, grain: false }));
    const shell = building ? [{ ...base, at: building, y: 0, top, outer: spec.outer ?? spec.skin[1], wall: spec.skin[1], outerTop: plans[i + 1]?.air ? rise : 3.3 }] : [];
    const { zones: stairZones = [], phantoms = [], open = [], ...extra } = p.extra;
    const free = (where) => p.R.shuffle(p.free(where));
    const smears = p === main ? map.smears : [0, 1].map(() => free(p.rooms.map((it) => it.type))[0]).filter(Boolean).map(([r, c]) => [c * 2 + 1, r * 2 + 1, p.R.next()]);
    return { ...(p === main ? map : {}), rooms: p.rooms, doors: p.doors, windows: p.windows, ramps: p.ramps, scrawls: p.scrawls, smears, extra: { ...(p === main ? map.extra : {}), ...extra }, zones: [...(p === main ? [base, ...map.zones.slice(1), ...(strip ? [{ ...base, at: [0, old, rows - 1, cols - 1], y: 0, top: undefined, floor: spec.groundFloor ?? base.floor }] : []), ...shell] : [base, ...shell]), ...rooms.filter((z) => !(p === main && z.at[1] < old && z.top === undefined && strip === 0)), ...stairZones], grid: p.g.map((line) => line.join('')), phantoms, open, base: +((i - home) * rise + (spec.lift ?? 0)).toFixed(3), name: p === main ? 'main' : p.floor.name, label: p === main ? spec.label ?? 'Ground floor' : p.floor.label, main: p === main, old, building, air: !!p.air, above: !!plans[i + 1]?.air, farSeen: false };
  });

  // ---- no step anywhere that nobody could climb
  {
    const { zones, ramps } = finished[home], zone = (r, c) => zones.findLast(({ at }) => r >= at[0] && r <= at[2] && c >= at[1] && c <= at[3]), sloped = (r, c) => ramps.some(({ at }) => r >= at[0] && r <= at[2] && c >= at[1] && c <= at[3]);
    for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (!main.open(r, c) || !main.open(r + dr, c + dc) || (map.grid[r][c] === main.at(r, c) && map.grid[r + dr][c + dc] === main.at(r + dr, c + dc)) || sloped(r, c) || sloped(r + dr, c + dc)) continue;
      if (Math.abs((zone(r, c).y ?? 0) - (zone(r + dr, c + dc).y ?? 0)) > 0.4) return { why: ['a ledge'] };
    }
  }

  // ---- missions, over every floor
  const used = new Set(), stride = cols + 24, all = plans.map((p, n) => p.R.shuffle(p.free(p.rooms.map((it) => it.type))).filter(([r, c]) => !p.nearDoor(r, c) && !p.keep.has(`${r},${c}`) && !p.guard.has(`${r},${c}`)).map((q) => [...q, n]));
  let turn = 0;
  const start = main.find('S');
  const one = () => { for (let i = 0; i < 400; i++) { const list = all[turn++ % all.length], q = list.pop(); if (!q) continue; if (q[2] === home && Math.hypot(q[0] - start[0], q[1] - start[1]) < 9) continue; const key = `${q}`; if (used.has(key)) continue; used.add(key); return [q[0], q[1] + (plans.length > 1 ? q[2] * stride : 0)]; } return undefined; };
  const some = (n) => Array.from({ length: n }, one);
  const anchors = { keycard: { keycard: one(), notes: some(3) }, radio: { radio: one(), cradle: one() }, rescue: { survivor: one() }, getaway: { keys: one(), fuel: some(2) }, evidence: { camera: one(), anomalies: some(5) }, beacons: { beacons: some(3) }, supply: { medicine: some(4) }, lockdown: { breakers: some(2) } };

  const whole = { ...map, seed, anchors, extra: finished[home].extra, description: spec.description ?? map.description, generatorHint: spec.hint ?? map.generatorHint };
  delete whole.vents; delete whole.musicBox; delete whole.reachIn; delete whole.monster; delete whole.strays;
  const done = plans.length > 1 ? stackMaps(finished, { ...whole, title: { row: map.title.row, col: map.title.col + home * stride } }) : { ...whole, ...finished[0], id, name: map.name, open: undefined, phantoms: undefined };
  const along = home * stride;
  if (map.vents) done.vents = map.vents.filter((v) => main.open(v.row, v.col)).map((v) => ({ ...v, col: v.col + along }));
  if (map.musicBox) done.musicBox = [map.musicBox[0], map.musicBox[1] + along];
  if (map.reachIn) done.reachIn = shiftBox(map.reachIn, along);

  // ---- what is wrong with it, if anything
  const why = [], text = done.grid.join(''), count = (ch) => text.split(ch).length - 1;
  for (const ch of 'SMXP') if (count(ch) !== 1) why.push(`${count(ch)} of ${ch}`);
  if (!main.open(map.title.row, map.title.col)) why.push('the title camera is in a prop');
  if (why.length) return { why };
  const seen = walkStack({ ...done, twins: done.twins ?? [] }), hidden = new Set((done.twins ?? []).map(([r, c]) => `${r},${c}`));
  done.grid.forEach((line, r) => [...line].forEach((ch, c) => { if (!'#^v<>CHP=%T-|~X'.includes(ch) && !seen.has(`${r},${c}`) && !hidden.has(`${r},${c}`)) why.push(`cut off at ${r},${c}`); }));
  plans.forEach((p) => p.g.forEach((line, r) => line.forEach((ch, c) => { if (ch === 'F' && !p.onWall(r, c)) why.push('a cabinet has lost its wall'); if ('^v<>'.includes(ch)) { const [dr, dc] = { '^': [-1, 0], v: [1, 0], '<': [0, -1], '>': [0, 1] }[ch]; if (!p.open(r + dr, c + dc)) why.push('a locker is blocked'); } })));
  for (const [r, c, [dr, dc]] of done.scrawls) if (done.grid[r + dr][c + dc] !== '#' || !seen.has(`${r},${c}`)) why.push('writing has lost its wall');
  if (plans.length > 1 && cabinets < plans.length * 2 - 1) why.push(`${cabinets} new cabinets`);
  if (Object.values(anchors).some((mode) => Object.values(mode).flat().some((v) => v === undefined))) why.push('a mission has nowhere to go');
  if (!why.length) why.push(...floorProblems(done));
  return why.length ? { why } : { map: done };
}

function shiftBox(value, by) {
  if (Array.isArray(value)) return value.map((v) => shiftBox(v, by));
  if (value && typeof value === 'object') { const out = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftBox(v, by)])); if (typeof value.col === 'number') out.col = value.col + by; return out; }
  return value;
}
