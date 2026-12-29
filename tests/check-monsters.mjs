// Run with: node tests/check-monsters.mjs
// Plays every monster on every map without a browser, then checks how each one reacts to its items.
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The browser finds three.js through the import map in index.html; this does the same for Node.
const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const { Monster } = await import('../src/monster.js');
const { Hollow } = await import('../src/monsters/hollow.js');
const { StillOne } = await import('../src/monsters/stillOne.js');
const { Crawler } = await import('../src/monsters/crawler.js');
const { ActiveItems, extraItemSpawns, stockSpecials } = await import('../src/items.js');

const KINDS = { listener: Monster, hollow: Hollow, still: StillOne, crawler: Crawler };
const DT = 1 / 30;
const audio = new Proxy({}, { get: () => () => {} });
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function setup(kind, map = null) {
  const level = new Level(map);
  const model = { root: new THREE.Group(), update() {}, alignFace() {} };
  const caught = [];
  const monster = new KINDS[kind]({ level, model, audio, onCatch: (reason) => caught.push(reason) });
  const camera = new THREE.PerspectiveCamera(74, 16 / 9);
  camera.rotation.order = 'YXZ';
  const [start] = level.find('S');
  const player = {
    x: start.x, z: start.z, yaw: 0, eye: 1.65, camera, fidget: 0, burst: 0, flashlightOn: true, locker: null, isStill: true,
    forward: () => new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion),
  };
  const game = {
    level, monster, player, camera, audio, mode: 'playing', scene: new THREE.Scene(), hud: { say() {} },
    look: { tint: new THREE.Color(), tintAmount: 0 }, makeNoise: (x, z, radius) => monster.hear(x, z, radius),
  };
  const items = new ActiveItems(game);
  const step = (seconds, each) => {
    for (let t = 0; t < seconds; t += DT) {
      camera.position.set(player.x, player.eye, player.z);
      camera.rotation.set(0, player.yaw, 0);
      each?.(t);
      monster.update(DT, player);
      items.update(DT);
    }
  };
  return { level, monster, player, game, items, step, caught };
}

/** Faces the player at a point. */
const lookAt = (player, { x, z }) => { player.yaw = Math.atan2(-(x - player.x), -(z - player.z)); };
const putAt = (body, { x, z }) => { body.x = x; body.z = z; };
/** Drops an item that has already landed at a spot. */
function drop(items, kind, { x, z }) {
  if (kind === 'snare') items.setSnare();
  else items.throwItem(kind);
  const item = items.active.at(-1);
  item.mesh.position.set(x, 0.04, z);
  item.velocity?.set(0, -1, 0);
  return item;
}

// ---------------------------------------------------------------- long runs on every map

for (const map of [null, ...Object.values(MAPS)]) {
  for (const kind of Object.keys(KINDS)) {
    const name = `${map?.id ?? 'original'}/${kind}`;
    const { level, monster, player, items, step, caught } = setup(kind, map);
    let goal = null;
    let path = [];
    let stride = 0;
    let nextThrow = 20;
    let was = { x: monster.x, z: monster.z };
    let anchor = { ...was };
    let walkingFor = 0;
    let clock = 0;
    let longestStuck = 0;
    step(300, () => {
      clock += DT;
      if (Math.floor(clock) === 150) monster.anger = 1;
      // The player wanders: walks somewhere, stands a moment, sometimes throws a noisemaker.
      player.isStill = clock % 14 > 10;
      if (!player.isStill) {
        if (!path.length) {
          goal = level.floor[Math.floor(Math.random() * level.floor.length)];
          path = level.findPath(player.x, player.z, goal.x, goal.z);
        }
        if (path.length) {
          const far = between(player, path[0]) || 1;
          const move = Math.min(far, 2.7 * DT);
          lookAt(player, path[0]);
          player.x += ((path[0].x - player.x) / far) * move;
          player.z += ((path[0].z - player.z) / far) * move;
          stride += move;
          if (far < 0.1) path.shift();
        }
        if (stride > 1.5) {
          stride = 0;
          monster.hear(player.x, player.z, 15);
        }
      }
      if (clock > nextThrow) {
        nextThrow += 35;
        drop(items, 'noisemaker', level.floor[Math.floor(Math.random() * level.floor.length)]);
      }

      assert(Number.isFinite(monster.x + monster.z + monster.heading), `${name}: position is not a number`);
      const jump = between(monster, was);
      assert(jump < 0.75, `${name}: jumped ${jump.toFixed(2)} m in one frame while in ${monster.state}`);
      was = { x: monster.x, z: monster.z };
      if (monster.state !== 'vent') {
        assert(!level.blocksMovement(level.cellAt(monster.x, monster.z)) || level.cellAt(monster.x, monster.z).char === 'H',
          `${name}: inside something solid while in ${monster.state}`);
      }
      walkingFor = monster.speed > 0.5 ? walkingFor + DT : 0;
      if (walkingFor === 0 || between(monster, anchor) > 0.6) {
        anchor = { ...was };
        walkingFor = 0;
      }
      longestStuck = Math.max(longestStuck, walkingFor);
      if (caught.length) {
        caught.length = 0;
        const { anger } = monster;
        monster.reset();
        monster.anger = anger;
        was = { x: monster.x, z: monster.z };
      }
    });
    assert(longestStuck < 3, `${name}: walked on the spot for ${longestStuck.toFixed(1)} s`);

    const spawns = extraItemSpawns(level).filter((spawn) => spawn.kind === 'special');
    assert.equal(spawns.length, 4, `${name}: expected 4 special item spots`);
  }
  console.log(`${map?.id ?? 'original'}: OK — 5 minutes with each monster, none stuck, teleporting or in a wall.`);
}

// ---------------------------------------------------------------- behaviour

const check = (name, run) => { run(); console.log(`${name}: OK`); };
/** Two floor cells a given distance apart that can see each other. */
function pairOfSpots(level, min, max) {
  for (const a of level.floor) {
    for (const b of level.floor) {
      if (between(a, b) >= min && between(a, b) <= max && level.canWalk(a.x, a.z, b.x, b.z, 0.35)) return [a, b];
    }
  }
  throw new Error('no such pair');
}

check('a new run starts calm', () => {
  for (const kind of Object.keys(KINDS)) {
    const { monster } = setup(kind);
    monster.anger = 1;
    monster.lure = { x: 1, z: 1 };
    monster.reset();
    assert.equal(monster.anger, 0, kind);
    assert.equal(monster.lure, null, kind);
  }
});

check('specials match the monster', () => {
  const kinds = ['soundgrenade', 'musicbox', 'flare', 'snare'];
  const items = [0, 1, 2, 3].flatMap((specialSpot) => kinds.map((kind) => ({ kind, specialSpot, taken: false })));
  const world = { items: [...items, { kind: 'bottle', taken: false }], setTaken(item, taken) { item.taken = taken; } };
  const wanted = { listener: ['soundgrenade'], hollow: ['musicbox', 'soundgrenade'], still: ['flare'], crawler: ['snare'] };
  for (const [monster, list] of Object.entries(wanted)) {
    stockSpecials(world, monster);
    assert.deepEqual([...new Set(items.filter((item) => !item.taken).map((item) => item.kind))].sort(), [...list].sort());
    assert.equal(world.items.at(-1).taken, false);
  }
});

for (const kind of ['listener', 'hollow']) {
  check(`sound grenade deafens the ${kind}`, () => {
    const { level, monster, player, items, step } = setup(kind);
    const [a, b] = pairOfSpots(level, 5, 7);
    putAt(monster, a);
    putAt(player, level.floor.find((cell) => between(cell, a) > 20));
    drop(items, 'soundgrenade', b);
    step(0.5);
    assert.equal(monster.state, 'stunned');
    monster.hear(player.x, player.z, 100);
    monster.stun();
    step(7.5);
    assert.equal(monster.state, 'stunned', 'a flashlight burst must not cut it short');
    step(2);
    assert.notEqual(monster.state, 'stunned');
  });
}

check('a distant sound grenade calls the listener', () => {
  const { level, monster, items, step } = setup('listener');
  const spot = level.floor.find((cell) => between(cell, monster) > 15 && between(cell, monster) < 30);
  drop(items, 'soundgrenade', spot);
  step(0.3);
  assert.equal(monster.state, 'alert');
});

check('music box holds the hollow', () => {
  const { level, monster, player, items, step } = setup('hollow');
  const spot = level.floor.find((cell) => between(cell, monster) > 8 && level.findPath(monster.x, monster.z, cell.x, cell.z).length < 8);
  putAt(player, level.floor.find((cell) => between(cell, spot) > 20));
  drop(items, 'musicbox', spot);
  step(12, () => monster.hear(player.x, player.z, 35));
  assert.equal(monster.state, 'entranced');
  assert(between(monster, spot) < 1, 'it should reach the box');
  step(3);
  assert.notEqual(monster.state, 'entranced');
});

check('the still one is a statue while watched', () => {
  const { level, monster, player, step, caught } = setup('still');
  const [a, b] = pairOfSpots(level, 7, 9);
  putAt(monster, a);
  putAt(player, b);
  monster.alive = 60;
  lookAt(player, a);
  const { heading } = monster;
  step(5);
  assert.deepEqual([monster.x, monster.z, monster.heading], [a.x, a.z, heading]);
  player.yaw += Math.PI;
  step(6);
  assert(caught.includes('grabbed'), 'looking away should let it reach you');
});

check('backing into the still one is no protection', () => {
  const { level, monster, player, step, caught } = setup('still');
  const [a, b] = pairOfSpots(level, 7, 9);
  putAt(player, a);
  putAt(monster, { x: a.x + (b.x - a.x) * 0.05, z: a.z + (b.z - a.z) * 0.05 });
  monster.alive = 60;
  lookAt(player, b);
  player.yaw += Math.PI;
  step(1);
  assert(caught.includes('grabbed'));
});

check('a flare holds the still one unwatched, until it burns out', () => {
  const { level, monster, player, items, step, caught } = setup('still');
  const [a, b] = pairOfSpots(level, 7, 9);
  putAt(monster, a);
  putAt(player, b);
  monster.alive = 60;
  lookAt(player, a);
  drop(items, 'flare', a);
  step(0.5);
  player.yaw += Math.PI;
  step(13);
  assert(between(monster, a) < 0.01);
  assert.equal(caught.length, 0);
  step(8);
  assert(caught.includes('grabbed'));
});

check('a snare catches the crawler, then it retreats', () => {
  const { level, monster, player, items, step, caught } = setup('crawler');
  const [a, b] = pairOfSpots(level, 7, 7.9);
  putAt(player, a);
  putAt(monster, b);
  monster.alive = 60;
  monster.throughWalls = false;
  monster.outLeft = 20;
  monster.enter('prowl');
  drop(items, 'snare', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  step(3);
  assert.equal(monster.state, 'stunned');
  assert.equal(items.active.length, 1, 'the snare stays shut around it');
  monster.stun();
  monster.hear(b.x, b.z, 60);
  step(5);
  assert.equal(monster.state, 'stunned');
  step(3);
  assert.equal(monster.state, 'vent');
  assert.equal(items.active.length, 0);
  assert.equal(caught.length, 0);
});

check('a ringing noisemaker brings the crawler out once', () => {
  const { level, monster, player, items, step } = setup('crawler');
  monster.alive = 60;
  putAt(player, level.floor.find((cell) => between(cell, monster) > 24));
  const spot = level.floor.find((cell) => between(cell, monster) < 14 && between(cell, monster) > 6);
  drop(items, 'noisemaker', spot);
  let emerged = 0;
  let last = monster.state;
  step(9, () => {
    if (monster.state === 'emerge' && last !== 'emerge') emerged++;
    last = monster.state;
  });
  assert.equal(emerged, 1);
});

check('advice to hold still only comes from the blind ones', () => {
  assert.deepEqual(Object.keys(KINDS).filter((kind) => setup(kind).monster.blind), ['listener', 'hollow']);
});
