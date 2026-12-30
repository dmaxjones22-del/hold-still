// Builds Mercy Ward from a seed: the same seed always gives the same hospital, so co-op players must share one.
// The bones stay put (two long corridors, two cross corridors, a glazed courtyard in the middle); the departments,
// room widths, doors, furniture, lockers and items move. No Three.js here, so it also runs in Node tests.

export const ROWS = 36;
export const COLS = 45;

const STEP = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const LOCKER = { '-1,0': '^', '1,0': 'v', '0,-1': '<', '0,1': '>' };
const SOLID = '#^v<>CHP=%T-|X';

/** Colours double as wayfinding: the stripe on the corridor floor, the door frame and the sign all match. */
export const DEPARTMENTS = {
  theatre: { label: 'THEATRE', colour: 0x3f9c86, line: true },
  scrub: { label: 'SCRUB', colour: 0x3f9c86 },
  icu: { label: 'INTENSIVE CARE', colour: 0x3d7fb5, line: true },
  xray: { label: 'X-RAY', colour: 0x8a78c0 },
  morgue: { label: 'MORTUARY', colour: 0x8e9aa0, line: true },
  ward: { label: 'WARD', colour: 0x5f9a5a },
  nurses: { label: 'NURSES', colour: 0xd0a030, line: true },
  courtyard: { label: 'COURTYARD', colour: 0x5f8a50 },
  patient: { label: 'PRIVATE', colour: 0x5f9a5a },
  chapel: { label: 'CHAPEL', colour: 0x9a6a3a },
  pharmacy: { label: 'PHARMACY', colour: 0x3a9a5a },
  records: { label: 'RECORDS', colour: 0xa87838 },
  lobby: { label: 'RECEPTION', colour: 0xb05a3a },
  laundry: { label: 'LAUNDRY', colour: 0xb05a78 },
};

function random(seed) {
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

function layOut(seed) {
  const R = random(seed);
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill('#'));
  const rooms = [], doors = [], ramps = [], windows = [];
  const fill = ([r0, c0, r1, c1], ch = '.') => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch; };
  const room = (type, at, extra = {}) => { fill(at); const it = { type, at, y: 0, top: 3.4, ...extra }; rooms.push(it); return it; };
  /** `into` is the room the door belongs to, `axis` the way you walk through it, `face` the corridor side: -1 north/west. */
  const door = (row, col, axis, into, face = 0) => { g[row][col] = '+'; doors.push({ row, col, axis, type: into.type, face }); };
  const put = (r, c, ch) => { if (g[r][c] === '.') g[r][c] = ch; };

  // ---- corridors
  const a = R.int(11, 13), b = R.int(30, 32);
  const north = [9, 1, 10, 43], south = [23, 1, 24, 43], west = [11, a, 22, a + 1], east = [11, b, 22, b + 1];
  for (const at of [north, south, west, east]) room('hall', at, { top: 3.3 });

  // ---- north side: theatre with a viewing gallery, scrub, intensive care, x-ray, sunken mortuary
  const w = [11, 5, 11, 4, 8]; // interiors, 39 with 4 walls between
  if (R.chance(0.5)) { w[0]++; w[2]--; } else if (R.chance(0.5)) { w[2]++; w[4]--; }
  let c = 1;
  const span = w.map((n) => { const s = [c, c + n - 1]; c += n + 1; return s; });
  const [th, sc, icu, xr, mo] = span;
  const theatre = room('theatre', [1, th[0], 7, th[1]], { top: 4.8 });
  for (let k = th[0]; k <= th[1]; k++) g[2][k] = '-';
  for (const k of th) { g[2][k] = '/'; ramps.push({ at: [2, k, 2, k], axis: 'row', from: 0.9, to: 0 }); }
  const gallery = { type: 'gallery', at: [1, th[0], 1, th[1]], y: 0.9, top: 4.8 };
  rooms.push(gallery);
  const tc = (th[0] + th[1]) >> 1;
  put(5, tc, '='); // operating table
  put(4, th[0], '='); put(7, th[1], '='); put(7, th[0], '=');
  const td = R.int(tc - 1, tc); door(8, td, 'ns', theatre, 1); door(8, td + 1, 'ns', theatre, 1);

  const scrub = room('scrub', [1, sc[0], 7, sc[1]]);
  door(R.int(4, 6), sc[0] - 1, 'ew', scrub); door(8, sc[0] + 2, 'ns', scrub, 1);
  for (const r of [2, 3]) put(r, sc[1], '=');

  const care = room('icu', [1, icu[0], 7, icu[1]], { top: 3.6 });
  for (let k = icu[0] + 1; k <= icu[1]; k += 3) { put(1, k, 'H'); if (k + 1 < icu[1]) { put(1, k + 1, '%'); put(2, k + 1, '%'); } }
  const ic = (icu[0] + icu[1]) >> 1;
  for (const k of [ic - 1, ic, ic + 1]) put(5, k, '=');
  door(8, icu[0] + 2, 'ns', care, 1); door(8, icu[1] - 2, 'ns', care, 1);
  door(R.int(5, 6), sc[1] + 1, 'ew', care);

  const xray = room('xray', [1, xr[0], 7, xr[1]]);
  put(2, xr[0] + 1, '='); put(5, xr[1], '%');
  door(R.int(3, 6), icu[1] + 1, 'ew', xray); door(8, xr[0] + 1, 'ns', xray, 1);

  const morgue = room('morgue', [1, mo[0], 7, mo[1]], { y: -0.8, top: 2.9 });
  for (const k of [mo[0] + 1, mo[1] - 1]) {
    g[7][k] = '/'; ramps.push({ at: [7, k, 7, k], axis: 'row', from: -0.8, to: 0 });
    door(8, k, 'ns', morgue, 1);
    const inner = k === mo[0] + 1 ? k + 1 : k - 1;
    g[7][inner] = '|';
    g[7][k === mo[0] + 1 ? mo[0] : mo[1]] = '=';
  }
  for (let k = mo[0] + 2; k <= mo[1] - 2; k += 3) { put(4, k, '='); }

  // ---- west: wards. One long ward, or two small ones
  const westEnd = a - 2;
  const headwall = (r, from, to) => { for (let k = from; k <= to; k++) put(r, k, '='); };
  if (R.chance(0.5)) {
    const long = room('ward', [12, 1, 21, westEnd]);
    for (let k = 2; k <= westEnd - 1; k += 3) { put(12, k, 'H'); put(12, k + 1, '%'); }
    headwall(16, 3, westEnd - 2);
    for (let k = 3; k <= westEnd - 2; k += 2) put(17, k, 'H');
    door(11, R.int(4, 6), 'ns', long, -1); door(22, R.int(3, 6), 'ns', long, 1);
    door(R.int(14, 15), a - 1, 'ew', long, 1); door(R.int(19, 20), a - 1, 'ew', long, 1);
  } else {
    const split = R.int(16, 17);
    const one = room('ward', [12, 1, split - 1, westEnd]), two = room('ward', [split + 1, 1, 21, westEnd]);
    for (const it of [one, two]) for (let k = 2; k <= westEnd - 1; k += 3) { put(it.at[0], k, 'H'); put(it.at[0], k + 1, '%'); }
    door(11, R.int(4, 6), 'ns', one, -1); door(R.int(13, split - 2), a - 1, 'ew', one, 1);
    door(split, R.int(3, 6), 'ns', two); door(22, R.int(3, 6), 'ns', two, 1); door(R.int(split + 2, 20), a - 1, 'ew', two, 1);
  }

  // ---- middle: nurses and generator, and a glazed courtyard you can see right across
  const cl = a + 3, cr = b - 2, mid = (cl + cr) >> 1;
  const flip = R.chance(0.5);
  const nr = flip ? [18, 21] : [12, 15], yr = flip ? [12, 16] : [17, 21];
  const nurses = room('nurses', [nr[0], cl, nr[1], cr]);
  const yard = room('courtyard', [yr[0], cl, yr[1], cr], { top: undefined });
  const gen = nr[0] + 1;
  g[gen][mid] = 'P';
  for (let k = mid - 3; k <= mid + 3; k++) if (k !== mid) put(nr[0] + 2 > nr[1] ? nr[1] : nr[0] + 2, k, '=');
  door(R.int(nr[0], nr[1]), a + 2, 'ew', nurses, -1); door(R.int(nr[0], nr[1]), b - 1, 'ew', nurses, 1);
  const party = flip ? 17 : 16, outer = flip ? 11 : 22, nOuter = flip ? 22 : 11;
  door(nOuter, cl + R.int(1, 3), 'ns', nurses, flip ? 1 : -1);
  const pane = (r, k, axis) => { g[r][k] = '='; windows.push({ row: r, col: k, axis }); };
  const gap = R.int(cl + 2, cr - 2);
  for (let k = cl; k <= cr; k++) { if (k === gap) door(party, k, 'ns', yard, flip ? 1 : -1); else if ((k - cl) % 4 !== 3) pane(party, k, 'ns'); }
  const gate = R.int(cl + 2, cr - 2);
  for (let k = cl; k <= cr; k++) { if (k === gate) door(outer, k, 'ns', yard, flip ? -1 : 1); else if ((k - cl) % 4 !== 1) pane(outer, k, 'ns'); }
  const sideDoor = R.int(yr[0] + 1, yr[1] - 1);
  for (let r = yr[0]; r <= yr[1]; r++) {
    if (r === sideDoor) { door(r, a + 2, 'ew', yard, -1); door(r, b - 1, 'ew', yard, 1); } else if (r !== yr[0]) { pane(r, a + 2, 'ew'); pane(r, b - 1, 'ew'); }
  }
  const tree = [yr[0] + 2, mid + R.int(-2, 2)];
  g[tree[0]][tree[1]] = 'T';
  put(yr[0] + 1, cl + 1, '='); put(yr[1] - 1, cr - 1, '=');

  // ---- east: four small rooms, and a staff passage behind them that joins the two long corridors
  const el = b + 3, er = 41, half = el + Math.floor((er - el) / 2);
  room('service', [11, 43, 22, 43], { top: 3.2 });
  const kinds = R.shuffle(['patient', 'patient', 'chapel', 'pharmacy']);
  const quarters = [[12, el, 16, half - 1], [12, half + 1, 16, er], [18, el, 21, half - 1], [18, half + 1, 21, er]];
  quarters.forEach((at, i) => {
    const it = room(kinds[i], at);
    const [r0, c0, r1, c1] = at;
    if (i % 2 === 0) door(R.int(r0 + 1, r1 - 1), b + 2, 'ew', it, -1); else door(R.int(r0 + 1, r1 - 1), 42, 'ew', it, 1);
    door(i < 2 ? 11 : 22, R.int(c0, c1), 'ns', it, i < 2 ? -1 : 1);
    if (it.type === 'patient') { put(r0, c0, 'H'); put(r1, c1, '='); }
    if (it.type === 'chapel') { put(r0, (c0 + c1) >> 1, '='); if (r1 - r0 > 3) put(r0 + 2, c0, '='); put(r1, c0, '='); }
    if (it.type === 'pharmacy') { for (let r = r0; r < r1; r += 2) put(r, c1, '%'); put(r1, c0, '='); }
  });

  // ---- south: records, reception, laundry. The two outer rooms trade places
  const lw = R.int(10, 12), rw = R.int(10, 12);
  const [leftKind, rightKind] = R.shuffle(['records', 'laundry']);
  const left = room(leftKind, [26, 1, 34, lw], { top: 3.6 });
  const right = room(rightKind, [26, 44 - rw, 34, 43], { top: 3.6 });
  const lob = [lw + 2, 42 - rw];
  const lobby = room('lobby', [26, lob[0], 34, lob[1]], { top: 4.8 });
  for (const it of [left, right]) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'records') for (let k = c0 + 1; k < c1; k += 3) { const hole = R.int(r0 + 3, r0 + 5); for (let r = r0 + 1; r < r1; r++) if (r !== hole) put(r, k, '%'); }
    else for (let r = r0 + 2; r <= r1 - 1; r += 3) { const hole = R.int(c0 + 2, c1 - 2); for (let k = c0 + 1; k < c1; k++) if (k !== hole && k !== hole + 1) put(r, k, '%'); }
    const wall = it === left ? c1 + 1 : c0 - 1;
    door(27, wall, 'ew', it, it === left ? 1 : -1); door(33, wall, 'ew', it, it === left ? 1 : -1);
    door(25, R.int(c0 + 2, c1 - 2), 'ns', it, -1);
  }
  const lc = (lob[0] + lob[1]) >> 1;
  for (let k = lc - 2; k <= lc + 2; k++) g[25][k] = '.'; // the lobby opens straight onto the corridor
  for (const k of [lob[0] + 2, lob[1] - 2]) door(25, k, 'ns', lobby, -1);
  for (let k = lc - 3; k <= lc + 3; k++) if (k !== lc + 3) put(28, k, '=');
  for (const r of [31, 33]) for (const k of [lob[0] + 2, lob[0] + 3, lob[0] + 4, lob[1] - 4, lob[1] - 3, lob[1] - 2]) put(r, k, '=');
  const xc = lc + R.int(-1, 1);
  g[35][xc] = 'X';
  g[32][xc] = 'S';

  // ---- everything small goes on floor that nothing else needs
  const at = (r, k) => g[r]?.[k] ?? '#';
  const nearDoor = (r, k) => STEP.some(([dr, dc]) => '+/X'.includes(at(r + dr, k + dc)));
  const inside = (it) => { const [r0, c0, r1, c1] = it.at; const out = []; for (let r = r0; r <= r1; r++) for (let k = c0; k <= c1; k++) if (g[r][k] === '.') out.push([r, k]); return out; };
  const by = (type) => rooms.filter((it) => it.type === type);
  const drop = (ch, it, test = () => true) => {
    const spots = R.shuffle(inside(it)).filter(([r, k]) => !nearDoor(r, k) && !fronts.has(`${r},${k}`) && test(r, k));
    if (!spots.length) return false;
    const [r, k] = spots[0]; g[r][k] = ch; return true;
  };

  // Lockers: a wall cell with open floor in front and nothing but wall around the rest.
  const lockers = [], fronts = new Set();
  const locker = (it) => {
    const spots = [];
    for (const [r, k] of inside(it)) for (const [dr, dc] of STEP) {
      const wr = r - dr, wc = k - dc; // the locker sits behind this floor cell and faces along (dr, dc)
      if (at(wr, wc) !== '#' || wr < 0 || wc < 0) continue;
      const sides = dr ? [[wr, wc - 1], [wr, wc + 1]] : [[wr - 1, wc], [wr + 1, wc]];
      if (sides.some(([sr, sc2]) => at(sr, sc2) !== '#') || nearDoor(r, k)) continue;
      if (lockers.some(([lr, lcol]) => Math.hypot(lr - wr, lcol - wc) < 5)) continue;
      spots.push([wr, wc, LOCKER[`${dr},${dc}`], r, k]);
    }
    if (!spots.length) return;
    const [r, k, ch, fr, fc] = R.pick(spots); g[r][k] = ch; lockers.push([r, k]); fronts.add(`${fr},${fc}`);
  };
  const halls = by('hall');
  for (const it of [scrub, care, morgue, nurses, lobby, lobby, left, right, ...by('ward'), halls[0], halls[1], by('patient')[0], theatre]) locker(it);

  // Lamps. Eight, as before: each one casts shadows, and shadow maps are the scarce thing.
  const lamp = (it, r, k) => { const spots = inside(it).sort((p, q) => Math.hypot(p[0] - r, p[1] - k) - Math.hypot(q[0] - r, q[1] - k)); if (spots.length) g[spots[0][0]][spots[0][1]] = '*'; };
  const centre = (it) => [(it.at[0] + it.at[2]) / 2, (it.at[1] + it.at[3]) / 2];
  lamp(halls[0], 9, 9); lamp(halls[0], 10, 36); lamp(halls[1], 23, a + 6);
  lamp(theatre, 6, tc); lamp(care, ...centre(care)); lamp(nurses, nr[0], mid + 2); lamp(by('ward')[0], 14, 5); lamp(lobby, 30, lc);

  // Fuse cabinets hang on a plain wall: the first wall the game finds, looking north, south, west, east.
  const onWall = (r, k) => STEP.some(([dr, dc]) => at(r + dr, k + dc) === '#');
  let cabinets = 0;
  for (const it of [theatre, morgue, left, right, ...by('ward').slice(-1), by('pharmacy')[0], care, by('patient')[1]]) if (drop('F', it, onWall)) cabinets++;
  let far = null; // the monster starts in the north corridor, on the far side from its nearest door to reception
  const mc = R.pick([4, 5, 38, 39]);
  for (const [r, k] of inside(halls[0])) if (!nearDoor(r, k) && (!far || Math.abs(k - mc) < Math.abs(far[1] - mc))) far = [r, k];
  g[far[0]][far[1]] = 'M';

  const many = (ch, list) => { for (const it of list) drop(ch, it); };
  many('B', [halls[0], halls[1], by('patient')[0], left, right, scrub, morgue]);
  many('O', [lobby, lobby, halls[1], halls[2], halls[3], yard, right, care, by('chapel')[0]]);
  many('A', [by('pharmacy')[0], theatre]);
  many('N', [by('chapel')[0], left]);
  many('C', [right, lobby]);

  return { R, g, rooms, doors, ramps, windows, a, b, lc, xc, tree, th, gallery, cabinets, lockers: lockers.length, lob, sideDoor, yard };
}

/** Swaps east and west, which doubles the number of hospitals. */
function mirror(p) {
  const m = (k) => COLS - 1 - k, swap = { '<': '>', '>': '<' };
  const box = ([r0, c0, r1, c1]) => [r0, m(c1), r1, m(c0)];
  p.g = p.g.map((row) => row.map((ch) => swap[ch] ?? ch).reverse());
  for (const it of [...p.rooms, ...p.ramps]) it.at = box(it.at);
  for (const d of p.doors) { d.col = m(d.col); if (d.axis === 'ew') d.face = -d.face; }
  for (const it of p.windows) it.col = m(it.col);
  p.tree[1] = m(p.tree[1]);
}

function walk(g) {
  const start = []; g.forEach((row, r) => row.forEach((ch, k) => { if (ch === 'S') start.push(r, k); }));
  const seen = new Map([[start.join(), 0]]), queue = [start];
  for (const [r, k] of queue) for (const [dr, dc] of STEP) {
    const key = `${r + dr},${k + dc}`;
    if (seen.has(key) || SOLID.includes(g[r + dr]?.[k + dc] ?? '#')) continue;
    seen.set(key, seen.get(`${r},${k}`) + 1); queue.push([r + dr, k + dc]);
  }
  return seen;
}

/** Shortest walk between two cells, for painting a line on the floor. */
function route(g, from, to) {
  const back = new Map([[from.join(), null]]), queue = [from];
  for (const at of queue) {
    if (at[0] === to[0] && at[1] === to[1]) break;
    for (const [dr, dc] of STEP) {
      const next = [at[0] + dr, at[1] + dc];
      if (back.has(next.join()) || SOLID.includes(g[next[0]]?.[next[1]] ?? '#')) continue;
      back.set(next.join(), at); queue.push(next);
    }
  }
  const path = [];
  for (let at = to; at; at = back.get(at.join())) path.unshift(at);
  return path;
}

/** What is wrong with a plan, or an empty list. */
function faults(p) {
  const out = [], seen = walk(p.g);
  p.g.forEach((row, r) => row.forEach((ch, k) => { if (!SOLID.includes(ch) && !seen.has(`${r},${k}`)) out.push(`cut off at ${r},${k}`); }));
  if (p.cabinets < 6) out.push('too few cabinets');
  if (p.lockers < 9) out.push('too few lockers');
  for (const ch of 'SMXP') if (p.g.flat().filter((v) => v === ch).length !== 1) out.push(`not one ${ch}`);
  if (p.g.flat().filter((v) => v === '*').length !== 8) out.push('lamps');
  // Every room needs two ways out, or the monster can bottle someone up inside it.
  for (const it of p.rooms) {
    if (['hall', 'service', 'gallery'].includes(it.type)) continue;
    const [r0, c0, r1, c1] = it.at;
    const ways = p.doors.filter((d) => d.row >= r0 - 1 && d.row <= r1 + 1 && d.col >= c0 - 1 && d.col <= c1 + 1).length;
    if (ways < 2) out.push(`${it.type} has one way out`);
  }
  return out;
}

const SCRAWLS = [
  ['lobby', 'NO POWER\nNO DOOR'], ['hall', 'IT PACES\nTHE WARDS'], ['hall', 'FOLLOW\nTHE LINES'], ['theatre', 'STILL\nAWAKE'],
  ['morgue', 'ONE DRAWER\nIS EMPTY'], ['nurses', '3 FUSES'], ['ward', 'HOLD\nSTILL'], ['service', 'RED LIGHT\nIT IS NEAR'], ['records', 'NO SUCH\nPATIENT'],
];

export function generateMercyWard(seed = 1) {
  let p, tries = 0, problems;
  do {
    p = layOut((seed * 7919 + tries * 104729) >>> 0);
    problems = faults(p);
  } while (problems.length && ++tries < 60);
  if (problems.length) throw new Error(`Mercy Ward seed ${seed}: ${problems.join(', ')}`);
  if (p.R.chance(0.5)) mirror(p);
  const { g, rooms, doors, R } = p;
  const free = (it) => { const [r0, c0, r1, c1] = it.at, out = []; for (let r = r0; r <= r1; r++) for (let k = c0; k <= c1; k++) if (g[r][k] === '.') out.push([r, k]); return R.shuffle(out); };
  const first = (type) => rooms.find((it) => it.type === type);
  const spot = (type, n = 0) => free(first(type))[n];

  const taken = new Set();
  const scrawls = [];
  for (const [type, text] of SCRAWLS) {
    const options = R.shuffle(rooms.filter((it) => it.type === type)).flatMap((it) => free(it).flatMap(([r, k]) => STEP.map((s) => [r, k, s])))
      .filter(([r, k, [dr, dc]]) => g[r + dr][k + dc] === '#' && !taken.has(`${r},${k}`) && !scrawls.some((s) => Math.hypot(s[0] - r, s[1] - k) < 4));
    if (!options.length) continue;
    const [r, k, side] = options[0];
    taken.add(`${r},${k}`); scrawls.push([r, k, side, text]);
  }
  const smears = ['hall', 'theatre', 'ward', 'service', 'lobby'].map((type) => { const [r, k] = spot(type); return [k * 2 + 1, r * 2 + 1, R.next() * 1.2 - 0.6]; });

  // One painted line per main department, from reception to its door.
  const find = (ch) => { for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) if (g[r][k] === ch) return [r, k]; return null; };
  const start = find('S');
  const lines = Object.entries(DEPARTMENTS).filter(([, d]) => d.line).map(([type]) => {
    const paths = doors.filter((d) => d.type === type && d.face).map((d) => route(g, start, [d.row, d.col]));
    return { type, path: paths.sort((x, y) => x.length - y.length)[0] };
  });

  const surfaces = {
    hall: ['wardVinyl', 'wardCorridor'], service: ['wardConcrete', 'wardConcreteWall'], theatre: ['theatreFloor', 'theatreWall'], gallery: ['wardConcrete', 'theatreWall'],
    scrub: ['theatreFloor', 'theatreWall'], icu: ['wardVinyl', 'wardIcu'], xray: ['wardVinyl', 'wardXray'], morgue: ['morgueFloor', 'morgueWall'],
    ward: ['wardVinyl', 'wardRoom'], nurses: ['wardVinyl', 'wardRoom'], courtyard: ['wardMoss', 'wardBrick'], patient: ['wardVinyl', 'wardRoom'],
    chapel: ['planks', 'wardChapel'], pharmacy: ['wardVinyl', 'wardRoom'], records: ['wardConcrete', 'wardRecords'], lobby: ['wardTerrazzo', 'wardLobby'], laundry: ['theatreFloor', 'wardLaundry'],
  };
  const zones = [{ at: [0, 0, ROWS - 1, COLS - 1], y: 0, top: 3.3, floor: 'wardVinyl', wall: 'wardCorridor', ceiling: 'wardCeiling', outer: 'wardBrick', outerTop: 7 }];
  for (const it of rooms) {
    const [floor, wall] = surfaces[it.type];
    zones.push({ at: it.at, y: it.y, top: it.top, floor, wall, ceiling: 'wardCeiling', outer: 'wardBrick', outerTop: 7, skirt: 'wardConcreteWall', steps: 'wardConcrete', lamp: 3.3, grain: floor === 'planks' });
  }

  const [vr, vc] = [33, start[1] + (start[1] > COLS / 2 ? -3 : 3)];
  return {
    id: 'hospital',
    name: 'Mercy Ward',
    description: 'A condemned hospital around a glazed courtyard. Follow the coloured lines on the floor, watch the call lights over the doors, and never trust the lifts.',
    generatorHint: 'The generator is behind the nurses station at the ward centre. Follow the yellow line.',
    theme: { style: 'hospital', wallHeight: 3.4, lamp: 0xd4e8d0, ambient: 0x7a9488, fog: 0x101c1a, fogDensity: 0.034, ambience: { drone: 44, draught: 240, gain: 0.045 } },
    startYaw: 0,
    title: { row: 23, col: 4 },
    seed, scrawls, smears, zones, ramps: p.ramps, rooms, doors, windows: p.windows, lines, tree: p.tree,
    // Declared per mission, which is the shape modeAnchors.js reads. Anything left out is spread automatically.
    anchors: {
      keycard: { keycard: spot('morgue'), notes: [spot('records'), spot('theatre'), spot('ward')] },
      radio: { radio: spot('laundry'), cradle: spot('icu') },
      rescue: { survivor: spot('morgue', 1) },
      getaway: { keys: spot('records', 1), fuel: [spot('laundry', 1), spot('service', 1)], vehicle: '.B O'.includes(g[vr][vc]) ? [vr, vc] : spot('lobby') },
      evidence: { camera: spot('ward', 1), anomalies: [spot('theatre', 1), spot('morgue', 2), spot('chapel'), spot('courtyard'), spot('xray')] },
      beacons: { beacons: [spot('courtyard', 1), spot('theatre', 2), spot('laundry', 2)] },
      supply: { medicine: [spot('pharmacy'), spot('icu', 1), spot('morgue', 3), spot('ward', 2)] },
      lockdown: { breakers: [spot('service', 2), spot('xray', 1)] },
    },
    grid: g.map((row) => row.join('')),
  };
}
