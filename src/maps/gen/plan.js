// The drawing board every generated map is laid out on. Holds the grid, the rooms and a seeded random source, and
// knows the rules all maps share: nothing gets cut off, lockers open onto floor, cabinets hang on walls.
// No Three.js here, so generators run in Node tests.

export const STEP = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const RING = [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]];
const LOCKER = { '-1,0': '^', '1,0': 'v', '0,-1': '<', '0,1': '>' };
const SOLID = '#^v<>CHP=%T-|X';

export function random(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1));
  const shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = int(0, i); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  return { next, int, shuffle, pick: (list) => list[int(0, list.length - 1)], chance: (p) => next() < p };
}

export class Plan {
  constructor(seed, rows, cols, rock = '#') {
    Object.assign(this, { rows, cols, R: random(seed), rooms: [], doors: [], ramps: [], windows: [], scrawls: [], keep: new Set(), lockers: [], extra: {} });
    this.g = Array.from({ length: rows }, () => Array(cols).fill(rock));
  }

  at(r, c) { return this.g[r]?.[c] ?? '#'; }
  open(r, c) { return !SOLID.includes(this.at(r, c)); }
  set(r, c, ch) { if (this.g[r]?.[c] !== undefined) this.g[r][c] = ch; }
  fill([r0, c0, r1, c1], ch = '.') { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.set(r, c, ch); }

  /** `carve: false` names a region without digging it, for caves and woods. */
  room(type, at, { carve = true, ...extra } = {}) {
    if (carve) this.fill(at);
    const it = { type, at, ...extra };
    this.rooms.push(it);
    return it;
  }

  door(row, col, axis, type = '') { this.set(row, col, '+'); this.doors.push({ row, col, axis, type }); }
  window(row, col, axis) { this.set(row, col, '='); this.windows.push({ row, col, axis }); }
  ramp(at, axis, from, to) { this.fill(at, '/'); this.ramps.push({ at, axis, from, to }); }

  /** Puts something down only where there is bare floor. */
  put(r, c, ch) { if (this.at(r, c) === '.' && !this.keep.has(`${r},${c}`)) { this.g[r][c] = ch; return true; } return false; }

  /** Puts something solid down only if people can still get round it. */
  block(r, c, ch) {
    if (this.at(r, c) !== '.' || this.keep.has(`${r},${c}`) || this.nearDoor(r, c)) return false;
    const ring = RING.map(([dr, dc]) => this.open(r + dr, c + dc));
    let parts = 0;
    for (let i = 0; i < 8; i++) if (ring[i] && !ring[(i + 7) % 8]) parts++;
    // Corner cells only join up through the sides next to them.
    if (parts > 1 || RING.some(([dr, dc], i) => i % 2 === 0 && ring[i] && !ring[(i + 1) % 8] && !ring[(i + 7) % 8])) return false;
    this.g[r][c] = ch;
    return true;
  }

  nearDoor(r, c) { return STEP.some(([dr, dc]) => '+/X'.includes(this.at(r + dr, c + dc))); }
  onWall(r, c) { return STEP.some(([dr, dc]) => this.at(r + dr, c + dc) === '#'); }

  list(where) {
    if (Array.isArray(where)) return where.flatMap((w) => this.list(w));
    return typeof where === 'string' ? this.rooms.filter((it) => it.type === where) : [where].filter(Boolean);
  }

  /** Bare floor in a room, a kind of room or several kinds. Smaller rooms drawn on top of bigger ones own their cells. */
  free(where) {
    const wanted = new Set(this.list(where)), out = [];
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      if (this.g[r][c] !== '.') continue;
      const owner = this.rooms.findLast(({ at }) => r >= at[0] && r <= at[2] && c >= at[1] && c <= at[3]);
      if (wanted.has(owner)) out.push([r, c]);
    }
    return out;
  }

  drop(ch, where, { test = () => true, solid = false } = {}) {
    for (const [r, c] of this.R.shuffle(this.free(where))) {
      if (this.nearDoor(r, c) || this.keep.has(`${r},${c}`) || !test(r, c)) continue;
      if (solid ? this.block(r, c, ch) : this.put(r, c, ch)) return [r, c];
    }
    return null;
  }

  each(ch, places, options) { return places.filter((place) => this.drop(ch, place, options)).length; }
  cabinets(places) { return this.each('F', places, { test: (r, c) => this.onWall(r, c) }); }

  /** Sets a locker into a wall of the room, facing into it. */
  locker(where, apart = 5) {
    const spots = [];
    for (const [r, c] of this.free(where)) for (const [dr, dc] of STEP) {
      const wr = r - dr, wc = c - dc;
      if (this.at(wr, wc) !== '#' || wr < 0 || wc < 0 || wr >= this.rows || wc >= this.cols || this.nearDoor(r, c)) continue;
      if ((dr ? [[wr, wc - 1], [wr, wc + 1]] : [[wr - 1, wc], [wr + 1, wc]]).some(([a, b]) => this.at(a, b) !== '#')) continue;
      if (this.lockers.some(([a, b]) => Math.hypot(a - wr, b - wc) < apart)) continue;
      spots.push([wr, wc, LOCKER[`${dr},${dc}`], r, c]);
    }
    if (!spots.length) return false;
    const [r, c, ch, fr, fc] = this.R.pick(spots);
    this.g[r][c] = ch; this.lockers.push([r, c]); this.keep.add(`${fr},${fc}`);
    return true;
  }

  /** A free-standing shed one cell big, with a cabinet wall beside it if `twin`. */
  hut(where, twin = false) {
    for (const [r, c] of this.R.shuffle(this.free(where))) for (const [dr, dc] of this.R.shuffle(STEP)) {
      if (this.lockers.some(([a, b]) => Math.hypot(a - r, b - c) < 6) || !this.open(r + dr, c + dc) || this.keep.has(`${r + dr},${c + dc}`)) continue;
      const side = [r + dc, c + dr];
      const clear = [[r, c], ...(twin ? [side] : [])].every(([a, b]) => RING.every(([er, ec]) => this.at(a + er, b + ec) === '.'));
      if (!clear) continue;
      this.g[r][c] = LOCKER[`${dr},${dc}`]; this.lockers.push([r, c]); this.keep.add(`${r + dr},${c + dc}`);
      if (twin) { this.g[side[0]][side[1]] = '#'; this.put(side[0] + dr, side[1] + dc, 'F'); }
      (this.extra.huts ??= []).push([r, c], ...(twin ? [side] : []));
      return true;
    }
    return false;
  }

  lamp(where, r, c) {
    const spots = this.free(where).filter(([a, b]) => !this.keep.has(`${a},${b}`));
    const [r0, c0, r1, c1] = this.list(where)[0]?.at ?? [0, 0, 0, 0];
    const [tr, tc] = [r ?? (r0 + r1) / 2, c ?? (c0 + c1) / 2];
    spots.sort((p, q) => Math.hypot(p[0] - tr, p[1] - tc) - Math.hypot(q[0] - tr, q[1] - tc));
    if (spots.length) this.g[spots[0][0]][spots[0][1]] = '*';
  }

  /** Doors between rooms that share a one-cell wall: enough to join everything, plus `extra` of the rest. */
  connect(rooms, extra = 0.4, type = '') {
    const owner = new Map();
    rooms.forEach((it, i) => { for (let r = it.at[0]; r <= it.at[2]; r++) for (let c = it.at[1]; c <= it.at[3]; c++) if (this.open(r, c)) owner.set(`${r},${c}`, i); });
    const pairs = new Map();
    for (let r = 1; r < this.rows - 1; r++) for (let c = 1; c < this.cols - 1; c++) {
      if (this.at(r, c) !== '#') continue;
      for (const [a, b, axis] of [[[r - 1, c], [r + 1, c], 'ns'], [[r, c - 1], [r, c + 1], 'ew']]) {
        const i = owner.get(a.join()), j = owner.get(b.join());
        if (i === undefined || j === undefined || i === j) continue;
        const key = [Math.min(i, j), Math.max(i, j)].join();
        if (!pairs.has(key)) pairs.set(key, []);
        pairs.get(key).push([r, c, axis]);
      }
    }
    const group = rooms.map((_, i) => i);
    const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
    for (const [key, spots] of this.R.shuffle([...pairs])) {
      const [i, j] = key.split(',').map(Number);
      const joined = root(i) === root(j);
      if (joined && !this.R.chance(extra)) continue;
      group[root(i)] = root(j);
      // Away from corners, so frames have wall either side.
      const inner = spots.filter(([r, c, axis]) => (axis === 'ns' ? [[r, c - 1], [r, c + 1]] : [[r - 1, c], [r + 1, c]]).every(([a, b]) => this.at(a, b) === '#'));
      if (!(inner.length || spots.length)) continue;
      const [r, c, axis] = this.R.pick(inner.length ? inner : spots);
      this.door(r, c, axis, type || rooms[i].type);
    }
  }

  blob(r, c, radius, ch = '.', rough = 0.5) {
    const wave = [this.R.next() * 6, this.R.next() * 6];
    for (let y = Math.floor(r - radius - 1); y <= r + radius + 1; y++) for (let x = Math.floor(c - radius - 1); x <= c + radius + 1; x++) {
      if (y < 1 || x < 1 || y >= this.rows - 1 || x >= this.cols - 1) continue;
      const a = Math.atan2(y - r, x - c);
      if (Math.hypot(y - r, x - c) <= radius * (1 + rough * 0.3 * Math.sin(a * 3 + wave[0]) + rough * 0.2 * Math.sin(a * 5 + wave[1]))) this.g[y][x] = ch;
    }
  }

  /** A tunnel or trail that wanders from one place to another. Returns the cells down its middle. */
  trail([r, c], [tr, tc], { width = 1, wander = 0.35, ch = '.', only = null } = {}) {
    const path = [];
    for (let i = 0; i < 400; i++) {
      path.push([r, c]);
      for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
        const a = r + y, b = c + x;
        if (a > 0 && b > 0 && a < this.rows - 1 && b < this.cols - 1 && (!only || only.includes(this.g[a][b]))) this.g[a][b] = ch;
      }
      if (r === tr && c === tc) break;
      const dr = Math.sign(tr - r), dc = Math.sign(tc - c);
      const tall = Math.abs(tr - r) > Math.abs(tc - c);
      let step = (tall ? dr : 0) || !dc ? [dr, 0] : [0, dc];
      if (this.R.chance(wander)) step = this.R.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      if (r + step[0] > 1 && r + step[0] < this.rows - 2) r += step[0];
      if (c + step[1] > 1 && c + step[1] < this.cols - 2) c += step[1];
    }
    return path;
  }

  scrawl(where, text) {
    const options = this.R.shuffle(this.free(where)).flatMap(([r, c]) => STEP.map((s) => [r, c, s]))
      .filter(([r, c, [dr, dc]]) => this.at(r + dr, c + dc) === '#' && !this.scrawls.some((s) => Math.hypot(s[0] - r, s[1] - c) < 4));
    if (options.length) this.scrawls.push([...options[0], text]);
  }

  walk(from = this.find('S')) {
    const seen = new Map([[from.join(), 0]]), queue = [from];
    for (const [r, c] of queue) for (const [dr, dc] of STEP) {
      const key = `${r + dr},${c + dc}`;
      if (seen.has(key) || !this.open(r + dr, c + dc)) continue;
      seen.set(key, seen.get(`${r},${c}`) + 1); queue.push([r + dr, c + dc]);
    }
    return seen;
  }

  find(ch) { for (let r = 0; r < this.rows; r++) { const c = this.g[r].indexOf(ch); if (c >= 0) return [r, c]; } return null; }

  /** Turns floor nobody can reach back into rock. Call before furnishing caves and woods. */
  seal(ch, from) { const seen = this.walk(from); for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (this.open(r, c) && !seen.has(`${r},${c}`)) this.g[r][c] = ch; }

  /** Swaps east and west. */
  mirror() {
    const m = (c) => this.cols - 1 - c, swap = { '<': '>', '>': '<' };
    this.g = this.g.map((row) => row.map((ch) => swap[ch] ?? ch).reverse());
    const boxes = new Set([...this.rooms, ...this.ramps].map((it) => it.at));
    for (const at of boxes) [at[1], at[3]] = [m(at[3]), m(at[1])];
    for (const it of this.ramps) if (it.axis === 'col') [it.from, it.to] = [it.to, it.from];
    for (const it of [...this.doors, ...this.windows]) it.col = m(it.col);
    for (const s of this.scrawls) { s[1] = m(s[1]); s[2] = [s[2][0], -s[2][1]]; }
    for (const spots of Object.values(this.extra)) if (Array.isArray(spots)) for (const p of spots) p[1] = m(p[1]);
    this.keep = new Set([...this.keep].map((k) => { const [r, c] = k.split(',').map(Number); return `${r},${m(c)}`; }));
    this.lockers.forEach((p) => { p[1] = m(p[1]); });
  }

  /** Mission spots, spread over the rooms worth visiting. Each kind of thing starts from a different room. */
  missions(types, far = 8) {
    const steps = this.walk(), used = new Set();
    let turn = 0;
    const spot = () => {
      for (let i = 0; i < types.length * 2; i++) {
        const options = this.R.shuffle(this.free(types[turn++ % types.length]))
          .filter(([r, c]) => !used.has(`${r},${c}`) && !this.keep.has(`${r},${c}`) && !this.nearDoor(r, c) && steps.get(`${r},${c}`) >= far);
        if (options.length) { used.add(options[0].join()); return options[0]; }
      }
      return undefined;
    };
    const spots = (n) => Array.from({ length: n }, spot).filter(Boolean);
    const one = () => spot();
    return {
      keycard: { keycard: one(), notes: spots(3) }, radio: { radio: one(), cradle: one() }, rescue: { survivor: one() },
      getaway: { keys: one(), fuel: spots(2) }, evidence: { camera: one(), anomalies: spots(5) }, beacons: { beacons: spots(3) },
      supply: { medicine: spots(4) }, lockdown: { breakers: spots(2) },
    };
  }

  problems({ cabinets = 5, lockers = 5 } = {}) {
    const out = [], count = (ch) => this.g.flat().filter((v) => v === ch).length;
    for (const ch of 'SMXP') if (count(ch) !== 1) out.push(`${count(ch)} of ${ch}`);
    if (out.length) return out;
    const seen = this.walk();
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (this.open(r, c) && !seen.has(`${r},${c}`)) out.push(`cut off at ${r},${c}`);
    if (count('F') < cabinets) out.push(`${count('F')} cabinets`);
    if (this.lockers.length < lockers) out.push(`${this.lockers.length} lockers`);
    const [er, ec] = this.find('X');
    if (er !== this.rows - 1 || !this.open(er - 1, ec)) out.push('exit');
    const [mr, mc] = this.find('M');
    if (seen.get(`${mr},${mc}`) < 14) out.push('monster too close');
    const [pr, pc] = this.find('P');
    if (!this.open(pr + 1, pc) || !seen.has(`${pr + 1},${pc}`)) out.push('generator panel is blocked');
    return out;
  }

  /** `skins` gives each kind of room its surfaces: [floor, wall, ceiling]. */
  finish({ base, skins, zones = [], smears = [], missions, ...map }) {
    const areas = this.rooms.filter((it) => skins[it.type]).map((it) => {
      const [floor, wall, ceiling] = skins[it.type];
      return { ...base, at: it.at, y: it.y ?? 0, top: 'top' in it ? it.top : base.top, floor, wall: wall ?? base.wall, ceiling: ceiling ?? base.ceiling, grain: /planks|parquet/.test(floor), ...it.zone };
    });
    return {
      ...map, startYaw: map.startYaw ?? 0,
      scrawls: this.scrawls,
      smears: smears.map((where) => [where, this.free(where)]).filter(([, spots]) => spots.length).map(([, spots]) => { const [r, c] = this.R.pick(spots); return [c * 2 + 1, r * 2 + 1, this.R.next() * 1.2 - 0.6]; }),
      anchors: this.missions(missions),
      zones: [{ at: [0, 0, this.rows - 1, this.cols - 1], y: 0, ...base }, ...areas, ...zones],
      ramps: this.ramps, rooms: this.rooms, doors: this.doors, windows: this.windows, extra: this.extra,
      grid: this.g.map((row) => row.join('')),
    };
  }
}

/** Tries a layout with fresh dice until it passes every check. The same seed always ends on the same map. */
export function settle(name, seed, build, needs) {
  let why = [];
  for (let i = 0; i < 80; i++) {
    const plan = build((seed * 7919 + i * 104729) >>> 0);
    why = plan.problems(needs);
    if (!why.length) return plan;
  }
  throw new Error(`${name}, seed ${seed}: ${why.join(', ')}`);
}

/** A floor cell with open space to the east for the title-screen camera (see tests/check-maps.mjs). */
export function pickTitle(plan, fallback) {
  const CELL = 2;
  const clearEast = (row, col, metres = 16) => {
    const x0 = (col + 0.5) * CELL;
    const z0 = (row + 0.5) * CELL;
    for (let step = 0; step <= metres; step += 0.5) {
      const x = x0 + step;
      const r = Math.floor(z0 / CELL);
      const c = Math.floor(x / CELL);
      if (!plan.open(r, c)) return false;
    }
    return true;
  };
  for (let row = 1; row < plan.rows - 1; row++) {
    for (let col = 1; col < plan.cols - 9; col++) {
      if (!plan.open(row, col)) continue;
      if (clearEast(row, col)) return { row, col };
    }
  }
  return fallback;
}

/** The number in ?seed=, or the map's own. Everyone in a co-op game has to load the same one. */
export function chosenSeed(fallback) {
  if (typeof location === 'undefined') return fallback;
  const value = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
