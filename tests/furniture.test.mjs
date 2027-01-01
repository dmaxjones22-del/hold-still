// Furniture pack: every model loads, hidden toggles stay hidden, and loot pieces are not hiding spots.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

const { loadFurniture, cloneFurniture, furnitureCatalog, poseFurniture } = await import('../src/furniture/loader.js');
const { LOOT_MODEL } = await import('../src/furniture/loader.js');

test('the furniture pack loads and clones', async () => {
  const catalog = await loadFurniture();
  assert.equal(catalog.models.length, 176);
  const locker = cloneFurniture('hide_locker');
  assert.ok(locker.anchors.camera_inside);
  assert.equal(locker.moves.length, 1);
  poseFurniture(locker.moves, true, 1);
  const move = locker.moves[0];
  assert.ok(Math.abs(move.node.rotation[move.move.axis] - move.move.open) < 0.05);
  const orphanage = cloneFurniture('rack_orphanage');
  const hidden = orphanage.group.getObjectByName('contents_boxes');
  assert.equal(hidden.visible, false);
  for (const id of Object.values(LOOT_MODEL)) {
    const made = cloneFurniture(id);
    assert.ok(made, id);
    assert.equal(made.anchors.camera_inside, undefined, `${id} is loot, not a hiding spot`);
  }
  const required = furnitureCatalog().models.filter((model) => model.required);
  assert.equal(required.length, 172);
  for (const model of required) assert.ok(cloneFurniture(model.id), model.id);
});
