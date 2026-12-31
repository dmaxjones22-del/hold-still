// Kurohana, for The Gashadokuro. A dozen little houses with open ground between. Outdoors it can pick you up; indoors, keep
// away from the windows, and look at the roof before you stand under it.
import { Plan, settle } from './plan.js';

const ROWS = 43, COLS = 55;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, '.'), { R } = p;
  p.fill([0, 0, 0, COLS - 1], 'T'); p.fill([ROWS - 1, 0, ROWS - 1, COLS - 1], 'T'); for (let r = 0; r < ROWS; r++) { p.set(r, 0, 'T'); p.set(r, COLS - 1, 'T'); }
  p.room('lanes', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });
  const plots = []; for (const r of [2, 12, 22, 31]) for (const c of [2, 13, 24, 35, 45]) plots.push([r, c]);
  const open = new Set([7, 12, 17]); // the square, and room to leave
  const kinds = R.shuffle(['house', 'house', 'teahouse', 'store', 'house', 'dojo', 'house', 'kitchen', 'store', 'house', 'bathhouse', 'house', 'shrine', 'paddy', 'bamboo', 'house', 'paddy']);
  let n = 0; p.extra.houses = []; p.extra.holes = []; p.extra.panes = [];
  plots.forEach(([r, c], i) => {
    if (open.has(i)) return;
    const t = kinds[n++];
    if (t === 'paddy') { const at = [r, c, r + 6, Math.min(c + 8, 53)]; p.room('paddy', at, { carve: false, top: undefined }); p.fill([r + 1, c + 1, r + 5, at[3] - 1], ','); p.extra.paddies = [...(p.extra.paddies ?? []), [r + 1, c + 1], [r + 5, at[3] - 1]]; return; }
    if (t === 'bamboo') { p.room('bamboo', [r, c, r + 7, Math.min(c + 8, 53)], { carve: false, top: undefined }); for (let k = 0; k < 24; k++) p.drop('T', p.rooms.at(-1), { solid: true }); return; }
    const h = R.int(5, 7), w = R.int(6, 8), a = r + R.int(0, 7 - h), b = Math.min(c + R.int(0, 8 - w), 53 - w);
    p.fill([a, b, a + h - 1, b + w - 1], '#');
    const weak = R.chance(0.42) && t !== 'dojo', it = p.room(t, [a + 1, b + 1, a + h - 2, b + w - 2], { top: weak ? undefined : t === 'dojo' ? 4 : 2.9, weak });
    p.door(a + h - 1, b + R.int(1, w - 2), 'ns', t); if (R.chance(0.5)) p.door(a, b + R.int(1, w - 2), 'ns', t); else p.door(a + R.int(1, h - 2), R.pick([b, b + w - 1]), 'ew', t);
    for (const [y, x, axis] of R.shuffle([[a, b + 2, 'ns'], [a, b + w - 2, 'ns'], [a + h - 1, b + w - 3, 'ns'], [a + 2, b, 'ew'], [a + 2, b + w - 1, 'ew'], [a + h - 1, b + 2, 'ns']]).slice(0, 4)) { const flank = axis === 'ns' ? [[y, x - 1], [y, x + 1]] : [[y - 1, x], [y + 1, x]]; if (p.at(y, x) === '#' && flank.every(([q, s]) => p.at(q, s) === '#')) p.window(y, x, axis); }
    p.extra.houses.push([a, b], [a + h - 1, b + w - 1]); if (weak) p.extra.holes.push([a + (h >> 1), b + (w >> 1)]);
    if (t === 'house') { p.block(a + 1, b + 1, '='); p.block(a + h - 2, b + w - 2, '%'); }
    if (t === 'teahouse' || t === 'kitchen') { p.block(a + 2, b + 2, '='); p.block(a + 1, b + w - 2, '='); }
    if (t === 'store') { p.block(a + 1, b + 1, '%'); p.block(a + 1, b + 2, '%'); p.block(a + h - 2, b + w - 2, 'C'); }
    if (t === 'bathhouse') { p.block(a + 1, b + 2, '='); p.block(a + 1, b + 3, '='); }
    if (t === 'shrine') p.block(a + 1, b + (w >> 1), '=');
  });
  // The square: a bell tower, a well, and nothing to hide behind.
  p.room('square', [11, 24, 20, 33], { carve: false, top: undefined }); p.block(15, 28, '%'); p.extra.bell = [[15, 28]]; p.block(18, 31, '='); p.extra.well = [[18, 31]];
  const home = p.list('store')[0]; if (home) { const q = p.R.shuffle(p.free(home)).find(([r, c]) => p.at(r + 1, c) === '.' && !p.nearDoor(r, c) && !p.nearDoor(r + 1, c)); if (q && p.block(...q, 'P')) p.keep.add(`${q[0] + 1},${q[1]}`); }
  const x = 27 + R.int(-1, 1); p.fill([38, x - 1, 41, x + 1], '.'); p.set(42, x - 1, '#'); p.set(42, x + 1, '#'); p.set(42, x, 'X'); p.set(39, x, 'S'); p.keep.add(`41,${x}`);
  p.seal('T', [39, x]);
  for (let i = 0; i < 26; i++) p.drop(i % 4 ? '=' : 'T', 'lanes', { solid: true });
  p.drop('M', R.pick(['lanes', 'square']), { test: (r) => r < 18 });
  for (const it of R.shuffle(p.rooms.filter((q) => ['house', 'teahouse', 'store', 'dojo', 'kitchen', 'bathhouse'].includes(q.type)))) if (p.lockers.length < 10) p.locker(it, 4); p.hut('lanes', true); p.hut('lanes', true);
  p.cabinets([...p.list('house'), ...p.list('store'), 'dojo', 'teahouse', 'kitchen'].slice(0, 9));
  p.lamp('square', 14, 26); p.lamp('lanes', 38, x + 2); p.lamp('lanes', 11, 11); p.lamp('lanes', 21, 44); p.lamp('lanes', 30, 12); p.lamp('store'); p.lamp('teahouse'); p.lamp('dojo');
  p.each('B', ['house', 'dojo', 'bathhouse', 'teahouse', 'lanes', 'kitchen', 'paddy']); p.each('O', ['lanes', 'lanes', 'lanes', 'lanes', 'square', 'house', 'store', 'dojo', 'lanes']); p.each('A', ['bathhouse', 'shrine']); p.each('N', ['teahouse', 'house']);
  for (const [w, t] of [['house', 'STAY OFF\nTHE WINDOWS'], ['dojo', 'IT CANNOT\nCOME IN'], ['store', '3 FUSES'], ['kitchen', 'LISTEN FOR\nTHE TEETH'], ['house', 'HOLD\nSTILL'], ['teahouse', 'LOOK UP']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateVillage(seed) {
  const p = settle('Kurohana Village', seed, build, { lockers: 7 });
  const house = (floor, wall = 'shoji') => [floor, wall, 'rafters'];
  const zones = []; p.g.forEach((row, r) => { for (let c = 0; c < p.cols; c++) if (row[c] === ',') { let e = c; while (row[e + 1] === ',') e++; zones.push({ at: [r, c, r, e], y: -0.3, top: undefined, floor: 'mud', wall: 'mud', outer: 'shojiOut', outerTop: 3, skirt: 'mud', lamp: 3.4 }); c = e; } });
  const map = p.finish({
    id: 'village', name: 'Kurohana Village', seed,
    description: 'Small wooden houses, paper windows, and roofs that have already been opened. It is too big for the doors. The lanterns swing hardest where it is standing.',
    generatorHint: 'The generator is in one of the storehouses.',
    theme: { style: 'village', outdoor: true, lamp: 0xffb878, ambient: 0x5a5470, fog: 0x14121c, fogDensity: 0.028, ambience: { drone: 39, draught: 130, gain: 0.05 }, outdoorMuffle: 0.4 },
    title: { row: 38, col: p.find('S')[1] },
    base: { top: undefined, floor: 'lane', wall: 'shojiOut', outer: 'shojiOut', outerTop: 3, lamp: 3.2, skirt: 'planks', steps: 'planks' },
    skins: { house: house('tatami'), teahouse: house('tatami'), dojo: house('parquet'), store: house('planks', 'barnBoards'), kitchen: house('planks'), bathhouse: house('theatreFloor'), shrine: house('planks', 'shrineRed'), square: ['cobbles'], bamboo: ['needles'], paddy: ['moorGrass'] },
    zones, smears: ['lanes', 'house', 'square'], missions: ['house', 'teahouse', 'dojo', 'store', 'kitchen', 'bathhouse', 'shrine', 'paddy', 'bamboo', 'lanes'],
  });
  // Every way an arm could come in: windows, and the middle of each broken roof.
  map.reachIn = { windows: map.windows.map(({ row, col, axis }) => ({ row, col, axis })), roofs: p.extra.holes.map(([row, col]) => ({ row, col })) };
  return map;
}
