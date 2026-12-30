// GLB model preload, variants, and procedural fallback.
import assert from 'node:assert/strict';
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
globalThis.document = {
  createElement() {
    return {
      width: 0, height: 0,
      getContext: () => ({
        fillStyle: '', font: '', textAlign: '', textBaseline: '',
        fillRect() {}, fillText() {}, clearRect() {},
      }),
    };
  },
};

const {
  preloadCharacterModels, loadKeys, hasTemplate, isRiggedTemplate,
  SURVIVOR_VARIANTS, MIMIC_VARIANTS, FACELESS_VARIANTS, cloneTemplate,
} = await import('../src/models/glbCache.js');
const factories = await import('../src/models/modelFactories.js');

await preloadCharacterModels();
await loadKeys([
  'tenant', 'hostess', 'echo', 'hush', 'shadow', 'swarm-bug', 'tenant-keys',
  ...FACELESS_VARIANTS,
]);

for (const key of [
  'watcher', 'still', 'hollow', 'crawler', 'tally', 'moth', 'lullaby', 'taxidermist', 'grinner',
  ...SURVIVOR_VARIANTS, ...MIMIC_VARIANTS,
]) {
  assert.ok(hasTemplate(key), `missing template ${key}`);
  assert.ok(cloneTemplate(key), `clone failed ${key}`);
}
assert.ok(factories.createTaxidermyDummy(1).root, 'taxidermy pose dummy');

const roster = [{ id: 10, name: 'A' }, { id: 20, name: 'B' }, { id: 30, name: 'C' }, { id: 40, name: 'D' }];
const { survivorVariantIndex } = await import('../src/models/glbCache.js');
assert.equal(survivorVariantIndex(roster, 30), 2);

const watcher = factories.createWatcherModel();
assert.ok(watcher.root && watcher.facePosition);
watcher.update(0.03, { speed: 2, reach: 0.5 });
if (watcher.usesGlb) {
  const threat = { kind: 'watcher', state: 'patrol', speed: 1.5, stunFor: 0, snareHold: 0, frenzyFor: 0 };
  watcher._animThreat = threat;
  watcher.update(0.03, { threat });
  assert.notEqual(watcher._lastClipName, 'stunned', 'patrol should not use stunned clip');
  threat.state = 'stunned';
  watcher.update(0.03, { threat });
  assert.equal(watcher._lastClipName, 'stunned', 'hitStun / stunned state should play stunned clip');
}

const mimic = factories.createMimicModel();
mimic.setDisguise({ name: 'Test', variant: 1 });
mimic.setRevealed(true);
assert.equal(mimic.revealed, true);

assert.equal(factories.createGrinnerModel().usesGlb, true);
assert.ok(isRiggedTemplate('faceless'), 'faceless rigged');
assert.ok(factories.createTenantModel().usesGlb);
assert.ok(factories.createEchoModel().usesGlb);
assert.ok(isRiggedTemplate('hush'));
assert.ok(factories.createHushModel().usesGlb);
assert.ok(factories.createShadowModel().usesGlb);
assert.ok(factories.createSwarmModel().usesGlb);
const { TallyModel } = await import('../src/monsters/models.js');
const procedural = new TallyModel();
assert.ok(procedural.root && procedural.face);

console.log('Model GLB checks passed.');