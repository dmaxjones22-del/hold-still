// Every map, many seeds, through the game's own Level class, exit rules, height rules and mission placement.
import { Level, SIDES } from '../src/level.js';
import { GENERATORS } from '../src/maps/gen/index.js';
import { MODE_ANCHOR_NEEDS, resolveModeAnchors, walkDistances } from '../src/modeAnchors.js';
const N = Number(process.argv[2] ?? 200), only = process.argv[3], show = Number(process.argv[4] ?? 0);
let failed = 0;
for (const [id, make] of Object.entries(GENERATORS)) {
  if (only && only !== 'all' && only !== id) continue;
  let bad = 0; const uniq = new Set(), stat = {}, why = {};
  const note = (k, v) => { const s = (stat[k] ??= [Infinity, -Infinity]); s[0] = Math.min(s[0], v); s[1] = Math.max(s[1], v); };
  for (let seed = 1; seed <= N; seed++) {
    try {
      const map = make(seed); uniq.add(map.grid.join());
      if (seed < 6 && make(seed).grid.join() !== map.grid.join()) throw new Error('not repeatable');
      const level = new Level(map), d = walkDistances(level, level.find('S')[0]);
      for (const c of level.floor) if (!d.has(c)) throw new Error('unreachable floor');
      for (const f of level.find('F')) if (!SIDES.some(([r, k]) => level.at(f.row + r, f.col + k)?.char === '#')) throw new Error('cabinet off wall');
      if (level.find('X')[0].row !== level.rows - 1) throw new Error('exit wall');
      for (let i = 0; i < (level.storeys?.length ?? 1); i++) if (level.find('*').filter((c) => level.storeyOf(c.x) === i).length > 8) throw new Error('too many lamps');
      for (const c of level.floor) {
        if (c.top - level.heightAt(c.x, c.z) < 1.9) throw new Error(`low ceiling in ${c.zone.floor}`);
        for (const [r, k] of SIDES) { const n = level.at(c.row + r, c.col + k); if (!n || level.blocksMovement(n)) continue; const mx = (c.x + n.x) / 2, mz = (c.z + n.z) / 2, e = .02; const s = Math.abs(level.heightAt(mx - k * e, mz - r * e) - level.heightAt(mx + k * e, mz + r * e)); if (s > .45) throw new Error(`ledge ${s.toFixed(2)} at ${c.char}${n.char} ${c.row},${c.col}`); }
      }
      for (const mode of Object.keys(MODE_ANCHOR_NEEDS)) { const got = resolveModeAnchors(level, mode); for (const { key, count } of MODE_ANCHOR_NEEDS[mode]) { const v = got[key], list = key === 'safeRoom' ? [v.cell] : [v].flat(); if (list.length !== count || list.some((x) => !d.has(x))) throw new Error(`mission ${mode}.${key}`); } }
      note('floor', level.floor.length); note('lockers', level.lockers.length); note('F', level.find('F').length); note('lamps', level.find('*').length); note('B', level.find('B').length); note('O', level.find('O').length); note('toMonster', d.get(level.find('M')[0])); note('writing', map.scrawls.length);
      note('deadEnds', level.floor.filter((c) => SIDES.filter(([r, k]) => !level.blocksMovement(level.at(c.row + r, c.col + k))).length <= 1).length);
    } catch (e) { bad++; const m = e.message.replace(/ at .*|seed \d+/g, ''); why[m] ??= [0, seed, e.message]; why[m][0]++; }
  }
  failed += bad;
  console.log(id.padEnd(10), `bad ${bad}/${N}`, `different ${uniq.size}`, JSON.stringify(stat), bad ? why : '');
  if (show) try { console.log(make(show).grid.join('\n')); } catch (e) { console.log(e.message); }
}
process.exitCode = failed ? 1 : 0;
