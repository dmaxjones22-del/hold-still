import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}

const { keysForRun, runModelRequest } = await import('../src/models/glbCache.js');
const { generateGauntletRun } = await import('../src/gauntlet/generate.js');
const { MAIN_IDS } = await import('../src/gauntlet/config.js');
const { WILDCARD_POOL } = await import('../src/monsters/wildcard.js');

describe('run model keys for extra mains', () => {
  it('loads sleeper as an extra main, not as a stray id', () => {
    const asStray = keysForRun({ monsterId: 'lantern', wildcardIds: ['sleeper'] });
    assert.equal(asStray.includes('sleeper'), false);
    const asExtra = keysForRun({ monsterId: 'lantern', extraMainIds: ['sleeper'], wildcardIds: ['puppeteer'] });
    assert.ok(asExtra.includes('lantern-man'));
    assert.ok(asExtra.includes('sleeper'));
    assert.ok(asExtra.includes('puppeteer'));
    assert.ok(asExtra.includes('puppeteer-perch'));
  });

  it('loads multi-file extra mains used by the Gauntlet roster', () => {
    const keys = keysForRun({
      monsterId: 'watcher',
      extraMainIds: ['twins', 'wendigo', 'rot', 'mimic'],
    });
    for (const key of ['twins-hunter', 'twins-watcher', 'twins-cord', 'wendigo-stage-1', 'wendigo-stage-3', 'rot', 'mimic-grey']) {
      assert.ok(keys.includes(key), key);
    }
  });

  it('seed 1 night 13 extra mains are in the solo preload set', () => {
    const plan = generateGauntletRun(1);
    const night = plan.levels[12];
    assert.equal(night.level, 13);
    assert.ok(night.extraMains.length >= 1, 'seed 1 night 13 should roll an extra main');
    const keys = keysForRun({
      monsterId: night.monster,
      extraMainIds: night.extraMains,
      wildcardIds: night.strays,
    });
    for (const id of night.extraMains) {
      const needed = keysForRun({ monsterId: id });
      for (const key of needed) assert.ok(keys.includes(key), `${id} missing ${key}`);
    }
  });

  it('co-op guests preload the stray pool and this night extra mains', () => {
    const req = runModelRequest({
      monster: { kind: 'lantern' },
      wildcardIds: ['puppeteer'],
      extraMainIds: ['sleeper'],
      gauntletLevel: { extraMains: ['sleeper'], strays: ['puppeteer'] },
      coop: { active: true, isHost: false },
      objectives: { mission: 'dawn' },
    });
    assert.ok(req.extraMainIds.includes('sleeper'));
    for (const id of WILDCARD_POOL) assert.ok(req.wildcardIds.includes(id), id);
    const keys = keysForRun(req);
    assert.ok(keys.includes('sleeper'));
    assert.ok(keys.includes('lantern-man'));
    assert.ok(keys.includes('puppeteer'));
  });

  it('co-op guests without a bound night still preload every extra-main candidate', () => {
    const req = runModelRequest({
      monster: { kind: 'watcher' },
      wildcardIds: [],
      extraMainIds: [],
      gauntletRun: { seed: 1 },
      coop: { active: true, isHost: false },
    });
    for (const id of MAIN_IDS) assert.ok(req.extraMainIds.includes(id), id);
  });
});
