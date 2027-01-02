import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { ACTIVE_ROSTER, ROSTER, WILDCARD_ROSTER, resolveMonsterId } = await import('../src/monsters/index.js');
const { DISABLED_MAINS, DISABLED_STRAYS, CHAPTER_MONSTER_SWAP, mapRetiredId } = await import('../src/monsters/disabledRoster.js');
const { migrateRetiredGauntletRun } = await import('../src/campaign/progress.js');
const { WILDCARD_POOL, compatibleWildcards, INCOMPATIBLE, rollWildcards } = await import('../src/monsters/wildcard.js');
const { KIND_TO_TROPHY, TROPHY_KIND } = await import('../src/cosmetics.js');
const { CLEAN_KILL_CLIPS } = await import('../src/models/killClips.js');
const { tellBlurb } = await import('../src/monsters/tells.js');
const { STRAY_COUNTERS } = await import('../src/items.js');

describe('roster swap', () => {
  it('drops cut threats from the live picker and stray pool without deleting them', () => {
    for (const id of DISABLED_MAINS) {
      assert.ok(ROSTER.some((e) => e.id === id && e.disabled), id);
      assert.ok(!ACTIVE_ROSTER.some((e) => e.id === id), id);
    }
    assert.ok(WILDCARD_ROSTER.some((e) => e.id === 'tenant' && e.disabled));
    assert.ok(WILDCARD_ROSTER.some((e) => e.id === 'domovoi' && e.disabled));
    assert.ok(WILDCARD_ROSTER.some((e) => e.id === 'shadow' && e.disabled));
    assert.ok(ROSTER.some((e) => e.id === 'watcher' && e.disabled));
    assert.ok(!WILDCARD_POOL.includes('tenant'));
    assert.ok(!WILDCARD_POOL.includes('domovoi'));
    assert.ok(!WILDCARD_POOL.includes('shadow'));
    assert.ok(WILDCARD_POOL.includes('warden'));
    assert.ok(WILDCARD_POOL.includes('llorona'));
    assert.equal(ACTIVE_ROSTER.length, 21);
    assert.equal(WILDCARD_POOL.length, 18);
  });

  it('keeps ?monster= for new and cut ids', () => {
    assert.equal(resolveMonsterId('lantern'), 'lantern');
    assert.equal(resolveMonsterId('twins'), 'twins');
    assert.equal(resolveMonsterId('understudy'), 'understudy');
    assert.equal(resolveMonsterId('cold'), 'cold');
    assert.equal(resolveMonsterId('tally'), 'tally');
    assert.equal(resolveMonsterId('watcher'), 'watcher');
    assert.equal(resolveMonsterId('warden'), 'hollow');
    assert.deepEqual(rollWildcards({ mainId: 'hollow', urlOverride: 'tenant', seed: 1 }).ids, ['tenant']);
    assert.deepEqual(rollWildcards({ mainId: 'hollow', urlOverride: 'domovoi', seed: 1 }).ids, ['domovoi']);
    assert.deepEqual(rollWildcards({ mainId: 'hollow', urlOverride: 'shadow', seed: 1 }).ids, ['shadow']);
  });

  it('reuses cut trophy slots as placeholders', () => {
    assert.equal(KIND_TO_TROPHY.lantern, 'trophy_cold_one');
    assert.equal(KIND_TO_TROPHY.twins, 'trophy_tally');
    assert.equal(KIND_TO_TROPHY.understudy, 'trophy_black_shuck');
    assert.equal(KIND_TO_TROPHY.warden, 'trophy_tenant');
    assert.equal(TROPHY_KIND.trophy_cold_one, 'lantern');
    assert.equal(TROPHY_KIND.trophy_hollow, 'hollow');
    assert.equal(TROPHY_KIND.trophy_grinner, 'grinner');
  });

  it('has tells, kill clips and a warden counter', () => {
    for (const id of ['lantern', 'twins', 'understudy', 'warden']) {
      assert.ok(tellBlurb(id), id);
      assert.ok((CLEAN_KILL_CLIPS[id] ?? []).length, id);
    }
    assert.equal(STRAY_COUNTERS.warden, 'crowbar');
  });

  it('blocks lantern+moth, twins+echo, understudy+mimic until fairness tables land', () => {
    assert.ok(INCOMPATIBLE.lantern.has('moth'));
    assert.ok(!compatibleWildcards('twins').includes('echo'));
    assert.ok(INCOMPATIBLE.mimic.has('understudy'));
    assert.deepEqual(CHAPTER_MONSTER_SWAP, { cold: 'lantern', tally: 'twins', shuck: 'understudy', watcher: 'hollow' });
    assert.deepEqual(DISABLED_STRAYS, ['tenant', 'domovoi', 'shadow']);
  });

  it('maps retired picker and Gauntlet ids onto the live replacements', () => {
    assert.equal(mapRetiredId('watcher'), 'hollow');
    assert.equal(mapRetiredId('listener'), 'hollow');
    assert.equal(mapRetiredId('domovoi'), 'llorona');
    assert.equal(mapRetiredId('shadow'), 'hungryghost');
    assert.equal(mapRetiredId('secondShadow'), 'hungryghost');
    assert.equal(mapRetiredId('hollow'), 'hollow');
    const run = migrateRetiredGauntletRun({
      levels: [{ monster: 'watcher', extraMains: ['still'], mains: ['watcher', 'still'], strays: ['domovoi', 'shadow'] }],
    });
    assert.equal(run.levels[0].monster, 'hollow');
    assert.deepEqual(run.levels[0].strays, ['llorona', 'hungryghost']);
  });
});
