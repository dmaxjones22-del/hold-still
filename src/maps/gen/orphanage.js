// Wren House, for The Lullaby. The music box sits in the middle of the ballroom. Four long passages run from it to the four
// corners of the house, where everything you need is, as far from the box as it can be.
import { Plan, settle } from './plan.js';

const ROWS = 37, COLS = 47;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const ball = p.room('ballroom', [13, 18, 23, 28], { top: 6.4 });
  for (const [r, c] of [[13, 18], [13, 19], [14, 18], [13, 28], [13, 27], [14, 28], [23, 18], [23, 19], [22, 18], [23, 28], [23, 27], [22, 28]]) p.set(r, c, '#');
  p.set(18, 23, '='); p.extra.box = [[18, 23]];
  const arms = [p.room('passage', [1, 22, 11, 24], { top: 3.4 }), p.room('passage', [25, 22, 35, 24], { top: 3.4 }), p.room('passage', [17, 1, 19, 16], { top: 3.4 }), p.room('passage', [17, 30, 19, 45], { top: 3.4 })];
  for (const [r, c, axis] of [[12, 22, 'ns'], [12, 24, 'ns'], [24, 22, 'ns'], [24, 24, 'ns'], [17, 17, 'ew'], [19, 17, 'ew'], [17, 29, 'ew'], [19, 29, 'ew']]) p.door(r, c, axis, 'ballroom');
  // One corner, drawn once and turned to fit the other three.
  const turns = [(q) => q, ([a, b, c, d]) => [a, 46 - d, c, 46 - b], ([a, b, c, d]) => [36 - c, b, 36 - a, d], ([a, b, c, d]) => [36 - c, 46 - d, 36 - a, 46 - b]];
  const big = R.shuffle(['dormitory', 'dormitory', 'schoolroom', 'dining']), far = R.shuffle(['nursery', 'infirmary', 'attic', 'office']), small = R.shuffle(['linen', 'pantry', 'linen', 'washroom']);
  const rooms = turns.flatMap((t, i) => { const a = R.int(9, 11), b = R.int(6, 7); return [p.room(big[i], t([1, a + 2, 10, 20]), { top: 3.4 }), p.room(far[i], t([1, 1, b, a]), { top: 3.2 }), p.room('court', t([b + 2, 1, 15, a]), { top: undefined }), p.room(small[i], t([12, a + 2, 15, 15]), { top: 3 })]; });
  p.connect([...rooms, ...arms], 0.62, 'room');
  for (const it of rooms) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'dormitory') for (const r of [r0, r0 + 5]) for (let c = c0 + 1; c < c1; c += 2) p.block(r, c, 'H');
    if (it.type === 'schoolroom') for (let r = r0 + 2; r < r1; r += 2) for (let c = c0 + 1; c < c1; c += 2) p.block(r, c, '=');
    if (it.type === 'dining') for (const r of [r0 + 3, r0 + 6]) for (let c = c0 + 1; c < c1; c++) if (c !== (c0 + c1) >> 1) p.block(r, c, '=');
    if (it.type === 'nursery') for (let i = 0; i < 4; i++) p.drop('=', it, { solid: true });
    if (it.type === 'infirmary') for (let c = c0; c <= c1; c += 2) p.block(r0, c, 'H');
    if (it.type === 'attic') for (let i = 0; i < 6; i++) p.drop('C%='[i % 3], it, { solid: true });
    if (it.type === 'office') { p.block(r0 + 2, (c0 + c1) >> 1, '='); p.block(r0, c0, '%'); p.block(r0, c0 + 1, '%'); }
    if (it.type === 'linen' || it.type === 'pantry') p.block(r0, c0, '%');
    if (it.type === 'court') { p.drop('T', it, { solid: true }); p.drop('=', it, { solid: true }); }
  }
  for (const [r, c] of [[15, 21], [15, 25], [21, 21], [21, 25]]) p.block(r, c, '%'); // pillars
  p.set(36, 23, 'X'); p.set(33, 23, 'S'); p.keep.add('35,23');
  const corner = R.pick([0, 1]) * 4 + 1; { const [r0, c0, r1, c1] = rooms[corner].at; const spot = p.R.shuffle(p.free(rooms[corner])).find(([r, c]) => r > r0 && r < r1 - 1 && c > c0 && c < c1 && !p.nearDoor(r, c) && !p.nearDoor(r + 1, c) && p.at(r + 1, c) === '.'); if (spot && p.block(spot[0], spot[1], 'P')) p.keep.add(`${spot[0] + 1},${spot[1]}`); }
  p.drop('M', arms[0]);
  for (const it of [...rooms, ...rooms.filter((q) => q.type === 'dormitory')]) if (it.type !== 'court' && p.lockers.length < 13) p.locker(it, 5);
  p.cabinets(R.shuffle(rooms.filter((q) => q.type !== 'court')).slice(0, 9));
  p.lamp(ball, 16, 23); p.lamp(arms[0], 5, 23); p.lamp(arms[1], 31, 23); p.lamp(arms[2], 18, 5); p.lamp(arms[3], 18, 41); p.lamp('dormitory'); p.lamp('nursery'); p.lamp('infirmary');
  p.each('B', [...big.slice(0, 1), ...far, 'court', 'linen']); p.each('O', [...arms, 'court', 'court', ...far.slice(0, 3)]); p.each('A', ['infirmary', 'attic']); p.each('N', ['nursery', 'schoolroom']);
  for (const [w, t] of [['passage', 'KEEP IT\nPLAYING'], ['passage', 'WHO WOUND\nIT LAST'], ['dormitory', 'GO TO\nSLEEP'], ['nursery', 'IT DANCES'], ['dining', '3 FUSES'], ['schoolroom', 'HUSH'], ['ballroom', 'HOLD\nSTILL'], ['attic', 'THE KEY IS\nIN ITS BACK']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateOrphanage(seed) {
  const p = settle('Wren House', seed, build, { lockers: 8 });
  const map = p.finish({
    id: 'orphanage', name: 'Wren House', seed,
    description: 'An orphanage built like a cross, with a music box at its heart. Everything you need is at the far ends. The toys start moving before it arrives.',
    generatorHint: `The generator is in a far corner room, up the north passage.`,
    theme: { style: 'orphanage', wallHeight: 3.4, lamp: 0xffcf96, ambient: 0x8a7c8c, fog: 0x0e0a10, fogDensity: 0.042, ambience: { drone: 46, draught: 200, gain: 0.04 } },
    title: { row: 30, col: 23 },
    base: { top: 3.4, floor: 'planks', wall: 'orphanHall', ceiling: 'planks', outer: 'wardBrick', outerTop: 6 },
    skins: { ballroom: ['parquet', 'ballroomWall', 'planks'], passage: ['planks', 'orphanHall'], dormitory: ['planks', 'orphanRoom'], schoolroom: ['planks', 'schoolRoom'], dining: ['cellarCheck', 'orphanRoom'], nursery: ['carpet', 'nurseryPaper'], infirmary: ['theatreFloor', 'schoolWash', 'wardCeiling'], attic: ['planks', 'barnBoards'], office: ['carpet', 'wardRecords'], linen: ['planks', 'orphanRoom'], pantry: ['cellarCheck', 'orphanRoom'], washroom: ['theatreFloor', 'schoolWash'], court: ['wardMoss', 'wardBrick'] },
    smears: ['passage', 'dormitory', 'dining'], missions: ['nursery', 'infirmary', 'attic', 'office', 'court', 'dormitory', 'dining', 'schoolroom'],
  });
  map.musicBox = p.extra.box[0]; // where The Lullaby's box stands
  return map;
}
