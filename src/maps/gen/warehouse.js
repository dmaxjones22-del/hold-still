// Dock 9 Warehouse: a big shed divided into six bays, each stacked its own way, with a conveyor through the middle. Offices
// look down on the floor from a mezzanine, and the yard outside is a maze of containers.
import { Plan, settle } from './plan.js';

const ROWS = 39, COLS = 49;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  const floor = p.room('floor', [1, 1, 27, 35], { top: 8 });
  // Bays.
  const styles = R.shuffle(['long', 'long', 'cross', 'cross', 'islands', 'cages']);
  [[2, 2, 11, 11], [2, 13, 11, 22], [2, 24, 11, 33], [17, 2, 26, 11], [17, 13, 26, 22], [17, 24, 26, 33]].forEach(([r0, c0, r1, c1], i) => {
    const s = styles[i];
    if (s === 'long') for (let c = c0 + 1; c <= c1 - 1; c += 3) { const gap = R.int(r0 + 3, r1 - 3); for (let r = r0 + 1; r < r1; r++) if (r !== gap) p.put(r, c, '%'); }
    if (s === 'cross') for (let r = r0 + 1; r <= r1 - 1; r += 3) { const gap = R.int(c0 + 3, c1 - 3); for (let c = c0 + 1; c < c1; c++) if (c !== gap) p.put(r, c, '%'); }
    if (s === 'islands') for (let r = r0 + 1; r < r1; r += 3) for (let c = c0 + 1; c < c1; c += 3) if (R.chance(0.85)) { p.put(r, c, R.pick('C%=')); if (R.chance(0.6)) p.put(r, c + 1, R.pick('%=C')); }
    if (s === 'cages') { p.fill([r0 + 2, c0 + 1, r0 + 2, c1 - 1], '-'); p.fill([r1 - 2, c0 + 1, r1 - 2, c1 - 1], '-'); for (let r = r0 + 3; r < r1 - 2; r++) { p.set(r, c0 + 1, '|'); p.set(r, c1 - 1, '|'); }
      p.set(r0 + 2, R.int(c0 + 3, c1 - 3), '.'); p.set(r1 - 2, R.int(c0 + 3, c1 - 3), '.'); p.set(r0 + 5, c0 + 5, '%'); p.set(r0 + 4, c0 + 3, 'C'); }
  });
  // Conveyor, with two places to step across it.
  const cut = [R.int(5, 9), R.int(16, 20), R.int(26, 29)];
  for (let c = 3; c <= 32; c++) if (!cut.includes(c)) p.put(14, c, '=');
  p.extra.belt = [[14, 3], [14, 32]];

  // Mezzanine offices: 3 m up, open to the floor over a rail.
  p.room('office', [1, 37, 11, 47], { y: 3, top: 7 });
  p.fill([1, 36, 11, 36], '|'); p.room('gallery', [1, 36, 11, 36], { carve: false, y: 3, top: 8 });
  for (const r of [4, 8]) { const hole = R.int(39, 45); for (let c = 37; c <= 47; c++) if (c !== 37 && c !== hole) p.set(r, c, '#'); }
  // Stairs down at each end of the block below.
  p.room('stairs', [12, 37, 16, 38], { carve: false, y: 0, top: 7 }); p.ramp([12, 37, 15, 37], 'row', 3, 0); p.set(16, 37, '.');
  p.door(16, 36, 'ew', 'stairs');
  p.room('stairs', [12, 47, 15, 47], { carve: false, y: 0, top: 7 }); p.ramp([12, 47, 15, 47], 'row', 3, 0);
  const lower = R.shuffle(['cold', 'breakroom']);
  const a = p.room(lower[0], [13, 39, 19, 45], { top: 3.4 }), b = p.room(lower[1], [21, 37, 27, 47], { top: 3.4 });
  p.fill([16, 47, 19, 47], '.'); p.door(20, 47, 'ns', 'stairs'); p.fill([17, 37, 19, 37], '.'); p.door(20, 37, 'ns', 'stairs');
  p.door(R.int(17, 19), 38, 'ew', a.type); p.door(R.int(17, 19), 46, 'ew', a.type); p.door(20, R.int(40, 44), 'ns', a.type);
  p.door(R.int(22, 26), 36, 'ew', b.type);
  for (const it of [a, b]) {
    const [r0, c0, r1, c1] = it.at;
    if (it.type === 'cold') for (let c = c0 + 1; c < c1; c += 2) for (let r = r0 + 1; r < r1; r++) p.block(r, c, '%');
    else { for (const r of [r0 + 2, r0 + 4]) for (let c = c0 + 2; c < c1 - 1; c += 3) p.block(r, c, '='); p.block(r0, c1 - 1, '%'); }
  }
  p.block(2, 45, '='); p.block(2, 42, '='); p.block(6, 41, '='); p.block(6, 44, '=');
  p.set(9, 46, 'P'); p.keep.add('10,46');

  // The yard.
  const yard = p.room('yard', [29, 1, 37, 47], { top: undefined });
  for (const c of [R.int(3, 7), R.int(14, 18), R.int(24, 30)]) { p.door(28, c, 'ns', 'dock'); p.door(28, c + 1, 'ns', 'dock'); }
  p.door(28, R.int(38, 46), 'ns', 'breakroom');
  const x = 24 + R.int(-4, 4);
  p.extra.boxes = [];
  for (const r of [31, 33, 35]) for (let c = 2 + R.int(0, 3); c < 45; c += 3 + R.int(2, 4)) if (Math.abs(c + 1 - x) > 3 && R.chance(0.85)) { p.fill([r, c, r, c + 2], '%'); p.extra.boxes.push([r, c, R.chance(0.35) ? 2 : 1]); }
  p.set(38, x, 'X'); p.set(35, x, 'S');
  p.drop('M', floor, { test: (r) => r < 13 });
  for (let i = 0; i < 6; i++) p.drop('C', [yard, floor][i % 2], { solid: true });
  p.locker('breakroom', 3); p.locker('breakroom', 3); for (const it of ['office', a, floor, floor, yard, yard]) p.locker(it, 8);
  p.cabinets(['office', a, b, floor, floor, yard, yard, 'stairs']);
  p.lamp(floor, 13, 6); p.lamp(floor, 13, 18); p.lamp(floor, 13, 30); p.lamp(b); p.lamp(a); p.lamp('office', 9, 42); p.lamp(yard, 32, x); p.lamp(yard, 36, 40);
  p.each('B', [floor, floor, floor, 'office', a, b, yard]); p.each('O', [floor, floor, floor, floor, yard, yard, yard, 'office', b]); p.each('A', ['breakroom', 'cold']); p.each('N', ['office', floor]);
  for (const [w, t] of [['floor', 'IT TRIPS\nTHE LIGHTS'], ['floor', 'AISLE 9\nIS CLOSED'], ['breakroom', 'NO MORE\nBREAKS'], ['cold', 'KEEP\nCOLD'], ['office', '3 FUSES'], ['yard', 'HOLD\nSTILL'], ['floor', 'COUNT\nTHE BOXES']]) p.scrawl(w, t);
  if (R.chance(0.5)) p.mirror();
  return p;
}

export function generateWarehouse(seed) {
  const p = settle('Dock 9 Warehouse', seed, build, { lockers: 5 });
  return p.finish({
    id: 'warehouse', name: 'Dock 9 Warehouse', seed,
    description: 'Six bays of racking, a conveyor that will not switch off and a yard full of containers. The aisle lights come on for anything that moves.',
    generatorHint: 'The generator is up on the mezzanine, behind the offices.',
    theme: { style: 'warehouse', wallHeight: 8, lamp: 16755268, ambient: 5914672, fog: 0x1a1208, fogDensity: 0.026, ambience: { drone: 52, draught: 320, gain: 0.04 } },
    title: { row: 13, col: 4 },
    base: { top: 8, floor: 'slab', wall: 'cladding', ceiling: 'roofDeck', outer: 'claddingOut', outerTop: 5, skirt: 'cladding', lamp: 5.4, steps: 'pumpGrate' },
    skins: { floor: ['slab', 'cladding'], office: ['carpet', 'officeWall', 'acoustic'], gallery: ['pumpGrate', 'cladding'], stairs: ['slab', 'cladding'], cold: ['theatreFloor', 'freezer', 'acoustic'], breakroom: ['lino', 'officeWall', 'acoustic'], yard: ['asphalt', 'claddingOut'] },
    smears: ['floor', 'yard', 'cold'], missions: ['floor', 'office', 'cold', 'breakroom', 'yard', 'floor', 'yard'],
  });
}
