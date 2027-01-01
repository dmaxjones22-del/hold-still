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

const { loadKeys, cloneInstance } = await import('../src/models/glbCache.js');
const { applySurvivorLook } = await import('../src/cosmeticView.js');
const { DEFAULT_COSMETICS } = await import('../src/cosmetics.js');

await loadKeys(['survivor']);

function dyeMeshes(root) {
  const out = [];
  root.traverse((n) => {
    if (!n.isMesh) return;
    for (const m of [].concat(n.material)) if (m?.name === 'dye') out.push({ mesh: n, mat: m });
  });
  return out;
}

describe('survivor cosmetic GLBs', () => {
  it('hides old parts, keeps skin, and paints dye/skin', async () => {
    const inst = cloneInstance('survivor');
    await applySurvivorLook(inst.root, {
      cosmetics: DEFAULT_COSMETICS,
      colors: { jacket: 0xff2020, head: 0x5c3a24 },
    });
    assert.equal(inst.root.getObjectByName('Survivor_Skin').visible, true);
    assert.equal(inst.root.getObjectByName('Survivor_Old_Hair').visible, false);
    assert.equal(inst.root.getObjectByName('Survivor_Old_Jacket').visible, false);
    assert.equal(inst.root.getObjectByName('Survivor_Old_Pants').visible, false);
    assert.equal(inst.root.getObjectByName('Survivor_Old_Shoes').visible, false);
    const skinMat = [].concat(inst.root.getObjectByName('Survivor_Skin').material).find((m) => m.name === 'skin');
    assert.ok(skinMat);
    assert.equal(skinMat.color.getHex(), 0x5c3a24);
    const jacketDye = dyeMeshes(inst.root).find(({ mesh }) => /jacket/i.test(mesh.name));
    assert.ok(jacketDye);
    assert.equal(jacketDye.mat.color.getHex(), 0xff2020);
  });

  it('binds skinned jacket to the body skeleton and rigid hair to Head', async () => {
    const inst = cloneInstance('survivor');
    await applySurvivorLook(inst.root, { cosmetics: { ...DEFAULT_COSMETICS, hair: 'hair_bun' } });
    const skin = inst.root.getObjectByName('Survivor_Skin');
    const jacket = [...inst.root.userData.attachedCosmetics].find((m) => /jacket/i.test(m.name) && m.isSkinnedMesh);
    assert.ok(jacket);
    assert.equal(jacket.skeleton, skin.skeleton);
    const hair = [...inst.root.userData.attachedCosmetics].find((m) => /hair/i.test(m.name));
    assert.ok(hair);
    assert.equal(hair.parent?.name, 'Head');
  });

  it('uses the over-pack cloak when a pack is worn', async () => {
    const inst = cloneInstance('survivor');
    await applySurvivorLook(inst.root, {
      cosmetics: { ...DEFAULT_COSMETICS, backpack: 'pack_small' },
      charmIds: ['duskCloak'],
    });
    const cloak = inst.root.userData.duskCloak;
    assert.ok(cloak?.length);
    const pack = inst.root.userData.attachedCosmetics.some((m) => /pack/i.test(m.name));
    assert.ok(pack);
    await applySurvivorLook(inst.root, {
      cosmetics: DEFAULT_COSMETICS,
      charmIds: ['duskCloak', 'owlFeather'],
    });
    assert.ok(inst.root.userData.duskCloak?.length);
    const feather = inst.root.userData.attachedCosmetics.some((m) => /owl|feather/i.test(m.name));
    assert.ok(feather);
  });

  it('keeps the survivor clips on the parts body', () => {
    const inst = cloneInstance('survivor');
    const names = Object.keys(inst.actions);
    assert.equal(names.length, 15);
    for (const n of ['Idle', 'Walk', 'Run', 'Death', 'Throw', 'Revive Tend', 'Revive Get Up', 'Revive Helped Up']) {
      assert.ok(names.includes(n), n);
    }
  });
});
