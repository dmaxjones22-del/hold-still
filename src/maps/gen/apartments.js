// Corliss Court, for The Crawler. A block of flats, each a knot of small rooms, stacked along two landings. Neighbours have
// knocked holes through to each other, and one set of ducts runs over all of it.
import { Plan, settle, STEP } from './plan.js';

const ROWS = 40, COLS = 47;

function cutUp(R, at, out) {
  const [r0, c0, r1, c1] = at, h = r1 - r0 + 1, w = c1 - c0 + 1;
  if (w >= 7 && (w >= h || h < 7)) { const c = R.int(c0 + 3, c1 - 3); cutUp(R, [r0, c0, r1, c - 1], out); cutUp(R, [r0, c + 1, r1, c1], out); }
  else if (h >= 7) { const r = R.int(r0 + 3, r1 - 3); cutUp(R, [r0, c0, r - 1, c1], out); cutUp(R, [r + 1, c0, r1, c1], out); }
  else out.push(at);
}

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const halls = [p.room('landing', [1, 14, 38, 15], { top: 3 }), p.room('landing', [1, 31, 38, 32], { top: 3 })];
  const flats = [];
  const flat = (at) => {
    const cut = []; cutUp(R, at, cut);
    const kinds = R.shuffle(['living', 'bedroom', 'kitchen', 'bathroom', 'bedroom', 'living']);
    const rooms = cut.map((q, i) => p.room(kinds[i % 6], q, { top: 2.8 }));
    p.connect(rooms, 0.35, 'flat'); flats.push(rooms); return rooms;
  };
  const front = (rooms, wall, from, side) => { const next = rooms.filter((it) => (side > 0 ? it.at[3] === from : it.at[1] === from)); for (const it of R.shuffle(next).slice(0, 2)) p.door(R.int(it.at[0], it.at[2]), wall, 'ew', 'front'); };
  const rows = [[1, 8 + R.int(0, 1)]]; rows.push([rows[0][1] + 2, 18 + R.int(0, 1)]); rows.push([rows[1][1] + 2, 28 + R.int(0, 1)]); rows.push([rows[2][1] + 2, 38]);
  for (const [r0, r1] of rows) { front(flat([r0, 1, r1, 12]), 13, 12, 1); front(flat([r0, 34, r1, 45]), 33, 34, -1); }
  // Middle: flats at the top, then the light well, then boiler and laundry, then the lobby.
  const top = flat([1, 17, 8, 29]); front(top, 16, 17, -1); front(top, 30, 29, 1);
  const well = p.room('well', [10, 18, 18, 28], { top: undefined }); p.fill([10, 17, 18, 17], '#');
  p.set(12, 17, '#'); for (const r of [R.int(11, 13), R.int(15, 17)]) { p.door(r, 17, 'ew', 'well'); p.door(r, 16, 'ew', 'well'); } for (const r of [R.int(11, 13), R.int(15, 17)]) { p.door(r, 29, 'ew', 'well'); p.door(r, 30, 'ew', 'well'); }
  const boiler = p.room('boiler', [20, 17, 27, 22], { top: 3.4 }), wash = p.room('washhouse', [20, 24, 27, 29], { top: 3 });
  p.door(R.int(21, 26), 16, 'ew', 'boiler'); p.door(R.int(21, 26), 30, 'ew', 'washhouse'); p.door(R.int(21, 26), 23, 'ew', 'boiler'); p.door(19, R.int(19, 21), 'ns', 'boiler'); p.door(19, R.int(25, 27), 'ns', 'washhouse');
  const lobby = p.room('lobby', [29, 17, 38, 29], { top: 3.4 });
  for (const r of [31, 32, 36]) { p.door(r, 16, 'ew', 'lobby'); p.door(r, 30, 'ew', 'lobby'); } p.door(28, R.int(18, 21), 'ns', 'lobby'); p.door(28, R.int(25, 28), 'ns', 'lobby');
  // Holes knocked between one flat and the next.
  for (const c0 of [1, 34]) for (let i = 0; i < 3; i++) { const r = rows[i][1] + 1; for (const c of R.shuffle(Array.from({ length: 12 }, (_, k) => c0 + k))) if (p.at(r - 1, c) === '.' && p.at(r + 1, c) === '.' && p.at(r, c - 1) === '#' && p.at(r, c + 1) === '#') { p.door(r, c, 'ns', 'hole'); break; } }
  for (const it of flats.flat()) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'living') { p.block(r0, (c0 + c1) >> 1, '='); p.block(r1, c0, '='); }
    if (it.type === 'bedroom') { p.block(r0, c0, 'H'); p.block(r1, c1, '%'); }
    if (it.type === 'kitchen') { p.block(r0, c0, '='); p.block(r0, c0 + 1, '='); p.block(r1, c1, '='); }
    if (it.type === 'bathroom') p.block(r0, c0, '=');
  }
  p.set(23, 19, 'P'); p.keep.add('24,19'); p.block(21, 21, '%'); p.block(26, 21, '%'); for (const r of [21, 23, 25]) p.block(r, 28, '='); p.block(14, 22, '='); p.block(12, 26, '='); p.block(16, 20, 'C');
  p.block(31, 23, '='); p.block(31, 24, '='); p.block(34, 19, '='); p.block(34, 27, '=');
  const x = 23 + R.int(-2, 2); p.set(39, x, 'X'); p.set(36, x, 'S'); p.keep.add(`38,${x}`);
  p.drop('M', R.pick(flats.slice(0, 2)));
  const mixed = R.shuffle(flats.flat());
  for (const it of [...mixed.slice(0, 10), ...halls, ...halls, lobby, boiler]) if (p.lockers.length < 14) p.locker(it, 5);
  p.cabinets([...mixed.slice(10, 17), wash, boiler]);
  p.lamp(halls[0], 8, 14); p.lamp(halls[0], 28, 14); p.lamp(halls[1], 8, 31); p.lamp(halls[1], 28, 31); p.lamp(lobby, 33, 23); p.lamp(well); p.lamp(boiler, 25, 19); p.lamp(wash);
  p.each('B', R.shuffle(flats.flat()).slice(0, 7)); p.each('O', [...R.shuffle(flats.flat()).slice(0, 7), well, lobby]); p.each('A', ['bathroom', 'kitchen']); p.each('N', ['bedroom', 'living']);
  for (const [w, t] of [['lobby', 'NO POWER\nNO DOOR'], ['landing', 'TAPE UP\nTHE VENTS'], ['landing', 'IT USES\nTHE DUCTS'], ['living', 'WHO KNOCKED\nTHROUGH'], ['bedroom', 'NOT UNDER\nTHE BED'], ['kitchen', '3 FUSES'], ['well', 'HOLD\nSTILL']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateApartments(seed) {
  const p = settle('Corliss Court', seed, build, { lockers: 10 });
  const map = p.finish({
    id: 'apartments', name: 'Corliss Court', seed,
    description: 'Eight storeys of nobody. Small flats, thin walls, holes between neighbours, and ducts over every room. Listen to the ducts, and watch them shake.',
    generatorHint: 'The generator is in the boiler room, below the light well.',
    theme: { style: 'apartments', wallHeight: 3, lamp: 0xe0cc98, ambient: 0x8c8674, fog: 0x0d0b08, fogDensity: 0.05, ambience: { drone: 50, draught: 230, gain: 0.04 } },
    title: { row: 30, col: 15 },
    base: { top: 2.8, floor: 'aptLino', wall: 'aptHall', ceiling: 'wardCeiling', outer: 'wardBrick', outerTop: 9 },
    skins: { landing: ['aptLino', 'aptHall'], living: ['carpet', 'aptPaper'], bedroom: ['planks', 'aptPaper'], kitchen: ['cellarCheck', 'schoolWash'], bathroom: ['theatreFloor', 'schoolWash'], well: ['asphalt', 'wardBrick'], boiler: ['wardConcrete', 'furnaceWall', 'mineRoof'], washhouse: ['theatreFloor', 'cellarTile'], lobby: ['wardTerrazzo', 'aptHall'] },
    smears: ['landing', 'lobby', 'bathroom'], missions: ['living', 'bedroom', 'kitchen', 'boiler', 'washhouse', 'bathroom', 'well', 'landing'],
  });
  // One vent opening per room, up by the ceiling, and which others the duct reaches from it.
  map.vents = [];
  for (const it of p.rooms) {
    if (it.type === 'well') continue;
    const spots = p.free(it).flatMap(([r, c]) => STEP.map((s) => [r, c, s])).filter(([r, c, [dr, dc]]) => p.at(r + dr, c + dc) === '#' && !map.scrawls.some((q) => q[0] === r && q[1] === c));
    for (const [r, c, side] of p.R.shuffle(spots).slice(0, it.type === 'landing' ? 4 : 1)) map.vents.push({ row: r, col: c, side, links: [] });
  }
  map.vents.forEach((v, i) => { v.links = map.vents.map((o, j) => [Math.hypot(o.row - v.row, o.col - v.col), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, j]) => j); });
  map.vents.forEach((v, i) => { for (const j of v.links) if (!map.vents[j].links.includes(i)) map.vents[j].links.push(i); });
  return map;
}
