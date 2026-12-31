// St. Agnes School: a comb. One wide main corridor, three classroom wings running north off it, and the big shared rooms
// (assembly hall, reception, canteen) to the south. One classroom bay is an open playground.
import { Plan, settle } from './plan.js';

const ROWS = 31, COLS = 43;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const main = p.room('hall', [14, 1, 16, 41], { top: 3.4 });
  const wings = [6, 21, 35].map((c) => p.room('wing', [1, c, 13, c + 1], { top: 3.2 }));
  const kinds = R.shuffle(['classroom', 'classroom', 'library', 'science', 'playground']);
  const bays = [];
  for (const [c0, c1] of [[9, 19], [24, 33]]) {
    const cut = R.int(6, 7);
    bays.push([1, c0, cut - 1, c1], [cut + 1, c0, 12, c1]);
  }
  const rooms = bays.map((at, i) => p.room(kinds[i], at, kinds[i] === 'playground' ? { top: undefined } : { top: 3.4 }));
  const small = [];
  for (const [c0, c1] of [[1, 4], [38, 41]]) { const cut = R.int(6, 7); small.push([1, c0, cut - 1, c1], [cut + 1, c0, 12, c1]); }
  const little = R.shuffle(['washroom', 'office', 'music', 'washroom']);
  small.forEach((at, i) => rooms.push(p.room(little[i], at, { top: 3.2 })));
  // Classrooms have a door at each side, so a wing is never a dead end.
  for (const it of rooms) {
    const [r0, c0, r1, c1] = it.at;
    if (c0 > 1) p.door(R.int(r0 + 1, r1 - 1), c0 - 1, 'ew', it.type);
    if (c1 < 41) p.door(R.int(r0 + 1, r1 - 1), c1 + 1, 'ew', it.type);
    if (r1 === 12) p.door(13, R.int(c0 + 1, c1 - 1), 'ns', it.type); else if (c0 === 1 || c1 === 41) p.door(r1 + 1, R.int(c0 + 1, c1 - 1), 'ns', it.type);
  }
  const g1 = R.int(16, 17), l1 = g1 + 9;
  const gym = p.room('gym', [18, 1, 29, g1], { top: 5.6 });
  const lobby = p.room('lobby', [18, g1 + 2, 29, l1], { top: 3.4 });
  const canteen = p.room('canteen', [18, l1 + 2, 29, 41], { top: 3.4 });
  for (const c of [R.int(6, 7), R.int(10, 13)]) { p.door(17, c, 'ns', 'gym'); p.door(17, c + 1, 'ns', 'gym'); }
  for (let c = g1 + 4; c <= l1 - 2; c++) p.set(17, c, '.');
  for (const c of [R.int(l1 + 3, l1 + 5), R.int(36, 39)]) p.door(17, c, 'ns', 'canteen');
  p.door(R.int(19, 21), g1 + 1, 'ew', 'gym'); p.door(R.int(26, 28), g1 + 1, 'ew', 'gym'); p.door(R.int(20, 27), l1 + 1, 'ew', 'canteen');

  // The stage, nine tenths of a metre up, with steps at both ends of its lip.
  p.room('stage', [18, 1, 29, 3], { y: 0.9, top: 5.6 });
  p.fill([18, 4, 29, 4], '|'); p.ramp([19, 4, 19, 4], 'col', 0.9, 0); p.ramp([28, 4, 28, 4], 'col', 0.9, 0);
  p.set(23, 2, 'P');
  for (const r of [21, 23, 25, 27]) { const hole = R.int(9, 11); for (let c = 7; c <= g1 - 2; c++) if (c !== hole) p.block(r, c, '='); }

  for (const it of rooms) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'classroom') for (let r = r0 + 1; r < r1; r += 2) for (let c = c0 + 2; c < c1 - 1; c += 2) p.block(r, c, '=');
    if (it.type === 'science') for (let r = r0 + 1; r < r1; r += 2) for (let c = c0 + 2; c < c1 - 1; c++) if (c !== (c0 + c1) >> 1) p.block(r, c, '=');
    if (it.type === 'library') for (let c = c0 + 2; c < c1 - 1; c += 2) for (let r = r0 + 1; r < r1; r++) p.block(r, c, '%');
    if (it.type === 'washroom') for (let r = r0; r <= r1; r += 2) p.block(r, c0 === 1 ? c0 : c1, '%');
    if (it.type === 'music') { p.block(r0, c0, '='); p.block(r0, c0 + 1, '='); p.block(r1, c1, 'C'); }
    if (it.type === 'office') { p.block(r0 + 1, c0 + 1, '='); p.block(r0 + 1, c0 + 2, '='); }
    if (it.type === 'playground') { p.block((r0 + r1) >> 1, c0 + 3, '='); p.block((r0 + r1) >> 1, c1 - 3, '='); p.block(r0 + 1, c1 - 1, 'T'); }
  }
  for (let r = 20; r <= 26; r += 3) for (let c = l1 + 4; c <= 38; c++) if (c % 5 !== 0) p.block(r, c, '=');
  for (let c = l1 + 3; c <= 40; c++) p.block(28, c, '=');
  p.set(24, g1 + 4, '='); p.set(24, g1 + 5, '=');
  const x = R.int(g1 + 4, l1 - 2); p.set(30, x, 'X'); p.set(27, x, 'S');
  p.drop('M', wings[R.pick([0, 2])], { test: (r) => r < 6 });
  for (let i = 0; i < 9; i++) p.locker(main, 3);
  for (const it of [...wings, ...wings, gym, canteen, lobby]) p.locker(it, 4);
  p.cabinets([...rooms.filter((it) => it.type !== 'playground'), gym, canteen]);
  p.lamp(main, 15, 9); p.lamp(main, 15, 34); p.lamp(gym, 22, 10); p.lamp(canteen); p.lamp(lobby, 22, l1 - 4); p.lamp(wings[1], 6, 21);
  p.lamp('classroom'); p.lamp('science'); if (!p.list('science').length) p.lamp('library');
  p.each('B', [...rooms.slice(0, 4), gym, canteen, wings[2]]); p.each('O', [...rooms.slice(2, 7), main, main, gym, lobby]);
  p.each('A', [rooms[5], canteen]); p.each('N', [p.list('music')[0], p.list('playground')[0] ?? rooms[0]]);
  p.drop('C', gym, { solid: true }); p.drop('C', canteen, { solid: true });
  for (const [where, text] of [['lobby', 'NO POWER\nNO DISMISSAL'], ['classroom', 'PLEASE\nSTAY SEATED'], ['hall', 'DONT ANSWER\nTHE BELL'], ['hall', 'HIDE IN\nTHE LOCKERS'], ['gym', '3 FUSES'], ['wing', 'WATCH\nTHE CLOCKS'], ['canteen', 'HOLD\nSTILL'], ['wing', 'ASSEMBLY\nIS FOREVER']]) p.scrawl(where, text);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateSchool(seed) {
  const p = settle('St. Agnes School', seed, build, { lockers: 14 });
  return p.finish({
    id: 'school', name: 'St. Agnes School', seed,
    description: 'Closed after the last bell. Three classroom wings off one long corridor, an assembly hall and a playground where the swing still moves. Watch the clocks.',
    generatorHint: 'The generator is on the stage in the assembly hall.',
    theme: { style: 'school', wallHeight: 3.4, lamp: 16767386, ambient: 11969930, fog: 788485, fogDensity: 0.044 },
    title: { row: 15, col: 4 },
    base: { top: 3.4, floor: 'schoolLino', wall: 'schoolHall', ceiling: 'wardCeiling', outer: 'wardBrick', outerTop: 6, skirt: 'schoolStage', steps: 'parquet' },
    skins: {
      hall: ['schoolLino', 'schoolHall'], wing: ['schoolLino', 'schoolHall'], classroom: ['parquet', 'schoolRoom'], library: ['carpet', 'wardRecords'], science: ['cellarCheck', 'schoolWash'],
      playground: ['asphalt', 'wardBrick'], washroom: ['theatreFloor', 'schoolWash'], office: ['carpet', 'schoolRoom'], music: ['parquet', 'wardRecords'],
      gym: ['parquet', 'schoolGym', 'roofDeck'], lobby: ['wardTerrazzo', 'schoolHall'], canteen: ['cellarCheck', 'schoolWash'], stage: ['planks', 'schoolStage', 'roofDeck'],
    },
    smears: ['hall', 'gym', 'classroom', 'wing'], missions: ['classroom', 'library', 'science', 'gym', 'canteen', 'music', 'office', 'washroom', 'wing', 'playground'],
  });
}
