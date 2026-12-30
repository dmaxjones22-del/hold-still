// Hospital Basement: no corridors inside. Rooms are cut out of two blocks and open straight into each other, around a
// two-storey boiler hall, with a narrow steam tunnel running all the way round the outside.
import { Plan, pickTitle, settle } from './plan.js';

const ROWS = 27, COLS = 39;

function slice(R, at, out) {
  const [r0, c0, r1, c1] = at, h = r1 - r0 + 1, w = c1 - c0 + 1;
  const tall = h >= 7, wide = w >= 7;
  if ((!tall && !wide) || (h * w < 26 && R.chance(0.5))) { out.push(at); return; }
  if (wide && (!tall || (w > h ? R.chance(0.8) : R.chance(0.2)))) { const c = R.int(c0 + 3, c1 - 3); slice(R, [r0, c0, r1, c - 1], out); slice(R, [r0, c + 1, r1, c1], out); }
  else { const r = R.int(r0 + 3, r1 - 3); slice(R, [r0, c0, r - 1, c1], out); slice(R, [r + 1, c0, r1, c1], out); }
}

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  // The steam tunnel, in four runs, broken by the entrance.
  const tunnels = [p.room('tunnel', [1, 1, 1, 37], { top: 2.7 }), p.room('tunnel', [2, 1, 24, 1], { top: 2.7 }), p.room('tunnel', [2, 37, 24, 37], { top: 2.7 }), p.room('tunnel', [25, 1, 25, 37], { top: 2.7 })];
  const hall = p.room('boiler', [8, 14, 16, 24], { top: 5.6 });
  const over = p.room('store', [3, 14, 6, 24], { top: 3 });
  const entry = p.room('entry', [18, 14, 25, 24], { top: 3 });
  const kinds = R.shuffle(['workshop', 'files', 'cells', 'washroom', 'kitchen', 'workshop', 'files', 'cells', 'store', 'washroom', 'kitchen', 'files', 'cells', 'store', 'workshop', 'washroom']);
  const cut = [];
  slice(R, [3, 3, 23, 12], cut); slice(R, [3, 26, 23, 35], cut);
  const rooms = cut.map((at, i) => p.room(kinds[i % kinds.length], at, { top: 3 }));
  p.connect([hall, over, entry, ...rooms], 0.5);
  // Ways out into the tunnel.
  const side = (list, wall, from, axis) => R.shuffle(list).slice(0, 3).forEach((it) => { const r = R.int(it.at[0], it.at[2]); if (p.open(r, from)) p.door(r, wall, axis, 'tunnel'); });
  side(rooms.filter((it) => it.at[1] === 3), 2, 3, 'ew'); side(rooms.filter((it) => it.at[3] === 35), 36, 35, 'ew');
  p.door(2, R.int(16, 22), 'ns', 'tunnel');
  for (const it of R.shuffle(rooms.filter((q) => q.at[0] === 3)).slice(0, 2)) p.door(2, R.int(it.at[1], it.at[3]), 'ns', 'tunnel');

  // The hall: two boilers with a walk between them, generator at the foot.
  for (const c of [16, 17, 21, 22]) for (const r of [10, 11, 12]) p.set(r, c, '%');
  p.set(14, 19, 'P');
  const x = R.int(17, 21); p.set(26, x, 'X'); p.set(23, x, 'S');
  for (const c of [15, 16, 22, 23]) p.block(20, c, '=');

  for (const it of rooms) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'files' || it.type === 'store') for (let c = c0 + 1; c < c1; c += 2) for (let r = r0 + 1; r < r1; r++) p.block(r, c, '%');
    if (it.type === 'cells') for (let c = c0; c <= c1; c += 2) p.block(r0, c, 'H');
    if (it.type === 'workshop') { for (let c = c0; c <= c1; c++) p.block(r0, c, '='); p.block(r1, c0, 'C'); }
    if (it.type === 'kitchen') for (let r = r0 + 1; r < r1; r += 2) for (let c = c0 + 1; c < c1; c++) p.block(r, c, '=');
    if (it.type === 'washroom') for (let r = r0; r <= r1; r += 2) p.block(r, c1, '%');
  }
  p.drop('C', over, { solid: true }); p.drop('C', over, { solid: true }); p.drop('C', entry, { solid: true });
  p.drop('M', over);
  for (const it of [...R.shuffle(rooms).slice(0, 9), hall, over, entry, entry, ...tunnels]) p.locker(it);
  p.cabinets([...R.shuffle(rooms).slice(0, 7), over]);
  p.lamp(entry, 21, 19); p.lamp(hall, 9, 19); p.lamp(over); p.lamp(tunnels[0], 1, 8); p.lamp(tunnels[3], 25, 32);
  for (const it of R.shuffle(rooms).slice(0, 3)) p.lamp(it);
  p.each('B', [...R.shuffle(rooms).slice(0, 5), tunnels[1], tunnels[2]]); p.each('O', [...R.shuffle(rooms).slice(0, 5), hall, entry, tunnels[0]]);
  p.each('A', R.shuffle(rooms).slice(0, 2)); p.each('N', R.shuffle(rooms).slice(0, 2));
  p.scrawl(entry, 'NO POWER\nNO DOOR'); p.scrawl(entry, 'IT IS\nBLIND'); p.scrawl(hall, 'HOLD\nSTILL'); p.scrawl(hall, '3 FUSES');
  for (const [where, text] of [['tunnel', 'IT HEARS\nEVERYTHING'], ['tunnel', 'WATCH THE\nGAUGES'], ['cells', 'IT WAS\nONE OF US'], ['store', 'GLASS\nFOOLS IT'], ['files', 'DONT\nBREATHE'], ['washroom', 'IT LISTENS\nAT THE DOORS']]) p.scrawl(where, text);
  return p;
}

export function generateBasement(seed) {
  const p = settle('Hospital Basement', seed, build, { lockers: 9 });
  return p.finish({
    id: 'original', name: 'Hospital Basement', seed,
    description: 'Under the old hospital: rooms that open into rooms, a roaring boiler hall and a steam tunnel all the way round. Watch the pressure gauges.',
    generatorHint: 'The generator is between the two boilers, in the tall hall at the centre.',
    theme: { style: 'basement', wallHeight: 3, lamp: 0xd3e4c4, ambient: 0x8ea4bd, fog: 0x0a0c0b, fogDensity: 0.052 },
    title: pickTitle(p, { row: 25, col: 12 }),
    base: { top: 3, floor: 'cellarFloor', wall: 'cellarWall', ceiling: 'wardCeiling' },
    skins: {
      tunnel: ['cellarFloor', 'wardConcreteWall', 'mineRoof'], boiler: ['pumpGrate', 'furnaceWall', 'roofDeck'], store: ['cellarFloor', 'cellarWall'], entry: ['cellarCheck', 'cellarTile'],
      workshop: ['cellarFloor', 'cellarWall'], files: ['cellarCheck', 'cellarWall'], cells: ['cellarCheck', 'cellarTile'], washroom: ['theatreFloor', 'cellarTile'], kitchen: ['cellarCheck', 'cellarTile'],
    },
    smears: ['entry', 'boiler', 'tunnel', 'store'], missions: ['store', 'files', 'cells', 'workshop', 'kitchen', 'washroom', 'tunnel', 'boiler'],
  });
}
