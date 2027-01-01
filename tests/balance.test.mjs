import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const canvas2d = new Proxy({}, {
  get: (_, name) => (name === 'getImageData' || name === 'createImageData'
    ? (...args) => { const [w, h] = args.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    : () => ({ addColorStop() {}, width: 1 })),
  set: () => true,
});
const element = () => ({ style: {}, dataset: {}, append() {}, getContext: () => canvas2d });
globalThis.document = { head: element(), getElementById: () => null, querySelector: () => null, createElement: element };
globalThis.window = globalThis;

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const {
  applyCharmsToPlayer, pickupCharm, resolveCharmSwap, tryLastBreath, teamLootCharms,
} = await import('../src/charms.js');
const { applyPerksToGame, trySecondWind, buildPerkModifiers } = await import('../src/perks.js');
const { trySelfRevive, tickSalts } = await import('../src/salts.js');
const { getSenseMul } = await import('../src/senses.js');
const { HoldAction } = await import('../src/modes/common.js');
const { strike } = await import('../src/itemUse.js');
const { useNewItem } = await import('../src/itemUse.js');
const { cooldownStunScale } = await import('../src/monsters/hits.js');
const { lootModifiers, CONTAINER_TYPES } = await import('../src/loot/table.js');
const { SHOP_ITEMS } = await import('../src/progression/config.js');
const { ITEMS, SALTS_SECONDS, ADRENALINE_SECONDS, SOUND_GRENADE_SECONDS } = await import('../src/inventory.js');
const { World } = await import('../src/world.js');
const { ActiveItems } = await import('../src/items.js');
const THREE = await import('../vendor/three.module.js');

function charmPlayer(slots = 1) {
  return {
    charmIds: [],
    charmSlots: slots,
    runFoundCharms: [],
    heldCharmIds: [],
    stamina: 1.5,
    perkMods: {},
  };
}

describe('balance pass', () => {
  it('does not refill spent Last Breath when another charm is found', () => {
    const player = charmPlayer(1);
    applyCharmsToPlayer(player, ['lastBreath']);
    const game = { player, hud: { say() {} }, audio: {} };
    assert.equal(tryLastBreath(player, game), true);
    assert.equal(player.lastBreathLeft, 0);
    pickupCharm(game, { charmId: 'owlFeather', taken: false, mesh: { visible: true } });
    assert.equal(player.lastBreathLeft, 0);
    applyCharmsToPlayer(player, player.charmIds);
    assert.equal(player.lastBreathLeft, 0);
    assert.equal(tryLastBreath(player, game), false);
  });

  it('allows one extra charm beyond slots, then asks for a swap', () => {
    const player = charmPlayer(1);
    applyCharmsToPlayer(player, ['owlFeather']);
    const game = { player, hud: { say() {} }, audio: {} };
    assert.equal(pickupCharm(game, { charmId: 'rabbitsFoot', taken: false, mesh: { visible: true } }), 'rabbitsFoot');
    assert.deepEqual(player.charmIds.sort(), ['owlFeather', 'rabbitsFoot']);
    const pending = { charmId: 'leadCoin', taken: false, mesh: { visible: true } };
    assert.equal(pickupCharm(game, pending), 'pending');
    assert.equal(pending.taken, false);
    assert.equal(resolveCharmSwap(player, 0, game), true);
    assert.equal(pending.taken, true);
    assert.ok(player.charmIds.includes('leadCoin'));
    assert.equal(player.charmIds.length, 2);
  });

  it('salts auto-save once per match, including a remote guest', () => {
    const local = {
      inventory: { slots: ['salts', 'salts', null], charges: [null, null, null], consume(kind) {
        const i = this.slots.indexOf(kind);
        if (i < 0) return false;
        this.slots[i] = null;
        return true;
      } },
      saltsSaveLeft: 1,
      perkMods: {},
      stamina: 0.2,
    };
    const game = { player: local, hud: { say() {} }, audio: {} };
    assert.equal(trySelfRevive(game), true);
    assert.equal(local.saltsSaveLeft, 0);
    assert.equal(trySelfRevive(game), false);

    const remote = {
      inventory: ['salts', 'salts', null],
      charges: [null, null, null],
      saltsSaveLeft: 1,
      perkMods: {},
      stamina: 0.2,
    };
    assert.equal(trySelfRevive({ hud: { say() {} }, audio: {} }, remote), true);
    assert.equal(remote.inventory.includes('salts'), true);
    assert.equal(trySelfRevive({ hud: { say() {} }, audio: {} }, remote), false);
  });

  it('search noise uses interactNoiseMul', () => {
    const heard = [];
    const game = {
      perkMods: { interactNoiseMul: 0.45 },
      makeNoise(x, z, loud) { heard.push(loud); },
    };
    const hold = new HoldAction(1, 11);
    hold.tick(0.6, { x: 1, z: 2 }, game);
    assert.ok(heard.length >= 1);
    assert.ok(Math.abs(heard[0] - 11 * 0.45) < 1e-9);
  });

  it('crowbar stun is halved while the hit cooldown is running', () => {
    const threat = {
      x: 1, z: 0, kind: 'hollow', wildcard: false, alive: 1, hitCooldownUntil: 5,
      hitStun(seconds) { this.stunned = seconds; },
    };
    const game = {
      seconds: 1,
      perkMods: {},
      level: { canWalk: () => true },
      threats: () => [threat],
    };
    assert.equal(cooldownStunScale(threat, game), 0.5);
    strike(game, threat, { x: 0, z: 0 });
    assert.equal(threat.stunned, 1.25);
  });

  it('sound grenade needs line of sight', () => {
    const stunned = [];
    const threat = {
      kind: 'hollow', x: 2, z: 0, bodiless: false,
      distanceTo: () => 2,
      hitStun(seconds) { stunned.push(seconds); },
    };
    const scene = new THREE.Scene();
    const game = {
      scene,
      player: { x: 0, z: 0 },
      monster: threat,
      audio: { burst() {}, tone() {} },
      hud: { say() {} },
      look: { tint: { setRGB() {} }, tintAmount: 0 },
      level: { canSee: () => false, heightAt: () => 0 },
      threats: () => [threat],
      makeNoise() { this.called = true; },
      coop: null,
    };
    const items = new ActiveItems(game);
    const item = items.add({ kind: 'soundgrenade', x: 0, y: 0, z: 0 });
    item.landed = true;
    items.detonate(item);
    assert.deepEqual(stunned, []);
    game.level.canSee = () => true;
    items.detonate(item);
    assert.deepEqual(stunned, [SOUND_GRENADE_SECONDS]);
  });

  it('duct tape does not repair bandages', () => {
    const inventory = {
      slots: ['ducttape', 'bandage', null],
      charges: [3, 1, null],
      selected: 0,
      current: 'ducttape',
    };
    const player = {
      inventory,
      pitch: -0.9,
      yaw: 0,
      x: 0,
      z: 0,
      perkMods: {},
    };
    const game = {
      player,
      coop: null,
      audio: { burst() {}, denied() {}, throwBottle() {} },
      hud: { say() {} },
      threats: () => [],
      monster: { kind: 'hollow' },
      level: {
        cellAt: () => ({ char: '.', row: 0, col: 0 }),
        blocksMovement: () => false,
        at: () => ({ char: '#' }),
        canWalk: () => true,
        blocksSight: () => false,
        heightAt: () => 0,
      },
      activeItems: { active: [], add() { return { mesh: { position: {} } }; }, land() {} },
      worldEffects: { ventSealedAt: () => false },
    };
    assert.equal(useNewItem(game, () => {}), false);
    assert.equal(inventory.charges[1], 1);
    assert.equal(inventory.slots[0], 'ducttape');
  });

  it('detection sense floor is 0.5', () => {
    const player = {
      perkMods: { sense: { soul: 0.7, scent: 0.2 } },
      charmMods: { sense: { soul: 0.58, scent: 0.5 } },
    };
    assert.equal(getSenseMul(player, 'soul'), 0.5);
    assert.ok(getSenseMul(player, 'scent') < 0.5);
  });

  it('Strong Arm changes bottle throw speed', () => {
    const world = { group: { add() {} }, flying: [], throwBottle: World.prototype.throwBottle };
    const dir = new THREE.Vector3(0, 0, -1);
    world.throwBottle(new THREE.Vector3(0, 1.6, 0), dir, { perkMods: { throwSpeedMul: 1, throwSpread: 0 } });
    const base = world.flying[0].velocity.length();
    world.flying.length = 0;
    world.throwBottle(new THREE.Vector3(0, 1.6, 0), dir.clone(), { perkMods: buildPerkModifiers(['strongArm']) });
    const boosted = Math.hypot(world.flying[0].velocity.x, world.flying[0].velocity.z);
    assert.ok(boosted > 11 * 1.2);
    assert.ok(base > 10);
  });

  it('Second Wind is a single co-op charge', () => {
    const host = {
      secondWindLeft: 1, stamina: 0.2, fidget: 1, velocity: { x: 1, z: 0 }, exhausted: true,
    };
    const guest = {
      secondWindLeft: 1, stamina: 0.2, fidget: 1, velocity: { x: 0, z: 0 }, exhausted: true,
    };
    const remotes = new Map([[2, guest]]);
    const game = {
      player: host,
      secondWindLeft: 1,
      coop: { active: true, remotes },
      hud: { say() {} },
    };
    applyPerksToGame({ player: host, perkMods: null }, ['secondWind']);
    game.secondWindLeft = 1;
    host.secondWindLeft = 1;
    guest.secondWindLeft = 1;
    assert.equal(trySecondWind(game, guest), true);
    assert.equal(guest.limp, true);
    assert.equal(game.secondWindLeft, 0);
    assert.equal(trySecondWind(game, host), false);
  });

  it('updates shop, loot and durations', () => {
    assert.equal(SALTS_SECONDS, 10);
    assert.equal(ADRENALINE_SECONDS, 5);
    assert.equal(SOUND_GRENADE_SECONDS, 6);
    assert.equal(ITEMS.ducttape.uses, 3);
    assert.equal(SHOP_ITEMS.salts.marks, 60);
    assert.equal(SHOP_ITEMS.ducttape.marks, 45);
    assert.equal(SHOP_ITEMS.walkietalkie.marks, 50);
    assert.equal(SHOP_ITEMS.walkietalkie.level, 8);
    assert.equal(CONTAINER_TYPES.drawer.weights.walkietalkie, 1);
    assert.equal(CONTAINER_TYPES.cabinet.weights.walkietalkie, 1);
    assert.equal(lootModifiers({}, ['rabbitsFoot']).qualityMul, 1.25);
    const team = teamLootCharms({
      player: { charmIds: [] },
      coop: { roster: [{ charmIds: ['rabbitsFoot'] }], remotes: new Map() },
    });
    assert.ok(team.includes('rabbitsFoot'));
  });

  it('Iron Gut crash applies when salts end', () => {
    const player = { saltsFor: 0.05, stamina: 1.5, perkMods: { stimCrashMul: 1.7 } };
    tickSalts(player, 0.1);
    assert.equal(player.saltsFor, 0);
    assert.ok(player.stamina < 1.5);
  });
});
