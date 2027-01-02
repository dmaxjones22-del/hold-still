import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.location) {
  globalThis.location = { protocol: 'http:', search: '', href: 'http://localhost/', origin: 'http://localhost' };
}

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const { PatientZero, hiddenFromPatientZero, seesSurvivor } = await import('../src/monsters/patientZero.js');
const {
  applyInfectedSnapshot, beginConversion, beginRaise, burnBody, coverBody, createInfectedState,
  finishRaise, isConverted, raisableBodies, readInfected, reconnectInfected, saltBody,
  seedInfected, snapshotInfected, tickConversions, weighBody, WEIGH_SECONDS, SHEET_COVER_SECONDS, ZOMBIE_SPEED,
} = await import('../src/monsters/infected.js');
const { SPECIALS, stockSpecials } = await import('../src/items.js');
const { rollContainerLoot, seededRandom } = await import('../src/loot/table.js');
const { LUNGE_RANGE, LUNGE_WINDUP, SIGHT_RANGE } = await import('../src/monsters/patientZero.js');
const { readSnapshot } = await import('../src/net/snapshot.js');
const { CoopSession } = await import('../src/net/coop.js');
const { CHAPTERS } = await import('../src/campaign/chapters.js');
const { freePlayUnlocks } = await import('../src/campaign/progress.js');
const { migrateProfile } = await import('../src/progression/profile.js');
const { familyOf } = await import('../src/monsters/families.js');
const { unknownPool } = await import('../src/unknownMode.js');
const { MAIN_IDS } = await import('../src/gauntlet/config.js');

const audio = new Proxy({}, { get: () => () => {} });

function dummyModel() {
  return {
    root: new THREE.Group(),
    update() {},
    alignFace() {},
  };
}

function makeMonster(level) {
  const monster = new PatientZero({ level, model: dummyModel(), audio, onCatch() {} });
  monster.game = {
    world: { lamps: [] },
    activeItems: { active: [] },
    infected: createInfectedState(),
    infectedSalt() {},
  };
  return monster;
}

function openPair(level) {
  const start = level.find('S')[0];
  const near = level.floor.find((cell) => level.canSee(start.x, start.z, cell.x, cell.z)
    && Math.hypot(cell.x - start.x, cell.z - start.z) > 1.2
    && Math.hypot(cell.x - start.x, cell.z - start.z) < 6);
  return { start, near };
}

describe('Patient Zero', () => {
  it('is chapter 1, with the Hollow moved to chapter 19', () => {
    assert.equal(CHAPTERS[0].monster, 'patientzero');
    assert.match(CHAPTERS[0].teaches, /[Cc]rouch/);
    assert.match(CHAPTERS[0].teaches, /bodies/);
    assert.equal(CHAPTERS[18].monster, 'hollow');
    assert.match(CHAPTERS[18].teaches, /full-strength Hollow/);
    assert.deepEqual(SPECIALS.patientzero, []);
    assert.equal(SHEET_COVER_SECONDS, 30);
    assert.equal(ZOMBIE_SPEED, 1.4);
    assert.equal(LUNGE_RANGE, 2.2);
    assert.equal(LUNGE_WINDUP, 0.6);
    assert.equal(familyOf('patientzero')?.id, 'infected');
    assert.ok(unknownPool({}, { unlockAll: true }).includes('patientzero'));
    assert.ok(MAIN_IDS.includes('patientzero'));
    const kept = migrateProfile({
      completedChapters: [1],
      campaignProgress: { solo: [1], coop: [] },
      rosterTrimMigrated: true,
      freePlayUnlockSnapshot: { monsters: [], missions: [] },
    });
    assert.equal(freePlayUnlocks(kept, { unlockAll: false, maxed: false }).monsters.has('hollow'), true);
    assert.equal(freePlayUnlocks({ completedChapters: [1] }, { unlockAll: false, maxed: false }).monsters.has('hollow'), false);
  });

  it('sees movement, and crouching still in the dark hides you', () => {
    const level = new Level(MAPS.original);
    const monster = makeMonster(level);
    const { start, near } = openPair(level);
    monster.x = start.x;
    monster.z = start.z;
    const mover = {
      x: near.x, z: near.z, crouching: false, isStill: false, flashlightOn: true, locker: null,
    };
    assert.equal(seesSurvivor(monster, mover), true);
    const hidden = {
      x: near.x, z: near.z, crouching: true, isStill: true, flashlightOn: false, burst: 0, locker: null,
    };
    assert.equal(hiddenFromPatientZero(monster.game, hidden), true);
    assert.equal(seesSurvivor(monster, hidden), false);
    hidden.flashlightOn = true;
    assert.equal(seesSurvivor(monster, hidden), false);
    hidden.isStill = false;
    hidden.flashlightOn = false;
    assert.equal(hiddenFromPatientZero(monster.game, hidden), false);
    assert.equal(monster.sightRange, SIGHT_RANGE);
    assert.equal(monster.shambleSpeed, 1.6);
  });

  it('winds up for 0.6 s before lunging from 2.2 m', () => {
    const level = new Level(MAPS.original);
    const monster = makeMonster(level);
    const { start, near } = openPair(level);
    monster.x = start.x;
    monster.z = start.z;
    const prey = {
      x: monster.x + Math.min(2.0, Math.hypot(near.x - start.x, near.z - start.z)),
      z: monster.z,
      crouching: false, isStill: false, sprinting: false, flashlightOn: true, locker: null,
      downed: false, escaped: false, dead: false,
    };
    // Keep the prey on the same open cell line when the map allows it.
    if (!level.canSee(monster.x, monster.z, prey.x, prey.z)) {
      prey.x = near.x;
      prey.z = near.z;
    }
    monster.think(0.05, [prey], monster.game.infected);
    if (monster.distanceTo(prey) <= LUNGE_RANGE) {
      assert.equal(monster.state, 'windup');
      monster.think(0.4, [prey], monster.game.infected);
      assert.equal(monster.state, 'windup');
      monster.think(0.2, [prey], monster.game.infected);
      assert.equal(monster.state, 'lunge');
    } else {
      assert.equal(monster.state, 'hunt');
    }
  });

  it('does not guarantee Salt or Flare, and gives them a 1.5x spawn weight', () => {
    const items = [0, 1, 2, 3].map((specialSpot) => ({ kind: 'bottle', specialSpot, taken: false }));
    const world = { items, setTaken(item, taken) { item.taken = taken; } };
    stockSpecials(world, 'patientzero');
    assert.equal(items.some((item) => !item.taken && (item.kind === 'salt' || item.kind === 'flare')), false);

    const registered = null;
    const count = (weightMul) => {
      const rand = seededRandom(11);
      let hits = 0;
      for (let i = 0; i < 400; i++) {
        const loot = rollContainerLoot('toolbox', rand, { registered, weightMul });
        if (loot.includes('salt') || loot.includes('flare')) hits += 1;
      }
      return hits;
    };
    assert.ok(count({ salt: 1.5, flare: 1.5 }) > count(null));
  });

  it('raises a body, and salt, flare, sheet, weigh, and a hit stop it', () => {
    const level = new Level(MAPS.original);
    const state = seedInfected(createInfectedState(), level, { coop: false, seed: 7 });
    assert.ok(state.bodies.length >= 4 && state.bodies.length <= 5);
    const exit = level.find('X')[0];
    for (const body of state.bodies) {
      assert.ok(Math.hypot(body.x - exit.x, body.z - exit.z) >= 4);
    }
    const coop = seedInfected(createInfectedState(), level, { coop: true, seed: 3 });
    assert.ok(coop.bodies.length >= 1 && coop.bodies.length <= 2);

    const body = state.bodies[0];
    assert.equal(beginRaise(state, body), true);
    assert.equal(body.status, 'raising');
    saltBody(state, body);
    assert.equal(body.status, 'salted');
    assert.equal(raisableBodies(state).includes(body), false);

    const burned = state.bodies[1];
    beginRaise(state, burned);
    burnBody(state, burned);
    assert.equal(burned.status, 'burned');

    const covered = state.bodies[2];
    coverBody(state, covered);
    assert.equal(covered.status, 'covered');

    const weighed = state.bodies[3] ?? state.bodies[0];
    if (weighed.status === 'lying' || weighed.status === 'raising' || weighed.status === 'covered') {
      let done = false;
      for (let t = 0; t < WEIGH_SECONDS + 0.2; t += 0.5) done = weighBody(state, weighed, 0.5) || done;
      assert.equal(done, true);
      assert.equal(weighed.status, 'weighed');
    }

    const fresh = seedInfected(createInfectedState(), level, { coop: false, seed: 11 });
    const rising = fresh.bodies[0];
    beginRaise(fresh, rising);
    const zombie = finishRaise(fresh, rising);
    assert.equal(rising.status, 'risen');
    assert.equal(zombie.state, 'rise');

    const monster = makeMonster(level);
    monster.game.infected = fresh;
    beginRaise(fresh, fresh.bodies[1]);
    monster.go('raise');
    monster.hitStun(2);
    assert.equal(fresh.bodies[1].status, 'lying');
    beginRaise(fresh, fresh.bodies[1]);
    monster.go('raise');
    monster.hitByBottle({ x: monster.x + 1, z: monster.z });
    assert.equal(fresh.bodies[1].status, 'lying');
    assert.equal(monster.state, 'lured');
  });

  it('converts a dead co-op player permanently, and livingSurvivors counts them lost', () => {
    const state = createInfectedState();
    beginConversion(state, { id: 2, x: 4, z: 5 });
    assert.equal(isConverted(state, 2), true);
    assert.equal(state.conversions[0].risen, true);
    assert.equal(state.zombies.length, 1);
    tickConversions(state, 1);
    assert.equal(state.zombies.length, 1);

    const session = new CoopSession({});
    session.active = true;
    session.isHost = true;
    session.playerId = 1;
    session.dead = false;
    session.escaped = false;
    session.downed = false;
    session.grabs = new Map();
    session.game = {
      player: { x: 0, z: 0 },
      infected: state,
    };
    session.remotes = new Map([
      [2, { id: 2, living: true, downed: false, escaped: false, dead: false }],
      [3, { id: 3, living: true, downed: false, escaped: false, dead: false }],
    ]);
    const living = session.livingSurvivors();
    assert.equal(living.some((s) => s.id === 2), false);
    assert.equal(living.some((s) => s.id === 3), true);
    beginConversion(state, { id: 1, x: 0, z: 0 });
    assert.equal(session.livingSurvivors().some((s) => s === session.game.player), false);
  });

  it('checkpoint reset clears conversions, and snapshots plus reconnect restore bodies and zombies', () => {
    const level = new Level(MAPS.original);
    const state = seedInfected(createInfectedState(), level, { coop: true, seed: 5 });
    beginConversion(state, { id: 2, x: 3, z: 3 });
    assert.ok(state.zombies.length >= 1);
    seedInfected(state, level, { coop: true, seed: 9 });
    assert.equal(state.conversions.length, 0);
    assert.equal(state.zombies.length, 0);
    assert.ok(state.bodies.length >= 1);

    const live = seedInfected(createInfectedState(), level, { coop: false, seed: 4 });
    beginRaise(live, live.bodies[0]);
    finishRaise(live, live.bodies[0]);
    beginConversion(live, { id: 4, x: 2, z: 2 });
    const snap = snapshotInfected(live);
    const read = readSnapshot({ infected: snap, players: [] });
    assert.equal(read.infected.bodies.length, live.bodies.length);
    assert.equal(read.infected.zombies.length, live.zombies.length);
    assert.equal(read.infected.conversions[0].id, 4);
    const missing = readSnapshot({ players: [] });
    assert.equal(missing.infected, null);
    assert.deepEqual(readInfected(null).bodies, []);

    const guest = createInfectedState();
    reconnectInfected(guest, snap, { isHost: false });
    assert.equal(guest.bodies.length, live.bodies.length);
    assert.equal(guest.zombies.length, live.zombies.length);
    assert.equal(guest.conversions[0].id, 4);
    const hostSnap = reconnectInfected(live, null, { isHost: true });
    assert.equal(hostSnap.zombies.length, live.zombies.length);

    const copy = createInfectedState();
    applyInfectedSnapshot(copy, snap);
    assert.equal(copy.bodies[0].status, 'risen');
  });
});
