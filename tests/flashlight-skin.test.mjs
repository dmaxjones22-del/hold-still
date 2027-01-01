import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { COSMETICS } = await import('../src/cosmetics.js');
const { loadFlashlightSkin, placeholderFlashlightSkin } = await import('../src/flashlightSkin.js');

describe('new cosmetic asset contract', () => {
  it('lists the modeler files and slots', () => {
    assert.equal(COSMETICS.unbrokenMask.file, 'face/face_unbroken_mask.glb');
    assert.equal(COSMETICS.unbrokenMask.bone, 'Head');
    assert.equal(COSMETICS.unbrokenCoat.file, 'clothes/jacket_unbroken_coat.glb');
    assert.deepEqual(COSMETICS.unbrokenCoat.hides, ['Survivor_Old_Jacket']);
    assert.equal(COSMETICS.unbrokenGloves.file, 'gloves/gloves_unbroken.glb');
    assert.equal(COSMETICS.unbrokenTrousers.file, 'clothes/pants_unbroken.glb');
    assert.deepEqual(COSMETICS.unbrokenTrousers.hides, ['Survivor_Old_Pants']);
    assert.equal(COSMETICS.unbrokenBoots.file, 'clothes/boots_unbroken.glb');
    assert.deepEqual(COSMETICS.unbrokenBoots.hides, ['Survivor_Old_Shoes']);
    assert.equal(COSMETICS.firstLightJacket.file, 'clothes/jacket_first_light.glb');
    assert.equal(COSMETICS.unbrokenTorch.file, 'items/flashlight_unbroken.glb');
    assert.equal(COSMETICS.oldReliable.file, 'items/flashlight_old_reliable.glb');
    assert.equal(COSMETICS.unbrokenTorch.slot, 'flashlight');
    assert.equal(COSMETICS.oldReliable.slot, 'flashlight');
  });

  it('falls back to a placeholder torch when the GLB is missing', async () => {
    const model = await loadFlashlightSkin('unbrokenTorch');
    assert.ok(model.getObjectByName('beam_origin'));
    assert.equal(placeholderFlashlightSkin('oldReliable').userData.placeholder, true);
  });
});
