// Harlan Museum of Natural History, for The Taxidermist. No corridors at all: nine great galleries open into one another
// round a rotunda, every one of them crowded with stuffed things standing very still.
import { Plan, settle } from './plan.js';

const ROWS = 40, COLS = 51;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const c1 = R.int(14, 16), c2 = R.int(34, 36), r1 = R.int(15, 17), r2 = R.int(27, 28);
  const kinds = R.shuffle(['mammals', 'birds', 'insects', 'ocean', 'fossils', 'diorama', 'minerals']);
  const cells = [[7, 1, r1 - 1, c1 - 1], [7, c1 + 1, r1 - 1, c2 - 1], [7, c2 + 1, r1 - 1, 49], [r1 + 1, 1, r2 - 1, c1 - 1], [r1 + 1, c2 + 1, r2 - 1, 49], [r2 + 1, 1, 38, c1 - 1], [r2 + 1, c2 + 1, 38, 49]];
  const halls = cells.map((at, i) => p.room(kinds[i], at, { top: kinds[i] === 'fossils' ? 6.4 : 4.4 }));
  const rotunda = p.room('rotunda', [r1 + 1, c1 + 1, r2 - 1, c2 - 1], { top: 8 }), entry = p.room('entry', [r2 + 1, c1 + 1, 38, c2 - 1], { top: 5 });
  for (const [r, c] of [[r1 + 1, c1 + 1], [r1 + 1, c2 - 1], [r2 - 1, c1 + 1], [r2 - 1, c2 - 1]]) p.set(r, c, '#');
  // Wide archways, three cells, never lined up from one gallery to the next.
  const arch = (r, c, axis) => { for (let i = 0; i < 3; i++) p.door(axis === 'ns' ? r : r + i, axis === 'ns' ? c + i : c, axis, 'arch'); };
  arch(r1, R.int(2, c1 - 5), 'ns'); arch(r2, R.int(2, c1 - 5), 'ns'); arch(r1, R.int(c2 + 2, 45), 'ns'); arch(r2, R.int(c2 + 2, 45), 'ns');
  arch(R.int(8, r1 - 5), c1, 'ew'); arch(R.int(8, r1 - 5), c2, 'ew'); arch(R.int(r2 + 2, 34), c1, 'ew'); arch(R.int(r2 + 2, 34), c2, 'ew');
  arch(r1, 24, 'ns'); arch(r2, 24, 'ns'); arch(R.int(r1 + 3, r2 - 6), c1, 'ew'); arch(R.int(r1 + 3, r2 - 6), c2, 'ew');
  // Behind the scenes: the preparation rooms, along the back.
  const cut = [R.int(12, 16), R.int(30, 36)];
  const back = [p.room('workshop', [1, 1, 5, cut[0] - 1], { top: 3 }), p.room('stores', [1, cut[0] + 1, 5, cut[1] - 1], { top: 3 }), p.room('boiler', [1, cut[1] + 1, 5, 49], { top: 3 })];
  p.connect(back, 1, 'staff'); for (const c of [R.int(3, cut[0] - 2), R.int(cut[0] + 3, cut[1] - 3), R.int(cut[1] + 3, 46)]) if (p.at(7, c) === '.') p.door(6, c, 'ns', 'staff'); else p.door(6, c + 2, 'ns', 'staff');
  p.set(2, cut[1] + 5, 'P'); p.keep.add(`3,${cut[1] + 5}`);
  for (let c = 3; c < cut[0] - 2; c += 2) p.block(3, c, '='); for (let c = cut[0] + 2; c < cut[1] - 1; c += 2) for (let r = 2; r <= 4; r++) if (r !== 3 || R.chance(0.5)) p.block(r, c, '%');
  // Exhibits.
  for (const it of halls) {
    const [r0, a, r3, b] = it.at;
    const step = it.type === 'fossils' ? 4 : 3;
    for (let r = r0 + 2; r < r3 - 1; r += step) for (let c = a + 2; c < b - 1; c += step) {
      if (it.type === 'diorama' || it.type === 'insects' || it.type === 'minerals') { p.block(r, c, it.type === 'diorama' ? '%' : '='); if (R.chance(0.5)) p.block(r, c + 1, it.type === 'diorama' ? '%' : '='); } else if (R.chance(0.88)) p.block(r, c + (R.chance(0.3) ? 1 : 0), '=');
    }
  }
  for (const it of halls) for (let i = 0; i < (it.type === 'fossils' ? 3 : 9); i++) p.drop(it.type === 'diorama' ? '%' : '=', it, { solid: true });
  for (let i = 0; i < 4; i++) p.drop('=', rotunda, { solid: true });
  const mid = [(r1 + r2) >> 1, 25]; p.fill([mid[0], 25, mid[0], 25], '='); p.extra.pendulum = [[...mid]];
  for (const [r, c] of [[r2 + 4, 21], [r2 + 4, 29], [r2 + 4, 24], [r2 + 4, 25], [r2 + 4, 26], [36, c1 + 3], [36, c2 - 3]]) p.block(r, c, '=');
  const x = 25 + R.int(-3, 3); p.set(39, x, 'X'); p.set(36, x, 'S'); p.keep.add(`38,${x}`);
  p.drop('M', back[0]);
  for (const it of [...halls, ...back, entry, rotunda]) p.locker(it, 7); p.cabinets([...R.shuffle(halls).slice(0, 5), ...back]);
  p.lamp(rotunda, r1 + 4, 25); p.lamp(entry, 33, 25); p.lamp(back[0]); p.lamp(back[2]); for (const it of [halls[0], halls[2], halls[5], halls[6]]) p.lamp(it);
  p.each('B', [...halls]); p.each('O', [...halls.slice(0, 5), rotunda, rotunda, entry, back[1]]); p.each('A', ['workshop', 'minerals']); p.each('N', ['birds', 'stores']);
  for (const [w, t] of [['entry', 'DO NOT TOUCH\nTHE EXHIBITS'], ['workshop', 'STILL WARM'], ['mammals', 'THAT ONE\nMOVED'], ['birds', 'WHEN THE\nLIGHTS BUZZ'], ['stores', '3 FUSES'], ['rotunda', 'HOLD\nSTILL'], ['diorama', 'HE USED\nTHE STAFF']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateMuseum(seed) {
  const p = settle('Harlan Museum', seed, build, { lockers: 8 });
  return p.finish({
    id: 'museum', name: 'Harlan Museum', seed,
    description: 'Galleries of stuffed animals and wax people opening off a rotunda. One of them is not an exhibit. The great pendulum swings toward it.',
    generatorHint: 'The generator is in the plant room, behind the galleries at the back.',
    theme: { style: 'museum', wallHeight: 4.4, lamp: 0xf0d8a0, ambient: 0x7c7a68, fog: 0x0c0c08, fogDensity: 0.036, ambience: { drone: 42, draught: 180, gain: 0.04 } },
    title: { row: 34, col: 25 },
    base: { top: 4.4, door: 3.4, floor: 'marble', wall: 'museumWall', ceiling: 'blockwork', outer: 'gardenWall', outerTop: 6, lamp: 4 },
    skins: { rotunda: ['marbleCheck', 'museumStone'], entry: ['marbleCheck', 'museumStone'], mammals: ['parquet', 'museumWall'], birds: ['parquet', 'museumBlue'], insects: ['carpet', 'museumWall'], ocean: ['marble', 'museumBlue'], fossils: ['marble', 'museumStone'], diorama: ['carpet', 'museumRed'], minerals: ['parquet', 'museumRed'], workshop: ['cellarCheck', 'cellarTile', 'wardCeiling'], stores: ['wardConcrete', 'wardConcreteWall', 'wardCeiling'], boiler: ['wardConcrete', 'furnaceWall', 'wardCeiling'] },
    smears: ['workshop', 'rotunda', 'mammals'], missions: ['mammals', 'birds', 'insects', 'ocean', 'fossils', 'diorama', 'minerals', 'workshop', 'stores'],
  });
}
