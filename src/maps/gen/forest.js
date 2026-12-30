// Blackpine Woods: clearings strung along trails that wander through solid pine, cut in two by a creek. The cabin, tower,
// camp, bus and standing stones trade places.
import { Plan, settle } from './plan.js';

const ROWS = 43, COLS = 53;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, 'T'), { R } = p;
  const kinds = R.shuffle(['camp', 'stones', 'bus', 'graves', 'pond']);
  const start = [37, 24 + R.int(-3, 3)], cabin = [21, 15 + R.int(0, 3)], tower = [9, 42];
  const places = [[8, 9], [8, 25 + R.int(-2, 2)], [33, 9], [35, 43], [22, 43]].map(([r, c]) => [r + R.int(-1, 1), c + R.int(-1, 1)]);
  const clearing = (type, [r, c], size) => {
    p.blob(r, c, size, '.', 0.6);
    return p.room(type, [Math.max(1, r - size), Math.max(1, c - size), Math.min(ROWS - 2, r + size), Math.min(COLS - 2, c + size)], { carve: false, top: undefined });
  };
  p.room('woods', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });
  places.forEach((at, i) => clearing(kinds[i], at, 5));
  clearing('start', start, 4); p.blob(cabin[0], cabin[1], 7.4, '.', 0.2); p.blob(tower[0] + 2, tower[1], 6.6, '.', 0.2);
  const hubs = [start, cabin, tower, ...places];
  const links = [[0, 1], [0, 5], [0, 6], [1, 3], [1, 4], [1, 5], [2, 4], [2, 7], [6, 7], [3, 4], [1, 7]];
  for (const [a, b] of links) p.trail(hubs[a], hubs[b], { width: 2, wander: 0.45 });
  for (let i = 0; i < 4; i++) p.trail(R.pick(hubs), [R.int(4, 38), R.int(4, 48)], { width: 2, wander: 0.4 });
  p.seal('T', start);

  // The creek: three cells wide, sliding a cell east or west as it goes. Each row is its own zone.
  let c = 32 + R.int(-1, 1);
  const creek = [];
  for (let r = 1; r < ROWS - 1; r++) { if (r % 2 && R.chance(0.55)) c = Math.max(30, Math.min(35, c + R.pick([-1, 1]))); creek.push([r, c]); p.fill([r, c, r, c + 2], ','); }
  p.extra.creek = creek;

  // Cabin: 9 x 7 outside, generator on the porch side, windows front and back.
  const [r0, c0] = [cabin[0] - 3, cabin[1] - 4];
  p.fill([r0 - 1, c0 - 1, r0 + 7, c0 + 9], '.'); p.fill([r0, c0, r0 + 6, c0 + 8], '#');
  const hut = p.room('cabin', [r0 + 1, c0 + 1, r0 + 5, c0 + 7], { top: 3.6 });
  p.door(r0 + 6, c0 + R.int(2, 3), 'ns', 'cabin'); p.door(r0 + R.int(2, 4), c0 + 8, 'ew', 'cabin');
  p.window(r0 + 6, c0 + 6, 'ns'); p.window(r0, c0 + 4, 'ns');
  p.set(r0 + 1, c0 + 1, 'H'); p.set(r0 + 1, c0 + 7, '='); p.set(r0 + 3, c0 + 4, '=');
  p.set(r0 + 3, c0 - 1, 'P'); p.keep.add(`${r0 + 4},${c0 - 1}`); p.extra.cabin = [[r0, c0]];

  // Lookout: a platform 5 m up inside a ring of rails, and a flight of steps running south off it.
  const [tr, tc] = [tower[0] - 5, tower[1] - 1];
  p.fill([tr - 1, tc - 2, tr + 11, tc + 4], '.'); p.fill([tr, tc - 1, tr, tc + 3], '-'); p.fill([tr + 4, tc - 1, tr + 4, tc + 3], '-');
  for (let r = tr + 1; r <= tr + 3; r++) { p.set(r, tc - 1, '|'); p.set(r, tc + 3, '|'); }
  p.room('tower', [tr + 1, tc, tr + 3, tc + 2], { y: 5, top: undefined });
  p.ramp([tr + 4, tc + 1, tr + 9, tc + 1], 'row', 5, 0);
  for (let r = tr + 5; r <= tr + 9; r++) { p.set(r, tc, '|'); p.set(r, tc + 2, '|'); }
  p.extra.tower = [[tr, tc]];

  // The gate.
  const x = start[1];
  p.fill([start[0], x - 1, 41, x + 1], '.'); p.set(42, x - 1, '#'); p.set(42, x + 1, '#'); p.set(42, x, 'X'); p.set(38, x, 'S');
  p.keep.add(`41,${x}`);
  const at = (t) => { const [a, b, d, e] = p.list(t)[0].at; return [(a + d) >> 1, (b + e) >> 1]; };
  { const [r, k] = at('camp'); p.set(r, k, 'C'); p.extra.fire = [[r, k]]; for (const [a, b] of [[-2, -2], [2, 2], [-2, 2]]) p.block(r + a, k + b, '='); }
  { const [r, k] = at('stones'); for (let i = 0; i < 7; i++) p.block(Math.round(r + Math.sin(i * 0.9) * 3), Math.round(k + Math.cos(i * 0.9) * 3), '%'); p.extra.altar = [[r, k]]; p.set(r, k, '='); }
  { const [r, k] = at('bus'); for (let i = -2; i <= 2; i++) p.set(r, k + i, '%'); p.extra.bus = [[r, k]]; }
  { const [r, k] = at('graves'); for (const a of [-2, 0, 2]) for (const b of [-3, -1, 1, 3]) if (R.chance(0.8)) p.block(r + a, k + b, '='); }
  { const [r, k] = at('pond'); for (let a = -1; a <= 1; a++) for (let b = -2; b <= 2; b++) p.set(r + a, k + b, '='); p.extra.pond = [[r, k]]; }
  p.seal('T', [38, x]);
  for (let i = 0; i < 60; i++) p.drop('T', ['woods', ...kinds, 'start'][i % 7], { solid: true });
  for (let i = 0; i < 9; i++) p.drop('=', 'woods', { solid: true });
  p.drop('M', R.pick(['stones', 'graves', 'bus']));
  p.locker(hut); for (const t of kinds) p.hut(t, true); p.hut('start'); p.hut('woods', true); p.hut('woods', true);
  p.cabinets([hut, hut]);
  p.lamp(hut); p.lamp('start'); p.lamp('camp'); p.lamp('graves'); p.lamp('bus'); p.lamp('tower'); p.lamp('woods', 21, 27); p.lamp('woods', 30, 39);
  p.each('B', [...kinds, 'tower', 'woods']); p.each('O', [...kinds, 'woods', 'woods', 'woods', hut]); p.each('A', ['tower', 'pond']); p.each('N', ['stones', hut]);
  for (const [w, t] of [['cabin', 'RANGER\nIS OUT'], ['cabin', '3 FUSES'], ['cabin', 'HOLD\nSTILL'], ['cabin', 'WHEN THE\nLIGHTS DIE']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateForest(seed) {
  const p = settle('Blackpine Woods', seed, build, { lockers: 5 });
  // extra spots were mirrored with the plan; a creek row starts from its western cell either way.
  const zones = p.extra.creek.map(([r]) => { const c = p.g[r].indexOf(','); return { at: [r, c, r, c + 2], y: -0.4, top: undefined, floor: 'creekBed', wall: 'mud', outer: 'mud', outerTop: 2.8, skirt: 'mud', lamp: 3.4 }; });
  return p.finish({
    id: 'forest', name: 'Blackpine Woods', seed,
    description: 'Trails wandering through black pine: a cabin, a lookout, an abandoned bus and older things. Fireflies go dark when something passes.',
    generatorHint: 'The generator stands against the end wall of the ranger cabin.',
    theme: { style: 'forest', outdoor: true, lamp: 11060440, ambient: 4487264, fog: 0x101d28, fogDensity: 0.03, ambience: { drone: 38, draught: 180, gain: 0.05 }, outdoorMuffle: 0.4 },
    title: { row: 38, col: p.find('S')[1] },
    base: { top: undefined, floor: 'needles', wall: 'mud', outer: 'logsOut', outerTop: 2.8, lamp: 3.4, skirt: 'logs', steps: 'planks' },
    skins: { camp: ['meadow'], stones: ['meadow'], bus: ['trail'], graves: ['mud'], pond: ['meadow'], start: ['trail'], cabin: ['planks', 'logs', 'planks'], tower: ['planks', 'logs'] },
    zones, smears: ['start', 'bus', 'camp'], missions: ['camp', 'stones', 'bus', 'graves', 'pond', 'cabin', 'tower', 'woods'],
  });
}
