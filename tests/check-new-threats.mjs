// Run with: node tests/check-new-threats.mjs
// The rules of the six newer mains and three newer Strays: what each senses, what stops it, and how a Stray is got rid of.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const { ActiveItems } = await import('../src/items.js');
const { stockStrayCounters } = await import('../src/loot/stock.js');
const { WorldEffects } = await import('../src/worldEffects.js');
const { useNewItem, tickSwings, SWING } = await import('../src/itemUse.js');
const { Inventory, ITEMS } = await import('../src/inventory.js');
const { broadcastNoise } = await import('../src/monsters/hearing.js');
const { exposeToSalts } = await import('../src/salts.js');
const { canTripSnare } = await import('../src/snareTrap.js');
const { readSnapshot, readResult, writeThreatBody } = await import('../src/net/snapshot.js');
const { Wraith } = await import('../src/monsters/wraith.js');
const { Mourner } = await import('../src/monsters/mourner.js');
const { ColdOne } = await import('../src/monsters/cold.js');
const { Inquisitor } = await import('../src/monsters/inquisitor.js');
const { Sleeper } = await import('../src/monsters/sleeper.js');
const { Rot } = await import('../src/monsters/rot.js');
const { Caller } = await import('../src/monsters/caller.js');
const { Reflection, findSurfaces } = await import('../src/monsters/reflection.js');
const { Illusioner } = await import('../src/monsters/illusioner.js');
const { Echo } = await import('../src/monsters/echo.js');

const KINDS = {
  wraith: Wraith, mourner: Mourner, cold: ColdOne, inquisitor: Inquisitor, sleeper: Sleeper, rot: Rot, echo: Echo,
  caller: Caller, reflection: Reflection, illusioner: Illusioner,
};
const STRAYS = new Set(['caller', 'reflection', 'illusioner']);
const DT = 1 / 30;
const audio = new Proxy({}, { get: () => () => {} });
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const putAt = (body, { x, z }) => { body.x = x; body.z = z; };
const lookAt = (who, { x, z }) => { who.yaw = Math.atan2(-(x - who.x), -(z - who.z)); };

function setup(kind, { map = null, team = 0 } = {}) {
  const level = new Level(map);
  const model = { root: new THREE.Group(), update() {}, setVariant() {} };
  const caught = [];
  const [start] = level.find('S');
  const survivor = (extra) => ({
    x: start.x, z: start.z, yaw: 0, pitch: 0, eye: 1.65, isStill: false, locker: null, flashlightOn: false, fuses: 0,
    handWarmFor: 0, sheetFor: 0, mirrorFor: 0, infection: 0, stamina: 1, lungs: 1, ...extra,
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const player = survivor({ inventory: new Inventory(), camera });
  const said = [];
  const game = {
    level, player, camera, audio, scene, mode: 'playing', seconds: 0, banished: [], said,
    hud: { say: (text) => said.push(text) }, hint() {}, announce: (text) => said.push(text),
    look: { tint: new THREE.Color(), tintAmount: 0 },
    world: { items: [], lamps: [], powered: false, setTaken: (item, taken) => { item.taken = taken; } },
  };
  const monster = new KINDS[kind]({ level, model, audio, onCatch: (reason) => caught.push(reason) });
  Object.assign(monster, { kind, game, world: game.world, wildcard: STRAYS.has(kind) });
  game.monster = STRAYS.has(kind) ? { kind: 'watcher', x: -50, z: -50, distanceTo: () => 99 } : monster;
  game.wildcards = STRAYS.has(kind) ? [monster] : [];
  game.threats = () => [monster].filter((threat) => !threat.banished);
  game.makeNoise = (x, z, loudness) => broadcastNoise(game.threats(), x, z, loudness);
  game.banishWildcard = (id) => { game.banished.push(id); monster.banished = true; };
  game.activeItems = new ActiveItems(game);
  game.worldEffects = new WorldEffects(game);
  const party = [player];
  if (team) {
    const remotes = new Map();
    for (let i = 1; i <= team; i++) {
      const remote = survivor({ id: i, name: `Mate ${i}`, inventory: [null, null, null], living: true });
      remotes.set(i, remote);
      party.push(remote);
    }
    const told = [];
    game.coop = {
      active: true, isHost: true, playerId: 99, localName: 'Host', remotes, told,
      tell: (id, text) => told.push({ id, text }), tellAll() {}, passOnCry() {}, reportHit() {},
      livingSurvivors: () => party.filter((s) => !s.downed),
    };
    monster.onCatchRemote = (id, reason) => {
      remotes.get(id).downed = true;
      caught.push(`${id}:${reason}`);
    };
  }
  const step = (seconds, each) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.(t);
      if (monster.banished) return;
      const living = party.filter((s) => !s.downed);
      game.seconds += DT;
      tickSwings(game, DT);
      game.worldEffects.beginThreatStep(living);
      monster.update(DT, living[0] ?? player, living);
      game.worldEffects.endThreatStep();
      game.activeItems.update(DT);
      game.worldEffects.update(DT);
    }
  };
  const give = (item) => {
    player.inventory.slots = [item, null, null];
    player.inventory.charges = [null, null, null];
    player.inventory.selected = 0;
  };
  const place = (item, { x, z }) => {
    const entry = game.activeItems.add({ kind: item, x, y: 0.05, z });
    game.activeItems.land(entry);
    return entry;
  };
  return { level, monster, player, game, party, step, caught, give, place };
}

/** Two cells in a straight clear line, this far apart. */
function lineOf(level, min, max) {
  for (const a of level.floor) {
    for (const b of level.floor) {
      const far = between(a, b);
      if (a.char === '.' && b.char === '.' && far >= min && far <= max && (a.x === b.x || a.z === b.z) && level.canWalk(a.x, a.z, b.x, b.z, 0.35)) return [a, b];
    }
  }
  throw new Error(`no clear line of ${min} to ${max} m`);
}

const check = (name, run) => { run(); console.log(`${name}: OK`); };

// ---------------------------------------------------------------- mains

check('wraith: winds up before it flies, and claims someone who stands there', () => {
  const { monster, player, level, step, caught } = setup('wraith');
  const [a, b] = lineOf(level, 6, 9);
  monster.alive = 60;
  monster.idleFor = 99; // Do not let random wandering move it to another storey first.
  putAt(monster, a);
  putAt(player, b);
  step(0.2);
  assert.equal(monster.state, 'windup');
  step(1);
  assert.equal(monster.state, 'windup', 'the reaction window');
  step(4);
  assert.deepEqual(caught, ['claim']);
});

check('wraith: comes through walls, and does not hear', () => {
  const { monster, player, level, game, step } = setup('wraith');
  const pair = level.floor.flatMap((a) => level.floor.filter((b) => between(a, b) > 4 && between(a, b) < 8 && !level.canSee(a.x, a.z, b.x, b.z)).map((b) => [a, b]))[0];
  monster.alive = 60;
  putAt(player, level.floor.find((cell) => between(cell, pair[0]) > 30));
  putAt(monster, pair[0]);
  monster.idleFor = 99;
  game.makeNoise(pair[1].x, pair[1].z, 70);
  step(0.3);
  assert.equal(monster.state, 'wander', 'a noise means nothing to it');
  putAt(player, pair[1]);
  step(0.3);
  assert.equal(monster.state, 'windup');
});

check('wraith: snares do nothing, salt turns it back, a candle takes the hit', () => {
  const { monster, player, level, step, caught, place } = setup('wraith');
  assert.equal(canTripSnare(monster), false);
  const [a, b] = lineOf(level, 7, 9);
  monster.alive = 60;
  monster.idleFor = 99;
  putAt(monster, a);
  putAt(player, b);
  place('salt', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  step(5);
  assert.deepEqual(caught, [], 'salt between them');

  const other = setup('wraith');
  other.monster.alive = 60;
  other.monster.idleFor = 99;
  putAt(other.monster, a);
  putAt(other.player, b);
  const candle = other.place('soulcandle', { x: a.x + (b.x - a.x) * 0.6, z: a.z + (b.z - a.z) * 0.6 });
  other.step(5.5); // The Wraith now has a longer windup and flies more slowly.
  assert.deepEqual(other.caught, []);
  assert.ok(candle.elapsed > 1000 || !other.game.activeItems.active.includes(candle), 'the candle was snuffed');
});

/** Walks someone along a path at walking pace, a step at a time. */
function walker(who, path) {
  const left = [...path];
  return () => {
    if (!left.length) return;
    const far = between(who, left[0]);
    const move = Math.min(far, 2.7 * DT);
    if (far > 0.01) {
      who.x += ((left[0].x - who.x) / far) * move;
      who.z += ((left[0].z - who.z) / far) * move;
    }
    if (far < 0.05) left.shift();
  };
}

function longRoute(level) {
  const from = level.find('S')[0];
  const far = level.floor.filter((cell) => cell.char === '.').map((cell) => ({ cell, path: level.findPath(from.x, from.z, cell.x, cell.z) }))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return { from, path: far.path };
}

check('mourner: follows the way someone walked, and finds them', () => {
  const { monster, player, level, step, caught } = setup('mourner');
  const { from, path } = longRoute(level);
  putAt(player, from);
  putAt(monster, level.find('M')[0]);
  monster.restFor = path.length;
  step(path.length, walker(player, path));
  monster.restFor = 0;
  monster.alive = Math.max(monster.alive, 30);
  // Drop it on the freshest part of the trail still behind them.
  const trail = monster.trails.get('self');
  assert.ok(trail.length > 10, 'a trail was laid');
  putAt(monster, trail[Math.floor(trail.length / 2)]);
  const states = new Set();
  step(40, () => { states.add(monster.state); });
  assert.ok(states.has('sniff') && states.has('track'), [...states].join());
  assert.ok(caught.length > 0, 'it reaches whoever stands at the end');
});

check('mourner: doubling back lays no new scent; air freshener wipes it', () => {
  const { monster, player, level, step, game, place } = setup('mourner');
  const { from, path } = longRoute(level);
  putAt(player, from);
  monster.restFor = 1000;
  const out = path.slice(0, 12);
  step(16, walker(player, out));
  const laid = monster.trails.get('self').at(-1);
  step(12, walker(player, [...out].reverse()));
  assert.ok(between(monster.trails.get('self').at(-1), laid) < 3, 'the trail still ends at the turning point');
  const trail = monster.trails.get('self');
  const spot = trail[Math.floor(trail.length / 2)];
  place('airfreshener', spot);
  assert.ok(game.worldEffects.scentWipedAt(spot));
  step(1);
  assert.ok(!monster.trails.get('self').some((old) => between(old, spot) < 1), 'wiped');
});

check('mourner: running water keeps no scent', () => {
  const { monster, player, level, step } = setup('mourner', { map: MAPS.forest });
  const creek = level.floor.find((cell) => level.heightAt(cell.x, cell.z) <= -0.4);
  assert.ok(creek, 'the forest has a creek');
  monster.restFor = 1000;
  putAt(player, creek);
  step(1, (t) => { player.x = creek.x + Math.sin(t * 6) * 0.4; });
  assert.equal(monster.trails.get('self')?.length ?? 0, 0);
});

check('cold one: always comes, freezes the rooms it walks through, and gets quicker', () => {
  const { monster, player, level, step } = setup('cold');
  const { path } = longRoute(level);
  putAt(player, path.at(-1));
  monster.alive = 30;
  const before = between(monster, player);
  step(1);
  const slow = monster.speed;
  step(8);
  assert.ok(monster.chillAt(monster) > 0.1);
  assert.ok(monster.speed > slow, `${monster.speed} should beat ${slow}`);
  assert.ok(monster.speed < 4, 'never as fast as a sprint');
  assert.ok(between(monster, player) !== before);
});

check('cold one: a hand warmer or a flare keeps it off; without one it freezes you', () => {
  for (const warm of ['handwarmer', 'flare', null]) {
    const { monster, player, level, step, caught, place } = setup('cold');
    const [a, b] = lineOf(level, 4, 6);
    monster.alive = 30;
    putAt(monster, a);
    putAt(player, b);
    if (warm === 'handwarmer') player.handWarmFor = 60;
    if (warm === 'flare') place('flare', b);
    step(8);
    assert.equal(caught.length > 0, !warm, `${warm}: ${caught}`);
  }
});

check('inquisitor: more iron is felt from further off, and holding still hides you', () => {
  const { monster, player, level } = setup('inquisitor');
  const bare = Inquisitor.metalOn(player);
  const range = monster.rangeFor(player);
  player.inventory.slots = ['crowbar', 'snare', null];
  assert.ok(Inquisitor.metalOn(player) > bare);
  assert.ok(monster.rangeFor(player) > range * 1.5);
  player.isStill = true;
  assert.ok(monster.rangeFor(player) >= 1 && monster.rangeFor(player) <= 2);
  assert.ok(level);
});

check('inquisitor: runs to where you will be, not to where you are', () => {
  const { monster, player, level, step } = setup('inquisitor');
  const [a, b] = lineOf(level, 14, 20);
  const away = { x: Math.sign(b.x - a.x), z: Math.sign(b.z - a.z) };
  monster.alive = 60;
  putAt(player, { x: a.x + away.x * 5, z: a.z + away.z * 5 });
  putAt(monster, a);
  let farthest = 0;
  step(0.8, () => {
    player.x += away.x * 2.7 * DT;
    player.z += away.z * 2.7 * DT;
    if (monster.goal && monster.state === 'sprint') farthest = Math.max(farthest, (monster.goal.x - player.x) * away.x + (monster.goal.z - player.z) * away.z);
  });
  assert.equal(monster.state, 'sprint');
  assert.ok(farthest > 1, `aimed ${farthest.toFixed(1)} m ahead`);
});

check('inquisitor: stop dead at a distance and it loses you', () => {
  const { monster, player, level, step, caught } = setup('inquisitor');
  const [a, b] = lineOf(level, 9, 11);
  monster.alive = 60;
  putAt(monster, a);
  putAt(player, b);
  monster.lockOn(player);
  player.isStill = true;
  monster.goal = { x: a.x + (b.x - a.x) * 0.4, z: a.z + (b.z - a.z) * 0.4 };
  monster.aimIn = 5;
  step(3);
  assert.notEqual(monster.state, 'sprint');
  assert.deepEqual(caught, []);
});

check('inquisitor: in co-op it questions the body, then knows where someone else is and warns that teammate', () => {
  const { monster, player, party, game, level, step, caught } = setup('inquisitor', { team: 2 });
  const [a, b] = lineOf(level, 2, 3);
  const far = level.floor.filter((cell) => between(cell, a) > 25);
  putAt(player, far[0]);
  putAt(party[2], far.at(-1));
  for (const s of party) s.isStill = true;
  monster.alive = 60;
  putAt(monster, a);
  putAt(party[1], b);
  party[1].isStill = false;
  step(2);
  assert.equal(caught[0], '1:chase');
  assert.equal(monster.state, 'interrogate');
  game.coop.told.length = 0;
  game.said.length = 0;
  step(4.5);
  assert.equal(monster.state, 'sprint');
  assert.ok(monster.informedFor > 0);
  assert.ok([player, party[2]].includes(monster.prey));
  assert.ok(!monster.isComingFor(monster.prey));
  const warning = "It knows where you are. It's coming.";
  const messages = [...game.coop.told.map((m) => m.text), ...game.said];
  assert.deepEqual(messages, [warning], 'only the revealed teammate is warned');
  for (const m of game.coop.told) assert.equal(m.id, monster.prey.id);
});

check('sleeper: noise near it counts, noise far off does not, and music settles it', () => {
  const { monster, game, level, step, place } = setup('sleeper');
  assert.equal(monster.state, 'asleep');
  const near = level.floor.find((cell) => between(cell, monster) > 1 && between(cell, monster) < 5 && level.canSee(cell.x, cell.z, monster.x, monster.z));
  const far = level.floor.find((cell) => between(cell, monster) > 30 && level.storeyOf(cell.x) === level.storeyOf(monster.x));
  game.makeNoise(far.x, far.z, 15);
  assert.equal(monster.wake, 0);
  game.makeNoise(near.x, near.z, 45);
  const after = monster.wake;
  assert.ok(after > 0 && after < 0.2);
  monster.wake = 0.6;
  place('musicbox', near);
  step(4);
  assert.ok(monster.wake < 0.5);
});

check('sleeper: light in its face and items used beside it wake it; then it is faster than a sprint and does not stop', () => {
  const { monster, player, level, step, caught } = setup('sleeper');
  const near = level.floor.find((cell) => between(cell, monster) > 2 && between(cell, monster) < 6 && level.canSee(cell.x, cell.z, monster.x, monster.z));
  putAt(player, near);
  lookAt(player, monster);
  player.isStill = true;
  step(3);
  const dark = monster.wake;
  player.flashlightOn = true;
  step(3);
  assert.ok(monster.wake > dark + 0.05, 'light');
  const lit = monster.wake;
  monster.onItemUse(player);
  assert.ok(monster.wake > lit, 'item');
  monster.wake = 1;
  putAt(player, level.floor.find((cell) => level.storeyOf(cell.x) === level.storeyOf(monster.x) && between(cell, monster) > 25));
  step(0.1);
  assert.equal(monster.state, 'stirring');
  let top = 0;
  step(30, () => { top = Math.max(top, monster.speed); });
  assert.ok(top > 5.2, `top speed ${top}`);
  assert.ok(caught.length, 'it gets there');
});

check('rot: spreads in waves, never over the start, and keeps growing past the old cap', () => {
  const { monster, level, player, step } = setup('rot');
  const first = monster.cells.size;
  step(60);
  assert.ok(monster.cells.size > first + 5, `${monster.cells.size}`);
  const [start] = level.find('S');
  assert.ok([...monster.cells.keys()].every((cell) => between(cell, start) >= 5));
  monster.anger = 1;
  const oldCap = Math.max(900, Math.floor(level.floor.length * 0.45));
  for (let i = 0; i < 800 && monster.cells.size <= oldCap; i++) monster.spread([player]);
  assert.ok(monster.cells.size > 900, `grew to ${monster.cells.size}`);
  assert.ok(monster.cells.size > Math.floor(level.floor.length * 0.45), `grew to ${monster.cells.size} of ${level.floor.length}`);
  assert.ok([...monster.cells.keys()].every((cell) => between(cell, start) >= 5));
});

check('rot: slows, infects and drags under; salt holds it, a flare burns it off until it regrows', () => {
  const { monster, player, step, caught, place, game } = setup('rot');
  step(30);
  const cell = [...monster.cells.keys()][0];
  putAt(player, cell);
  step(2);
  assert.ok(player.slowMul < 1 && player.infection > 0.05);
  step(12);
  assert.ok(caught.includes('sink'));

  const flare = place('flare', cell);
  step(0.2);
  assert.ok(!monster.cells.has(cell) || monster.cells.size === 1);
  flare.elapsed = Infinity;
  step(0.1);
  const other = [...monster.cells.keys()][0];
  if (monster.cells.size > 1) {
    place('salt', other);
    step(0.2);
    assert.ok(!monster.cells.has(other));
    step(30);
    assert.ok(!monster.cells.has(other), 'held for a while');
  }
  assert.equal(exposeToSalts(monster, game), false, 'nothing to stun');
});

check('rot: swallows what is on the floor, never what the mission needs, and gives it back', () => {
  const { monster, game, step, place } = setup('rot');
  step(20);
  const cell = [...monster.cells.keys()][0];
  const flare = { kind: 'flare', x: cell.x, z: cell.z, taken: false };
  const fuse = { kind: 'fuse', x: cell.x, z: cell.z, taken: false };
  game.world.items.push(flare, fuse);
  step(6);
  assert.equal(flare.taken, true);
  assert.equal(fuse.taken, false);
  if (monster.cells.size > 1) {
    place('salt', cell);
    step(0.2);
    assert.equal(flare.taken, false, 'uncovered');
  }
});

check('echo: lags behind, catches a double-back, and a stun only freezes it', () => {
  const { monster, player, step, caught } = setup('echo');
  const origin = player.x;
  step(10, () => { player.x = origin + Math.min(10, monster.age); });
  const midDelay = monster.delay();
  assert.ok(midDelay > 4.5 && midDelay < 8, midDelay);
  assert.equal(caught.length, 0, 'opening grace');
  step(6, () => { player.x = origin + Math.max(0, 10 - (monster.age - 10)); });
  assert.ok(caught.includes('touch'), caught);
  monster.reset();
  monster.stun(1.2);
  assert.ok(monster.frozen > 1);
  assert.equal(monster.banished, false);
});

check('echo: in co-op each living player has a trail', () => {
  const { monster, player, party, step } = setup('echo', { team: 1 });
  party[1].x = player.x + 6;
  step(1);
  assert.equal(monster.shadows.length, 2);
  assert.equal(monster.shadows[0].owner, player);
  assert.equal(monster.shadows[1].owner, party[1]);
  const net = monster.netState();
  assert.equal(net.shadows.length, 2);
  monster.applyNet({ shadows: [] });
  assert.equal(monster.shadows.length, 0);
  monster.applyNet(net);
  assert.equal(monster.shadows.length, 2);
});

// ---------------------------------------------------------------- Strays

check('caller: calls one person, says it twice, and a walkie-talkie catches it out; twice and it is gone', () => {
  const { monster, player, game, step, give } = setup('caller', { team: 1 });
  step(30);
  const line = game.coop.told[0]?.text ?? game.said[0];
  assert.ok(line, 'someone was called');
  assert.match(line, /“(?:.*?)(\b[\w’ ]+), \1|\b(\w[\w’ ]+)\. \2/i);
  for (let i = 0; i < 2; i++) {
    // The rebuilt start floor is larger, so walking back to a new lair can take longer than the old 80 s wait.
    for (let waited = 0; monster.checkFor <= 0 && waited < 140; waited++) step(1);
    assert.ok(monster.checkFor > 0);
    give('walkietalkie');
    assert.ok(useNewItem(game, () => {}));
  }
  assert.deepEqual(game.banished, ['caller']);
  assert.ok(player);
});

check('caller: takes someone who comes alone, but not two together', () => {
  const alone = setup('caller');
  const near = (monster, level) => level.floor.find((cell) => between(cell, monster) > 2 && between(cell, monster) < 5 && level.canSee(cell.x, cell.z, monster.x, monster.z));
  putAt(alone.player, near(alone.monster, alone.level));
  alone.step(6);
  assert.deepEqual(alone.caught, ['lured']);

  const pair = setup('caller', { team: 1 });
  const spot = near(pair.monster, pair.level);
  putAt(pair.player, spot);
  putAt(pair.party[1], spot);
  pair.step(1);
  assert.equal(pair.monster.strikes, 1);
  assert.deepEqual(pair.caught, []);
});

check('reflection: the glass is the same on every machine and spread about, on every map', () => {
  for (const map of [null, ...Object.values(MAPS)]) {
    const a = findSurfaces(new Level(map));
    const b = findSurfaces(new Level(map));
    assert.deepEqual(a, b);
    assert.ok(a.length >= 4, `${map?.id}: ${a.length}`);
  }
});

check('reflection: stays put while watched, steps out when it is not', () => {
  const { monster, player, step, caught } = setup('reflection');
  const surface = monster.surfaces[0];
  putAt(player, surface.front);
  player.x -= surface.dx * 0.6;
  player.z -= surface.dz * 0.6;
  monster.restIn = 0;
  lookAt(player, surface);
  step(15);
  assert.equal(monster.state, 'lurk');
  assert.ok(monster.bodiless, 'nothing to hit behind the glass');
  player.yaw += Math.PI;
  step(7);
  assert.notEqual(monster.state, 'lurk');
  step(6);
  assert.deepEqual(caught, ['mirror']);
});

check('reflection: sheet, crowbar and mirror each count once, and three send it away', () => {
  const { monster, player, game, step, give, caught } = setup('reflection');
  const stand = (surface) => {
    putAt(player, surface.front);
    if (surface.look === 'puddle') return;
    lookAt(player, surface);
  };
  give('sheet');
  stand(monster.surfaces[0]);
  assert.ok(useNewItem(game, assert.fail));
  assert.equal(monster.strikes, 1);
  give('crowbar');
  stand(monster.surfaces[1]);
  assert.ok(useNewItem(game, assert.fail));
  assert.equal(monster.surfaces[1].closed, 'smashed');
  assert.equal(monster.strikes, 2);
  const home = monster.open[0];
  putAt(monster, home.front);
  const watcher = monster.level.floor.find((cell) => between(cell, home.front) > 2.5 && between(cell, home.front) < 6 && monster.sees(cell));
  putAt(player, watcher);
  Object.assign(monster, { prey: player, visible: true, chaseFor: 12 });
  monster.enter('step-out');
  step(1.2, () => monster.onMirror(player, DT));
  assert.deepEqual(game.banished, ['reflection']);
  assert.deepEqual(caught, []);
});

check('illusioner: plants fakes out of sight, up to its limit, and grabbing one never gives you anything', () => {
  const { monster, player, game, step } = setup('illusioner');
  step(3);
  assert.equal(monster.props.length, 6);
  for (const prop of monster.props) assert.ok(between(prop, player) > 7);
  step(200, () => { monster.x = -40; });
  assert.ok(monster.props.length <= 10);
  let noise = 0;
  game.makeNoise = () => { noise++; };
  monster.props = Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, kind: 'item', item: 'flare', x: player.x, z: player.z, yaw: 0 }));
  for (const { index } of monster.interactables()) monster.grabFake(index, player);
  assert.equal(monster.props.length, 0);
  assert.ok(noise > 10 && noise < 38, `${noise} of 40 were loud`);
  assert.deepEqual(player.inventory.slots.filter(Boolean), []);
});

check('illusioner: comes for whoever it fooled; stepping back from its reach saves you', () => {
  for (const steps of [false, true]) {
    const { monster, player, level, step, caught } = setup('illusioner');
    const [a, b] = lineOf(level, 5, 7);
    monster.alive = 60;
    putAt(monster, a);
    putAt(player, b);
    monster.fooled = player;
    monster.fooledFor = 9;
    let away = false;
    step(6, () => {
      if (!steps || away || monster.state !== 'windup') return;
      away = true;
      player.x += Math.sign(b.x - a.x) * 1.2;
      player.z += Math.sign(b.z - a.z) * 1.2;
    });
    assert.deepEqual(caught, steps ? [] : ['fooled']);
  }
});

check('illusioner: a mirror held on it, or salt at its feet, finds it out', () => {
  const mirror = setup('illusioner');
  const [a, b] = lineOf(mirror.level, 4, 6);
  mirror.monster.restFor = 100;
  putAt(mirror.monster, a);
  putAt(mirror.player, b);
  mirror.step(1, () => mirror.monster.onMirror(mirror.player, DT));
  assert.deepEqual(mirror.game.banished, []);
  mirror.step(1.5, () => mirror.monster.onMirror(mirror.player, DT));
  // Max's notes: Haze drops, then the exposed body, then it is gone.
  assert.equal(mirror.monster.state, 'haze');
  assert.deepEqual(mirror.game.banished, []);
  mirror.step(2.2);
  assert.deepEqual(mirror.game.banished, ['illusioner']);

  const salt = setup('illusioner');
  putAt(salt.monster, a);
  putAt(salt.player, { x: a.x + Math.sign(b.x - a.x) * 2, z: a.z + Math.sign(b.z - a.z) * 2 });
  salt.give('salt');
  assert.ok(useNewItem(salt.game, assert.fail));
  assert.equal(salt.monster.state, 'haze');
  salt.step(2.2);
  assert.deepEqual(salt.game.banished, ['illusioner']);
});

// ---------------------------------------------------------------- items against all of them

check('crowbar: a well-timed swing knocks back everything with a body, and a late one does not', () => {
  for (const kind of Object.keys(KINDS)) {
    if (kind === 'rot' || kind === 'reflection') continue;
    for (const early of [true, false]) {
      const { monster, player, level, game, give } = setup(kind);
      const [a, b] = lineOf(level, 6, 10);
      const way = { x: Math.sign(b.x - a.x), z: Math.sign(b.z - a.z) };
      putAt(player, a);
      putAt(monster, { x: a.x + way.x * 1.4, z: a.z + way.z * 1.4 });
      lookAt(player, monster);
      give('crowbar');
      assert.ok(useNewItem(game, assert.fail), kind);
      if (!early) putAt(monster, { x: a.x + way.x * 4, z: a.z + way.z * 4 });
      for (let t = 0; t < SWING.to + 0.1; t += DT) tickSwings(game, DT);
      if (!early) putAt(monster, { x: a.x + way.x * 1.4, z: a.z + way.z * 1.4 });
      const moved = between(monster, a);
      assert.equal(moved > 2, early, `${kind} ${early ? 'in time' : 'late'}: ${moved.toFixed(1)}`);
      assert.equal(player.inventory.charges[0] ?? ITEMS.crowbar.uses, ITEMS.crowbar.uses - (early ? 1 : 0), kind);
    }
  }
});

// ---------------------------------------------------------------- co-op

check('co-op: what each one shows survives the trip to another machine, within the message limit', () => {
  for (const kind of Object.keys(KINDS)) {
    const { monster, level, step } = setup(kind);
    monster.anger = 1;
    step(kind === 'rot' ? 600 : 5);
    const raw = JSON.parse(JSON.stringify({ monster: writeThreatBody(monster, level) }));
    assert.ok(JSON.stringify(raw).length < 5000, `${kind}: ${JSON.stringify(raw).length} bytes`);
    const { monster: body } = readSnapshot(raw);
    assert.equal(body.state, monster.state, `${kind} state`);
    const guest = setup(kind).monster;
    if (!body.net) continue;
    guest.applyNet(body.net);
    const plain = ({ cells, ...rest }) => JSON.parse(JSON.stringify({ ...rest, cells: [...(cells ?? [])].sort() }));
    assert.deepEqual(plain(guest.netState()), plain(monster.netState()), kind);
  }
});

check('co-op: nothing a host sends as extra state gets through unchecked', () => {
  assert.equal(readSnapshot({ teamTainted: true, extra: 1 }).teamTainted, true);
  assert.equal(readSnapshot({ teamTainted: 'yes' }).teamTainted, false);
  assert.equal(readResult({ teamTainted: true, title: 'x', note: 'y' }).teamTainted, true);
  assert.equal(readResult({ teamTainted: 1, title: 'x', note: 'y' }).teamTainted, false);
  const { monster } = readSnapshot({ monster: { net: { frost: 'x', wake: 9, variant: 77, cells: [1, 'a', -4, 2.5], props: [{ id: 'z' }, { id: 1, kind: {}, x: 1e9 }], evil: 1 } } });
  assert.deepEqual(monster.net.cells, [1]);
  assert.equal(monster.net.frost, 0);
  assert.equal(monster.net.wake, 1);
  assert.equal(monster.net.props.length, 1);
  assert.ok(!('evil' in monster.net));
});

check('co-op: the Rot covering the largest map still fits and round-trips', () => {
  let largest = null;
  for (const map of Object.values(MAPS)) {
    const { monster, level } = setup('rot', { map });
    monster.cells.clear();
    for (const cell of level.floor) monster.cells.set(cell, 1);
    const sent = JSON.parse(JSON.stringify({ monster: writeThreatBody(monster, level) }));
    const bytes = JSON.stringify(sent).length;
    assert.ok(bytes < 12000, `${map.id}: ${bytes} bytes`);
    const body = readSnapshot(sent).monster;
    assert.equal(typeof body.net.bits, 'string', map.id);
    const guest = setup('rot', { map }).monster;
    guest.applyNet(body.net);
    assert.equal(guest.cells.size, monster.cells.size, map.id);
    if (!largest || level.floor.length > largest.floor) largest = { id: map.id, floor: level.floor.length, bytes, monster, level };
  }
  const frames = 90;
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) largest.monster.update(1 / 30, { x: largest.monster.x, z: largest.monster.z, infection: 0, locker: null }, []);
  const frameMs = (performance.now() - t0) / frames;
  const s0 = performance.now();
  for (let i = 0; i < 30; i++) readSnapshot(JSON.parse(JSON.stringify({ monster: writeThreatBody(largest.monster, largest.level) })));
  const snapMs = (performance.now() - s0) / 30;
  assert.ok(frameMs < 8, `${largest.id} frame ${frameMs.toFixed(2)} ms`);
  assert.ok(snapMs < 8, `${largest.id} snapshot ${snapMs.toFixed(2)} ms`);
});

// ---------------------------------------------------------------- perks and charms

check('perks and charms: each sense they dull shortens what the newer threats feel', () => {
  const wraith = setup('wraith');
  putAt(wraith.monster, { x: wraith.player.x + 8, z: wraith.player.z });
  assert.equal(wraith.monster.souls([wraith.player]).length, 1);
  wraith.player.perkMods = { sense: { soul: 0.7 } };
  assert.equal(wraith.monster.souls([wraith.player]).length, 0, 'Faint Soul: not felt at 8 m');

  const { monster, player } = setup('inquisitor');
  const bare = monster.rangeFor(player);
  player.charmMods = { sense: { physical: 0.72 } };
  assert.ok(Math.abs(monster.rangeFor(player) - bare * 0.72) < 1e-6, 'Lead Coin');

  const mourner = setup('mourner').monster;
  const plain = mourner.lifeOf({}, false);
  const scentless = { perkMods: { walkTrailFadeMul: 1.8, sprintTrailMul: 1.65, sense: { scent: 0.85 } } };
  assert.ok(mourner.lifeOf(scentless, false) < plain, 'Scentless: a walk fades sooner');
  assert.ok(mourner.lifeOf(scentless, true) > plain, 'Scentless: a run lasts longer');
});

check('perks: Cold Blooded makes warmth help less, and Faint Soul burns candles down faster', () => {
  const { game, player, step, place } = setup('cold');
  player.handWarmFor = 10;
  assert.equal(game.worldEffects.heatOf(player), 1);
  player.perkMods = { heatHelpMul: 0.55 };
  assert.equal(game.worldEffects.heatOf(player), 0.55);
  game.perkMods = { soulCandleDurationMul: 0.5 };
  place('soulcandle', { x: player.x + 20, z: player.z });
  step(26);
  assert.equal(game.activeItems.active.length, 0, 'a 50 s candle is out after 25 s');
});

check('loot: Stray counters are not guaranteed into free containers', () => {
  const slot = (kind) => ({ kind, pendingSearch: !!kind, taken: true, object: new THREE.Group(), x: 0, y: 0, z: 0 });
  const world = {
    group: new THREE.Group(), place() {}, setTaken(item, taken) { item.taken = taken; },
    containers: [
      { specialSpot: 0, slots: [slot('salt'), slot(null)] },
      { disabled: true, slots: [slot('sheet'), slot(null)] },
      { slots: [slot('bottle'), slot(null)] },
      { slots: [slot(null), slot(null)] },
    ],
  };
  stockStrayCounters(world, ['caller', 'reflection', 'illusioner']);
  const found = world.containers.filter((box) => !box.disabled).flatMap((box) => box.slots).filter((item) => item.pendingSearch && item.taken).map((item) => item.kind);
  assert.deepEqual(found.sort(), ['bottle', 'salt']);
  assert.ok(!found.includes('walkietalkie'));
  assert.ok(!found.includes('sheet'));
});

console.log('All new-threat checks passed.');
