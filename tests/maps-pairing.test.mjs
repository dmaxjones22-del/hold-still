import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAPS, MONSTER_FOR_MAP, homeMonsterForMap, mapIdForMonster, resolveLayoutSeed } from '../src/maps.js';

describe('seeded map pairing', () => {
  it('gives every main a map id, with roster-swap maps flagged', () => {
    assert.equal(MONSTER_FOR_MAP.flooded, 'lantern');
    assert.equal(MONSTER_FOR_MAP.moor, 'twins');
    assert.equal(MONSTER_FOR_MAP.lodge, 'understudy');
    assert.equal(mapIdForMonster('lantern'), 'flooded');
    assert.equal(mapIdForMonster('tally'), 'flooded');
    assert.equal(mapIdForMonster('twins'), 'moor');
    assert.equal(mapIdForMonster('shuck'), 'moor');
    assert.equal(mapIdForMonster('understudy'), 'lodge');
    assert.equal(mapIdForMonster('cold'), 'lodge');
    assert.equal(homeMonsterForMap('flooded'), 'lantern');
    assert.equal(homeMonsterForMap('moor'), 'twins');
    assert.equal(homeMonsterForMap('lodge'), 'understudy');
    assert.equal(homeMonsterForMap('original'), 'hollow');
    assert.equal(mapIdForMonster('watcher'), 'original');
    assert.equal(mapIdForMonster('hollow'), 'original');
  });

  it('treats a missing or zero seed as the baked default so guests do not reload-loop', () => {
    assert.equal(resolveLayoutSeed('original', 0), 3);
    assert.equal(resolveLayoutSeed('original', null), 3);
    assert.equal(resolveLayoutSeed('original', 7), 7);
    assert.equal(resolveLayoutSeed('forest', undefined), 6);
  });

  it('Hospital Basement is the default original map', () => {
    assert.equal(MAPS.original.id, 'original');
    assert.ok(MAPS.original.strays?.mirrors?.length >= 1);
    assert.ok(MAPS.apartments.vents?.length >= 4);
    assert.ok(MAPS.orphanage.musicBox);
    assert.ok(MAPS.village.reachIn?.windows);
  });
});
