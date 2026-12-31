// GLB preload, animated clips, kill mesh visibility.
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

const { ANIMATED_FILE } = await import('../src/models/animatedKeys.js');
const { CLEAN_KILL_CLIPS } = await import('../src/models/killClips.js');
const { resolveAnimatedMonsterClip } = await import('../src/models/animatedClips.js');
const {
  preloadCharacterModels, loadKeys, hasTemplate, isAnimatedTemplate, COOP_PAIRED_KEY,
  SURVIVOR_VARIANTS, MIMIC_VARIANTS, FACELESS_VARIANTS, cloneTemplate, cloneInstance,
} = await import('../src/models/glbCache.js');
const factories = await import('../src/models/modelFactories.js');

const { loadGoreMapping } = await import('../src/models/goreMapping.js');
await loadGoreMapping();
await preloadCharacterModels();
await loadKeys([...Object.keys(ANIMATED_FILE), COOP_PAIRED_KEY, 'tenant-keys', 'collector-nest', 'puppeteer-perch']);
const { pairedSurvivorClipForKill, isCoopPairedKillsLoaded } = await import('../src/models/coopPairedKills.js');
assert.ok(isCoopPairedKillsLoaded());
assert.ok(pairedSurvivorClipForKill('watcher', CLEAN_KILL_CLIPS.watcher[0]));

const MAIN = [
  'watcher', 'still', 'hollow', 'crawler', 'tally', 'moth', 'lullaby', 'taxidermist', 'grinner',
  'collector', 'puppeteer', 'hunger', 'tenant', 'hostess', 'echo', 'hush', 'shadow', 'swarm',
  ...FACELESS_VARIANTS,
];
for (const key of [...MAIN, ...SURVIVOR_VARIANTS, ...MIMIC_VARIANTS]) {
  assert.ok(hasTemplate(key), `missing template ${key}`);
  assert.ok(cloneTemplate(key), `clone failed ${key}`);
  if (ANIMATED_FILE[key]) assert.ok(isAnimatedTemplate(key), `expected animated ${key}`);
}
{
  const body = cloneInstance('survivor');
  assert.ok(body.root.getObjectByName('Survivor_Skin'), 'parts body missing Survivor_Skin');
  assert.equal(Object.keys(body.actions).length, 12, 'survivor should keep 12 clips');
}
assert.ok(factories.createTaxidermyDummy(1).root, 'taxidermy pose dummy');

for (const [kind, kills] of Object.entries(CLEAN_KILL_CLIPS)) {
  if (!isAnimatedTemplate(kind)) continue;
  const inst = cloneInstance(kind);
  for (const name of kills) assert.ok(inst.actions[name], `${kind} missing ${name}`);
  const threat = { kind, state: 'patrol', speed: 0, stunFor: 0, snareHold: 0, frenzyFor: 0 };
  const mapped = resolveAnimatedMonsterClip(kind, threat);
  assert.ok(inst.actions[mapped.name], `${kind} missing mapped ${mapped.name}`);
}

const watcher = factories.createWatcherModel();
assert.ok(watcher.usesAnimated && watcher._playerCamera);
assert.equal(watcher._eyelids?.visible, false);
assert.equal(watcher._gore?.visible, false);
const threat = { kind: 'watcher', state: 'stunned', speed: 0, pinned: 0, snareHold: 0, frenzyFor: 0 };
watcher._animThreat = threat;
watcher.update(0.03, { threat });
assert.equal(watcher._lastClipName, 'Stunned');
const kill = CLEAN_KILL_CLIPS.watcher[0];
watcher.playClip(kill, { once: true });
watcher.setKillView(true, true);
assert.equal(watcher._eyelids?.visible, true);
watcher.setKillView(false, false);

const mimic = factories.createMimicModel();
mimic.setDisguise({ name: 'Test', variant: 1 });
mimic.setRevealed(true);
assert.ok(factories.createSwarmModel().usesGlb && !factories.createSwarmModel().bugs);
assert.ok(factories.createTenantModel().usesGlb);
assert.ok(factories.createHushModel().usesGlb);
assert.ok(factories.createShadowModel().usesGlb);
console.log('Model GLB checks passed.');