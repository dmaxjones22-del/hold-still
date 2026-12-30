// Harrow Farm: open yard and a real corn maze, carved fresh for every seed. The house, barn, root cellar, orchard and family
// plot sit round them.
import { Plan, pickTitle, settle } from './plan.js';

const ROWS = 41, COLS = 55;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, '.'), { R } = p;
  p.fill([0, 0, 0, COLS - 1], '-'); p.fill([ROWS - 1, 0, ROWS - 1, COLS - 1], '-');
  for (let r = 1; r < ROWS - 1; r++) { p.set(r, 0, '|'); p.set(r, COLS - 1, '|'); }
  p.room('yard', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });

  // Maze: walk the odd cells, then knock out a fifth of what is left so there are loops to run.
  const M = { r: 17, c: 2, h: 21, w: 27 };
  p.room('corn', [M.r, M.c, M.r + M.h - 1, M.c + M.w - 1], { carve: false, top: undefined });
  p.fill([M.r, M.c, M.r + M.h - 1, M.c + M.w - 1], '%');
  const seen = new Set(['0,0']), stack = [[0, 0]], H = (M.h - 1) / 2, W = (M.w - 1) / 2;
  const cell = (y, x) => [M.r + 1 + y * 2, M.c + 1 + x * 2];
  p.set(...cell(0, 0), '.');
  while (stack.length) {
    const [y, x] = stack.at(-1);
    const next = R.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(([a, b]) => [y + a, x + b]).find(([a, b]) => a >= 0 && b >= 0 && a < H && b < W && !seen.has(`${a},${b}`));
    if (!next) { stack.pop(); continue; }
    seen.add(next.join()); stack.push(next);
    const [r, c] = cell(...next); p.set(r, c, '.'); p.set((r + cell(y, x)[0]) / 2, (c + cell(y, x)[1]) / 2, '.');
  }
  for (let r = M.r + 1; r < M.r + M.h - 1; r++) for (let c = M.c + 1; c < M.c + M.w - 1; c++) if (p.at(r, c) === '%' && (r - M.r + c - M.c) % 2 && R.chance(0.24)) p.set(r, c, '.');
  const heart = [M.r + 10, M.c + 13];
  p.fill([heart[0] - 2, heart[1] - 2, heart[0] + 2, heart[1] + 2], '.'); p.room('heart', [heart[0] - 2, heart[1] - 2, heart[0] + 2, heart[1] + 2], { carve: false, top: undefined });
  p.set(...heart, '='); p.extra.scarecrows = [[...heart]];
  for (const [r, c] of [[M.r, M.c + 1 + 2 * R.int(1, 11)], [M.r, M.c + 1 + 2 * R.int(1, 11)], [M.r + M.h - 1, M.c + 1 + 2 * R.int(2, 11)]]) p.set(r, c, '.');
  for (let i = 0; i < 3; i++) p.set(M.r + 1 + 2 * R.int(0, 9), M.c + M.w - 1, '.');

  // Farmhouse: four rooms round a stair-less hall.
  const h = [2, 3 + R.int(0, 3)], hw = 17;
  p.fill([h[0], h[1], h[0] + 11, h[1] + hw], '#');
  const v = h[1] + R.int(7, 9);
  const parts = R.shuffle(['kitchen', 'bedroom', 'nursery', 'parlour']);
  const rooms = [[h[0] + 1, h[1] + 1, h[0] + 5, v - 1], [h[0] + 1, v + 1, h[0] + 5, h[1] + hw - 1], [h[0] + 7, h[1] + 1, h[0] + 10, v - 1], [h[0] + 7, v + 1, h[0] + 10, h[1] + hw - 1]].map((at, i) => p.room(parts[i], at, { top: 3.2 }));
  p.connect(rooms, 1);
  p.door(h[0] + 11, h[1] + R.int(2, 5), 'ns', 'house'); p.door(h[0] + 11, h[1] + R.int(12, 15), 'ns', 'house'); p.door(h[0] + R.int(2, 4), h[1] + hw, 'ew', 'house');
  p.window(h[0] + 9, h[1] + hw, 'ew'); if (p.at(h[0] + 11, v - 2) === '#') p.window(h[0] + 11, v - 2, 'ns');
  for (const it of rooms) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'kitchen') { p.block(r0, c0 + 1, '='); p.block(r0, c0 + 2, '='); p.block(r0 + 2, (c0 + c1) >> 1, '='); }
    if (it.type === 'bedroom') { p.block(r0, c0 + 2, 'H'); p.block(r0, c1, '%'); }
    if (it.type === 'nursery') { p.block(r0, c0 + 1, '='); p.block(r0, c1 - 1, '='); }
    if (it.type === 'parlour') { p.block(r0 + 1, c0 + 2, '='); p.block(r0 + 1, c0 + 4, '='); p.block(r1, c1, '%'); }
  }
  p.extra.house = [[h[0], h[1]], [h[0] + 11, h[1] + hw]];

  // Barn: stalls below, hayloft 3 m up along one end.
  const b = [2, 31 + R.int(0, 3)];
  p.fill([b[0], b[1], b[0] + 14, b[1] + 17], '#');
  const barn = p.room('barn', [b[0] + 1, b[1] + 1, b[0] + 13, b[1] + 16], { top: 6.4 });
  const loft = p.room('loft', [b[0] + 1, b[1] + 13, b[0] + 13, b[1] + 16], { y: 3, top: 6.4 });
  p.fill([b[0] + 1, b[1] + 13, b[0] + 13, b[1] + 13], '|');
  p.ramp([b[0] + 2, b[1] + 9, b[0] + 2, b[1] + 13], 'col', 0, 3); p.fill([b[0] + 1, b[1] + 9, b[0] + 1, b[1] + 12], '-'); p.fill([b[0] + 3, b[1] + 9, b[0] + 3, b[1] + 12], '-');
  p.ramp([b[0] + 12, b[1] + 9, b[0] + 12, b[1] + 13], 'col', 0, 3); p.fill([b[0] + 11, b[1] + 9, b[0] + 11, b[1] + 12], '-'); p.fill([b[0] + 13, b[1] + 9, b[0] + 13, b[1] + 12], '-');
  for (const r of [3, 6, 9]) for (let c = 2; c <= 4; c++) p.set(b[0] + r + 1, b[1] + c, '-');
  p.set(b[0] + 6, b[1] + 9, 'P'); p.block(b[0] + 9, b[1] + 8, '%'); p.block(b[0] + 5, b[1] + 6, '%');
  const gate = b[1] + R.int(5, 7); p.door(b[0] + 14, gate, 'ns', 'barn'); p.door(b[0] + 14, gate + 1, 'ns', 'barn'); p.door(b[0] + R.int(5, 9), b[1], 'ew', 'barn');
  p.extra.barn = [[b[0], b[1]], [b[0] + 14, b[1] + 17]];

  // Root cellar: down four steps of earth, under its own mound.
  const e = [20, 44];
  p.fill([e[0], e[1], e[0] + 9, e[1] + 7], '#');
  p.room('steps', [e[0] + 6, e[1] + 2, e[0] + 9, e[1] + 2], { carve: false, top: 2.3 }); p.ramp([e[0] + 6, e[1] + 2, e[0] + 9, e[1] + 2], 'row', -2.6, 0);
  p.room('steps', [e[0] + 6, e[1] + 5, e[0] + 9, e[1] + 5], { carve: false, top: 2.3 }); p.ramp([e[0] + 6, e[1] + 5, e[0] + 9, e[1] + 5], 'row', -2.6, 0);
  p.room('cellar', [e[0] + 1, e[1] + 1, e[0] + 5, e[1] + 6], { y: -2.6, top: -0.1 });
  p.block(e[0] + 2, e[1] + 3, '%'); p.block(e[0] + 2, e[1] + 4, '%'); p.extra.cellar = [[e[0], e[1]], [e[0] + 9, e[1] + 7]];

  // Orchard and graves.
  p.room('orchard', [31, 31, 38, 41], { carve: false, top: undefined }); for (const r of [32, 35, 38]) for (const c of [32, 35, 38]) if (R.chance(0.9)) p.block(r, c, 'T');
  p.room('graves', [32, 44, 38, 52], { carve: false, top: undefined }); for (const r of [33, 35, 37]) for (const c of [46, 48, 50]) if (R.chance(0.8)) p.block(r, c, '=');
  p.room('well', [18, 31, 28, 41], { carve: false, top: undefined }); p.block(23, 36, '%'); p.extra.well = [[23, 36]]; p.block(20, 33, 'C'); p.block(26, 39, '=');
  p.extra.mill = [[16, 52]]; p.set(16, 52, '%');
  for (const [r, c] of [[29, 42], [20, 30]]) if (p.block(r, c, '=')) p.extra.scarecrows.push([r, c]);
  for (const c of [23, 26]) p.block(R.int(6, 10), c, R.pick('T%C'));
  const x = 30; p.set(40, x - 1, '#'); p.set(40, x + 1, '#'); p.set(40, x, 'X'); p.set(37, x, 'S'); p.keep.add(`39,${x}`);
  p.drop('M', loft);
  for (const it of [...rooms, barn, barn, 'cellar']) p.locker(it, 5); p.hut('orchard'); p.hut('graves', true); p.hut('well', true);
  p.cabinets([...rooms, barn, barn, 'cellar']);
  p.lamp(rooms[0]); p.lamp(rooms[3]); p.lamp(barn, b[0] + 9, b[1] + 5); p.lamp('cellar'); p.lamp('well'); p.lamp('yard', 37, 30); p.lamp('yard', 15, 24); p.lamp('heart');
  p.each('B', ['corn', 'corn', rooms[1], loft, 'orchard', 'cellar', 'heart']); p.each('O', ['corn', 'corn', 'corn', 'yard', 'yard', barn, 'graves', rooms[2], 'orchard']); p.each('A', ['heart', rooms[0]]); p.each('N', ['nursery', 'corn']);
  for (const [w, t] of [['parlour', 'THEY\nPOINT AT IT'], ['kitchen', 'HOLD\nSTILL'], ['barn', '3 FUSES'], ['cellar', 'WE KEPT\nIT HERE'], ['bedroom', 'THE CORN\nMOVED'], ['barn', 'KEEP OUT\nHARROW']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateFarm(seed) {
  const p = settle('Harrow Farm', seed, build, { lockers: 6 });
  return p.finish({
    id: 'farm', name: 'Harrow Farm', seed,
    description: 'A dusk farmstead round a corn maze that is never cut the same way twice. The corn moves when something is in it, and the scarecrows know where.',
    generatorHint: 'The generator is in the barn, below the hayloft.',
    theme: { style: 'farm', outdoor: true, lamp: 16764023, ambient: 4864040, fog: 0x191520, fogDensity: 0.03, ambience: { drone: 36, draught: 140, gain: 0.05 }, outdoorMuffle: 0.35 },
    title: pickTitle(p, { row: 15, col: p.find('S')[1] }),
    base: { top: undefined, floor: 'grass', wall: 'siding', outer: 'siding', outerTop: 3.4, lamp: 3.4, skirt: 'barnBoards', steps: 'planks' },
    skins: { corn: ['soil'], heart: ['track'], kitchen: ['lino', 'wallpaper', 'planks'], bedroom: ['planks', 'wallpaper', 'planks'], nursery: ['planks', 'wallpaper', 'planks'], parlour: ['planks', 'wallpaper', 'planks'], barn: ['straw', 'barnBoards', 'barnBoards'], loft: ['straw', 'barnBoards', 'barnBoards'], steps: ['earth', 'earth', 'earth'], cellar: ['earth', 'earth', 'planks'], orchard: ['meadow'], graves: ['mud'], well: ['track'] },
    zones: [
      { ...{ top: undefined, floor: 'grass', wall: 'siding', outerTop: 6.4, outer: 'barnRed' }, at: [p.extra.barn[0][0], Math.min(p.extra.barn[0][1], p.extra.barn[1][1]), p.extra.barn[0][0], Math.max(p.extra.barn[0][1], p.extra.barn[1][1])] },
      { ...{ top: undefined, floor: 'grass', wall: 'siding', outerTop: 6.4, outer: 'barnRed' }, at: [p.extra.barn[1][0], Math.min(p.extra.barn[0][1], p.extra.barn[1][1]), p.extra.barn[1][0], Math.max(p.extra.barn[0][1], p.extra.barn[1][1])], door: 2.8 },
      ...[p.extra.barn[0][1], p.extra.barn[1][1]].map((c) => ({ top: undefined, floor: 'grass', wall: 'siding', outerTop: 6.4, outer: 'barnRed', at: [p.extra.barn[0][0], c, p.extra.barn[1][0], c] })),
      { at: [20, Math.min(p.extra.cellar[0][1], p.extra.cellar[1][1]), 29, Math.min(p.extra.cellar[0][1], p.extra.cellar[1][1])], top: undefined, y: 0, floor: 'earth', wall: 'earth', outer: 'earth', outerTop: 2.4 },
    ],
    smears: ['corn', 'barn', 'yard'], missions: ['corn', 'barn', 'loft', 'cellar', 'orchard', 'graves', 'bedroom', 'nursery', 'heart', 'kitchen'],
  });
}
