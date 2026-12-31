// Gannet Point Light, for The Moth. Rocks in a black sea, joined by boardwalks one plank too narrow. The tower stands in the
// middle: a ramp winds up inside it, three sides round, to the lamp room.
import { Plan, settle } from './plan.js';

const ROWS = 41, COLS = 49;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, '='), { R } = p;
  p.room('shore', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });
  const T = [15, 24]; // middle of the tower
  p.blob(T[0], T[1], 8.6, '.', 0.25);
  const kinds = R.shuffle(['cottage', 'boathouse', 'wreck', 'engine', 'gulls']);
  const spots = [[7, 7], [8, 41], [22, 42], [31, 8], [21, 6]].map(([r, c]) => [r + R.int(-1, 1), c + R.int(-1, 1)]);
  spots.forEach(([r, c], i) => { p.blob(r, c, 5.4, '.', 0.35); p.room(kinds[i], [Math.max(1, r - 5), Math.max(1, c - 5), Math.min(ROWS - 3, r + 5), Math.min(COLS - 2, c + 5)], { carve: false, top: undefined }); });
  const start = [35, 27 + R.int(-3, 3)]; p.blob(start[0], start[1], 4, '.', 0.3); p.room('start', [start[0] - 4, start[1] - 4, start[0] + 4, start[1] + 4], { carve: false, top: undefined });
  // Boardwalks: only sea turns to plank. Two cells wide near the start, one cell out on the water.
  p.extra.boards = [];
  const plank = (a, b, width) => { const before = p.g.map((row) => row.join('')); p.trail(a, b, { width, wander: 0.12 }); p.g.forEach((row, r) => row.forEach((ch, c) => { if (ch === '.' && before[r][c] === '=') p.extra.boards.push([r, c]); })); };
  plank(start, T, 2); plank(start, spots[3], 1); plank(start, spots[2], 1); plank(spots[3], spots[4], 1); plank(spots[4], spots[0], 1); plank(spots[0], [T[0] - 3, T[1] - 3], 1); plank(spots[1], [T[0] - 3, T[1] + 3], 1); plank(spots[2], spots[1], 1);
  if (R.chance(0.6)) plank(spots[0], spots[1], 1); if (R.chance(0.6)) plank(spots[4], T, 1); if (R.chance(0.6)) plank(spots[2], T, 1);
  // The tower: 9 cells across, a ring of ramps inside, the lamp room in the core at 4.8 m.
  const [r0, c0] = [T[0] - 4, T[1] - 4];
  p.fill([r0 - 1, c0 - 1, r0 + 9, c0 + 9], '.'); p.fill([r0, c0, r0 + 8, c0 + 8], '#');
  p.room('stair', [r0 + 1, c0 + 1, r0 + 7, c0 + 7], { carve: false, top: 8 });
  p.set(r0 + 7, c0 + 1, '.'); p.ramp([r0 + 2, c0 + 1, r0 + 6, c0 + 1], 'row', 1.6, 0);
  p.room('stair', [r0 + 1, c0 + 1, r0 + 1, c0 + 1], { y: 1.6, top: 8 }); p.ramp([r0 + 1, c0 + 2, r0 + 1, c0 + 6], 'col', 1.6, 3.2);
  p.room('stair', [r0 + 1, c0 + 7, r0 + 1, c0 + 7], { y: 3.2, top: 8 }); p.ramp([r0 + 2, c0 + 7, r0 + 6, c0 + 7], 'row', 3.2, 4.8);
  p.room('stair', [r0 + 7, c0 + 3, r0 + 7, c0 + 7], { y: 4.8, top: 8 });
  p.room('lamproom', [r0 + 3, c0 + 3, r0 + 6, c0 + 5], { carve: false, y: 4.8, top: 8 }); p.fill([r0 + 3, c0 + 3, r0 + 5, c0 + 5], '.'); p.door(r0 + 6, c0 + 4, 'ns', 'lamproom'); p.set(r0 + 4, c0 + 4, '=');
  p.door(r0 + 8, c0 + 1, 'ns', 'tower'); p.extra.tower = [[T[0], T[1]]];
  // A small building on two of the rocks; the engine house holds the generator.
  const house = (t, h, w) => { const [a, b, c, d] = p.list(t)[0].at, r = ((a + c) >> 1) - (h >> 1), q = ((b + d) >> 1) - (w >> 1); p.fill([r - 1, q - 1, r + h, q + w], '.'); p.fill([r, q, r + h - 1, q + w - 1], '#'); const it = p.room(`${t}In`, [r + 1, q + 1, r + h - 2, q + w - 2], { top: 3 }); p.door(r + h - 1, q + R.int(1, w - 3), 'ns', t); p.door(r + R.int(1, h - 2), q + (b < 24 ? w - 1 : 0), 'ew', t); p.window(r, q + (w >> 1), 'ns'); (p.extra.houses ??= []).push([r, q], [r + h - 1, q + w - 1]); return it; };
  const cottage = house('cottage', 6, 8), engine = house('engine', 6, 7), boat = house('boathouse', 6, 7);
  p.set(engine.at[0], engine.at[1] + 2, 'P'); p.keep.add(`${engine.at[0] + 1},${engine.at[1] + 2}`);
  p.block(cottage.at[0], cottage.at[1], 'H'); p.block(cottage.at[0], cottage.at[3], '='); p.block(cottage.at[2], cottage.at[3], '='); p.block(boat.at[0] + 1, boat.at[1] + 2, '='); p.block(boat.at[0] + 1, boat.at[1] + 3, '=');
  p.set(ROWS - 1, start[1] - 1, '#'); p.set(ROWS - 1, start[1] + 1, '#'); p.set(ROWS - 1, start[1], 'X'); for (let r = start[0]; r < ROWS - 1; r++) p.set(r, start[1], '.'); p.set(start[0] + 1, start[1], 'S'); p.keep.add(`${ROWS - 2},${start[1]}`);
  p.seal('=', [start[0] + 1, start[1]]);
  for (let i = 0; i < 12; i++) p.drop('%', ['shore', 'wreck', 'gulls', 'start'][i % 4], { solid: true });
  p.drop('M', R.pick(['gulls', 'wreck']));
  for (const it of [cottage, engine, boat, 'stair']) p.locker(it, 3); for (const t of ['shore', 'wreck', 'gulls', 'shore', 'start']) p.hut(t, true);
  p.cabinets([cottage, engine, boat, boat, 'shore', 'shore', 'cottage', 'engine']);
  p.lamp('shore', T[0] + 6, T[1] + 1); p.lamp('start'); p.lamp(cottage); p.lamp(engine); p.lamp(boat); p.lamp('wreck'); p.lamp('gulls'); p.lamp('stair', r0 + 7, c0 + 6);
  p.each('B', ['cottage', 'boathouse', 'wreck', 'engine', 'gulls', 'lamproom', cottage]); p.each('O', ['shore', 'shore', 'wreck', 'gulls', 'cottage', 'engine', 'start', boat, 'boathouse']); p.each('A', ['lamproom', boat]); p.each('N', ['wreck', cottage]);
  for (const [w, t] of [['shore', 'KEEP IT\nDARK'], ['stair', 'THE LAMP\nCALLS IT'], ['cottageIn', 'LIGHTS OUT\nBY ORDER'], ['engineIn', '3 FUSES'], ['boathouseIn', 'HOLD\nSTILL']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateLighthouse(seed) {
  const p = settle('Gannet Point Light', seed, build, { lockers: 5 });
  const shore = ['shingle'];
  return p.finish({
    id: 'lighthouse', name: 'Gannet Point Light', seed,
    description: 'A lighthouse on scattered rocks, joined by narrow boardwalks over black water. You need light to cross. Moths gather at the lamps it is close to.',
    generatorHint: 'The generator is in the engine house, on one of the outer rocks.',
    theme: { style: 'lighthouse', outdoor: true, lamp: 0xffd898, ambient: 0x3c4c62, fog: 0x0a1018, fogDensity: 0.04, ambience: { drone: 34, draught: 150, gain: 0.06 }, outdoorMuffle: 0.5 },
    title: { row: p.find('S')[0], col: p.find('S')[1] },
    base: { top: undefined, floor: 'shingle', wall: 'limewash', outer: 'limewash', outerTop: 3, lamp: 3.2, skirt: 'gardenWall', steps: 'planks' },
    skins: { shore, cottage: shore, boathouse: shore, wreck: shore, engine: shore, gulls: shore, start: shore, stair: ['wardConcrete', 'limewash', 'planks'], lamproom: ['pumpGrate', 'limewash', 'planks'], cottageIn: ['planks', 'aptPaper', 'planks'], engineIn: ['wardConcrete', 'limewash', 'planks'], boathouseIn: ['planks', 'barnBoards', 'planks'] },
    zones: (() => { const [r, c] = p.extra.tower[0]; return [[r - 4, c - 4, r - 4, c + 4], [r + 4, c - 4, r + 4, c + 4], [r - 4, c - 4, r + 4, c - 4], [r - 4, c + 4, r + 4, c + 4]].map((at) => ({ at, y: 0, top: undefined, floor: 'shingle', wall: 'limewash', outer: 'limewash', outerTop: 9 })); })(),
    smears: ['shore', 'stair', 'cottageIn'], missions: ['cottage', 'boathouse', 'wreck', 'engine', 'gulls', 'lamproom', 'cottageIn', 'boathouseIn'],
  });
}
