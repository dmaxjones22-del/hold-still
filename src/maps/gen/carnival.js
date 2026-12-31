// Merriweather's, for The Grinner. Round tents thrown down about a carousel, with wide crossings where something can come at
// you from either side, and a hall of mirrors with a new floor plan every season.
import { Plan, settle } from './plan.js';

const ROWS = 41, COLS = 53;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, '.'), { R } = p;
  p.fill([0, 0, 0, COLS - 1], '-'); p.fill([ROWS - 1, 0, ROWS - 1, COLS - 1], '-'); for (let r = 1; r < ROWS - 1; r++) { p.set(r, 0, '|'); p.set(r, COLS - 1, '|'); }
  p.room('midway', [0, 0, ROWS - 1, COLS - 1], { carve: false, top: undefined });
  const hub = [20, 26 + R.int(-1, 1)]; p.fill([hub[0] - 1, hub[1] - 1, hub[0] + 1, hub[1] + 1], '%'); p.extra.carousel = [[...hub]];
  // Tents are true rounds: a ring of wall and two or three flaps.
  const names = R.shuffle(['bigtop', 'fortune', 'menagerie', 'sideshow']);
  const size = { bigtop: 6.4, fortune: 4.2, menagerie: 5.2, sideshow: 4.8 };
  const pegs = R.shuffle([[8, 9], [8, 27], [31, 9], [32, 41]]);
  p.extra.tents = [];
  names.forEach((name, i) => {
    const [r, c] = pegs[i], s = size[name];
    const inside = [];
    for (let y = Math.ceil(r - s); y <= r + s; y++) for (let x = Math.ceil(c - s); x <= c + s; x++) { const d = Math.hypot(y - r, x - c); if (d > s || y < 1 || x < 1) continue; if (d > s - 1.25) p.set(y, x, '#'); else { p.set(y, x, '.'); inside.push([y, x]); } }
    p.room(name, [Math.min(...inside.map((q) => q[0])), Math.min(...inside.map((q) => q[1])), Math.max(...inside.map((q) => q[0])), Math.max(...inside.map((q) => q[1]))], { carve: false, top: 4.4 });
    const flaps = R.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]).slice(0, 3); if (r < 12 && !flaps.some(([a]) => a === 1)) flaps[0] = [1, 0]; if (r > 28 && !flaps.some(([a]) => a === -1)) flaps[0] = [-1, 0];
    for (const [dy, dx] of flaps) for (let k = 1; k < s + 1; k++) { const y = r + dy * k, x = c + dx * k; if (p.at(y, x) === '#') p.door(y, x, dy ? 'ns' : 'ew', 'flap'); }
    p.extra.tents.push([r, c]); p.extra[`${name}At`] = [[r, c]];
    if (name === 'bigtop') { for (const a of [0, 1, 2, 3, 4, 5, 6, 7]) p.block(Math.round(r + Math.sin(a * 0.785) * 2.6), Math.round(c + Math.cos(a * 0.785) * 2.6), '-'); p.block(r, c, '='); }
    if (name === 'fortune') { p.set(r, c, '='); }
    if (name === 'menagerie') for (const [y, x] of [[-2, -1], [-2, 1], [2, -1], [2, 1], [0, 0]]) p.block(r + y, c + x, '%');
    if (name === 'sideshow') for (const [y, x] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) p.block(r + y, c + x, '=');
  });
  // Hall of mirrors: posts on every other cell, each joined to a neighbour by one pane.
  const m = [3, 37]; p.fill([m[0], m[1], m[0] + 14, m[1] + 14], '#'); const maze = p.room('mirrors', [m[0] + 1, m[1] + 1, m[0] + 13, m[1] + 13], { top: 3 });
  for (let r = m[0] + 2; r < m[0] + 13; r += 2) for (let c = m[1] + 2; c < m[1] + 13; c += 2) { p.set(r, c, '%'); if (R.chance(0.86)) { const [dr, dc] = R.pick(r === m[0] + 2 ? [[-1, 0], [1, 0], [0, 1], [0, -1]] : [[1, 0], [0, 1], [0, -1]]); if (p.at(r + dr, c + dc) === '.') p.set(r + dr, c + dc, '%'); } }
  p.fill([m[0] + 7, m[1] + 7, m[0] + 7, m[1] + 7], '.');
  for (const [r, c, axis] of [[m[0] + 14, m[1] + 1 + 2 * R.int(0, 6), 'ns'], [m[0] + 1 + 2 * R.int(0, 6), m[1], 'ew'], [m[0] + 1 + 2 * R.int(3, 6), m[1], 'ew']]) p.door(r, c, axis, 'mirrors');
  // Ferris wheel, generator truck, stalls in ragged rows along the crossings.
  p.room('wheel', [16, 42, 25, 51], { carve: false, top: undefined }); const w = [23, 46]; p.fill([w[0], w[1] - 1, w[0], w[1] + 1], '%'); p.extra.wheel = [[...w]];
  p.room('trucks', [17, 1, 24, 9], { carve: false, top: undefined }); p.set(20, 4, 'P'); p.keep.add('21,4'); p.block(18, 7, '%'); p.block(18, 8, '%'); p.block(23, 6, '%'); p.block(23, 7, '%');
  p.extra.stalls = [];
  for (const [r, c0, c1] of [[15, 14, 33], [26, 15, 38], [36, 18, 32]]) for (let c = c0; c + 1 <= c1; c += R.int(4, 5)) if (Math.abs(c - hub[1]) > 1 && p.at(r, c) === '.' && p.at(r, c + 1) === '.' && p.at(r + 1, c) === '.' && p.at(r - 1, c) === '.' && !p.nearDoor(r, c) && !p.nearDoor(r, c + 1)) { p.set(r, c, '='); p.set(r, c + 1, '='); p.extra.stalls.push([r, c]); }
  const x = 25 + R.int(-2, 2); p.set(40, x - 1, '#'); p.set(40, x + 1, '#'); p.set(40, x, 'X'); p.set(38, x, 'S'); p.keep.add(`39,${x}`);
  for (let i = 0; i < 10; i++) p.drop('C%'[i % 2], 'midway', { solid: true });
  p.drop('M', R.pick([maze, 'menagerie']));
  for (const t of ['bigtop', 'menagerie', 'sideshow', 'fortune', maze, maze]) p.locker(t, 4); for (const t of ['midway', 'midway', 'midway', 'wheel', 'trucks']) p.hut(t, true);
  p.cabinets(['bigtop', 'menagerie', 'sideshow', 'fortune', maze, maze]);
  p.lamp('midway', hub[0] + 3, hub[1] + 2); p.lamp('midway', 37, x + 2); p.lamp('bigtop'); p.lamp('menagerie'); p.lamp('sideshow'); p.lamp(maze); p.lamp('trucks'); p.lamp('wheel');
  p.each('B', ['bigtop', 'menagerie', 'sideshow', 'fortune', maze, 'wheel', 'midway']); p.each('O', ['midway', 'midway', 'midway', 'midway', 'midway', 'bigtop', 'wheel', maze, 'trucks']); p.each('A', ['fortune', maze]); p.each('N', ['sideshow', 'bigtop']);
  for (const [q, t] of [['mirrors', 'BEHIND\nYOU'], ['mirrors', 'DONT\nBLINK'], ['bigtop', 'SMILE'], ['sideshow', '3 FUSES'], ['menagerie', 'WHO OPENED\nTHE CAGE'], ['fortune', 'HOLD\nSTILL']]) p.scrawl(q, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateCarnival(seed) {
  const p = settle("Merriweather's", seed, build, { lockers: 6 });
  return p.finish({
    id: 'carnival', name: "Merriweather's Carnival", seed,
    description: 'A travelling carnival that stopped travelling. Tents, a carousel, a hall of mirrors that is never the same twice. The bulbs go out wherever it stands.',
    generatorHint: 'The generator is with the trucks, on the edge of the ground.',
    theme: { style: 'carnival', outdoor: true, lamp: 0xffc070, ambient: 0x5a4a6c, fog: 0x160f1c, fogDensity: 0.028, ambience: { drone: 45, draught: 170, gain: 0.045 }, outdoorMuffle: 0.4 },
    title: { row: 34, col: p.find('S')[1] },
    base: { top: undefined, floor: 'trodden', wall: 'canvasStripe', outer: 'canvasStripe', outerTop: 4.4, lamp: 3.4, skirt: 'planks', steps: 'planks' },
    skins: { midway: ['trodden'], bigtop: ['straw', 'canvasStripe', 'canvasTop'], fortune: ['rug', 'canvasPurple', 'canvasTop'], menagerie: ['straw', 'canvasStripe', 'canvasTop'], sideshow: ['planks', 'canvasPurple', 'canvasTop'], mirrors: ['cellarCheck', 'funhouse', 'mineRoof'], wheel: ['trodden'], trucks: ['trodden'] },
    smears: ['midway', 'mirrors', 'bigtop'], missions: ['bigtop', 'fortune', 'menagerie', 'sideshow', 'mirrors', 'wheel', 'trucks', 'midway'],
  });
}
