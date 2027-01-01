import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const {
  FLASHLIGHT, INVENTORY_SIZE, Inventory, isFlashlight, isInventoryItem, stripFlashlightFromList, stripFlashlightFromSlots,
} = await import('../src/inventory.js');
const { SELF_USE, THROWABLE, useSelectedItem } = await import('../src/items.js');
const { migrateProfile } = await import('../src/progression/profile.js');
const { applyStartingLoadout } = await import('../src/progression/apply.js');
const { persistableGauntletSave } = await import('../src/gauntlet/run.js');
const { applyPerksToGame } = await import('../src/perks.js');
const { readSnapshot } = await import('../src/net/snapshot.js');

function fakeGame(kind) {
  const inventory = new Inventory();
  inventory.add(kind);
  inventory.select(0);
  const player = {
    inventory,
    battery: 0.2,
    adrenaline: 0,
    saltsFor: 0,
    mirrorFor: 0,
    stamina: 0.4,
    exhausted: true,
    crouching: true,
    lungs: 0.2,
    locker: null,
    perkMods: {},
    chargeBattery(amount) { this.battery = Math.min(1, this.battery + amount); },
    toggleFlashlight() { this.flashlightOn = !this.flashlightOn; return true; },
  };
  const thrown = [];
  return {
    player,
    thrown,
    audio: {
      denied() {},
      throwBottle() {},
      burst() {},
    },
    hud: { say() {} },
    world: { throwBottle() { thrown.push('bottle'); } },
    activeItems: { throwItem(what) { thrown.push(what); }, setSnare() { thrown.push('snare'); } },
    toggleFlashlight() { return player.toggleFlashlight(); },
    camera: { position: { x: 0, y: 1.6, z: 0 } },
  };
}

describe('item use', () => {
  it('uses battery, adrenaline, salts and the mirror instead of throwing them', () => {
    for (const kind of ['battery', 'adrenaline', 'salts', 'mirror']) {
      const game = fakeGame(kind);
      assert.equal(useSelectedItem(game), true, kind);
      assert.equal(game.player.inventory.slots[0], null, kind);
      assert.deepEqual(game.thrown, [], kind);
    }
    const battery = fakeGame('battery');
    useSelectedItem(battery);
    assert.ok(battery.player.battery > 0.6);

    const stim = fakeGame('adrenaline');
    useSelectedItem(stim);
    assert.ok(stim.player.adrenaline > 0);
    assert.equal(stim.player.stamina, 1.5);

    const salts = fakeGame('salts');
    useSelectedItem(salts);
    assert.ok(salts.player.saltsFor > 0);

    const mirror = fakeGame('mirror');
    useSelectedItem(mirror);
    assert.ok(mirror.player.mirrorFor > 0);
  });

  it('still throws items that are meant to be thrown', () => {
    for (const kind of ['soundgrenade', 'musicbox', 'flare', 'worklamp']) {
      const game = fakeGame(kind);
      assert.equal(useSelectedItem(game), true, kind);
      assert.deepEqual(game.thrown, [kind]);
      assert.ok(THROWABLE.includes(kind));
      assert.equal(SELF_USE.includes(kind), false);
    }
  });
});

describe('flashlight slot', () => {
  it('keeps three general slots and a dedicated flashlight pocket', () => {
    const inventory = new Inventory();
    assert.equal(inventory.slots.length, INVENTORY_SIZE);
    assert.equal(inventory.add(FLASHLIGHT), false);
    assert.equal(inventory.add('battery'), true);
    assert.equal(inventory.add('adrenaline'), true);
    assert.equal(inventory.add('salts'), true);
    assert.equal(inventory.full, true);
    assert.equal(inventory.add('mirror'), false);
    inventory.select(inventory.flashlightIndex);
    assert.equal(inventory.current, FLASHLIGHT);
    inventory.cycle(1);
    assert.equal(inventory.selected, 0);
    assert.equal(isInventoryItem(FLASHLIGHT), false);
    assert.equal(isFlashlight(FLASHLIGHT), true);
  });

  it('does not let pack rat or featherweight swallow the flashlight pocket', () => {
    const player = { inventory: new Inventory(), perkMods: null };
    applyPerksToGame({ player }, ['packRat']);
    assert.equal(player.inventory.slots.length, 4);
    player.inventory.select(player.inventory.flashlightIndex);
    applyPerksToGame({ player }, ['packRat']);
    assert.equal(player.inventory.holdingFlashlight, true);
    applyPerksToGame({ player }, ['featherweight']);
    assert.equal(player.inventory.slots.length, 2);
    assert.equal(player.inventory.flashlightIndex, 2);
  });

  it('migrates a flashlight out of general slots, loadout and gauntlet saves', () => {
    assert.deepEqual(stripFlashlightFromSlots(['battery', FLASHLIGHT, null]), ['battery', null, null]);
    assert.deepEqual(stripFlashlightFromList([FLASHLIGHT, 'flare', FLASHLIGHT]), ['flare']);
    const profile = migrateProfile({
      version: 6,
      equippedLoadout: [FLASHLIGHT, 'flare'],
      stash: { flashlight: 2, flare: 1 },
    });
    assert.deepEqual(profile.equippedLoadout, ['flare']);
    assert.equal(profile.stash.flashlight, undefined);

    const game = { player: { inventory: new Inventory() } };
    applyStartingLoadout(game, [FLASHLIGHT, 'battery', 'salts']);
    assert.deepEqual(game.player.inventory.slots.filter(Boolean), ['battery', 'salts']);

    const saved = persistableGauntletSave({
      ended: false, savedBetweenLevels: true, index: 1, depth: 1,
      inventory: [FLASHLIGHT, 'battery'], battery: 0.4, party: [],
      levels: [{ level: 1 }, { level: 2 }],
    });
    assert.deepEqual(saved.inventory, ['battery']);
  });

  it('syncs a selected flashlight pocket without treating it as a carried item', () => {
    const snap = readSnapshot({
      players: [{ id: 1, inventory: ['battery', null, null], selected: 3, charges: [null, null, null] }],
    });
    assert.equal(snap.players[0].selected, 3);
    assert.deepEqual(snap.players[0].inventory, ['battery', null, null]);
    const dirty = readSnapshot({
      players: [{ id: 1, inventory: [FLASHLIGHT, 'battery', null], selected: 0 }],
    });
    assert.equal(dirty.players[0].inventory[0], null);
    assert.equal(dirty.players[0].inventory[1], 'battery');
  });
});
