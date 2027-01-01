// Line 4 Subway, the platform level: service rooms, the open track, two platforms with a stalled train between them, and
// the emergency way out. The ticket hall above and the tunnels below are added by expand.js.
import { Plan, settle } from './plan.js';

const ROWS = 25, COLS = 55;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  // Service rooms.
  const cuts = [], kinds = R.shuffle(['relay', 'crew', 'pump', 'stores', 'relay']);
  let c = 1;
  for (let i = 0; i < 5; i++) { const w = i === 4 ? 53 - c + 1 : R.int(8, 11); cuts.push([1, c, 6, c + w - 1]); c += w + 1; }
  const service = cuts.map((at, i) => p.room(kinds[i], at, { top: 3.4 }));
  p.connect(service, 1);
  const track = p.room('track', [8, 1, 9, 53], { top: 5 });
  for (const it of service) p.door(7, R.int(it.at[1] + 1, it.at[3] - 1), 'ns', it.type);
  // Platform A over the track, train, platform B.
  const north = p.room('platform', [10, 5, 13, 49], { y: 1, top: 5 }), t0 = R.int(7, 10), t1 = t0 + 35;
  p.fill([10, 5, 10, 49], '-');
  for (const k of [6, 48]) p.ramp([10, k, 10, k], 'row', 0, 1);
  const south = p.room('platform', [17, 5, 20, 49], { y: 1, top: 5 });
  p.room('train', [14, t0, 16, t1], { carve: false, y: 1, top: 5, zone: { door: 4 } }); // the carriages bring their own roof
  p.fill([14, t0, 14, t1], '='); p.fill([16, t0, 16, t1], '='); p.fill([15, t0, 15, t1], '.');
  p.extra.train = [[15, t0], [15, t1]];
  // Carriage doors: four carriages, some doors jammed shut, never the same ones on both sides.
  const openings = (row) => { let n = 0; for (let k = t0 + 2; k < t1; k += 4) if (R.chance(0.6) || (n === 0 && k > t0 + 12)) { p.set(row, k, '+'); p.doors.push({ row, col: k, axis: 'ns', type: 'train' }); n++; } };
  openings(14); openings(16);
  for (let k = t0 + 8; k < t1 - 2; k += 9) p.extra.joints = [...(p.extra.joints ?? []), [15, k]];
  // Through the cross passage at one end you can get round the train.
  const end = R.pick([1, 51]);
  p.room('passage', [11, end, 19, end + 1], { y: 1, top: 3.4 });
  for (const r of [12, 18]) for (let k = Math.min(end + 2, 50); k <= (end === 1 ? 4 : 50); k++) p.set(r, k, '.');
  p.room('passage', [11, end === 1 ? 3 : 50, 19, end === 1 ? 4 : 50], { carve: false, y: 1, top: 3.4 });
  // The way out: a passage behind the far platform, with an emergency door at the end of it.
  p.room('passage', [22, 5, 23, 49], { y: 1, top: 3.4 }); p.room('passage', [21, 5, 21, 49], { carve: false, y: 1, top: 3.4 });
  for (const k of [R.int(8, 12), R.int(24, 30), R.int(41, 46)]) p.door(21, k, 'ns', 'passage');
  const x = 27; p.set(ROWS - 1, x, 'X'); p.set(22, x, 'S'); p.keep.add(`23,${x}`);

  for (const it of service) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'relay') for (let k = c0 + 1; k < c1; k += 2) { p.block(r0 + 1, k, '%'); p.block(r0 + 3, k, '%'); }
    if (it.type === 'crew') { p.block(r0 + 2, c0 + 2, '='); p.block(r0 + 2, c0 + 5, '='); p.block(r0, c1 - 1, '%'); }
    if (it.type === 'pump') { p.block(r0 + 2, c0 + 3, '%'); p.block(r0 + 2, c0 + 5, '%'); }
    if (it.type === 'stores') for (let r = r0; r < r1; r += 2) { p.block(r, c0 + 2, 'C'); p.block(r, c0 + 5, '%'); }
  }
  const gen = p.free(p.list('pump')[0]).find(([r, k]) => r === 5 && p.open(6, k)); if (gen) { p.set(gen[0], gen[1], 'P'); p.keep.add(`${gen[0] + 1},${gen[1]}`); }
  for (const it of [north, south]) for (let k = 9; k <= 46; k += 6) { p.block(it.at[0] + 2, k, '%'); if (R.chance(0.6)) p.block(it.at[0] + 2, k + 2, '='); }
  p.drop('M', track, { test: (r, k) => k < 20 || k > 34 });
  for (const it of ['crew', 'crew', 'relay', south, north, track, 'stores', 'pump']) p.locker(it, 7);
  p.cabinets(['relay', 'crew', 'stores', 'pump', 'passage', track]);
  p.lamp('passage', 22, 20); p.lamp(north, 12, 27); p.lamp(south, 18, 16); p.lamp(south, 18, 40); p.lamp('pump'); p.lamp(track, 8, 27); p.lamp('passage');
  p.each('B', ['relay', 'stores', 'train', north, south, track]); p.each('O', [track, track, north, south, 'train', 'crew']); p.each('A', ['train']); p.each('N', ['crew']);
  for (const [w, t] of [['passage', 'NO POWER\nNO DOOR'], ['track', 'MIND\nTHE GAP'], ['crew', 'IT RODE\nTO THE END'], ['relay', '3 FUSES'], ['track', 'HOLD\nSTILL']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateSubway(seed) {
  const p = settle('Line 4 Subway', seed, build, { lockers: 6 });
  return p.finish({
    id: 'subway', name: 'Line 4 Subway', seed,
    description: 'Service rooms, open track, two platforms and a stalled train you have to climb through. The departure boards still count down, but not to a train.',
    generatorHint: 'The generator is in the pump room, behind the open track.',
    theme: { style: 'subway', wallHeight: 5, lamp: 10137800, ambient: 5400700, fog: 0x0c1824, fogDensity: 0.034, ambience: { drone: 48, draught: 280, gain: 0.048 } },
    title: { row: 12, col: 12 },
    base: { top: 5, floor: 'tunnel', wall: 'tunnel', ceiling: 'blockwork', outer: 'stationTile', outerTop: 8.2, skirt: 'platformEdge', steps: 'platform', lamp: 3.6 },
    skins: {
      relay: ['cellarFloor', 'wardConcreteWall'], crew: ['cellarCheck', 'wardConcreteWall'], pump: ['pumpGrate', 'wardConcreteWall'], stores: ['cellarFloor', 'wardConcreteWall'], track: ['ballast', 'tunnel'],
      platform: ['platform', 'stationTile', 'blockwork'], train: ['carFloor', 'stationTile', 'blockwork'], passage: ['platform', 'stationTile'], stairwell: ['platform', 'stationTile'], tickets: ['wardTerrazzo', 'stationTile'],
      kiosk: ['vault', 'officeWall'], lost: ['vault', 'officeWall'], control: ['carpet', 'officeWall'], sill: ['vault', 'stationTile'], street: ['platform', 'stationTile'],
    },
    smears: ['platform', 'train', 'track'], missions: ['relay', 'crew', 'stores', 'train', 'platform', 'track'],
  });
}
