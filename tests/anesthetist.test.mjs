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

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const {
  Anesthetist, ANESTHETIST, tickSleepiness, sleepDelta, wakeFromSalts, applySleepNet, roomsOf,
  pickGasRooms, exitsOf,
} = await import('../src/monsters/anesthetist.js');
const { hearingRange } = await import('../src/monsters/hearing.js');
const { stockSpecials } = await import('../src/items.js');
const { rollContainerLoot } = await import('../src/loot/table.js');
const { applySalts } = await import('../src/salts.js');
const { readSnapshot, writeThreatBody } = await import('../src/net/snapshot.js');
const { CHAPTERS } = await import('../src/campaign/chapters.js');
const { MAIN_IDS } = await import('../src/gauntlet/config.js');
const { MAIN_MONSTER_IDS } = await import('../src/progression/challenges.js');
const { freePlayUnlocks } = await import('../src/campaign/progress.js');
const { familyOf } = await import('../src/monsters/families.js');

const DT = 1 / 30;
const audio = new Proxy({}, { get: () => () => {} });

function dummyModel() {
  return { root: new THREE.Group(), update() {}, alignFace() {}, blank: 0, frozen: 0 };
}

function survivor(at, extra = {}) {
  return {
    x: at.x, z: at.z, yaw: 0, eye: 1.65, isStill: true, locker: null, flashlightOn: false,
    sleepiness: 0, asleep: false, snoring: false, sheetFor: 0, saltsFor: 0, stamina: 1,
    velocity: { x: 0, z: 0 }, slowMul: 1, downed: false, escaped: false, ...extra,
  };
}

function setup({ coop = null } = {}) {
  const level = new Level(MAPS.hospital);
  const [start] = level.find('S');
  const player = survivor(start);
  const caught = [];
  const noises = [];
  const game = {
    level, player, audio, scene: new THREE.Scene(), mode: 'playing', seconds: 0,
    hud: { say() {} }, hint() {},
    look: { tint: new THREE.Color(), tintAmount: 0, fade: 0 },
    makeNoise(x, z, loudness) { noises.push({ x, z, loudness }); monster.hear?.(x, z, loudness, loudness); },
    coop,
  };
  const monster = new Anesthetist({
    level, model: dummyModel(), audio, onCatch: (reason) => caught.push(reason),
  });
  monster.kind = 'anesthetist';
  monster.game = game;
  game.monster = monster;
  return { level, player, monster, game, caught, noises, start };
}

function standInGas(player, monster) {
  const cell = [...monster.gas][0];
  assert.ok(cell, 'gas should cover at least one cell');
  player.x = cell.x;
  player.z = cell.z;
  return cell;
}

describe('Anesthetist gas and sleep', () => {
  it('builds sleepiness while a survivor stays in the gas', () => {
    const who = survivor({ x: 0, z: 0 });
    tickSleepiness(who, 2, { inGas: true });
    assert.ok(who.sleepiness > 0.15, `sleepiness ${who.sleepiness}`);
    assert.equal(who.asleep, false);
    const before = who.sleepiness;
    tickSleepiness(who, 1, { inGas: false });
    assert.ok(who.sleepiness < before, 'leaving the gas recovers');
  });

  it('lets an Old Sheet slow the buildup', () => {
    const bare = survivor({ x: 0, z: 0 });
    const covered = survivor({ x: 0, z: 0 }, { sheetFor: 8 });
    tickSleepiness(bare, 3, { inGas: true });
    tickSleepiness(covered, 3, { inGas: true });
    assert.ok(covered.sleepiness < bare.sleepiness * 0.6, `${covered.sleepiness} vs ${bare.sleepiness}`);
    assert.ok(sleepDelta({ inGas: true, sheet: true }) < sleepDelta({ inGas: true, sheet: false }));
  });

  it('puts a survivor to sleep and starts the snore', () => {
    const who = survivor({ x: 0, z: 0 });
    const seconds = 1 / ANESTHETIST.buildPerSecond + 0.2;
    tickSleepiness(who, seconds, { inGas: true });
    assert.equal(who.asleep, true);
    assert.equal(who.snoring, true);
    assert.equal(who.sleepiness, 1);
  });

  it('floods connected hospital rooms and keeps the start clear', () => {
    const { monster, start, level } = setup();
    monster.flood({ level });
    assert.ok(monster.gas.size > 4, `gas cells ${monster.gas.size}`);
    assert.ok(monster.gas.size <= ANESTHETIST.maxCells);
    const startCell = level.cellAt(start.x, start.z);
    assert.equal(monster.gas.has(startCell), false);
    assert.ok(roomsOf(level).length >= 2);
    for (const cell of monster.gas) {
      if (cell.char === '+') continue;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = level.at(cell.row + dr, cell.col + dc);
        if (next?.char === '+' && !level.blocksMovement(next)) {
          assert.equal(monster.gas.has(next), true, 'doorways stay gassed so there is no clean route');
        }
      }
    }
  });

  it('uses the approved patrol, sight, hearing, and sleeper-hunt numbers', () => {
    assert.equal(ANESTHETIST.patrolSpeed, 1.6);
    assert.equal(ANESTHETIST.sleeperHuntSpeed, 4.3);
    assert.equal(ANESTHETIST.sightRange, 8);
    assert.equal(hearingRange('anesthetist', 15), 8);
    assert.equal(hearingRange('anesthetist', 35), 20);
    assert.equal(hearingRange('anesthetist', ANESTHETIST.snoreLoudness), ANESTHETIST.snoreLoudness * 0.85);
  });

  it('sees lit movement within 8 m and hunts a sleeper at 4.3 m/s', () => {
    const { monster, player, level } = setup();
    const spot = level.floor.find((cell) => {
      const d = Math.hypot(cell.x - monster.x, cell.z - monster.z);
      return d > 3 && d < 7 && level.canSee(monster.x, monster.z, cell.x, cell.z);
    });
    assert.ok(spot, 'need a lit cell in sight');
    player.x = spot.x;
    player.z = spot.z;
    player.isStill = false;
    player.flashlightOn = true;
    monster.coolLeft = 30;
    monster.update(DT, player, [player]);
    assert.equal(monster.prey, player);
    assert.equal(monster.state, 'stalk');

    player.asleep = true;
    player.snoring = true;
    player.sleepiness = 1;
    player.flashlightOn = false;
    for (let t = 0; t < 1.2; t += DT) monster.update(DT, player, [player]);
    assert.equal(monster.prey, player);
    assert.ok(monster.speed > 3.6, `sleeper hunt speed ${monster.speed}`);
  });

  it('holds gas for 20 s, clears over 3 s, then waits 15 s', () => {
    const { monster, player } = setup();
    monster.flood(monster.game, { seal: false });
    assert.equal(monster.gasLeft, 20);
    for (let t = 0; t < 19.5; t += DT) monster.update(DT, player, [player]);
    assert.ok(monster.gas.size > 0, 'gas still filling the rooms');
    for (let t = 0; t < 1; t += DT) monster.update(DT, player, [player]);
    assert.ok(monster.clearLeft > 0 || monster.gas.size > 0);
    for (let t = 0; t < 3.2; t += DT) monster.update(DT, player, [player]);
    assert.equal(monster.gas.size, 0);
    assert.ok(monster.coolLeft > 14 && monster.coolLeft <= 15, `cooldown ${monster.coolLeft}`);
  });

  it('sometimes seals every exit of the gassed area', () => {
    const { monster, level, game } = setup();
    const open = pickGasRooms(level, game, null, { seal: false, roomCount: 2 });
    assert.ok(exitsOf(level, open).size > 0, 'an unsealed release still has exits, but the doors are gassed');
    monster.flood(game, { seal: true });
    assert.equal(monster.sealed, true);
    for (const door of monster.gas) {
      if (door.char !== '+') continue;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = level.at(door.row + dr, door.col + dc);
        if (!next || next.phantom || level.blocksMovement(next)) continue;
        assert.equal(monster.gas.has(next), true, 'a sealed release fills every exit of the gassed area');
      }
    }
    assert.equal(ANESTHETIST.sealChance, 1 / 3);
    assert.equal(ANESTHETIST.releaseSeconds, 3);
    assert.equal(ANESTHETIST.roomsMin, 2);
    assert.equal(ANESTHETIST.roomsMax, 3);
  });

  it('does not guarantee an Old Sheet or Smelling Salts', () => {
    const items = [
      { kind: 'bottle', specialSpot: 0, taken: false },
      { kind: 'salts', specialSpot: 1, taken: true },
    ];
    const world = { items, setTaken(item, taken) { item.taken = taken; } };
    stockSpecials(world, 'anesthetist');
    assert.equal(items[0].taken, false);
    assert.equal(items[1].taken, true);
    const plain = rollContainerLoot('cabinet', () => 0.2, { registered: new Set(['bottle', 'battery', 'bandage', 'flare', 'salts', 'airfreshener', 'sheet', 'musicbox']) });
    const boosted = rollContainerLoot('cabinet', () => 0.2, {
      registered: new Set(['bottle', 'battery', 'bandage', 'flare', 'salts', 'airfreshener', 'sheet', 'musicbox']),
      weightMul: { salts: 1.5, sheet: 1.5 },
    });
    assert.ok(Array.isArray(plain) && Array.isArray(boosted));
  });

  it('draws the monster to a snoring sleeper', () => {
    const { monster, player, noises, caught } = setup();
    monster.flood(monster.game);
    standInGas(player, monster);
    player.asleep = true;
    player.snoring = true;
    player.sleepiness = 1;
    const near = monster.level.floor.find((cell) => {
      const d = Math.hypot(cell.x - player.x, cell.z - player.z);
      return d > 4 && d < 9 && monster.level.storeyOf(cell.x) === monster.level.storeyOf(player.x);
    });
    assert.ok(near, 'need a nearby cell on the same storey');
    monster.x = near.x;
    monster.z = near.z;
    const before = Math.hypot(monster.x - player.x, monster.z - player.z);
    for (let t = 0; t < 8; t += DT) monster.update(DT, player, [player]);
    assert.ok(noises.some((n) => n.loudness >= ANESTHETIST.snoreLoudness - 1), 'snore is loud');
    assert.equal(monster.prey, player);
    const after = Math.hypot(monster.x - player.x, monster.z - player.z);
    assert.ok(
      caught.includes('sleep') || after < before || after < ANESTHETIST.grabRange + 0.2,
      `closed from ${before} to ${after}, caught ${caught.join(',')}`,
    );
  });

  it('wakes a sleeper with Smelling Salts', () => {
    const { player, game } = setup();
    player.asleep = true;
    player.snoring = true;
    player.sleepiness = 1;
    applySalts(player, game);
    assert.equal(player.asleep, false);
    assert.equal(player.snoring, false);
    assert.ok(player.sleepiness <= 0.28);
    const mate = survivor({ x: player.x + 1, z: player.z }, { asleep: true, snoring: true, sleepiness: 1 });
    game.coop = { livingSurvivors: () => [player, mate] };
    applySalts(player, game);
    assert.equal(mate.asleep, false);
    wakeFromSalts(mate);
  });
});

describe('Anesthetist co-op sync', () => {
  it('lets the host own gas cells and sleep, and guests take that snapshot', () => {
    const host = setup();
    host.monster.flood(host.game, { seal: true });
    standInGas(host.player, host.monster);
    host.monster.tickSleep([host.player], 2);
    assert.ok(host.player.sleepiness > 0.1);

    const sent = JSON.parse(JSON.stringify({
      monster: writeThreatBody(host.monster, host.level),
      players: [{
        id: 1, x: host.player.x, z: host.player.z,
        sleepiness: host.player.sleepiness, asleep: host.player.asleep, snoring: host.player.snoring,
      }],
    }));
    const snap = readSnapshot(sent);
    assert.ok(snap.monster.net.cells.length > 0);
    assert.equal(snap.players[0].sleepiness, Math.round(host.player.sleepiness * 1000) / 1000);

    const guest = setup({ coop: { active: true, isHost: false } });
    guest.monster.applyNet(snap.monster.net);
    assert.equal(guest.monster.gas.size, host.monster.gas.size);
    applySleepNet(guest.player, snap.players[0]);
    assert.equal(guest.player.sleepiness, snap.players[0].sleepiness);

    const predicted = guest.player.sleepiness;
    guest.monster.tickSleep([guest.player], 2);
    assert.equal(guest.player.sleepiness, predicted, 'guests do not tick sleep themselves');
  });

  it('keeps sleep and gas across a reconnect snapshot, and old snapshots stay safe', () => {
    const { monster, player, level } = setup();
    monster.flood({ level });
    player.asleep = true;
    player.snoring = true;
    player.sleepiness = 1;
    const first = readSnapshot(JSON.parse(JSON.stringify({
      monster: writeThreatBody(monster, level),
      players: [{ id: 2, x: player.x, z: player.z, sleepiness: 1, asleep: true, snoring: true }],
    })));
    const again = readSnapshot(JSON.parse(JSON.stringify({
      monster: writeThreatBody(monster, level),
      players: [{ id: 2, x: player.x, z: player.z, sleepiness: 1, asleep: true, snoring: true }],
    })));
    assert.deepEqual(again.monster.net.cells, first.monster.net.cells);
    assert.equal(again.players[0].asleep, true);
    const legacy = readSnapshot({ players: [{ id: 1, x: 0, z: 0 }], monster: { state: 'patrol', x: 1, z: 1 } });
    assert.equal(legacy.players[0].asleep, false);
    assert.equal(legacy.players[0].sleepiness, 0);
    assert.equal(readSnapshot({ monster: { state: 'release', x: 0, z: 0 } }).monster.state, 'release');
  });

  it('wakes a guest from the host salts apply', () => {
    const guest = survivor({ x: 4, z: 4 }, { id: 2, asleep: true, snoring: true, sleepiness: 1 });
    applySalts(guest, { coop: { livingSurvivors: () => [guest] } });
    assert.equal(guest.asleep, false);
    assert.equal(guest.snoring, false);
  });
});

describe('Anesthetist roster wiring', () => {
  it('takes chapter 11, keeps the Lullaby in later pools, and joins Afflictions', () => {
    assert.equal(CHAPTERS[10].monster, 'anesthetist');
    assert.equal(CHAPTERS[10].extraItem, null);
    assert.match(CHAPTERS[10].teaches, /Leave rooms filled with sleeping gas/);
    assert.ok(MAIN_IDS.includes('anesthetist'));
    assert.ok(MAIN_IDS.includes('lullaby'));
    assert.ok(MAIN_MONSTER_IDS.includes('anesthetist'));
    assert.ok(MAIN_MONSTER_IDS.includes('lullaby'));
    assert.equal(familyOf('anesthetist').id, 'afflictions');
    const unlocked = freePlayUnlocks({ completedChapters: [11] });
    assert.equal(unlocked.monsters.has('anesthetist'), true);
    assert.equal(unlocked.monsters.has('lullaby'), true);
  });
});
