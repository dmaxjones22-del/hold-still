// Ashgrove Sculpture Garden, for The Still One. A formal garden: two avenues cross at a pool, and each quarter is hedged or
// pillared its own way. Long views down the avenues, blind corners the moment you leave them.
import { Plan, settle } from './plan.js';

const ROWS = 41, COLS = 51, MR = 21, MC = 25;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  p.room('walk', [1, 1, 39, 49], { top: undefined });
  const styles = R.shuffle(['knot', 'colonnade', 'parterre', 'grove']);
  [[11, 3, 18, 22], [11, 28, 18, 47], [24, 3, 36, 22], [24, 28, 36, 47]].forEach((at, i) => {
    const [r0, c0, r1, c1] = at, s = styles[i];
    p.room(s, at, { top: undefined });
    // A hedge round each quarter, with an opening on every side.
    for (let c = c0; c <= c1; c++) { p.set(r0, c, '%'); p.set(r1, c, '%'); }
    for (let r = r0; r <= r1; r++) { p.set(r, c0, '%'); p.set(r, c1, '%'); }
    const gap = (r, c, dr, dc) => { p.set(r, c, '.'); p.set(r + dr, c + dc, '.'); };
    gap(r0, R.int(c0 + 3, c1 - 4), 0, 1); gap(r1, R.int(c0 + 3, c1 - 4), 0, 1); gap(R.int(r0 + 2, r1 - 3), c0, 1, 0); gap(R.int(r0 + 2, r1 - 3), c1, 1, 0);
    if (s === 'knot') { // hedges inside hedges
      for (let c = c0 + 3; c <= c1 - 3; c++) { p.set(r0 + 2, c, '%'); p.set(r1 - 2, c, '%'); }
      for (let r = r0 + 2; r <= r1 - 2; r++) { p.set(r, c0 + 3, '%'); p.set(r, c1 - 3, '%'); }
      for (const c of [R.int(c0 + 5, c0 + 8), R.int(c1 - 8, c1 - 5)]) { p.set(r0 + 2, c, '.'); p.set(r1 - 2, c + (c < MC ? 1 : -1), '.'); }
      p.set((r0 + r1) >> 1, c0 + 3, '.'); p.set((r0 + r1) >> 1, c1 - 3, '.');
    }
    if (s === 'colonnade') for (let r = r0 + 2; r < r1 - 1; r += 3) for (let c = c0 + 2; c < c1 - 1; c += 3) p.block(r, c, '%');
    if (s === 'parterre') for (let r = r0 + 2; r < r1 - 1; r += 2) for (let c = c0 + 2; c < c1 - 2; c += 5) { const o = (r / 2) % 2 ? 0 : 2; p.block(r, c + o, '%'); p.block(r, c + o + 1, '%'); }
    if (s === 'grove') for (let r = r0 + 2; r < r1 - 1; r += 2) for (let c = c0 + 2 + ((r >> 1) % 2) * 2; c < c1 - 1; c += 4) p.block(r, c, '=');
  });
  // The pool where the avenues meet, with room to walk round.
  p.fill([MR - 1, MC - 1, MR, MC + 1], '='); p.extra.pool = [[MR, MC]];
  // Orangery across the top: glass front, two doors, generator among the pots.
  p.fill([1, 13, 9, 37], '#');
  const glass = p.room('orangery', [2, 14, 8, 36], { top: 4.6 });
  for (let c = 15; c <= 35; c++) if (c % 4 !== 1) p.window(9, c, 'ns');
  for (const c of [R.int(15, 18), R.int(32, 35)]) p.door(9, c, 'ns', 'orangery');
  p.door(R.int(4, 6), 13, 'ew', 'orangery'); p.door(R.int(4, 6), 37, 'ew', 'orangery');
  p.set(4, MC + R.int(-3, 3), 'P');
  for (const r of [4, 6]) for (let c = 16; c <= 34; c += 3) p.block(r, c, '=');
  // Potting shed and stone store in the top corners.
  for (const [c0, c1, t, dc] of [[2, 9, 'potting', R.int(3, 8)], [41, 48, 'stones', R.int(42, 47)]]) { p.fill([1, c0, 7, c1], '#'); p.room(t, [2, c0 + 1, 6, c1 - 1], { top: 3 }); p.door(7, dc < c0 + 1 ? c0 + 1 : Math.min(dc, c1 - 1), 'ns', t); p.door(R.int(3, 5), c0 === 2 ? c1 : c0, 'ew', t); }
  for (const t of ['potting', 'stones']) for (let i = 0; i < 3; i++) p.drop('=', t, { solid: true });
  // Statues line the avenues in pairs.
  for (let r = 25; r <= 36; r += 3) for (const c of [MC - 2, MC + 2]) p.block(r, c, '=');
  for (let c = 5; c <= 46; c += 4) if (Math.abs(c - MC) > 4) for (const r of [19, 23]) p.block(r, c, '=');
  for (let i = 0; i < 8; i++) p.drop('=', 'walk', { solid: true });
  const x = MC + R.int(-1, 1); p.set(40, x, 'X'); p.set(37, x, 'S'); p.keep.add(`39,${x}`);
  p.drop('M', R.pick(['knot', 'grove']));
  for (const t of ['walk', 'walk', 'walk', 'walk', 'orangery', 'orangery', 'potting', 'stones']) p.locker(t, 7);
  p.hut('grove', true); p.hut('colonnade', true); p.hut('parterre');
  p.cabinets(['orangery', 'orangery', 'potting', 'stones', 'walk', 'walk', 'walk']);
  p.lamp('orangery', 7, 25); p.lamp('potting'); p.lamp('stones'); p.lamp('walk', 19, 25); p.lamp('walk', 36, 25); p.lamp('walk', 21, 6); p.lamp('walk', 21, 44); p.lamp('knot');
  p.each('B', ['knot', 'grove', 'colonnade', 'parterre', 'orangery', 'walk', 'stones']); p.each('O', ['walk', 'walk', 'walk', 'orangery', 'knot', 'grove', 'parterre', 'colonnade', 'potting']);
  p.each('A', ['potting', 'grove']); p.each('N', ['knot', 'stones']);
  for (const [w, t] of [['walk', 'DONT\nLOOK AWAY'], ['walk', 'COUNT\nTHE STATUES'], ['orangery', '3 FUSES'], ['potting', 'ONE MORE\nTHAN BEFORE'], ['stones', 'HE CARVED\nIT ASLEEP'], ['walk', 'HOLD\nSTILL']]) p.scrawl(w, t);
  return p;
}

export function generateGarden(seed) {
  const p = settle('Ashgrove Sculpture Garden', seed, build, { lockers: 7 });
  return p.finish({
    id: 'garden', name: 'Ashgrove Sculpture Garden', seed,
    description: 'Clipped hedges, colonnades and far too many statues. Turning a corner means taking your eyes off one of them. When the doves go up, something moved.',
    generatorHint: 'The generator is in the orangery, among the pots.',
    theme: { style: 'garden', outdoor: true, lamp: 0xc8d0a8, ambient: 0x586a86, fog: 0x121a26, fogDensity: 0.026, ambience: { drone: 40, draught: 160, gain: 0.045 }, outdoorMuffle: 0.4 },
    title: { row: 36, col: 25 },
    base: { top: undefined, floor: 'gravel', wall: 'gardenWall', outer: 'gardenWall', outerTop: 3.6, lamp: 3.4, skirt: 'gardenWall', steps: 'marble' },
    skins: { walk: ['gravel'], knot: ['lawn'], colonnade: ['marble'], parterre: ['lawn'], grove: ['lawn'], orangery: ['marble', 'limewash', 'rafters'], potting: ['wardConcrete', 'gardenWall', 'planks'], stones: ['wardConcrete', 'gardenWall', 'planks'] },
    smears: ['walk', 'orangery'], missions: ['knot', 'colonnade', 'parterre', 'grove', 'orangery', 'potting', 'stones', 'walk'],
  });
}
