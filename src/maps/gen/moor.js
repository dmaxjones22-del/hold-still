// Fennow Moor, for Black Shuck. Almost nothing here is taller than your waist. Dry-stone walls cut the moor into fields you
// can see right over, so a shape at the edge of the fog is always a wall or two away.
import { Plan, settle } from './plan.js';

const ROWS = 43, COLS = 57;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, '.'), { R } = p;
  p.fill([0, 0, 0, COLS - 1], '-'); p.fill([ROWS - 1, 0, ROWS - 1, COLS - 1], '-'); for (let r = 1; r < ROWS - 1; r++) { p.set(r, 0, '|'); p.set(r, COLS - 1, '|'); }
  p.room('moor', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });
  const kinds = R.shuffle(['heather', 'bog', 'pasture', 'stones', 'heather', 'pasture', 'ruin', 'bog', 'pasture', 'heather', 'pasture', 'heather']); let n = 0;
  const fields = [];
  const cut = ([r0, c0, r1, c1], deep) => {
    const h = r1 - r0, w = c1 - c0;
    if (deep > 3 || (h < 15 && w < 17) || (h < 11 && w < 24)) { fields.push(p.room(kinds[n++ % 12], [r0, c0, r1, c1], { carve: false, top: undefined })); return; }
    if (w > h * 1.15) { const c = R.int(c0 + 7, c1 - 7); for (let r = r0; r <= r1; r++) p.set(r, c, '|'); for (const r of [R.int(r0 + 1, (r0 + r1) / 2 - 1), R.int((r0 + r1) / 2 + 1, r1 - 2)]) { p.set(r | 0, c, '.'); p.set((r | 0) + 1, c, '.'); p.keep.add(`${r | 0},${c}`); } cut([r0, c0, r1, c - 1], deep + 1); cut([r0, c + 1, r1, c1], deep + 1); }
    else { const r = R.int(r0 + 6, r1 - 6); for (let c = c0; c <= c1; c++) p.set(r, c, '-'); for (const c of [R.int(c0 + 1, (c0 + c1) / 2 - 1), R.int((c0 + c1) / 2 + 1, c1 - 2)]) { p.set(r, c | 0, '.'); p.set(r, (c | 0) + 1, '.'); p.keep.add(`${r},${c | 0}`); } cut([r0, c0, r - 1, c1], deep + 1); cut([r + 1, c0, r1, c1], deep + 1); }
  };
  cut([1, 1, 41, 40], 0);
  // The hamlet, down the coast side: a cobbled street with cottages either side of it.
  for (let r = 1; r <= 41; r++) p.set(r, 41, '|'); for (const r of [4, 5, 15, 16, 25, 26, 36, 37]) p.set(r + R.int(-1, 1), 41, '.'); for (const r of [5, 16, 26, 37]) p.set(r, 41, '.');
  p.room('street', [1, 42, 41, 55], { carve: false, top: undefined });
  const inns = R.shuffle(['cottage', 'inn', 'smithy', 'cottage', 'netloft']); p.extra.houses = [];
  [[2, 44, 8, 51], [11, 47, 17, 54], [20, 43, 26, 50], [29, 47, 34, 54], [2, 0, 0, 0]].slice(0, 4).forEach(([r0, c0, r1, c1], i) => {
    p.fill([r0, c0, r1, c1], '#'); const it = p.room(inns[i], [r0 + 1, c0 + 1, r1 - 1, c1 - 1], { top: 3 }); p.door(r1, R.int(c0 + 1, c0 + 3), 'ns', 'house'); p.door(R.int(r0 + 1, r1 - 2), i % 2 ? c0 : c1, 'ew', 'house'); p.window(r1, c1 - 2, 'ns'); p.window(r0, c0 + 3, 'ns'); p.extra.houses.push([r0, c0], [r1, c1]);
    p.block(r0 + 1, c0 + 1, it.type === 'cottage' ? 'H' : '='); p.block(r0 + 3, c0 + 4, '='); p.block(r0 + 1, c1 - 1, it.type === 'cottage' ? '%' : '=');
  });
  // Ruined chapel on the moor: walls to the waist and one gable, with the generator in what is left of it.
  const ruin = p.list('ruin')[0] ?? fields[0]; { const [r0, c0, r1, c1] = ruin.at, r = Math.min(r1 - 6, ((r0 + r1) >> 1) - 3), c = Math.min(c1 - 6, ((c0 + c1) >> 1) - 3); const a = Math.max(r0 + 1, r), b = Math.max(c0 + 1, c); p.fill([a, b, a + 5, b + 5], '.'); p.fill([a, b, a, b + 5], '#'); p.set(a, b + 2, '.'); for (let k = 1; k <= 5; k++) if (k !== 3) { p.set(a + k, b, '='); p.set(a + k, b + 5, k === 2 ? '.' : '='); } p.set(a + 2, b + 3, 'P'); p.keep.add(`${a + 3},${b + 3}`); p.extra.ruin = [[a, b]]; }
  for (const it of fields) {
    const [r0, c0, r1, c1] = it.at, mr = (r0 + r1) >> 1, mc = (c0 + c1) >> 1;
    if (it.type === 'bog') for (let i = 0; i < 9; i++) p.drop('=', it, { solid: true });
    if (it.type === 'stones') for (let i = 0; i < 9; i++) p.block(Math.round(mr + Math.sin(i * 0.698) * 2.8), Math.round(mc + Math.cos(i * 0.698) * 2.8), '%');
    if (it.type === 'pasture') { for (let i = 0; i < 2; i++) p.drop('=', it, { solid: true }); }
    if (it.type === 'heather') for (let i = 0; i < 3; i++) p.drop('T', it, { solid: true });
    if (R.chance(0.6)) for (let c = c0 + 1; c < c1 - 1; c++) if (R.chance(0.7)) p.block(R.pick([r0 + 2, r0 + 2, r0 + 3]), c, '%');
  }
  const x = R.int(16, 28); p.set(42, x - 1, '#'); p.set(42, x + 1, '#'); p.set(42, x, 'X'); for (let r = 39; r <= 41; r++) p.set(r, x, '.'); p.set(40, x, 'S'); p.keep.add(`41,${x}`); p.keep.add(`39,${x}`);
  p.seal('%', [40, x]);
  p.drop('M', 'heather', { test: (r) => r < 26 });
  for (const t of ['cottage', 'inn', 'smithy', 'netloft']) p.locker(t, 4); for (const t of ['pasture', 'heather', 'street', 'pasture', 'bog', 'heather']) p.hut(t, true); p.cabinets(['cottage', 'inn', 'smithy', 'netloft', 'cottage']);
  p.lamp('moor', 39, x); p.lamp('street', 9, 47); p.lamp('street', 27, 48); for (const t of inns.slice(0, 3)) p.lamp(t); p.lamp('ruin'); p.lamp('stones');
  p.each('B', ['heather', 'pasture', 'bog', 'stones', 'street', 'inn', 'pasture']); p.each('O', ['heather', 'pasture', 'bog', 'pasture', 'street', 'street', 'stones', 'inn', 'cottage']); p.each('A', ['smithy', 'stones']); p.each('N', ['cottage', 'heather']);
  for (const [w, t] of [['inn', 'DO NOT LOOK\nFOR THE DOG'], ['cottage', 'THREE TIMES\nAND YOU ARE HIS'], ['smithy', '3 FUSES'], ['netloft', 'THE VANES\nPOINT AT IT'], ['cottage', 'HOLD\nSTILL']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateMoor(seed) {
  const p = settle('Fennow Moor', seed, build, { lockers: 6, cabinets: 5 });
  return p.finish({
    id: 'moor', name: 'Fennow Moor', seed,
    description: 'Fog, heather and miles of low stone wall, with a dying fishing hamlet along one side. You will see it before it matters. Every weathervane points at it.',
    generatorHint: 'The generator is in the ruined chapel, out on the moor.',
    theme: { style: 'moor', outdoor: true, lamp: 0xd8c890, ambient: 0x5c6876, fog: 0x1c242a, fogDensity: 0.044, ambience: { drone: 33, draught: 110, gain: 0.06 }, outdoorMuffle: 0.3 },
    title: { row: 40, col: p.find('S')[1] },
    base: { top: undefined, floor: 'moorGrass', wall: 'drystone', outer: 'drystone', outerTop: 3, lamp: 3.4, skirt: 'drystone', steps: 'marble' },
    skins: { heather: ['heather'], bog: ['mud'], pasture: ['moorGrass'], stones: ['moorGrass'], ruin: ['moorGrass'], street: ['cobbles'], cottage: ['planks', 'limewash', 'rafters'], inn: ['planks', 'limewash', 'rafters'], smithy: ['wardConcrete', 'drystone', 'rafters'], netloft: ['planks', 'barnBoards', 'rafters'] },
    smears: ['moor', 'street', 'inn'], missions: ['heather', 'pasture', 'bog', 'stones', 'inn', 'cottage', 'smithy', 'netloft', 'ruin', 'street'],
  });
}
