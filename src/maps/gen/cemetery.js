// St. Orrin's, for The Mourner. Paths that are nothing but loops, hooked through each other like links of a chain, with
// streams cut across them. Any way you walk, you can come back round on yourself, or lose your trail in the water.
import { Plan, settle } from './plan.js';

const ROWS = 41, COLS = 55;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, 'T'), { R } = p;
  p.room('paths', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });
  const names = R.shuffle(['willows', 'angels', 'paupers', 'soldiers', 'crypts', 'bog']);
  const rings = [[11, 10], [10, 27], [11, 44], [29, 10], [28, 27], [29, 44]].map(([r, c]) => [r + R.int(-1, 1), c + R.int(-1, 1), R.next() * 0.8 + 6.6, R.next() * 1.4 + 8.4]);
  rings.forEach(([r, c, h, w], i) => {
    p.room(names[i], [Math.max(1, r - 6), Math.max(1, c - 7), Math.min(ROWS - 3, r + 6), Math.min(COLS - 2, c + 7)], { carve: false, top: undefined });
    for (let a = 0; a < Math.PI * 2; a += 0.05) { const y = Math.round(r + Math.sin(a) * h), x = Math.round(c + Math.cos(a) * w); for (const [dy, dx] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (y + dy > 0 && x + dx > 0 && y + dy < ROWS - 2 && x + dx < COLS - 1) p.set(y + dy, x + dx, '.'); }
    p.blob(r, c, R.pick([3, 3.6]), '.', 0.4); const a = R.next() * 6.3; for (const t of [a, a + 2.5]) p.trail([r, c], [Math.round(r + Math.sin(t) * (h - 1)), Math.round(c + Math.cos(t) * (w - 1))], { width: 1, wander: 0.1 });
  });
  const st = [37, 27]; p.fill([33, 25, 39, 29], '.');
  for (const [a, b] of [[4, 3], [4, 5], [3, 0], [5, 2], [1, 0], [1, 2]]) p.trail(rings[a].slice(0, 2), rings[b].slice(0, 2), { width: 2, wander: 0.2 }); p.trail([34, 27], rings[4].slice(0, 2), { width: 2, wander: 0.2 });
  p.seal('T', st);
  // Two streams, north to south and west to east. Ankle deep, so you can wade them anywhere.
  const wet = new Set(); let c = R.pick([18, 19, 35, 36]); for (let r = 1; r < ROWS - 3; r++) { if (R.chance(0.4)) c = Math.max(17, Math.min(37, c + R.pick([-1, 1]))); for (const k of [c, c + 1]) if (Math.abs(k - 27) > 3 || r < 32) wet.add(`${r},${k}`); }
  let r = 19 + R.int(-1, 2); for (let k = 1; k < COLS - 1; k++) { if (R.chance(0.35)) r = Math.max(17, Math.min(23, r + R.pick([-1, 1]))); for (const q of [r, r + 1]) wet.add(`${q},${k}`); }
  for (const key of wet) { const [y, x] = key.split(',').map(Number); if (p.at(y, x) !== '#') p.set(y, x, ','); } p.extra.stream = [...wet].map((k) => k.split(',').map(Number));
  // Chapel with the generator, in place of one ring's middle.
  const home = rings[names.indexOf('crypts')], [q, k] = [home[0] - 4, home[1] - 4]; p.fill([q - 1, k - 1, q + 7, k + 9], '.'); p.fill([q, k, q + 6, k + 8], '#'); p.extra.chapel = [[q, k]];
  const chapel = p.room('chapel', [q + 1, k + 1, q + 5, k + 7], { top: 4.4 }); p.door(q + 6, k + 4, 'ns', 'chapel'); p.door(q + R.int(2, 4), k, 'ew', 'chapel'); p.window(q, k + 2, 'ns'); p.window(q, k + 6, 'ns'); p.set(q + 2, k + 6, 'P'); for (const x of [2, 3, 5]) p.block(q + 4, k + x, '=');
  p.set(40, 26, '#'); p.set(40, 28, '#'); p.set(40, 27, 'X'); p.fill([33, 25, 39, 29], '.'); p.set(38, 27, 'S'); p.keep.add('39,27');
  p.seal('T', [38, 27]);
  const plots = { angels: '=', soldiers: '=', paupers: '=', willows: 'T', bog: '%' };
  for (const [t, ch] of Object.entries(plots)) for (let i = 0; i < (t === 'bog' ? 7 : 13); i++) p.drop(ch, t, { solid: true }); for (let i = 0; i < 16; i++) p.drop('=', 'paths', { solid: true });
  p.drop('M', R.pick(['willows', 'bog', 'angels']), { test: (y) => y < 26 });
  p.locker(chapel); for (const t of [...names, 'paths', 'paths']) p.hut(t, true); p.cabinets([chapel, chapel]);
  p.lamp(chapel); p.lamp('paths', 36, 25); for (const t of names) p.lamp(t);
  p.each('B', [...names, 'paths']); p.each('O', [...names, 'paths', 'paths', 'paths']); p.each('A', ['angels', chapel]); p.each('N', ['willows', chapel]);
  for (const [w, t] of [['chapel', 'IT FOLLOWS\nTHE SCENT'], ['chapel', 'CROSS\nTHE WATER'], ['chapel', '3 FUSES'], ['chapel', 'HOLD\nSTILL']]) p.scrawl(w, t);
  return p;
}

export function generateCemetery(seed) {
  const p = settle("St. Orrin's Cemetery", seed, build, { lockers: 6, floor: 1000 });
  // The stream lies a little below the paths, one zone per run of cells.
  const zones = []; p.g.forEach((row, r) => { for (let c = 0; c < p.cols; c++) if (row[c] === ',') { let e = c; while (row[e + 1] === ',') e++; zones.push({ at: [r, c, r, e], y: -0.35, top: undefined, floor: 'creekBed', wall: 'mud', outer: 'gardenWall', outerTop: 3, skirt: 'mud', lamp: 3.4 }); c = e; } });
  return p.finish({
    id: 'cemetery', name: "St. Orrin's Cemetery", seed,
    description: 'Yew-dark paths that only ever loop, and cold streams across them. It follows where you have walked. Grave candles go out as it passes.',
    generatorHint: 'The generator is in the chapel, among the crypts.',
    theme: { style: 'cemetery', outdoor: true, lamp: 0xb8c8a0, ambient: 0x4c5a6c, fog: 0x141c20, fogDensity: 0.034, ambience: { drone: 37, draught: 140, gain: 0.05 }, outdoorMuffle: 0.4 },
    title: { row: 36, col: 27 },
    base: { top: undefined, floor: 'trail', wall: 'gardenWall', outer: 'gardenWall', outerTop: 3, lamp: 3.4, skirt: 'mud', steps: 'marble' },
    skins: { willows: ['meadow'], angels: ['lawn'], paupers: ['mud'], soldiers: ['lawn'], crypts: ['gravel'], bog: ['mud'], chapel: ['marble', 'gardenWall', 'rafters'] },
    zones, smears: ['paths', 'crypts'], missions: ['willows', 'angels', 'paupers', 'soldiers', 'bog', 'chapel', 'paths', 'crypts'],
  });
}
