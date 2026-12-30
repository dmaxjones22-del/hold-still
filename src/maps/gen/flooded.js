// Blackwater Pump Station: everything is round. Three rings about a deep sump, joined by spokes that open in different
// places each time, with a plant room in every corner.
import { Plan, settle } from './plan.js';

const ROWS = 35, COLS = 43, CR = 16, CC = 21;

function build(seed) {
  const p = new Plan(seed, ROWS, COLS), { R } = p;
  p.room('ring', [1, 1, 33, 41], { carve: false });
  const far = (r, c) => Math.hypot((c - CC) / 1.27, r - CR);
  const bands = [[5.6, 7.1], [9.4, 10.9], [13.6, 15.2]];
  for (let r = 1; r < 34; r++) for (let c = 1; c < 42; c++) if (bands.some(([a, b]) => far(r, c) >= a && far(r, c) <= b)) p.set(r, c, '.');
  // Spokes. Angles are drawn from separate sectors, so there is always a way round.
  const spoke = (from, to, n) => {
    const turn = R.next() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + R.next() * 0.5) / n) * Math.PI * 2;
      let last = null;
      for (let d = from; d <= to; d += 0.2) {
        const r = Math.round(CR + Math.sin(a) * d), c = Math.round(CC + Math.cos(a) * d * 1.27);
        p.set(r, c, '.');
        if (last && last[0] !== r && last[1] !== c) p.set(last[0], c, '.');
        last = [r, c];
      }
    }
  };
  spoke(6.4, 10.2, 4); spoke(10.2, 14.4, 5);
  // The sump, 0.9 m down, with a ramp in from each side.
  const sump = p.room('sump', [CR - 2, CC - 3, CR + 2, CC + 3], { y: -0.9, top: 4.6 });
  for (const [r, s] of [[CR - 3, -1], [CR + 3, 1]]) { p.ramp([r, CC, r, CC], 'row', s < 0 ? 0 : -0.9, s < 0 ? -0.9 : 0); for (let k = 1; k < 5; k++) if (!p.open(r + s * k, CC)) p.set(r + s * k, CC, '.'); else break; }
  for (const [c, s] of [[CC - 4, -1], [CC + 4, 1]]) { p.ramp([CR, c, CR, c], 'col', s < 0 ? 0 : -0.9, s < 0 ? -0.9 : 0); for (let k = 1; k < 5; k++) if (!p.open(CR, c + s * k)) p.set(CR, c + s * k, '.'); else break; }
  p.set(CR, CC, 'P');
  for (const [r, c] of [[-2, -3], [-2, 3], [2, -3], [2, 3]]) p.set(CR + r, CC + c, '%');
  // Corner rooms, opened to the outer ring.
  const kinds = R.shuffle(['pumps', 'filters', 'control', 'turbine']);
  [[1, 1, 6, 7], [1, 35, 6, 41], [27, 1, 32, 7], [27, 35, 32, 41]].forEach((at, i) => {
    const it = p.room(kinds[i], at, { top: 3.6 });
    const [r0, c0, r1, c1] = at, inR = i < 2 ? r1 : r0, inC = i % 2 ? c0 : c1, dr = i < 2 ? 1 : -1, dc = i % 2 ? -1 : 1;
    for (let k = 1; k < 7; k++) { if (p.open(inR + dr * k, i % 2 ? c1 - 1 : c0 + 1)) break; p.set(inR + dr * k, i % 2 ? c1 - 1 : c0 + 1, '.'); }
    for (let k = 1; k < 9; k++) { if (p.open(i < 2 ? r0 + 1 : r1 - 1, inC + dc * k)) break; p.set(i < 2 ? r0 + 1 : r1 - 1, inC + dc * k, '.'); }
    if (it.type === 'pumps') for (const r of [r0 + 1, r0 + 4]) for (const c of [c0 + 2, c0 + 4]) p.block(r, c, '%');
    if (it.type === 'filters') for (let c = c0 + 1; c < c1; c += 2) for (let r = r0 + 2; r <= r0 + 3; r++) p.block(r, c, '=');
    if (it.type === 'control') for (let c = c0 + 2; c <= c1 - 2; c++) p.block(r0 + 2, c, '=');
    if (it.type === 'turbine') for (const c of [c0 + 2, c0 + 3, c0 + 4]) p.block(r0 + 3, c, '%');
  });
  // The dry entrance at the bottom.
  const x = CC + R.int(-2, 2);
  const entry = p.room('entry', [30, CC - 5, 33, CC + 5], { y: 0, top: 3.2 });
  p.set(34, x, 'X'); p.set(32, x + (x > CC ? -2 : 2), 'S');
  p.seal('#');
  p.drop('M', 'ring', { test: (r) => r < 6 });
  for (let i = 0; i < 9; i++) p.drop('C', ['ring', 'ring', 'control', 'turbine'][i % 4], { solid: true });
  for (const it of ['ring', 'ring', 'ring', 'pumps', 'control', entry]) p.locker(it, 9);
  p.cabinets(['pumps', 'filters', 'control', 'turbine', 'ring', 'ring', 'sump', 'ring']);
  p.lamp(sump, CR + 1, CC); p.lamp(entry); for (const t of kinds) p.lamp(t); p.lamp('ring', 2, CC); p.lamp('ring', CR, 33);
  p.each('B', ['ring', 'ring', 'ring', 'pumps', 'filters', 'control', 'sump']); p.each('O', ['ring', 'ring', 'ring', 'ring', 'ring', 'ring', 'turbine', 'filters', 'pumps', entry]);
  p.each('A', ['turbine', 'ring']); p.each('N', ['control', 'filters']);
  for (const [w, t] of [['entry', 'THE PUMPS\nSTOPPED'], ['entry', 'WATCH FOR\nRIPPLES'], ['ring', 'IT WALKS\nIN CIRCLES'], ['ring', 'STAY OUT\nOF THE SUMP'], ['control', '3 FUSES'], ['ring', 'HOLD\nYOUR BREATH'], ['pumps', 'THE WATER\nKEPT THEM']]) p.scrawl(w, t);
  return p;
}

export function generateFlooded(seed) {
  const p = settle('Blackwater Pump Station', seed, build, { lockers: 5 });
  return p.finish({
    id: 'flooded', name: 'Blackwater Pump Station', seed,
    description: 'A drowned pumping station built in three rings round a deep sump. Lockers are scarce, but the water shows you where something is walking.',
    generatorHint: 'The generator is in the flooded sump at the centre.',
    theme: { style: 'flooded', wallHeight: 3, lamp: 9429200, ambient: 7317919, fog: 135183, fogDensity: 0.05 },
    title: { row: 31, col: 21 },
    base: { top: 3, floor: 'pumpBed', wall: 'pumpWall', ceiling: 'blockwork' },
    skins: { sump: ['pumpBed', 'pumpBrick'], pumps: ['pumpGrate', 'pumpBrick'], filters: ['pumpBed', 'pumpBrick'], control: ['pumpGrate', 'pumpWall'], turbine: ['pumpGrate', 'pumpBrick'], entry: ['pumpGrate', 'pumpWall'] },
    smears: ['ring', 'entry', 'control'], missions: ['pumps', 'filters', 'control', 'turbine', 'ring', 'sump'],
  });
}
