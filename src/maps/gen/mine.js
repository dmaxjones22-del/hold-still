// Red Hollow Mine: dug, not built. Chambers of no particular shape joined by wandering tunnels, one of which carries the
// rails. The big chamber has the open shaft in the middle of it.
import { Plan, pickTitle, settle, STEP } from './plan.js';

const ROWS = 35, COLS = 37;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const spots = [[6, 6], [5, 18], [6, 30], [17, 5], [17, 18], [17, 31], [28, 7], [28, 19], [28, 30]].map(([r, c], i) => (i === 4 || i === 7 ? [r, c] : [r + R.int(-1, 2), c + R.int(-2, 2)]));
  const order = R.shuffle([0, 1, 2, 3, 5, 6, 8]), type = [];
  type[4] = 'shaft'; type[7] = 'entry';
  order.forEach((slot, i) => { type[slot] = ['stope', 'camp', 'cavern', 'store', 'crystal', 'lake', 'powder'][i]; });
  const size = { shaft: 5, lake: 4, cavern: 4, entry: 3.4, camp: 3.2, stope: 3.2, store: 2.6, crystal: 3, powder: 2.4 };
  spots.forEach(([r, c], i) => {
    const s = size[type[i]];
    p.blob(r, c, s, '.', 0.7);
    p.room(type[i], [Math.max(1, Math.floor(r - s - 1)), Math.max(1, Math.floor(c - s - 1)), Math.min(ROWS - 2, Math.ceil(r + s + 1)), Math.min(COLS - 2, Math.ceil(c + s + 1))], { carve: false, top: { shaft: 6, cavern: 4.6, crystal: 4.2, lake: 4 }[type[i]] ?? 3.2 });
  });
  const near = [[0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [7, 8], [0, 3], [3, 6], [1, 4], [4, 7], [2, 5], [5, 8]];
  // Leave out two links that are not needed, so the loops differ from mine to mine.
  const drop = new Set(R.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 10, 11]).slice(0, 3));
  near.forEach(([a, b], i) => { if (!drop.has(i)) p.trail(spots[a], spots[b], { wander: 0.38 }); });
  for (let i = 0; i < 5; i++) { const [r, c] = R.pick(spots); const [dr, dc] = R.pick(STEP); p.trail([r, c], [Math.min(ROWS - 3, Math.max(2, r + dr * 8 + R.int(-3, 3))), Math.min(COLS - 3, Math.max(2, c + dc * 8 + R.int(-3, 3)))], { wander: 0.3 }); }
  // Haulage way: two cells wide, straight enough for rails, from the shaft to a far chamber.
  const end = R.pick([0, 2]), row = R.int(10, 12);
  const rail = [];
  const lay = ([r, c], [tr, tc]) => { while (r !== tr || c !== tc) { rail.push([r, c]); if (r !== tr) r += Math.sign(tr - r); else c += Math.sign(tc - c); } rail.push([r, c]); };
  const railCol = spots[end][1];
  lay([13, 15], [row, 15]); lay([row, end ? 16 : 14], [row, railCol]); lay([row - 1, railCol], [spots[end][0], railCol]);
  for (const [r, c] of rail) { p.set(r, c, ','); if (p.at(r, c + 1) === '#' && c < COLS - 2) p.set(r, c + 1, '.'); if (p.at(r + 1, c) === '#' && c !== 15 && c !== railCol) p.set(r + 1, c, '.'); }
  p.extra.rail = rail;
  const x = 19 + R.int(-1, 1);
  for (let r = 28; r <= 33; r++) p.set(r, x, '.');
  p.set(34, x, 'X');
  p.seal('#', [28, x]);
  // The pit.
  p.extra.pit = [[17, 18]];
  for (let r = 16; r <= 18; r++) for (let c = 17; c <= 19; c++) p.set(r, c, '=');
  p.set(28, x - 1, 'S'); p.keep.add(`${28},${x}`);
  const areas = (t) => p.list(t)[0];
  const gen = p.R.shuffle(p.free('stope')).find(([r, c]) => p.open(r + 1, c) && p.open(r + 1, c - 1) && p.open(r + 1, c + 1) && p.open(r, c - 1) && p.open(r, c + 1) && !p.nearDoor(r, c));
  if (gen) { if (!p.block(gen[0], gen[1], 'P')) p.set(gen[0], gen[1], 'P'); p.keep.add(`${gen[0] + 1},${gen[1]}`); }
  p.drop('M', R.pick(['cavern', 'crystal', 'lake']));
  p.each('C', ['store', 'store', 'camp', 'powder', 'entry', 'stope'], { solid: true });
  p.each('=', ['camp', 'camp', 'store', 'crystal', 'crystal', 'cavern'], { solid: true });
  p.each('%', ['cavern', 'cavern', 'cavern', 'crystal', 'lake'], { solid: true });
  const all = p.rooms.map((it) => it.type);
  for (const t of [...R.shuffle(all), ...R.shuffle(all)]) if (p.lockers.length < 12) p.locker(t, 5);
  p.cabinets(R.shuffle(all));
  for (const t of ['shaft', 'entry', 'camp', 'stope', 'cavern', 'store', 'powder', 'lake']) { const [r0, c0, r1, c1] = areas(t).at; p.lamp(t, (r0 + r1) / 2 + 2, (c0 + c1) / 2); }
  p.each('B', R.shuffle(all).slice(0, 7)); p.each('O', R.shuffle(all).slice(0, 8)); p.each('A', ['lake', 'powder']); p.each('N', ['camp', 'crystal']);
  for (const [w, t] of [['entry', 'DONT GO\nDEEP'], ['entry', 'IF THE BIRD\nDROPS RUN'], ['shaft', 'IT HEARS\nTHE ROCK'], ['camp', 'THEY SEALED\nIT IN'], ['stope', '3 FUSES'], ['cavern', 'HOLD\nSTILL'], ['lake', 'MARK YOUR\nWAY BACK']]) p.scrawl(w, t);
  return p;
}

export function generateMine(seed) {
  const p = settle('Red Hollow Mine', seed, build, { lockers: 8 });
  return p.finish({
    id: 'mine', name: 'Red Hollow Mine', seed,
    description: 'Caves and tunnels dug round an open shaft. A cart still rolls on the old rails. If a canary drops off its perch, get out.',
    generatorHint: 'The generator is in the digging face, a small chamber lit by one lamp.',
    theme: { style: 'mine', wallHeight: 3.2, lamp: 16751961, ambient: 10849155, fog: 853508, fogDensity: 0.055 },
    title: pickTitle(p, { row: 29, col: 19 }),
    base: { top: 3, floor: 'mineFloor', wall: 'mineRock', ceiling: 'mineRoof' },
    skins: Object.fromEntries(['stope', 'camp', 'cavern', 'store', 'shaft', 'crystal', 'lake', 'entry', 'powder'].map((t) => [t, [t === 'lake' ? 'mineLake' : 'mineFloor', 'mineRock', 'mineRoof']])),
    smears: ['entry', 'shaft', 'camp'], missions: ['cavern', 'crystal', 'lake', 'powder', 'store', 'camp', 'stope', 'shaft'],
  });
}
