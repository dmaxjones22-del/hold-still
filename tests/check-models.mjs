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
const { CLEAN_KILL_CLIPS, pickKillClip } = await import('../src/models/killClips.js');
const { resolveAnimatedMonsterClip, fallbackKillClip } = await import('../src/models/animatedClips.js');
const {
  preloadCharacterModels, loadKeys, hasTemplate, isAnimatedTemplate, COOP_PAIRED_KEY, COOP_POSSESSED_KEY,
  SURVIVOR_VARIANTS, MIMIC_VARIANTS, FACELESS_VARIANTS, REFLECTION_VARIANTS, cloneTemplate, cloneInstance,
} = await import('../src/models/glbCache.js');
const factories = await import('../src/models/modelFactories.js');

const { loadGoreMapping } = await import('../src/models/goreMapping.js');
await loadGoreMapping();
await preloadCharacterModels();
await loadKeys([...Object.keys(ANIMATED_FILE), COOP_PAIRED_KEY, COOP_POSSESSED_KEY, 'tenant-keys', 'warden-keyring', 'collector-nest', 'puppeteer-perch']);
const { pairedSurvivorClipForKill, isCoopPairedKillsLoaded } = await import('../src/models/coopPairedKills.js');
assert.ok(isCoopPairedKillsLoaded());
assert.ok(pairedSurvivorClipForKill('watcher', CLEAN_KILL_CLIPS.watcher[0]));

const MAIN = [
  'watcher', 'still', 'hollow', 'crawler', 'tally', 'moth', 'lullaby', 'anesthetist', 'taxidermist', 'grinner',
  'collector', 'puppeteer', 'hunger', 'tenant', 'hostess', 'echo', 'hush', 'shadow', 'swarm',
  ...FACELESS_VARIANTS,
  'wraith', 'mourner', 'cold', 'inquisitor', 'sleeper', 'rot', 'caller', 'illusioner', 'illusioner-exposed', ...REFLECTION_VARIANTS,
  'wendigo-stage-1', 'wendigo-stage-2', 'wendigo-stage-3', 'shuck', 'shuck-half', 'gashadokuro',
  'llorona', 'llorona-angry', 'kuchisake', 'domovoi', 'hungryghost', 'banshee', 'krasue', 'krasue-body',
  'jorogumo', 'kappa',
  'lantern-man', 'twins-hunter', 'twins-watcher', 'twins-cord', 'understudy', 'warden', 'warden-keyring',
  'patientzero',
];
for (const key of [...MAIN, ...SURVIVOR_VARIANTS, ...MIMIC_VARIANTS]) {
  assert.ok(hasTemplate(key), `missing template ${key}`);
  assert.ok(cloneTemplate(key), `clone failed ${key}`);
  if (ANIMATED_FILE[key]) assert.ok(isAnimatedTemplate(key), `expected animated ${key}`);
}
{
  const body = cloneInstance('survivor');
  assert.ok(body.root.getObjectByName('Survivor_Skin'), 'parts body missing Survivor_Skin');
  assert.equal(Object.keys(body.actions).length, 15, 'survivor should keep the locomotion clips and the revive pair');
  assert.ok(body.actions['Revive Tend'] && body.actions['Revive Get Up'] && body.actions['Revive Helped Up']);
}
assert.ok(factories.createTaxidermyDummy(1).root, 'taxidermy pose dummy');

for (const [kind, kills] of Object.entries(CLEAN_KILL_CLIPS)) {
  const asset = kind === 'llorona' ? 'llorona-angry'
    : kind === 'wendigo' ? 'wendigo-stage-1'
    : kind === 'lantern' ? 'lantern-man'
    : kind === 'twins' ? 'twins-hunter'
    : kind;
  if (!isAnimatedTemplate(asset)) continue;
  const inst = cloneInstance(asset);
  for (const name of kills) assert.ok(inst.actions[name], `${kind} missing ${name}`);
  if (kind === 'rot') continue; // kill-only tendril; tiles are the play body
  const threat = { kind, state: 'patrol', speed: 0, stunFor: 0, snareHold: 0, frenzyFor: 0, angry: kind === 'llorona' };
  const mapped = resolveAnimatedMonsterClip(kind, threat);
  assert.ok(inst.actions[mapped.name], `${kind} missing mapped ${mapped.name}`);
}
assert.ok(pairedSurvivorClipForKill('wendigo', 'Kill 1 Drop from above', 'wendigo-stage-2') === 'Coop Wendigo - Kill 1 Drop from above Stage 2');
assert.ok(pairedSurvivorClipForKill('inquisitor', 'Interrogate') === 'Coop Inquisitor - Interrogate');
const { isCoopPossessedLoaded } = await import('../src/models/coopPossessed.js');
assert.ok(isCoopPossessedLoaded());

const taxidermist = factories.createTaxidermistModel();
assert.ok(taxidermist.usesAnimated && taxidermist._playerCamera, 'taxidermist uses the animated body');
assert.ok(taxidermist.actions.Walk && taxidermist.actions['Kill 1 A good specimen'], 'taxidermist clips loaded');
{
  const { skinnedMinY } = await import('../src/models/floorClamp.js');
  const holdClip = (model, clip) => {
    model.playClip(clip, { once: true, fade: 0 });
    const dur = model.actions[clip].getClip().duration;
    while ((model._current?.time ?? 0) < dur - 0.03) model.update(1 / 30, {});
    model.update(0, {});
    model.root.updateMatrixWorld(true);
    return skinnedMinY(model.mesh);
  };
  const faceless = factories.createFacelessModel();
  faceless.setDisguise({ name: 'Stranger', variant: 1 });
  faceless.setKillView(true, false);
  assert.ok(holdClip(faceless, 'Kill 2 Tear') >= -0.01, 'faceless variant Kill 2 stays above the floor');
  const collector = factories.createCollectorModel();
  collector.setKillView(true, true);
  assert.ok(holdClip(collector, 'Kill 2 The other button') >= -0.01, 'collector Kill 2 stays above the floor');
  taxidermist.setKillView(true, false);
  holdClip(taxidermist, 'Kill 2 Stitches');
  const drop = taxidermist.mesh.getObjectByName('Drop1');
  taxidermist.mesh.updateMatrixWorld(true);
  assert.ok(drop.matrixWorld.elements[13] >= 0.015, 'taxidermist clean kill drops stay above the floor');
  const wendigo = factories.createWendigoModel();
  wendigo.setStage(3);
  wendigo.playClip('Idle', { fade: 0 });
  for (let i = 0; i < 48; i++) wendigo.update(1 / 24, {});
  wendigo.root.updateMatrixWorld(true);
  assert.ok(skinnedMinY(wendigo.mesh) >= -0.01, 'wendigo stage 3 idle stays above the floor');
}
for (const key of ['lantern-man', 'twins-hunter', 'twins-watcher', 'understudy', 'warden']) {
  const inst = cloneInstance(key);
  assert.ok(inst.root.getObjectByName('PlayerCamera'), `${key} missing PlayerCamera`);
}
for (const key of ['wendigo-stage-1', 'wendigo-stage-2', 'wendigo-stage-3']) {
  const inst = cloneInstance(key);
  assert.equal(inst.root.getObjectByName('Chest')?.parent?.name, 'Hips', `${key} Chest parent`);
  assert.equal(inst.root.getObjectByName('Neck1')?.parent?.name, 'Spine3', `${key} Neck1 parent`);
  assert.equal(inst.root.getObjectByName('Head')?.parent?.name, 'Neck1', `${key} Head parent`);
  assert.equal(inst.root.getObjectByName('Spine1'), undefined, `${key} still has Spine1`);
  assert.ok(inst.actions.Walk && inst.actions['Kill 1 Drop from above'], `${key} clips`);
  assert.ok(inst.root.getObjectByName('PlayerCamera'), `${key} missing PlayerCamera`);
}
{
  const sleeper = cloneInstance('sleeper');
  assert.equal(sleeper.root.getObjectByName('Spine1')?.parent?.name, 'Hips');
  assert.equal(sleeper.root.getObjectByName('Chest')?.parent?.name, 'Spine2');
  assert.equal(sleeper.root.getObjectByName('Neck1')?.parent?.name, 'Chest');
  assert.equal(sleeper.root.getObjectByName('Head')?.parent?.name, 'Neck2');
  assert.equal(sleeper.root.getObjectByName('Sp1'), undefined);
  assert.ok(sleeper.actions.Walk && sleeper.actions['Kill 1 Woken hunger'] && sleeper.root.getObjectByName('PlayerCamera'));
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
{
  const killThreat = {
    kind: 'watcher', state: 'hunt', speed: 3, _playKill: true, _killClipName: kill,
    stunFor: 0, snareHold: 0, frenzyFor: 0, pinned: 0,
  };
  const dur = watcher._current?.getClip()?.duration ?? 0;
  assert.ok(dur > 1, 'watcher kill clip should have a real duration');
  for (let t = 0; t < dur + 0.4; t += 0.05) watcher.update(0.05, { threat: killThreat });
  assert.ok(watcher.killClipFinished(), 'kill clip must report finished without being restarted');
  assert.ok((watcher._current?.time ?? 0) >= dur - 0.2, 'kill mixer time should remain at the end');
}
watcher.setKillView(false, false);

const mimic = factories.createMimicModel();
mimic.setDisguise({ name: 'Test', variant: 1 });
mimic.setRevealed(true);
assert.equal(mimic.assetKey, 'mimic-grey');
assert.ok(mimic._playerCamera && mimic._playerCamera === mimic.mesh.getObjectByName('PlayerCamera'), 'revealed mimic keeps PlayerCamera');
assert.ok(mimic._gore && mimic._gore === mimic.mesh.getObjectByName('Gore'), 'revealed mimic keeps Gore');
assert.equal(mimic._current, null);
assert.equal(mimic.label.visible, false, 'revealed mimic hides the Survivor nameplate');
mimic.setKillView(true, true);
assert.equal(mimic._gore?.visible, true);
const mimicGoreLens = mimic.mesh.getObjectByName('Gore_2')?.material;
assert.ok((mimicGoreLens?.alphaTest ?? 0) >= 0.5, 'mimic gore lens keeps alphaTest');
assert.ok(factories.createSwarmModel().usesGlb && !factories.createSwarmModel().bugs);
assert.ok(factories.createTenantModel().usesGlb);
assert.ok(factories.createHushModel().usesGlb);
assert.ok(factories.createShadowModel().usesGlb);

// Every state must land on a clip that is really in the file.
const STATES = {
  wraith: ['wander', 'windup', 'fly', 'lunge'], mourner: ['roam', 'sniff', 'track', 'chase'], cold: ['approach', 'wait'],
  inquisitor: ['walk', 'pause', 'sprint', 'interrogate'], sleeper: ['asleep', 'stirring', 'rise', 'chase'],
  caller: ['lurk', 'call', 'rush'], reflection: ['lurk', 'step-out', 'chase'], illusioner: ['wander', 'stalk', 'windup', 'haze'],
  lantern: ['lost', 'hunt'], twins: ['hunt', 'stunned'], understudy: ['study', 'ambush'], warden: ['roam', 'hunt'],
};
for (const [kind, states] of Object.entries(STATES)) {
    const asset = kind === 'lantern' ? 'lantern-man' : kind === 'twins' ? 'twins-hunter' : kind;
    const { actions } = cloneInstance(asset);
  for (const state of [...states, 'stunned', 'hunt']) for (const speed of [0, 1, 5]) {
    const clip = resolveAnimatedMonsterClip(kind, { kind, state, speed });
    assert.ok(actions[clip.name], `${kind}/${state}: no clip ${clip.name}`);
  }
  assert.ok(actions[fallbackKillClip(kind)], `${kind}: no fallback kill clip`);
  if (CLEAN_KILL_CLIPS[kind]) assert.ok(pickKillClip(kind, 0, false, actions)?.name, `${kind} has a kill clip`);
}
const wraithMaterials = [];
factories.createWraithModel().mesh.traverse((n) => { if (n.isMesh) wraithMaterials.push(...[n.material].flat()); });
assert.ok(wraithMaterials.some((m) => m.transparent), 'the Wraith stays see-through');
assert.ok(wraithMaterials.some((m) => m.name === 'Glow' && m.emissive.getHex() > 0), 'the Wraith keeps its glow');
const cold = factories.createColdModel();
assert.equal(cold._veils.length, 2, 'the Cold One keeps its Frost and Mist');
for (let i = 0; i < 90; i++) cold.update(1 / 30, { frost: 1 });
assert.ok(cold._spread.value > 1.2, 'frost spreads');
const reflection = factories.createReflectionModel();
reflection.setVariant(2);
assert.equal(reflection.assetKey, 'reflection-olive');
reflection.update(0.03, { threat: { state: 'chase', speed: 4, grinning: true } });
let grin = 0;
reflection.mesh.traverse((n) => { grin = Math.max(grin, n.morphTargetInfluences?.[n.morphTargetDictionary?.Grin] ?? 0); });
assert.equal(grin, 1, 'the Reflection smiles late');
factories.createSleeperModel().update(0.03, { threat: { state: 'asleep', wake: 0.8 } });
assert.ok(factories.createIllusionerModel().mesh);
console.log('Model GLB checks passed.');