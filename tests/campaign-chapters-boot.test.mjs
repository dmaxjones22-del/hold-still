import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const canvas2d = new Proxy({}, {
  get: (_, name) => (name === 'getImageData' || name === 'createImageData'
    ? (...args) => { const [w, h] = args.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    : () => ({ addColorStop() {}, width: 1 })),
  set: () => true,
});
const element = () => ({ style: {}, dataset: {}, append() {}, getContext: () => canvas2d });
globalThis.document = { head: element(), getElementById: () => null, querySelector: () => null, createElement: element };
globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}

const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const { CHAPTERS, CHAPTER_COUNT, BOSS_CHAPTERS, chapterById } = await import('../src/campaign/chapters.js');
const { LIVE_MAIN_IDS } = await import('../src/monsters/liveIds.js');
const { MODE_ANCHOR_NEEDS, resolveModeAnchors } = await import('../src/modeAnchors.js');
const { walkDistances } = await import('../src/modes/placement.js');
const { ACTIVE_ROSTER } = await import('../src/monsters/index.js');
const { freePlayUnlocks } = await import('../src/campaign/progress.js');

describe('campaign chapters boot headless', () => {
  it('loads all 20 chapters with a spawn, exit, and completeable objective', () => {
    assert.equal(CHAPTERS.length, CHAPTER_COUNT);
    const live = new Set(ACTIVE_ROSTER.map((e) => e.id));
    for (const ch of CHAPTERS) {
      assert.ok(live.has(ch.monster), `chapter ${ch.id} monster ${ch.monster}`);
      assert.ok(ch.mapId, `chapter ${ch.id} map`);
      const map = MAPS[ch.mapId];
      assert.ok(map, `map ${ch.mapId}`);
      const level = new Level(map);
      const starts = level.find('S');
      const exits = level.find('X');
      assert.ok(starts.length, `chapter ${ch.id} spawn`);
      assert.ok(exits.length, `chapter ${ch.id} exit`);
      const reachable = walkDistances(level, starts[0]);
      assert.ok(reachable.has(exits[0]) || reachable.has(level.nearestFloor(exits[0].x, exits[0].z)), `chapter ${ch.id} exit reachable`);
      const needs = MODE_ANCHOR_NEEDS[ch.mission];
      assert.ok(needs, `chapter ${ch.id} mission ${ch.mission}`);
      const anchors = resolveModeAnchors(level, ch.mission);
      for (const { key, count } of needs) {
        const cells = key === 'safeRoom' ? [anchors.safeRoom.cell] : [anchors[key]].flat();
        assert.equal(cells.length, count, `chapter ${ch.id} ${ch.mission}.${key}`);
        for (const cell of cells) assert.ok(reachable.has(cell), `chapter ${ch.id} ${key} reachable`);
      }
    }
  });

  it('marks 10, 15 and 20 as bosses and unlocks free play after those clears', () => {
    assert.deepEqual(BOSS_CHAPTERS, [10, 15, 20]);
    assert.equal(CHAPTERS[9].monster, 'twins');
    assert.equal(CHAPTERS[9].boss, true);
    assert.equal(CHAPTERS[14].monster, 'inquisitor');
    assert.equal(CHAPTERS[14].boss, true);
    assert.equal(CHAPTERS[19].monster, 'wendigo');
    assert.equal(CHAPTERS[19].boss, true);
    const fp = freePlayUnlocks({ completedChapters: [1, 10, 15, 20] });
    assert.equal(fp.monsters.has('twins'), true);
    assert.equal(fp.monsters.has('inquisitor'), true);
    assert.equal(fp.monsters.has('wendigo'), true);
    assert.equal(fp.mapsOpen, true);
  });

  it('keeps live main ids aligned with the roster and boots ready act chapter 25', () => {
    assert.deepEqual([...LIVE_MAIN_IDS].sort(), ACTIVE_ROSTER.map((e) => e.id).sort());
    const ch = chapterById(25);
    assert.equal(ch.ready, true);
    assert.equal(ch.monster, 'wraith');
    assert.equal(ch.mapId, 'asylum');
    assert.equal(ch.mission, 'supply');
    const live = new Set(ACTIVE_ROSTER.map((e) => e.id));
    assert.ok(live.has(ch.monster));
    const map = MAPS[ch.mapId];
    const level = new Level(map);
    const starts = level.find('S');
    const exits = level.find('X');
    assert.ok(starts.length && exits.length);
    const needs = MODE_ANCHOR_NEEDS[ch.mission];
    const anchors = resolveModeAnchors(level, ch.mission);
    const reachable = walkDistances(level, starts[0]);
    for (const { key, count } of needs) {
      const cells = key === 'safeRoom' ? [anchors.safeRoom.cell] : [anchors[key]].flat();
      assert.equal(cells.length, count, `chapter 25 ${ch.mission}.${key}`);
      for (const cell of cells) assert.ok(reachable.has(cell), `chapter 25 ${key} reachable`);
    }
  });
});
