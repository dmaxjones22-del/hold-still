// Thornfield Asylum, for The Wraith. Cells laid like bricks, each course shifted half a cell from the last, so no line of
// doors ever runs straight. It goes through the walls; you go round, and every doorway is somewhere to pour salt.
import { Plan, settle } from './plan.js';

const ROWS = 38, COLS = 49;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const halls = [];
  // Four bigger rooms first, then bricks wherever they do not reach.
  const set = (type, at, top) => { const it = p.room(type, at, { top }); halls.push(it); return it; };
  const dayroom = set('dayroom', [13, 18 + R.int(-2, 2), 19, 0], 3.6); dayroom.at[3] = dayroom.at[1] + 11; p.fill(dayroom.at);
  const entry = set('entry', [29, 19, 36, 28], 3.6), hydro = set('hydro', [1, R.pick([1, 36]), 7, 0], 3.4); hydro.at[3] = hydro.at[1] + 11; p.fill(hydro.at);
  const chapel = set('chapel', [25, R.pick([1, 38]), 32, 0], 5); chapel.at[3] = chapel.at[1] + 9; p.fill(chapel.at);
  const bricks = [];
  for (let band = 0; band < 9; band++) {
    const r0 = 1 + band * 4, shift = [0, 3, 1, 4, 2][band % 5];
    for (let c = 1 - shift; c < COLS - 1; c += 6) {
      const at = [r0, Math.max(1, c), Math.min(r0 + 2, ROWS - 2), Math.min(c + 4, COLS - 2)];
      if (at[3] - at[1] < 2) continue;
      if (halls.some(({ at: h }) => at[0] <= h[2] + 1 && at[2] >= h[0] - 1 && at[1] <= h[3] + 1 && at[3] >= h[1] - 1)) continue;
      bricks.push(at);
    }
  }
  const kinds = ['cell', 'cell', 'padded', 'cell', 'ward', 'padded', 'cell', 'store', 'office', 'cell', 'treatment'];
  const cells = R.shuffle(bricks).map((at, i) => p.room(kinds[i % kinds.length], at, { top: 2.9 }));
  p.connect([...cells, ...halls], 0.42, 'cell');
  // Join anything the bricks left standing off a big room.
  for (const it of halls) for (let i = 0; i < 4; i++) {
    const [dr, dc] = [[-1, 0], [1, 0], [0, -1], [0, 1]][i], [r0, c0, r1, c1] = it.at;
    const r = dr < 0 ? r0 : dr > 0 ? r1 : R.int(r0 + 1, r1 - 1), c = dc < 0 ? c0 : dc > 0 ? c1 : R.int(c0 + 1, c1 - 1);
    let k = 1; while (k < 6 && !p.open(r + dr * k, c + dc * k)) k++;
    if (k < 6 && r + dr * k > 0 && c + dc * k > 0 && r + dr * k < ROWS - 1 && c + dc * k < COLS - 1) for (let j = 1; j < k; j++) { if (j === 1) p.door(r + dr, c + dc, dr ? 'ns' : 'ew', it.type); else p.set(r + dr * j, c + dc * j, '.'); }
  }
  for (const it of cells) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'cell') p.block(r0, R.pick([c0, c1]), 'H');
    if (it.type === 'ward') { p.block(r0, c0, 'H'); p.block(r0, c1, 'H'); }
    if (it.type === 'store') { p.block(r0, c0, '%'); p.block(r1, c1, 'C'); }
    if (it.type === 'office') p.block(r0 + 1, (c0 + c1) >> 1, '=');
    if (it.type === 'treatment') p.block(r0 + 1, (c0 + c1) >> 1, '=');
  }
  for (let r = 15; r <= 17; r += 2) for (let c = dayroom.at[1] + 2; c < dayroom.at[3] - 1; c += 3) p.block(r, c, '=');
  for (let c = hydro.at[1] + 1; c < hydro.at[3]; c += 2) for (const r of [2, 5]) p.block(r, c, '=');
  for (let r = 28; r <= 31; r++) for (const c of [2, 3, 6, 7]) p.block(r, chapel.at[1] + c, '='); p.block(25, chapel.at[1] + 5, '=');
  for (const c of [21, 22, 25, 26]) p.block(31, c, '=');
  const x = 23 + R.int(-2, 2); p.set(37, x, 'X'); p.set(35, x, 'S'); p.keep.add(`36,${x}`);
  { const spot = R.shuffle(p.free(dayroom)).find(([r, c]) => p.at(r + 1, c) === '.' && !p.nearDoor(r + 1, c) && !p.nearDoor(r, c) && r < 19); if (spot && p.block(...spot, 'P')) p.keep.add(`${spot[0] + 1},${spot[1]}`); }
  p.drop('M', R.pick(cells.filter((it) => it.at[0] < 10)));
  for (const it of [...R.shuffle(cells).slice(0, 14), entry, dayroom]) if (p.lockers.length < 13) p.locker(it, 5);
  p.cabinets([...R.shuffle(cells).slice(0, 8), chapel, hydro]);
  p.lamp(dayroom); p.lamp(entry); p.lamp(hydro); p.lamp(chapel); for (const it of R.shuffle(cells).slice(0, 4)) p.lamp(it);
  p.each('B', R.shuffle(cells).slice(0, 7)); p.each('O', [...R.shuffle(cells).slice(0, 6), dayroom, entry, hydro]); p.each('A', ['treatment', hydro]); p.each('N', [chapel, 'office']);
  for (const [w, t] of [['entry', 'SALT\nTHE DOORS'], ['cell', 'WALLS DONT\nSTOP IT'], ['padded', 'I AM NOT\nALONE IN HERE'], ['cell', 'LIGHT A\nCANDLE'], ['dayroom', '3 FUSES'], ['ward', 'THE BELLS\nKNOW'], ['hydro', 'HOLD\nSTILL']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateAsylum(seed) {
  const p = settle('Thornfield Asylum', seed, build, { lockers: 9 });
  return p.finish({
    id: 'asylum', name: 'Thornfield Asylum', seed,
    description: 'Dozens of little cells and no straight way through them. It does not use the doors. The bell boards light up for whichever wing it is in.',
    generatorHint: 'The generator is in the day room, near the middle.',
    theme: { style: 'asylum', wallHeight: 2.9, lamp: 0xc8d8c8, ambient: 0x7c8a8c, fog: 0x0a0d0e, fogDensity: 0.046, ambience: { drone: 41, draught: 300, gain: 0.05 } },
    title: { row: 33, col: 23 },
    base: { top: 2.9, floor: 'cellarCheck', wall: 'asylumWall', ceiling: 'wardCeiling', outer: 'wardBrick', outerTop: 6 },
    skins: { dayroom: ['schoolLino', 'asylumGreen'], entry: ['wardTerrazzo', 'asylumGreen'], hydro: ['theatreFloor', 'morgueWall'], chapel: ['planks', 'wardChapel', 'planks'], cell: ['wardConcrete', 'asylumWall'], padded: ['paddedFloor', 'padded'], ward: ['cellarCheck', 'asylumWall'], store: ['wardConcrete', 'wardConcreteWall'], office: ['carpet', 'wardRecords'], treatment: ['theatreFloor', 'theatreWall'] },
    smears: ['cell', 'hydro', 'entry', 'treatment'], missions: ['cell', 'padded', 'store', 'office', 'treatment', 'hydro', 'chapel', 'ward'],
  });
}
