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

const { loadGoreMapping, goreKillsForKind, gorePropAssetPath } = await import('../src/models/goreMapping.js');
const { pickKillClip } = await import('../src/models/killClips.js');
const { preloadCharacterModels, cloneInstance } = await import('../src/models/glbCache.js');

await loadGoreMapping();
await preloadCharacterModels();
const inst = cloneInstance('watcher');
const actions = inst.actions ?? {};

const goreOn = pickKillClip('watcher', 0, true, actions);
assert.ok(goreOn?.name?.startsWith('Gore Kill'));
assert.ok(goreOn.goreEntry);

const goreOff = pickKillClip('watcher', 0, false, actions);
assert.equal(goreOff.name, goreOn.goreEntry.gore_off_fallback);
assert.equal(goreOff.showGore, false);

assert.ok(goreKillsForKind('watcher').length >= 2);
assert.equal(gorePropAssetPath('gore-props/Prop_Heart.glb'), 'animated/gore-props/prop-heart.glb');

console.log('Gore kill unit checks passed.');