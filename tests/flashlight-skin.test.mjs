import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';
import fs from 'node:fs';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { COSMETICS, unbrokenPiecesForWin, cleanEquippedCosmetics, cosmeticsForSlot } = await import('../src/cosmetics.js');
const { loadFlashlightSkin, placeholderFlashlightSkin } = await import('../src/flashlightSkin.js');
const { tintFlashlight, Embers } = await import('../src/flashlightEffects.js');

describe('delivered reward cosmetics', () => {
  it('lists the unbroken win models, campaign files, and torch slot', () => {
    const win1 = unbrokenPiecesForWin(1);
    const win5 = unbrokenPiecesForWin(5);
    assert.equal(win1.face, 'unbroken_half_mask_win1');
    assert.equal(win5.jacket, 'unbroken_field_coat_win5');
    assert.equal(win5.torch, 'unbroken_bronze_lantern_win5');
    assert.equal(COSMETICS.unbroken_half_mask_win1.file, 'unbroken/unbroken_half_mask_win1.glb');
    assert.equal(COSMETICS.unbroken_field_coat_win1.slot, 'jacket');
    assert.deepEqual(COSMETICS.unbroken_field_coat_win1.hides, ['Survivor_Old_Jacket']);
    assert.equal(COSMETICS.unbroken_field_coat_win1.push_belt_charms_out, 0.028);
    assert.equal(COSMETICS.unbroken_cargo_trousers_win1.only_with, 'unbroken_boots');
    assert.equal(COSMETICS.unbroken_boots_win1.only_with, 'unbroken_cargo_trousers');
    assert.equal(COSMETICS.first_light_jacket.file, 'campaign/first_light_jacket.glb');
    assert.equal(COSMETICS.old_reliable_flashlight.file, 'campaign/old_reliable_flashlight.glb');
    assert.equal(COSMETICS.old_reliable_flashlight.slot, 'torch');
    assert.equal(COSMETICS.unbroken_bronze_lantern_win1.slot, 'torch');
    assert.equal(COSMETICS.unbroken_bronze_lantern_win1.bone, 'HandR');
    assert.equal(COSMETICS.unbroken_bronze_lantern_win3.embers, 26);
    assert.equal(COSMETICS.old_reliable_flashlight.embers, 0);
    assert.ok(fs.existsSync(new URL('../assets/models/cosmetics/unbroken/unbroken_field_coat_win5.glb', import.meta.url)));
    assert.ok(fs.existsSync(new URL('../assets/models/cosmetics/campaign/badges/campaign_128.png', import.meta.url)));
    assert.ok(fs.existsSync(new URL('../assets/models/cosmetics/campaign/titles/survivor_profile_2x.png', import.meta.url)));
  });

  it('shows only the current win pieces and pairs trousers with boots', () => {
    const shown = cosmeticsForSlot('face', { wins: 3 }).map((c) => c.id);
    assert.deepEqual(shown.filter((id) => id.startsWith('unbroken_')), ['unbroken_half_mask_win3']);
    const paired = cleanEquippedCosmetics({ pants: 'unbroken_cargo_trousers_win1' });
    assert.equal(paired.pants, 'pants_dark');
    assert.equal(paired.shoes, 'shoes_boot');
    const both = cleanEquippedCosmetics({
      pants: 'unbroken_cargo_trousers_win1',
      shoes: 'unbroken_boots_win1',
    });
    assert.equal(both.pants, 'unbroken_cargo_trousers_win1');
    assert.equal(both.shoes, 'unbroken_boots_win1');
    const upgraded = cleanEquippedCosmetics(
      { face: 'unbroken_half_mask_win1', jacket: 'unbroken_field_coat_win1' },
      { gauntlet: { fullClears: { solo: 4, duo: 0, squad: 0 }, conqueror: true } },
    );
    assert.equal(upgraded.face, 'unbroken_half_mask_win4');
    assert.equal(upgraded.jacket, 'unbroken_field_coat_win4');
  });

  it('loads the delivered lantern and keeps a placeholder for the standard torch', async () => {
    const model = await loadFlashlightSkin('unbroken_bronze_lantern_win1');
    assert.ok(model.getObjectByName('lens'));
    assert.equal(placeholderFlashlightSkin().userData.placeholder, true);
    const light = { color: { clone() { return { hex: 1 }; }, set() {}, copy() {} }, userData: {} };
    tintFlashlight(light, null);
    const embers = new Embers({ count: 4 });
    embers.update(0.016);
    embers.dispose();
  });
});
