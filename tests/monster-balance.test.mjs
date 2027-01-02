import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
const context2d = new Proxy({}, {
  get: (target, key) => target[key] ?? (key === 'getImageData'
    ? (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
    : () => ({ addColorStop() {} })),
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context2d }) };

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { Collector } = await import('../src/monsters/collector.js');
const { Hunger, HUNGER_BANISH_FEED } = await import('../src/monsters/hunger.js');
const { Warden } = await import('../src/monsters/warden.js');
const { Hostess } = await import('../src/monsters/hostess.js');
const { Caller } = await import('../src/monsters/caller.js');
const { Reflection } = await import('../src/monsters/reflection.js');
const { Illusioner } = await import('../src/monsters/illusioner.js');
const { Jorogumo } = await import('../src/monsters/jorogumo.js');
const { Understudy } = await import('../src/monsters/understudy.js');
const { Inquisitor } = await import('../src/monsters/inquisitor.js');
const { Gashadokuro } = await import('../src/monsters/gashadokuro.js');
const { Twins } = await import('../src/monsters/twins.js');
const { Wraith } = await import('../src/monsters/wraith.js');
const { Sleeper } = await import('../src/monsters/sleeper.js');
const { wildcardScale } = await import('../src/monsters/wildcard.js');
const { SPECIALS, STRAY_COUNTERS, COUNTER_WEIGHT, counterKindsFor, stockSpecials } = await import('../src/items.js');
const { rollContainerLoot, seededRandom } = await import('../src/loot/table.js');
const { stockStrayCounters } = await import('../src/loot/stock.js');
const { CHAPTERS } = await import('../src/campaign/chapters.js');
const { resetMemory, observe, playerKey } = await import('../src/monsters/mimicMemory.js');

const dummyModel = () => ({
  root: new THREE.Group(), update() {}, alignFace() {}, setDisguise() {}, setVariant() {},
});
const audio = new Proxy({}, { get: () => () => {} });

function setup(MonsterClass, kind) {
  const level = new Level(null);
  const caught = [];
  const monster = new MonsterClass({ level, model: dummyModel(), audio, onCatch: (reason) => caught.push(reason) });
  monster.kind = kind;
  const [start] = level.find('S');
  const player = {
    x: start.x, z: start.z, yaw: 0, eye: 1.65, flashlightOn: true, locker: null, isStill: true,
    stamina: 1, webSlow: 1, heldFor: 0, fuses: 0,
    inventory: { slots: [null, null, null], selected: 0, charges: [null, null, null] },
    camera: new THREE.PerspectiveCamera(74, 16 / 9),
  };
  player.camera.rotation.order = 'YXZ';
  const said = [];
  const game = {
    level, monster, player, audio, mode: 'playing', campaignChapter: 0,
    hud: { say(text) { said.push(text); } },
    look: { tint: new THREE.Color(), tintAmount: 0 },
    world: { items: [], lamps: [], setTaken() {} },
    coop: null,
  };
  monster.game = game;
  monster.world = game.world;
  return { level, monster, player, game, caught, said };
}

describe('monster balance high-priority fixes', () => {
  it('Collector steals at 1.15 m before it can kill', () => {
    const { monster, player, caught } = setup(Collector, 'collector');
    player.inventory.slots[0] = 'bottle';
    player.isStill = true;
    monster.x = player.x + 1.0;
    monster.z = player.z;
    monster.watchTarget = player;
    monster.stash = [];
    monster.enter('snatch');
    monster.update(1 / 30, player, [player]);
    assert.equal(player.inventory.slots[0], null);
    assert.deepEqual(monster.stash, ['bottle']);
    assert.equal(caught.length, 0);
  });

  it('Collector chapter 5 shove is nonlethal when pockets are empty', () => {
    const { monster, player, game, caught } = setup(Collector, 'collector');
    game.campaignChapter = 5;
    player.isStill = true;
    monster.x = player.x + 0.9;
    monster.z = player.z;
    monster.watchTarget = player;
    monster.enter('snatch');
    monster.update(1 / 30, player, [player]);
    assert.equal(caught.length, 0);
    assert.equal(monster.state, 'retreat');
  });

  it('Hunger spread is capped and does not spoil mission items', () => {
    const { monster, game } = setup(Hunger, 'hunger');
    monster.wildcard = true;
    monster.applyWildcardScale({ tickChance: 1, seeds: 2 });
    monster.sated = 0;
    monster.hunger = 1;
    monster.rebuild(400);
    assert.ok(monster.infected.size <= monster.spreadCap());
    assert.ok(monster.spreadCap() <= 350);
    const cell = [...monster.infected][0];
    const [row, col] = cell.split(',').map(Number);
    const spot = monster.level.at(row, col);
    game.world.items = [
      { kind: 'medicine', x: spot.x, z: spot.z, taken: false },
      { kind: 'fuse', x: spot.x, z: spot.z, taken: false },
      { kind: 'bottle', x: spot.x, z: spot.z, taken: false },
    ];
    monster.spoilItems();
    assert.equal(game.world.items[0].spoiled, undefined);
    assert.equal(game.world.items[1].spoiled, undefined);
    assert.equal(game.world.items[2].spoiled, true);
    assert.equal(HUNGER_BANISH_FEED, 30);
  });

  it('Hunger no longer infects the player cell directly and needs 3.5 s to kill', () => {
    const { monster, player, caught } = setup(Hunger, 'hunger');
    monster.sated = 0;
    const key = `${monster.level.cellAt(player.x, player.z).row},${monster.level.cellAt(player.x, player.z).col}`;
    monster.infected.delete(key);
    monster.lastFocus = player;
    monster.hunger = 1;
    monster.spreadOnce();
    monster.harm(3.4, [player]);
    assert.equal(caught.length, 0);
    monster.infected.add(key);
    monster.harm(3.4, [player]);
    assert.equal(caught.length, 0);
    monster.harm(0.2, [player]);
    assert.equal(caught.length, 1);
  });

  it('Warden applies Stray speed and lock-rate scaling and hunts after three seal events', () => {
    const { monster, player } = setup(Warden, 'warden');
    monster.applyWildcardScale(wildcardScale('warden'));
    assert.equal(monster._speedMul, 0.68);
    assert.equal(monster._lockRate, 0.55);
    monster.applyWildcardScale(1);
    assert.equal(monster._speedMul, 1);
    assert.equal(monster._lockRate, 1);
    monster.applyWildcardScale(wildcardScale('warden'));
    monster.sealRoom();
    monster.sealEvents = 1;
    monster.update(0.05, player, [player]);
    assert.notEqual(monster.state, 'hunt');
    monster.sealEvents = 3;
    monster.state = 'roam';
    monster.update(0.05, player, [player]);
    assert.equal(monster.state, 'hunt');
  });

  it('Hostess returns after catchReset and does not kill the interrupter', () => {
    const { monster, player, caught } = setup(Hostess, 'hostess');
    monster.applyWildcardScale(wildcardScale('hostess'));
    assert.equal(monster._speedMul, 0.75);
    monster.enter('resetting');
    monster.x = player.x + 1.0;
    monster.z = player.z;
    player.flashlightOn = true;
    player.camera.position.set(player.x, 1.65, player.z);
    player.camera.lookAt(monster.x, 1.55, monster.z);
    monster.catchReset = () => {
      monster.enter('flee');
      return true;
    };
    monster.update(1 / 30, player, [player]);
    assert.equal(caught.length, 0);
    assert.equal(monster.state, 'flee');
  });

  it('Caller, Reflection and Illusioner apply missing Stray speed scaling', () => {
    const caller = setup(Caller, 'caller').monster;
    caller.applyWildcardScale(wildcardScale('caller'));
    assert.equal(caller.rushSpeed(), 2.95);
    assert.equal(caller.rushSeconds(), 6);

    const reflection = setup(Reflection, 'reflection').monster;
    reflection.applyWildcardScale(wildcardScale('reflection'));
    assert.equal(reflection.chaseSpeed(), 3.1);
    assert.deepEqual(reflection.chaseSeconds(), [7, 10]);

    const illusioner = setup(Illusioner, 'illusioner').monster;
    illusioner.applyWildcardScale(wildcardScale('illusioner'));
    assert.equal(illusioner.stalkSpeed(), 2.6);
    assert.equal(illusioner.grabRange(), 1.3);
  });

  it('Jorogumo webs slow movement and drain stamina', () => {
    const { monster, player } = setup(Jorogumo, 'jorogumo');
    monster.applyWildcardScale(wildcardScale('jorogumo'));
    assert.equal(monster._speedMul, 0.78);
    monster.webs = [{ kind: 'hallway', x: player.x, z: player.z, yaw: 0 }];
    player.stamina = 1;
    player.webSlow = 1;
    monster.update(0.5, player, [player]);
    assert.equal(player.webSlow, 0.65);
    assert.ok(player.stamina < 1);
    assert.ok(player.stamina > 0.8);
  });

  it('Understudy checks a favourite locker once skilled', () => {
    resetMemory();
    const { monster, player, level } = setup(Understudy, 'understudy');
    const locker = level.lockers[0];
    player.locker = locker;
    const key = playerKey(player);
    for (let i = 0; i < 8; i++) observe(player, 'locker', 0);
    monster.memory = { players: { [key]: { lockers: { 0: 8 }, hides: {}, routes: {}, lures: {} } } };
    monster.alive = 50;
    monster.enter('ambush');
    monster.x = locker.front.x;
    monster.z = locker.front.z;
    monster.goal = { x: locker.front.x, z: locker.front.z };
    assert.ok(monster.skill() >= 0.5);
    monster.tryStartLockerCheck([player]);
    assert.equal(monster.checkLocker, locker);
    monster.tickLockerCheck(1.8, [player]);
    assert.equal(player.locker, null);
  });

  it('Inquisitor warns the revealed teammate', () => {
    const { monster, player, said } = setup(Inquisitor, 'inquisitor');
    monster.stateTime = 5;
    monster.interrogate([player]);
    assert.ok(said.includes("It knows where you are. It's coming."));
    assert.equal(monster.prey, player);
  });

  it('applies the remaining High-priority live stat changes', () => {
    const gasha = setup(Gashadokuro, 'gashadokuro').monster;
    assert.equal(gasha.constructor.name, 'Gashadokuro');
    const twins = setup(Twins, 'twins').monster;
    twins.onMirror({ x: twins.watch.x, z: twins.watch.z });
    assert.equal(twins.linkBlind, 3.5);
    assert.match(CHAPTERS[9].teaches, /cannot turn and spot you/);
    const sleeper = setup(Sleeper, 'sleeper').monster;
    sleeper.state = 'chase';
    assert.equal(sleeper.constructor.name, 'Sleeper');
    const wraith = setup(Wraith, 'wraith').monster;
    wraith.enter('rest');
    wraith.stateTime = 6.4;
    wraith.think(0.05, []);
    assert.equal(wraith.state, 'rest');
  });
});

describe('counter loot weights', () => {
  it('does not guarantee SPECIALS or STRAY_COUNTERS items', () => {
    const items = [{ kind: 'bottle', specialSpot: 0, taken: true }];
    stockSpecials({ items, setTaken() {} }, 'rot');
    assert.equal(items[0].kind, 'bottle');
    const slot = (kind) => ({ kind, pendingSearch: !!kind, taken: true });
    const world = { containers: [{ slots: [slot(null), slot(null)] }, { slots: [slot('bottle'), slot(null)] }] };
    stockStrayCounters(world, ['warden', 'reflection', 'illusioner', 'caller']);
    const kinds = world.containers.flatMap((box) => box.slots).map((item) => item.kind);
    assert.ok(!kinds.includes('crowbar'));
    assert.ok(!kinds.includes('sheet'));
    assert.ok(!kinds.includes('salt'));
    assert.ok(!kinds.includes('walkietalkie'));
  });

  it('applies a 1.5× weight once per boosted item and leaves chapter extras unchanged', () => {
    assert.equal(COUNTER_WEIGHT, 1.5);
    const boosted = counterKindsFor('rot', ['warden', 'reflection']);
    assert.ok(boosted.has('salt'));
    assert.ok(boosted.has('crowbar'));
    assert.ok(boosted.has('sheet'));
    const rotOnce = counterKindsFor('rot', []);
    assert.equal([...rotOnce].filter((kind) => kind === 'flare').length, 1);

    const count = (boosts) => {
      let hits = 0;
      const rand = seededRandom(91);
      for (let i = 0; i < 2500; i++) {
        if (rollContainerLoot('toolbox', rand, { weightBoosts: boosts }).includes('crowbar')) hits++;
      }
      return hits;
    };
    const plain = count(new Set());
    const weighted = count(new Set(['crowbar']));
    assert.ok(weighted > plain, `crowbar weight ${weighted} vs ${plain}`);

    assert.equal(CHAPTERS[8].extraItem, 'mirror');
    assert.equal(CHAPTERS[11].extraItem, 'salt');
    assert.deepEqual(SPECIALS.rot, ['salt', 'flare', 'bandage', 'flare']);
    assert.equal(STRAY_COUNTERS.warden, 'crowbar');
  });
});
