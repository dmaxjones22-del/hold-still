// Builds Mercy Ward from a seed: four storeys round one courtyard. The same seed always gives the same hospital, so co-op
// players must share one. The bones stay put (a ring of corridors on every floor, six staircases, the courtyard well and
// the balcony over reception); departments, furniture, doors, lockers and items move. No Three.js here.
import { floorProblems } from './floors.js';
import { Plan, STEP } from './plan.js';
import { mirrorAll, stackMaps, stairs, walkStack, well } from './stack.js';

export const ROWS = 38;
export const COLS = 52;
const RISE = 4, TOP = 3.3;

/** Colours double as wayfinding: the stripe on the corridor floor, the door frame and the sign all match. */
export const DEPARTMENTS = {
  theatre: { label: 'THEATRE', colour: 0x3f9c86, line: true }, scrub: { label: 'SCRUB', colour: 0x3f9c86 }, anaesthetics: { label: 'ANAESTHETICS', colour: 0x3f9c86 },
  icu: { label: 'INTENSIVE CARE', colour: 0x3d7fb5, line: true }, emergency: { label: 'EMERGENCY', colour: 0xb8402e, line: true }, xray: { label: 'X-RAY', colour: 0x8a78c0 },
  morgue: { label: 'MORTUARY', colour: 0x8e9aa0, line: true }, ward: { label: 'WARD', colour: 0x5f9a5a }, patient: { label: 'PRIVATE', colour: 0x5f9a5a },
  nurses: { label: 'NURSES', colour: 0x3d7fb5 }, triage: { label: 'TRIAGE', colour: 0xb8402e }, courtyard: { label: 'COURTYARD', colour: 0x5f8a50 },
  chapel: { label: 'CHAPEL', colour: 0x9a6a3a }, pharmacy: { label: 'PHARMACY', colour: 0x3a9a5a }, records: { label: 'RECORDS', colour: 0xa87838 }, lobby: { label: 'RECEPTION', colour: 0xb05a3a },
  laundry: { label: 'LAUNDRY', colour: 0xb05a78 }, kitchen: { label: 'KITCHEN', colour: 0xa87838 }, canteen: { label: 'CANTEEN', colour: 0xa87838 }, switch: { label: 'GENERATOR', colour: 0xd0a030, line: true },
  boiler: { label: 'BOILERS', colour: 0xd0a030 }, workshop: { label: 'WORKSHOP', colour: 0x7a7a72 }, bedstore: { label: 'BED STORE', colour: 0x7a7a72 }, stores: { label: 'STORES', colour: 0x7a7a72 },
  office: { label: 'OFFICE', colour: 0x7a7a72 }, playroom: { label: 'CHILDREN', colour: 0xd0a030 }, balcony: { label: 'BALCONY', colour: 0xb05a3a },
  plant: { label: 'PLANT ROOM', colour: 0x7a7a72 }, lifts: { label: 'LIFT MOTORS', colour: 0x7a7a72 }, solarium: { label: 'SOLARIUM', colour: 0x5f8a50 },
};

const NORTH = [9, 1, 10, 50], SOUTH = [25, 1, 26, 50], WEST = [11, 12, 24, 13], EAST = [11, 38, 24, 39];
const YARD = [17, 15, 23, 36], STRIP = [12, 15, 15, 36], WEST_STAIR = [12, 9, 18, 10], EAST_STAIR = [12, 41, 18, 42], NORTH_STAIR = [6, 22, 7, 28], SOUTH_STAIR = [28, 4, 29, 10];
const STAIR_SKIN = { floor: 'wardConcrete', wall: 'wardConcreteWall', ceiling: 'wardCeiling', steps: 'wardConcrete', skirt: 'wardConcreteWall', outer: 'wardBrick', outerTop: 3 };

/** A door, with the side its sign hangs on: -1 north or west, 1 south or east, 0 for none. */
function door(p, row, col, axis, type, face = 0) { p.door(row, col, axis, type); p.doors.at(-1).face = face; }

/** Doors from a room out to the corridor on one of its sides. */
function out(p, it, side, n = 1) {
  const [r0, c0, r1, c1] = it.at, [dr, dc] = STEP['nswe'.indexOf(side)], spots = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (r + dr >= r0 && r + dr <= r1 && c + dc >= c0 && c + dc <= c1) continue;
    const [a, b] = [r + dr, c + dc], ends = dr ? [[a, b - 1], [a, b + 1]] : [[a - 1, b], [a + 1, b]];
    if (p.at(r, c) === '.' && p.at(a, b) === '#' && p.at(a + dr, b + dc) === '.' && ends.every(([y, x]) => p.at(y, x) === '#')) spots.push([a, b]);
  }
  const chosen = [];
  for (const [a, b] of p.R.shuffle(spots)) {
    if (chosen.length >= n) break;
    if (chosen.some(([y, x]) => Math.hypot(y - a, x - b) < 4)) continue;
    chosen.push([a, b]);
    door(p, a, b, dr ? 'ns' : 'ew', it.type, dr || dc);
  }
}

/** Splits a stretch of columns into rooms with one wall between, each open to the corridor and to its neighbours. */
function row(p, [r0, c0, r1], list, side) {
  let c = c0;
  const rooms = list.map(([type, width, extra]) => { const it = p.room(type, [r0, c, r1, c + width - 1], { top: TOP, ...extra }); c += width + 1; return it; });
  for (const it of rooms) out(p, it, side, it.at[3] - it.at[1] > 10 ? 2 : 1);
  for (let i = 1; i < rooms.length; i++) p.connect([rooms[i - 1], rooms[i]], 1);
  return rooms;
}

/** Fills a room by what it is for. Everything goes through `block`, which refuses to close off a way through. */
function furnish(p, it) {
  const [r0, c0, r1, c1] = it.at, { R } = p, put = (r, c, ch) => p.block(r, c, ch);
  const shelves = (gap = 3) => { for (let c = c0 + 1; c < c1; c += gap) { const hole = R.int(r0 + 2, Math.max(r0 + 2, r1 - 2)); for (let r = r0 + 1; r < r1; r++) if (r !== hole) put(r, c, '%'); } };
  const tables = (dr, dc, ch = '=') => { for (let r = r0 + 1; r < r1; r += dr) for (let c = c0 + 1 + ((r >> 1) % 2); c < c1; c += dc) put(r, c, ch); };
  const beds = () => {
    for (let c = c0 + 1; c <= c1; c += 3) { if (put(r0, c, 'H')) put(r0, c + 1, '%'); if (r1 - r0 >= 4 && put(r1, c, 'H')) put(r1, c + 1, '%'); }
    // Deep wards have a low wall down the middle with beds against both sides of it.
    if (r1 - r0 >= 5) { const m = (r0 + r1) >> 1; for (let c = c0 + 2; c < c1 - 1; c++) if ((c - c0) % 6 !== 5) { put(m, c, '='); if ((c - c0) % 3 === 0) { put(m - 1, c, 'H'); if (r1 - r0 >= 7) put(m + 1, c, 'H'); } } }
  };
  ({
    ward: beds, patient: () => { put(r0, c0 + 1, 'H'); put(r1, c1, '='); if (c1 - c0 > 6) { put(r0, c1 - 1, 'H'); put(r0, c1 - 3, '%'); } },
    icu: () => { beds(); const c = (c0 + c1) >> 1, r = (r0 + r1) >> 1; for (const k of [-2, -1, 0, 1]) put(r, c + k, '='); },
    emergency: () => { for (let c = c0 + 1; c <= c1; c += 3) { put(r0, c, 'H'); put(r0, c + 1, '%'); put(r0 + 1, c + 1, '%'); } put(r1 - 1, c0 + 2, '='); put(r1 - 1, c0 + 3, '='); },
    morgue: () => { for (let r = r0 + 1; r < r1; r += 2) for (let c = c0 + 1 + (r % 4 ? 1 : 0); c < c1; c += 3) put(r, c, r === r0 + 1 && c % 2 ? '%' : '='); },
    laundry: () => { for (let r = r0 + 2; r < r1; r += 2) { const hole = R.int(c0 + 2, c1 - 2); for (let c = c0 + 1; c < c1; c++) if (c !== hole && c !== hole + 1) put(r, c, '%'); } },
    kitchen: () => { for (let c = c0 + 3; c < c1 - 2; c++) if (c % 5) { put(r0 + 2, c, '='); put(r0 + 4, c, '='); } for (let c = c0 + 2; c < c1 - 2; c += 2) put(r0, c, c % 4 ? '=' : '%'); put(r0, c1, '%'); put(r0, c1 - 1, '%'); put(r1, c0, '%'); },
    canteen: () => { for (let c = c0 + 1; c < c1; c++) if (c % 4) put(r0 + 1, c, '='); for (let c = c0 + 1; c < c1; c += 3) put(r0 + 4, c, '='); },
    records: () => shelves(3), stores: () => shelves(4), pharmacy: () => { shelves(3); put(r1, c0, '='); },
    boiler: () => { for (let c = c0 + 2; c < c1 - 1; c += 5) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) if (p.at(r0 + 2 + a, c + b) === '.') p.set(r0 + 2 + a, c + b, '%'); for (let c = c0 + 5; c < c1; c += 5) put(r1 - 1, c, '='); },
    switch: () => { const c = (c0 + c1) >> 1; p.set(r0 + 1, c, 'P'); p.keep.add(`${r0 + 2},${c}`); for (const k of [-6, -5, -4, 4, 5, 6]) put(r0 + 2, c + k, '='); put(r0, c - 9, '%'); put(r0, c + 9, '%'); },
    workshop: () => { put(r0, c0, '='); put(r0, c0 + 1, '='); put(r0 + 2, c0 + 4, '='); put(r1, c1, '%'); },
    bedstore: () => { for (let r = r0; r <= r1; r += 2) for (let c = c0 + 1; c <= c1; c += 3) if (R.chance(0.75)) put(r, c, 'H'); },
    office: () => { put(r0 + 1, c0 + 1, '='); put(r0 + 1, c0 + 2, '='); put(r1, c1, '%'); put(r0, c1, '%'); },
    chapel: () => { put(r0, (c0 + c1) >> 1, '='); for (let r = r0 + 2; r < r1; r++) for (const c of [c0 + 1, c0 + 2, c1 - 1]) if ((r - r0) % 2 === 0) put(r, c, '='); },
    playroom: () => { tables(2, 4); put(r0, c1, '%'); for (let c = c0 + 2; c < c1; c += 5) put(r0 + 4, c, '%'); }, scrub: () => { for (let r = r0; r < r0 + 3; r++) put(r, c1, '='); }, anaesthetics: () => { put(r0, c0 + 3, '%'); put(r0, c0 + 4, '%'); put(r1, c0 + 6, '='); },
    xray: () => { put(r0 + 2, c0 + 2, '='); put(r0 + 4, c1 - 1, '%'); put(r0 + 5, c1 - 1, '%'); put(r0 + 4, c0 + 2, '='); put(r0, c1 - 1, '%'); put(r0 + 2, c1 - 2, '='); },
    theatre: () => { const c = (c0 + c1) >> 1; it.table = [r0 + 4, c]; put(r0 + 4, c, '='); for (const [dr, dc, ch] of [[-1, -3, '='], [1, -3, '='], [0, 3, '='], [-2, 0, '='], [2, 2, '%'], [-2, 4, '%'], [2, -4, '%']]) put(r0 + 4 + dr, c + dc, ch); for (let k = c0; k <= c1; k += 2) put(r0, k, k % 4 ? '=' : '%'); put(r1, c1, '='); put(r1, c0, '='); },
    nurses: () => { const c = (c0 + c1) >> 1; for (let k = -5; k <= 5; k++) if (k) put(r0 + 1, c + k, '='); put(r1, c0, '%'); put(r1, c1, '%'); },
    triage: () => { for (let c = c0 + 2; c < c1; c += 4) { put(r0, c, 'H'); put(r0, c + 1, '%'); } for (let c = c0 + 4; c < c1; c += 4) put(r1 - 1, c, '='); },
    plant: () => { tables(2, 3, '%'); }, lifts: () => { for (let c = c0 + 2; c < c1; c += 4) { put(r0 + 1, c, '%'); put(r0 + 3, c, '='); } }, solarium: () => { tables(2, 3); for (let c = c0; c <= c1; c += 4) put(r0, c, 'T'); },
  })[it.type]?.();
}

function build(seed) {
  const plans = ['basement', 'ground', 'wards', 'roof'].map((name, i) => Object.assign(new Plan((seed + i * 65537) >>> 0, ROWS, COLS), { name }));
  const [basement, ground, wards, roof] = plans, { R } = ground;

  for (const p of [basement, ground, wards]) for (const at of [NORTH, SOUTH, WEST, EAST]) p.room(p === basement ? 'service' : 'hall', [...at], { top: p === basement ? 3 : TOP });

  // The roof is open floor, so its huts and stair heads are walls put up on it.
  roof.room('roof', [1, 1, ROWS - 2, COLS - 2], { top: undefined });
  const hut = (type, [r0, c0, r1, c1], extra) => { for (let r = r0 - 1; r <= r1 + 1; r++) for (let c = c0 - 1; c <= c1 + 1; c++) roof.set(r, c, '#'); return roof.room(type, [r0, c0, r1, c1], { top: 3, ...extra }); };
  const huts = [hut('plant', [3, 5, 7, 15]), hut('lifts', [3, 31, 7, 42]), hut('solarium', [28, 27, 33, 44])];

  const steep = { rise: RISE, top: TOP, skin: STAIR_SKIN };
  const flight = (lower, upper, at, axis, wall, face, top = TOP) => {
    const up = R.chance(0.5) ? 1 : -1, near = (end) => { const low = (end === 'lower') === (up > 0); return axis === 'row' ? [low ? at[0] : at[2], wall, 'ew'] : [wall, low ? at[1] : at[3], 'ns']; };
    stairs(lower, upper, { ...steep, top, at: [...at], axis, up, exits: { lower: near('lower'), upper: near('upper') } });
    for (const p of [lower, upper]) p.doors.at(-1).face = face;
  };
  flight(basement, ground, WEST_STAIR, 'row', 11, 1); flight(basement, ground, EAST_STAIR, 'row', 40, -1);
  flight(ground, wards, NORTH_STAIR, 'col', 8, 1); flight(ground, wards, SOUTH_STAIR, 'col', 27, -1);
  flight(wards, roof, WEST_STAIR, 'row', 11, 1, 3); flight(wards, roof, EAST_STAIR, 'row', 40, -1, 3);

  /** The rooms behind the two side staircases, the same shape on every floor. */
  const sides = (p, [wa, wb, ea, eb]) => {
    for (const [far, near, a, b, hall] of [[[12, 1, 18, 7], [20, 1, 23, 10], wa, wb, 'e'], [[12, 44, 18, 50], [20, 41, 23, 50], ea, eb, 'w']]) {
      const back = p.room(a, far, { top: TOP }), front = p.room(b, near, { top: TOP });
      out(p, back, 'n'); out(p, front, hall); out(p, front, 's'); p.connect([back, front], 1);
    }
  };

  // ---- basement
  row(basement, [1, 1, 7], R.shuffle([['morgue', 13], ['laundry', 12], ['kitchen', 13], ['stores', 9]]), 's');
  sides(basement, R.shuffle(['office', 'bedstore', 'morgue', 'stores']));
  const power = basement.room('workshop', [...STRIP], { top: TOP }), boiler = basement.room('boiler', [...YARD], { top: TOP });
  for (const it of [power, boiler]) { out(basement, it, 'w'); out(basement, it, 'e'); }
  out(basement, power, 'n', 2); out(basement, boiler, 's', 2); basement.connect([power, boiler], 1);
  row(basement, [28, 1, 36], [['records', 15], ['bedstore', 18], ['stores', 15]], 'n');

  // ---- ground floor
  const [g1, g2] = R.shuffle([['xray', 9], ['pharmacy', 9]]);
  row(ground, [1, 1, 7], [['emergency', 9], g1].sort(() => R.next() - 0.5), 's'); row(ground, [1, 31, 7], [['canteen', 10], g2], 's');
  const back = ground.room('office', [1, 21, 4, 29], { top: TOP });
  for (const c of [20, 30]) door(ground, R.int(2, 3), c, 'ew', 'office');
  sides(ground, R.shuffle(['chapel', 'patient', 'office', 'patient']));
  const triage = ground.room('switch', [...STRIP], { top: TOP });
  out(ground, triage, 'w'); out(ground, triage, 'e'); out(ground, triage, 'n', 2);
  const yard = ground.room('courtyard', [...YARD], { top: undefined, zone: { outerTop: RISE } });
  const archive = ground.room('records', [31, 1, 36, 15], { top: TOP }); ground.fill([28, 13, 30, 15]); ground.rooms.push({ type: 'records', at: [28, 13, 30, 15], top: TOP });
  door(ground, 27, 14, 'ns', 'records', -1);
  const lobby = ground.room('lobby', [28, 17, 36, 34], { top: TOP });
  door(ground, R.int(32, 35), 16, 'ew', 'records', 1);
  const kids = ground.room('playroom', [28, 36, 36, 50], { top: TOP });
  out(ground, kids, 'n', 2); door(ground, R.int(30, 34), 35, 'ew', 'playroom', -1);
  for (const c of [24, 25, 26, 27]) ground.set(27, c, '.'); // reception opens straight onto the corridor
  door(ground, 27, 19, 'ns', 'lobby', -1); door(ground, 27, 32, 'ns', 'lobby', -1);
  for (let c = 22; c <= 28; c++) ground.set(30, c, '=');
  for (const r of [33, 35]) for (const c of [18, 19, 20, 31, 32, 33]) ground.set(r, c, '=');
  const xc = 25 + R.int(-1, 1);
  ground.set(ROWS - 1, xc, 'X'); ground.set(33, xc, 'S'); for (const r of [34, 35, 36]) ground.keep.add(`${r},${xc}`);

  // ---- wards
  const [th, sc] = R.chance(0.5) ? [0, 1] : [1, 0], theatreRow = [['theatre', 12], ['scrub', 6]];
  row(wards, [1, 1, 7], [theatreRow[th], theatreRow[sc]], 's'); row(wards, [1, 31, 7], [['icu', 20]], 's');
  wards.room('anaesthetics', [1, 21, 4, 29], { top: TOP });
  for (const c of [20, 30]) door(wards, R.int(2, 3), c, 'ew', 'anaesthetics');
  sides(wards, ['ward', 'patient', 'ward', 'patient']);
  const nurses = wards.room('nurses', [...STRIP], { top: TOP });
  out(wards, nurses, 'w'); out(wards, nurses, 'e'); out(wards, nurses, 'n', 2);
  wards.room('ward', [31, 1, 36, 15], { top: TOP }); wards.fill([28, 13, 30, 15]); wards.rooms.push({ type: 'ward', at: [28, 13, 30, 15], top: TOP });
  door(wards, 27, 14, 'ns', 'ward', -1);
  const balcony = wards.room('balcony', [28, 17, 36, 34], { top: TOP });
  for (const c of [20, 25, 30]) door(wards, 27, c, 'ns', 'balcony', -1);
  door(wards, 36, 16, 'ew', 'ward', 1);
  const long = wards.room('ward', [28, 36, 36, 50], { top: TOP });
  out(wards, long, 'n', 2); door(wards, 29, 35, 'ew', 'ward', -1);

  // ---- the courtyard goes up through the roof, and reception through the ward floor
  well(ground, wards, YARD, RISE, { sky: true }); wards.rooms.push({ type: 'well', at: [...YARD], top: undefined, zone: { outerTop: RISE } });
  well(wards, roof, YARD, RISE, { sky: true });
  well(ground, wards, [31, 20, 35, 31], RISE); wards.rooms.push({ type: 'hole', at: [31, 20, 35, 31], top: TOP });
  const glaze = (p, doors) => {
    const [r0, c0, r1, c1] = YARD, edge = [];
    for (let c = c0; c <= c1; c++) edge.push([r0 - 1, c, 'ns', c - c0, 'n'], [r1 + 1, c, 'ns', c - c0, 's']);
    for (let r = r0; r <= r1; r++) edge.push([r, c0 - 1, 'ew', r - r0 + 1, 'w'], [r, c1 + 1, 'ew', r - r0 + 1, 'e']);
    for (const side of doors ? 'nswe' : '') {
      const [r, c, axis] = p.R.pick(edge.filter((q) => q[4] === side && q[3] > 1 && q[3] < (axis2(q) ? 20 : 6)));
      door(p, r, c, axis, 'courtyard', side === 'n' || side === 'w' ? -1 : 1);
    }
    for (const [r, c, axis, n] of edge) if (p.at(r, c) === '#' && n % 4 !== 3 && !STEP.some(([a, b]) => p.at(r + a, c + b) === '+')) p.window(r, c, axis);
  };
  const axis2 = (q) => q[2] === 'ns';
  glaze(ground, true); glaze(wards, false);
  ground.extra.tree = [[20, 25 + R.int(-5, 5)]]; ground.set(...ground.extra.tree[0], 'T');
  for (const [r, c] of [[18, 17], [18, 34], [22, 17], [22, 34], [19, 21], [21, 30]]) ground.block(r, c, '=');

  // ---- the roof's huts, and what stands about up there
  for (const it of huts) { const sidesOut = it.type === 'solarium' ? 'nwe' : 'swe'; for (const s of sidesOut) out(roof, it, s); }
  {
    const [r0, c0, r1, c1] = huts[2].at;
    for (let c = c0; c <= c1; c++) for (const r of [r0 - 1, r1 + 1]) if (roof.at(r, c) === '#' && c % 4) roof.window(r, c, 'ns');
    for (let r = r0; r <= r1; r++) for (const c of [c0 - 1, c1 + 1]) if (roof.at(r, c) === '#' && r % 3) roof.window(r, c, 'ew');
  }
  for (const p of plans) for (const it of [...p.rooms]) furnish(p, it);
  for (let i = 0; i < 34; i++) roof.drop('=', 'roof', { solid: true });
  for (let i = 0; i < 24; i++) roof.drop('%', 'roof', { solid: true });
  for (let i = 0; i < 9; i++) lobby.top && ground.drop(i % 3 ? '=' : '%', 'lobby', { solid: true, test: (r, c) => Math.abs(c - xc) > 1 });
  for (let i = 0; i < 12; i++) wards.drop(i % 4 ? '=' : '%', 'balcony', { solid: true });
  for (const p of [basement, ground, wards]) for (let i = 0; i < 14; i++) p.drop('=', p === basement ? 'service' : 'hall', { solid: true, test: (r, c) => p.onWall(r, c) });

  // ---- lights first, so they get the middle of the room. Only one storey is lit at a time: five each is plenty.
  const under = ground.extra.open.filter(([r]) => r >= 31).map(([r, c]) => `${r},${c}`).filter((k) => !ground.keep.has(k));
  for (const k of under) ground.keep.add(k);
  basement.lamp('service', 9, 8); basement.lamp('service', 26, 42); basement.lamp(power, 14, 26); basement.lamp(boiler); basement.lamp('morgue');
  ground.lamp('hall', 10, 38); ground.lamp('hall', 25, 9); ground.lamp(triage, 14, 20); ground.lamp(lobby, 29, 26); ground.lamp('emergency');
  wards.lamp('theatre', 4, 6); wards.lamp('icu', 5, 41); wards.lamp(nurses, 14, 30); wards.lamp('hall', 25, 25); wards.lamp(long, 32, 43);
  roof.lamp('roof', 10, 11); roof.lamp('roof', 24, 40); roof.lamp('solarium'); roof.lamp('plant');
  for (const k of under) ground.keep.delete(k);

  // ---- hiding places, fuses and things to pick up, shared out over all four floors
  const lockers = [[basement, ['service', 'morgue', 'laundry', 'boiler', 'workshop', 'stores', 'workshop']], [ground, ['switch', 'hall', 'hall', 'emergency', 'lobby', 'records', 'chapel', 'canteen']], [wards, ['hall', 'hall', 'icu', 'theatre', 'ward', 'nurses', 'balcony']], [roof, ['plant', 'lifts', 'roof']]];
  for (const [p, places] of lockers) for (const place of places) p.locker(place);
  let cabinets = 0;
  for (const [p, places] of [[basement, ['morgue', 'boiler', 'records']], [ground, ['pharmacy', 'xray']], [wards, ['theatre', 'ward']], [roof, ['plant', 'lifts']]]) cabinets += p.cabinets(places);
  const far = ground.free('hall').filter(([r, c]) => r < 11 && !ground.nearDoor(r, c));
  if (far.length) ground.set(...R.pick(far), 'M');
  basement.each('B', ['service', 'laundry', 'stores']); ground.each('B', ['hall', 'office', 'playroom']); wards.each('B', ['ward', 'patient', 'nurses']); roof.each('B', ['plant', 'roof']);
  basement.each('O', ['kitchen', 'service', 'bedstore']); ground.each('O', ['canteen', 'lobby', 'courtyard', 'chapel']); wards.each('O', ['ward', 'hall', 'balcony']); roof.each('O', ['solarium', 'roof']);
  ground.each('A', ['pharmacy']); wards.each('A', ['anaesthetics']); ground.each('N', ['playroom']); wards.each('N', ['ward']);
  basement.drop('C', 'stores', { solid: true }); roof.drop('C', 'plant', { solid: true });

  const count = plans.reduce((n, p) => n + p.lockers.length, 0);
  void yard; void archive; void back; void balcony;
  return { plans, R, xc, cabinets, lockers: count };
}

const SCRAWLS = [
  [['service', 'IT KNOWS\nTHE STAIRS'], ['morgue', 'ONE DRAWER\nIS EMPTY'], ['records', 'NO SUCH\nPATIENT'], ['boiler', 'STILL\nWARM']],
  [['lobby', 'NO POWER\nNO DOOR'], ['switch', '3 FUSES'], ['hall', 'FOLLOW\nTHE LINES'], ['hall', 'LISTEN\nUPSTAIRS'], ['emergency', 'NOBODY\nCAME']],
  [['hall', 'IT PACES\nTHE WARDS'], ['theatre', 'STILL\nAWAKE'], ['ward', 'HOLD\nSTILL'], ['hall', 'RED LIGHT\nIT IS NEAR']],
  [['plant', 'DONT LOOK\nDOWN'], ['lifts', 'THEY NEVER\nSTOP']],
];

const SKINS = {
  hall: ['wardVinyl', 'wardCorridor'], service: ['wardConcrete', 'wardConcreteWall'], theatre: ['theatreFloor', 'theatreWall'], scrub: ['theatreFloor', 'theatreWall'], anaesthetics: ['theatreFloor', 'wardIcu'],
  icu: ['wardVinyl', 'wardIcu'], emergency: ['wardTerrazzo', 'wardLobby'], xray: ['wardVinyl', 'wardXray'], morgue: ['morgueFloor', 'morgueWall'], ward: ['wardVinyl', 'wardRoom'], patient: ['wardVinyl', 'wardRoom'],
  nurses: ['wardVinyl', 'wardIcu'], triage: ['wardVinyl', 'wardLobby'], courtyard: ['wardMoss', 'wardBrick'], well: ['wardConcrete', 'wardBrick'], hole: ['wardTerrazzo', 'wardLobby'], chapel: ['planks', 'wardChapel'],
  pharmacy: ['wardVinyl', 'wardRoom'], records: ['wardConcrete', 'wardRecords'], lobby: ['wardTerrazzo', 'wardLobby'], balcony: ['wardTerrazzo', 'wardLobby'], laundry: ['theatreFloor', 'wardLaundry'], kitchen: ['theatreFloor', 'wardLaundry'],
  canteen: ['wardVinyl', 'wardRecords'], switch: ['wardConcrete', 'wardConcreteWall'], boiler: ['wardConcrete', 'wardConcreteWall'], workshop: ['wardConcrete', 'wardConcreteWall'], bedstore: ['wardConcrete', 'wardConcreteWall'],
  stores: ['wardConcrete', 'wardConcreteWall'], office: ['wardVinyl', 'wardRecords'], playroom: ['wardVinyl', 'wardRoom'], roof: ['wardConcrete', 'wardBrick'], plant: ['wardConcrete', 'wardConcreteWall'], lifts: ['wardConcrete', 'wardConcreteWall'], solarium: ['wardTerrazzo', 'wardBrick'],
};

function finish(p, base) {
  const { zones: stairZones = [], phantoms = [], open = [], tree, ...extra } = p.extra, isRoof = p.name === 'roof';
  p.extra = extra;
  const skin = { top: TOP, floor: 'wardVinyl', wall: 'wardCorridor', ceiling: 'wardCeiling', outer: 'wardBrick', outerTop: 3, skirt: 'wardConcreteWall', steps: 'wardConcrete', lamp: 3.2 };
  const rim = isRoof ? [[0, 0, 0, COLS - 1], [ROWS - 1, 0, ROWS - 1, COLS - 1], [0, 0, ROWS - 1, 0], [0, COLS - 1, ROWS - 1, COLS - 1]].map((at) => ({ ...skin, at, y: 0, top: undefined, outerTop: 1.1 })) : [];
  const map = p.finish({ base: skin, skins: SKINS, zones: [...rim, ...stairZones], smears: isRoof ? ['roof'] : p.name === 'basement' ? ['service', 'morgue'] : ['hall', 'hall'] });
  return { ...map, name: p.name, base, phantoms, open, tree: tree?.[0], farSeen: isRoof };
}

/** The shortest walk on one storey from a cell to the nearest of several. */
function route(p, from, goals) {
  const back = new Map([[from.join(), null]]), queue = [from], ends = new Set(goals.map((g) => g.join()));
  for (const at of queue) {
    if (ends.has(at.join())) { const path = []; for (let q = at; q; q = back.get(q.join())) path.unshift(q); return path; }
    for (const [dr, dc] of STEP) { const next = [at[0] + dr, at[1] + dc]; if (back.has(next.join()) || !p.open(...next) || '/'.includes(p.at(...next))) continue; back.set(next.join(), at); queue.push(next); }
  }
  return null;
}

/** Coloured lines on the corridor floors: from reception, and from the foot or head of the stairs on the other floors. */
function lines(p, wanted, from) {
  const start = p.find('S') ?? from;
  return wanted.map(([type, goal]) => {
    const ends = p.doors.filter((d) => d.type === goal && d.face).map((d) => [d.row, d.col]);
    return { type, path: route(p, start, ends) };
  }).filter((line) => line.path);
}

export function generateMercyWard(seed = 1) {
  let why = [];
  for (let i = 0; i < 60; i++) {
    const { plans, R, cabinets, lockers } = build((seed * 7919 + i * 104729) >>> 0);
    if (R.chance(0.5)) mirrorAll(plans);
    const [basement, ground, wards, roof] = plans;
    plans.forEach((p, n) => { for (const [where, text] of SCRAWLS[n]) p.scrawl(where, text); });
    const stairDoor = (p, n) => { const d = p.doors.filter((q) => q.type === 'stairs')[n]; return d.axis === 'ew' ? [d.row, d.col + d.face] : [d.row + d.face, d.col]; };
    const painted = [lines(basement, [['morgue', 'morgue']], stairDoor(basement, 0)), lines(ground, [['switch', 'switch'], ['emergency', 'emergency']]), lines(wards, [['theatre', 'theatre'], ['icu', 'icu']], stairDoor(wards, 1)), []];

    const used = new Set(), stride = COLS + 24;
    const spot = (n, type) => {
      const options = plans[n].R.shuffle(plans[n].free(type)).filter(([r, c]) => !used.has(`${n},${r},${c}`) && !plans[n].nearDoor(r, c) && !plans[n].keep.has(`${r},${c}`));
      if (!options.length) return undefined;
      const [r, c] = options[0]; used.add(`${n},${r},${c}`);
      return [r, c + n * stride];
    };
    const anchors = {
      keycard: { keycard: spot(0, 'morgue'), notes: [spot(1, 'records'), spot(2, 'theatre'), spot(3, 'plant')] },
      radio: { radio: spot(0, 'laundry'), cradle: spot(3, 'roof') },
      rescue: { survivor: spot(2, 'icu') },
      getaway: { keys: spot(2, 'nurses'), fuel: [spot(0, 'boiler'), spot(3, 'lifts')], vehicle: spot(1, 'lobby') },
      evidence: { camera: spot(1, 'office'), anomalies: [spot(2, 'theatre'), spot(0, 'morgue'), spot(1, 'chapel'), spot(1, 'courtyard'), spot(3, 'solarium')] },
      beacons: { beacons: [spot(3, 'roof'), spot(0, 'service'), spot(2, 'ward')] },
      supply: { medicine: [spot(1, 'pharmacy'), spot(2, 'icu'), spot(0, 'stores'), spot(2, 'ward')] },
      lockdown: { breakers: [spot(0, 'workshop'), spot(3, 'plant')] },
    };
    const storeys = plans.map((p, n) => Object.assign(finish(p, (n - 1) * RISE), { lines: painted[n] }));
    const map = stackMaps(storeys, {
      id: 'hospital', name: 'Mercy Ward',
      description: 'A condemned hospital on four floors round one courtyard, from the mortuary to the roof. Follow the coloured lines, watch the call lights, and listen for steps overhead.',
      generatorHint: 'The generator is on the ground floor, behind the courtyard. Follow the yellow line.',
      theme: { style: 'hospital', wallHeight: 3.3, lamp: 0xd4e8d0, ambient: 0x7a9488, fog: 0x101c1a, fogDensity: 0.034, ambience: { drone: 44, draught: 240, gain: 0.045 } },
      startYaw: 0, title: { row: 25, col: stride + 4 }, seed, anchors,
    });

    // ---- what is wrong with it, if anything
    why = [];
    const all = map.grid.join(''), count = (ch) => all.split(ch).length - 1, seen = walkStack(map), hidden = new Set(map.twins.map(([r, c]) => `${r},${c}`));
    for (const ch of 'SMXP') if (count(ch) !== 1) why.push(`${count(ch)} of ${ch}`);
    map.grid.forEach((line, r) => [...line].forEach((ch, c) => { if (!'#^v<>CHP=%T-|~X'.includes(ch) && !seen.has(`${r},${c}`) && !hidden.has(`${r},${c}`)) why.push(`cut off at ${r},${c}`); }));
    plans.forEach((p) => p.g.forEach((line, r) => line.forEach((ch, c) => { if (ch === 'F' && !p.onWall(r, c)) why.push('a cabinet has lost its wall'); })));
    if ('#%=CH'.includes(map.grid[map.title.row][map.title.col])) why.push('the title camera is in a prop');
    if (cabinets < 7) why.push(`${cabinets} cabinets`);
    if (lockers < 18) why.push(`${lockers} lockers`);
    if (Object.values(anchors).some((mode) => Object.values(mode).flat().some((v) => v === undefined))) why.push('a mission has nowhere to go');
    if (!why.length) why.push(...floorProblems(map));
    if (!why.length) return map;
    void roof;
  }
  throw new Error(`Mercy Ward seed ${seed}: ${why.slice(0, 4).join(', ')}`);
}
