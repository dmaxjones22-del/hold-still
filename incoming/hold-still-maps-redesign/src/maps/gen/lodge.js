// Kestrel Ski Lodge: a great hall two storeys high with the guest floor looking down into it, wings either side that swap
// over, and a snow slope outside with the lift, a frozen pond and what is left of the pines.
import { Plan, settle } from './plan.js';

const ROWS = 39, COLS = 51;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS, 'T'), { R } = p;
  p.room('slope', [23, 0, 38, 50], { carve: false, top: undefined, y: -0.8 });
  p.fill([0, 0, 21, 50], '#'); p.fill([22, 1, 37, 49], '.'); p.fill([22, 1, 22, 49], '#');
  // Great hall with the hearth standing in the middle.
  const hall = p.room('hall', [10, 16, 20, 34], { top: 8 });
  const hc = 25 + R.int(-2, 2);
  p.fill([14, hc - 1, 15, hc + 1], '%'); p.extra.hearth = [[14, hc]];
  // Guest floor: a landing with rails over the hall and rooms behind it.
  const landing = p.room('landing', [7, 14, 9, 36], { y: 3, top: 8 });
  p.fill([9, 16, 9, 34], '-');
  p.room('guest', [1, 14, 6, 36], { carve: false, y: 3, top: 5.8 }); // the walls between, so their doors sit at the right height
  const cut = [R.int(19, 21), R.int(28, 31)];
  const guests = [[1, 14, 5, cut[0] - 1], [1, cut[0] + 1, 5, cut[1] - 1], [1, cut[1] + 1, 5, 36]].map((at) => p.room('guest', at, { y: 3, top: 5.8 }));
  for (const it of guests) p.door(6, R.int(it.at[1] + 1, it.at[3] - 1), 'ns', 'guest');
  p.connect(guests, R.chance(0.5) ? 1 : 0.5);
  // Stairs down either side of the hall.
  for (const c of [14, 36]) { p.room('stairs', [10, c, 14, c], { carve: false, y: 0, top: 8 }); p.ramp([10, c, 13, c], 'row', 3, 0); p.set(14, c, '.'); p.set(14, c === 14 ? 15 : 35, '.'); p.rooms.push({ type: 'stairs', at: [14, Math.min(c, c === 14 ? 15 : 35), 14, Math.max(c, c === 14 ? 15 : 35)], top: 3.4 }); }
  p.set(9, 14, '.'); p.set(9, 15, '-'); p.set(9, 36, '.'); p.set(9, 35, '-');
  // Wings.
  const left = R.shuffle(['boiler', 'skis']), right = R.shuffle(['kitchen', 'games']);
  const a = R.int(9, 11), b = R.int(9, 11);
  const wing = [p.room(left[0], [1, 1, a - 1, 12], { top: 3.6 }), p.room(left[1], [a + 1, 1, 20, 12], { top: 3.6 }), p.room(right[0], [1, 38, b - 1, 49], { top: 3.6 }), p.room(right[1], [b + 1, 38, 20, 49], { top: 3.6 })];
  p.door(a, R.int(2, 5), 'ns', left[1]); p.door(a, R.int(8, 11), 'ns', left[1]); p.door(b, R.int(39, 42), 'ns', right[1]); p.door(b, R.int(45, 48), 'ns', right[1]);
  for (const [c0, c1, r] of [[13, 15, R.int(16, 19)], [35, 37, R.int(16, 19)]]) for (let c = c0; c <= c1; c++) p.door(r, c, 'ew', 'hall');
  for (const [c] of [[13], [37]]) { p.door(14, c, 'ew', 'stairs'); }
  const deck = p.room('deck', [22, 9, 24, 41], { top: undefined, y: 0 });
  p.fill([21, 16, 21, 34], '#'); p.door(21, R.int(10, 11), 'ns', left[1]); p.door(21, R.int(39, 40), 'ns', right[1]);
  for (const c of [R.int(18, 20), R.int(29, 32)]) { p.door(21, c, 'ns', 'hall'); p.door(21, c + 1, 'ns', 'hall'); }
  for (let c = 17; c <= 33; c++) if (p.at(21, c) === '#' && c % 3 !== 0) p.window(21, c, 'ns');
  p.fill([24, 9, 24, 41], '-'); p.set(22, 9, '|'); p.set(23, 9, '|'); p.set(22, 41, '|'); p.set(23, 41, '|');
  p.room('back', [22, 1, 22, 8], { carve: false, top: undefined, y: -0.8 }); p.room('back', [22, 42, 22, 49], { carve: false, top: undefined, y: -0.8 });
  p.fill([22, 1, 22, 8], '#'); p.fill([22, 42, 22, 49], '#');
  for (const c of [R.int(13, 16), R.int(24, 26), R.int(34, 37)]) p.ramp([24, c, 24, c + 1], 'row', 0, -0.8);
  // The slope: pines, pond, lift.
  for (let c = 0; c < COLS; c++) { p.set(38, c, 'T'); } for (let r = 23; r < ROWS; r++) { p.set(r, 0, 'T'); p.set(r, 50, 'T'); }
  const pondSide = R.chance(0.5), pond = [31, pondSide ? 10 : 40], lift = [30, pondSide ? 41 : 9];
  p.room('pond', [pond[0] - 3, pond[1] - 5, pond[0] + 3, pond[1] + 5], { carve: false, top: undefined, y: -0.8 }); p.extra.pond = [[...pond]];
  p.room('lift', [lift[0] - 4, lift[1] - 5, lift[0] + 5, lift[1] + 5], { carve: false, top: undefined, y: -0.8 });
  p.fill([lift[0], lift[1] - 1, lift[0], lift[1] + 1], '%'); p.extra.lift = [[...lift]];
  const x = 25 + R.int(-3, 3); p.set(38, x - 1, '#'); p.set(38, x + 1, '#'); p.set(38, x, 'X'); p.set(35, x, 'S'); p.keep.add(`37,${x}`);
  for (let i = 0; i < 46; i++) p.drop('T', 'slope', { solid: true, test: (r, c) => Math.abs(c - x) > 1 || r < 33 });
  for (let i = 0; i < 5; i++) p.drop('=', 'slope', { solid: true });
  // Furniture.
  for (const it of wing) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'boiler') { const pr = r0 + 3; p.set(pr, 6, 'P'); p.keep.add(`${pr + 1},6`); p.block(r0 + 1, 3, '%'); p.block(r0 + 1, 4, '%'); p.block(r1 - 1, 10, 'C'); }
    if (it.type === 'skis') for (let r = r0 + 1; r < r1; r += 3) for (let c = c0 + 2; c < c1 - 1; c++) if (c !== c0 + 6) p.block(r, c, '%');
    if (it.type === 'kitchen') { for (let c = c0 + 2; c < c1 - 1; c++) if (c !== c0 + 6) p.block((r0 + r1) >> 1, c, '='); for (let c = c0 + 1; c < c0 + 6; c++) p.block(r0, c, '='); p.block(r1, c1, '%'); }
    if (it.type === 'games') { for (const c of [c0 + 3, c0 + 4, c0 + 8]) p.block((r0 + r1) >> 1, c, '='); p.block(r0, c1 - 2, '%'); }
  }
  for (const it of guests) { p.block(1, it.at[1] + 1, 'H'); p.block(1, it.at[3] - 1, 'H'); p.block(4, it.at[3], '%'); }
  for (const [r, c] of [[12, 19], [12, 31], [18, 19], [18, 20], [18, 30], [18, 31], [17, 25]]) p.block(r, c, '=');
  p.block(22, 12, '='); p.block(22, 38, '=');
  p.drop('M', landing);
  for (const it of ['skis', 'skis', ...guests, wing[0], wing[2], wing[3], hall]) p.locker(it, 5); p.hut('slope', true); p.hut('lift'); p.hut('slope', true);
  p.cabinets([...wing, ...guests, hall]);
  p.lamp(hall, 17, 22); p.lamp(landing, 7, 25); p.lamp(wing[0]); p.lamp(wing[1]); p.lamp(wing[2]); p.lamp(wing[3]); p.lamp(deck, 23, 25); p.lamp('lift');
  p.each('B', [...wing, guests[1], 'slope', 'pond']); p.each('O', [hall, landing, 'slope', 'slope', 'slope', 'slope', wing[1], wing[3], deck]); p.each('A', [wing[2], guests[0]]); p.each('N', ['games', guests[2]]);
  for (const [w, t] of [['hall', 'KESTREL\nLODGE'], ['hall', 'KEEP THE\nFIRE LIT'], ['kitchen', 'NOTHING\nLEFT'], ['skis', '3 FUSES'], ['guest', 'IT LEAVES\nTRACKS'], ['boiler', 'HOLD\nSTILL'], ['games', 'NOBODY\nCHECKED OUT']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateLodge(seed) {
  const p = settle('Kestrel Ski Lodge', seed, build, { lockers: 7 });
  return p.finish({
    id: 'lodge', name: 'Kestrel Ski Lodge', seed,
    description: 'A snowed-in lodge: a great hall under a gallery of guest rooms, and a slope where the lift still turns. Whatever is out there leaves footprints.',
    generatorHint: 'The generator is in the boiler room, in the wing with the ski store.',
    theme: { style: 'lodge', wallHeight: 8, lamp: 16765072, ambient: 6451312, fog: 0x18222f, fogDensity: 0.034, ambience: { drone: 32, draught: 120, gain: 0.055 }, blizzard: true, outdoorMuffle: 0.55 },
    title: { row: 34, col: p.find('S')[1] },
    base: { top: 8, floor: 'planks', wall: 'logs', ceiling: 'rafters', outer: 'logsOut', outerTop: 5, lamp: 3.4, skirt: 'logs', steps: 'planks' },
    skins: {
      hall: ['planks', 'logs', 'rafters'], landing: ['carpet', 'plaster', 'rafters'], guest: ['carpet', 'plaster', 'planks'], stairs: ['planks', 'logs', 'rafters'], boiler: ['wardConcrete', 'stone', 'planks'], skis: ['planks', 'logs', 'planks'],
      kitchen: ['lino', 'kitchenTile', 'planks'], games: ['carpet', 'plaster', 'planks'], deck: ['planks', 'logs'], slope: ['snow', 'logs'], back: ['snow', 'logs'], pond: ['snow', 'logs'], lift: ['snow', 'logs'],
    },
    smears: ['hall', 'landing', 'slope'], missions: ['guest', 'kitchen', 'games', 'skis', 'boiler', 'lift', 'pond', 'landing', 'hall', 'slope'],
  });
}
