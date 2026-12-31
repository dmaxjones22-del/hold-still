// Run with: node --test tests/modes.test.mjs
// Plays the six newer missions through the real Objectives and Game rules, without a browser: how each one is won and
// lost, on every map, plus where maps can put things. Co-op over the network is in coop-rules.mjs.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { describe, it } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

/** Textures get painted when the game's modules load. Nobody looks at them here. */
const canvas2d = new Proxy({}, {
  get: (_, name) => (name === 'getImageData' || name === 'createImageData'
    ? (...args) => { const [w, h] = args.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    : () => ({ addColorStop() {}, width: 1 })),
  set: () => true,
});
const element = () => ({ style: {}, dataset: {}, append() {}, getContext: () => canvas2d });
globalThis.document = { head: element(), getElementById: () => null, querySelector: () => null, createElement: element };
const stored = {};
globalThis.sessionStorage = { getItem: (key) => stored[key] ?? null, setItem: (key, value) => { stored[key] = value; } };

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const { Game } = await import('../src/game.js');
const { Objectives } = await import('../src/objectives.js');
const { Inventory } = await import('../src/inventory.js');
const { Monster } = await import('../src/monster.js');
const { Hollow } = await import('../src/monsters/hollow.js');
const { StillOne } = await import('../src/monsters/stillOne.js');
const { Crawler } = await import('../src/monsters/crawler.js');
const { MISSIONS, rememberMission } = await import('../src/modes/registry.js');
const { MODE_ANCHOR_NEEDS, ORIGINAL_ANCHORS, resolveModeAnchors, resolveSafeRoom } = await import('../src/modeAnchors.js');
const { besideExit, exitApproach, splitsFloor, walkDistances } = await import('../src/modes/placement.js');
const logic = await import('../src/modes/logic.js');
const { loadKeys, SURVIVOR_VARIANTS } = await import('../src/models/glbCache.js');
globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}
await loadKeys(SURVIVOR_VARIANTS);

const ALL_MAPS = { ...MAPS };
const KINDS = { listener: Monster, hollow: Hollow, still: StillOne, crawler: Crawler };
const DT = 1 / 30;
const HOLD = new Set(['KeyE']);
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** A run of one mission, with the real rules and stand-ins for what needs a screen or speakers. */
function play(mission, { map = null, kind = 'listener' } = {}) {
  const level = new Level(map);
  const [start] = level.find('S');
  const [exit] = level.find('X');
  const audio = new Proxy({}, { get: () => () => {} });
  const camera = new THREE.PerspectiveCamera(74, 16 / 9);
  camera.rotation.order = 'YXZ';
  const player = {
    x: start.x, z: start.z, yaw: 0, eye: 1.65, camera, fidget: 0, burst: 0, flashlightOn: true, locker: null, isStill: true,
    inventory: new Inventory(), leaveLocker() { this.locker = null; }, forward: () => new THREE.Vector3(0, 0, -1),
  };
  const game = Object.assign(Object.create(Game.prototype), {
    level, player, camera, audio, mode: 'playing', coop: null, scene: new THREE.Scene(), hud: { say() {} }, loudness: 0, target: null,
    look: { tint: new THREE.Color(), tintAmount: 0, fade: 0 },
    world: { items: [], exit: { x: exit.x, z: exit.z }, restorePower() { level.exitOpen = true; } },
  });
  const model = { root: new THREE.Group(), update() {}, alignFace() {} };
  game.monster = new KINDS[kind]({ level, model, audio, onCatch: (reason) => game.caught(reason) });
  game.monster.kind = kind;
  const heard = [];
  const hear = game.monster.hear.bind(game.monster);
  game.monster.hear = (x, z, radius, loudness) => {
    heard.push({ x, z, radius, loudness: loudness ?? radius });
    hear(x, z, radius, loudness);
  };
  rememberMission(mission);
  const o = game.objectives = new Objectives(game);
  o.reset();
  o.setupMissionProps();

  const run = (seconds, keys = null) => { for (let t = 0; t < seconds && game.mode === 'playing'; t += DT) o.update(DT, keys); };
  const goTo = (thing) => { Object.assign(player, { x: thing.x, z: thing.z }); game.target = thing; };
  const press = (thing) => { goTo(thing); return o.interact(thing); };
  const hold = (thing, seconds) => { goTo(thing); run(seconds, HOLD); };
  const has = (item) => player.inventory.count(item);
  return { game, level, o, player, monster: game.monster, heard, run, goTo, press, hold, has };
}

/** What a player in the game would find to press [E] on. */
const offered = (o, kind) => o.interactables().some((thing) => thing.kind === kind);
const lockedExit = (o) => o.interactables().find((thing) => thing.kind === 'lockedExit');

/** Getting caught, and what is left of the run. */
function losesTo(run) {
  run.game.caught('chase');
  assert.equal(run.game.mode, 'caught');
}

for (const [id, map] of Object.entries(ALL_MAPS)) {
  describe(`winning on ${id}`, () => {
    it('dawn: by lasting until sunrise', () => {
      const { game, o, run } = play('dawn', { map });
      run(o.dawnDuration - 5);
      assert.equal(game.mode, 'playing');
      assert.equal(o.canEscape(), false);
      run(6);
      assert.equal(game.mode, 'escaped');
      assert.equal(o.ending(true)[0], 'Sunrise');
    });

    it('getaway: by fuelling and starting the car', () => {
      const { o, press, hold, has, heard } = play('getaway', { map });
      press(o.fuelThings[0]);
      press(o.keysThing);
      press(o.vehicleThing);
      press(o.vehicleThing);
      hold(o.vehicleThing, 10);
      assert.equal(o.canEscape(), false, 'one can short');
      press(o.fuelThings[1]);
      press(o.vehicleThing);
      assert.equal(has('fuel') + has('carkeys'), 0);
      heard.length = 0;
      hold(o.vehicleThing, logic.GETAWAY_START_HOLD - 0.5);
      assert.equal(o.canEscape(), false);
      assert.ok(heard.some((noise) => noise.loudness === logic.GETAWAY_START_NOISE), 'the engine is loud');
      o.update(DT, null);
      assert.equal(o.startHold.progress, 0, 'letting go starts again');
      hold(o.vehicleThing, logic.GETAWAY_START_HOLD + 0.2);
      assert.equal(o.canEscape(), true);
    });

    it('evidence: by photographing everything', () => {
      const { o, player, press, run, heard } = play('evidence', { map });
      press(o.cameraThing);
      assert.equal(player.inventory.current, 'camera');
      for (const anomaly of o.anomalies) {
        press(lockedExit(o));
        assert.equal(o.canEscape(), false);
        heard.length = 0;
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          Object.assign(player, { x: anomaly.x, z: anomaly.z, yaw });
          o.handleUse();
          run(Math.max(1.1, logic.EVIDENCE_FLASH_COOLDOWN + 0.2));
          if (anomaly.taken) break;
        }
        assert.ok(anomaly.taken, 'each anomaly can be photographed');
        assert.ok(heard.some((noise) => noise.loudness === logic.EVIDENCE_FLASH_NOISE), 'the flash is loud');
      }
      assert.equal(o.hudState().photos, logic.EVIDENCE_NEEDED);
      press(lockedExit(o));
      assert.equal(o.canEscape(), true);
    });

    it('beacons: by waiting for the helicopter, or by reaching extraction', () => {
      for (const way of ['wait', 'extract']) {
        const { game, o, goTo, hold, run } = play('beacons', { map });
        goTo(o.extractThing);
        run(1);
        assert.equal(game.mode, 'playing', 'extraction does nothing before the fires');
        for (const beacon of o.beaconThings) {
          assert.equal(o.waitStarted, false);
          hold(beacon, logic.BEACONS_HOLD + 0.2);
          assert.equal(beacon.taken, true);
        }
        if (way === 'extract') goTo(o.extractThing);
        else {
          run(logic.BEACONS_RESCUE_WAIT - 2);
          assert.equal(game.mode, 'playing');
        }
        run(way === 'extract' ? 0.1 : 3);
        assert.equal(game.mode, 'escaped', way);
        assert.equal(o.ending(true)[0], way === 'extract' ? 'You reached extraction' : 'The helicopter came');
      }
    });

    it('supply: by delivering four, one at a time', () => {
      const { o, press, has } = play('supply', { map });
      press(o.medicineThings[0]);
      press(o.medicineThings[1]);
      assert.equal(has('medicine'), 1);
      assert.ok(!o.medicineThings[1].taken);
      press(o.dropThing);
      for (const medicine of o.medicineThings.slice(1)) {
        press(lockedExit(o));
        assert.equal(o.canEscape(), false);
        press(medicine);
        press(o.dropThing);
      }
      press(lockedExit(o));
      assert.equal(o.canEscape(), true);
    });

    it('lockdown: by setting both panels and forcing the door', () => {
      const { o, press, hold } = play('lockdown', { map });
      const switches = (panel) => o.things.filter((thing) => thing.breaker === panel);
      hold(o.blastThing, logic.LOCKDOWN_BLAST_HOLD + 1);
      assert.equal(o.doorOpen, false, 'no power yet');
      o.breakers.forEach((breaker, panel) => {
        press(switches(panel)[0]);
        assert.equal(breaker.progress, 0, 'the first press only reads the order');
        press(switches(panel)[breaker.order[0]]);
        press(switches(panel)[breaker.order[2]]);
        assert.equal(breaker.progress, 0, 'a wrong switch starts again');
        for (const number of breaker.order) press(switches(panel)[number]);
        assert.equal(breaker.solved, true);
      });
      hold(o.blastThing, logic.LOCKDOWN_BLAST_HOLD - 0.5);
      assert.equal(o.canEscape(), false);
      hold(o.blastThing, 1);
      assert.equal(o.canEscape(), true);
    });
  });
}

describe('losing', () => {
  for (const mission of ['dawn', 'getaway', 'evidence', 'beacons', 'lockdown']) {
    it(`${mission}: by getting caught`, () => losesTo(play(mission)));
  }

  it('dawn: by getting caught a moment before sunrise', () => {
    const run = play('dawn');
    run.run(run.o.dawnDuration - 0.5);
    losesTo(run);
    run.run(5);
    assert.equal(run.o.dawnWon, false);
  });

  it('supply: by getting caught with no checkpoint', () => {
    const run = play('supply');
    run.goTo(run.o.medicineThings[0]);
    losesTo(run);
  });

  it('supply: a delivery gives one second chance, and what was carried goes back', () => {
    const run = play('supply');
    const { game, o, player, press, has } = run;
    press(o.medicineThings[0]);
    press(o.dropThing);
    press(o.medicineThings[1]);
    game.caught('chase');
    assert.equal(game.mode, 'playing');
    assert.ok(o.protects(player), 'back in the safe room');
    assert.equal(o.delivered, 1);
    run.run(0.1);
    assert.equal(has('medicine'), 0);
    assert.ok(!o.medicineThings[1].taken);
    run.goTo(o.medicineThings[1]);
    losesTo(run);
  });
});

describe('rules worth keeping', () => {
  it('dawn: gets angrier, and draws the monster more often', () => {
    const { o, monster, heard, run } = play('dawn');
    assert.ok(o.dawnDuration >= logic.DAWN_SECONDS_MIN && o.dawnDuration <= logic.DAWN_SECONDS_MAX);
    run(o.dawnDuration / 2);
    const early = [heard.length, monster.anger];
    run(o.dawnDuration / 2 - 5);
    assert.ok(monster.anger > early[1] && monster.anger > 0.9);
    assert.ok(heard.length - early[0] > early[0]);
  });

  it('evidence: the flash freezes something that must be watched, but not through a wall', () => {
    const { o, level, monster, player, press, run } = play('evidence', { kind: 'still' });
    press(o.cameraThing);
    const near = level.floor.find((cell) => between(cell, player) > 2 && between(cell, player) < 8 && level.canSee(player.x, player.z, cell.x, cell.z));
    Object.assign(monster, { x: near.x, z: near.z, pinned: 0 });
    o.handleUse();
    assert.ok(monster.pinned > 0);
    const hidden = level.floor.find((cell) => between(cell, player) < 11 && !level.canSee(player.x, player.z, cell.x, cell.z));
    Object.assign(monster, { x: hidden.x, z: hidden.z, pinned: 0 });
    run(1.1);
    o.handleUse();
    assert.equal(monster.pinned, 0);
  });

  it('evidence: something behind you is not in the picture', () => {
    const { o, level, player, press } = play('evidence');
    press(o.cameraThing);
    const [anomaly] = o.anomalies;
    const spot = level.floor.find((cell) => between(cell, anomaly) > 1.5 && between(cell, anomaly) < 5 && level.canSee(cell.x, cell.z, anomaly.x, anomaly.z));
    Object.assign(player, { x: spot.x, z: spot.z, yaw: Math.atan2(anomaly.x - spot.x, anomaly.z - spot.z) });
    o.handleUse();
    assert.ok(!anomaly.taken);
    player.yaw += Math.PI;
    o.time += 2;
    o.handleUse();
    assert.ok(anomaly.taken);
  });

  it('mission items never run out: one that disappears with its carrier comes back', () => {
    const { o, player, press, run } = play('getaway');
    press(o.keysThing);
    run(0.1);
    assert.ok(o.keysThing.taken);
    player.inventory.reset();
    run(0.1);
    assert.ok(!o.keysThing.taken);
    assert.ok(offered(o, 'carkeys'));
  });
});

describe('the safe room keeps every monster out', () => {
  for (const [id, map] of Object.entries(ALL_MAPS)) {
    for (const kind of Object.keys(KINDS)) {
      it(`${id}, ${kind}`, () => {
        const { game, level, o, monster, player } = play('supply', { map, kind });
        Object.assign(player, {
          x: o.safeRoom.cell.x, z: o.safeRoom.cell.z, isStill: false, fidget: 500,
          // Hiding in the safe room — don’t freeze the Still One through a window or doorway.
          flashlightOn: kind !== 'still',
        });
        const visited = new Set();
        for (let t = 0; t < 240; t += DT) {
          if (Math.floor(t) % 6 === 0 && Math.floor(t) !== Math.floor(t - DT)) game.makeNoise(player.x, player.z, 35);
          game.camera.position.set(player.x, 1.65, player.z);
          // Still One only patrols while unwatched. Face away so lamp LOS from the
          // safe room does not freeze it for the whole run (flaky on open maps).
          if (kind === 'still') {
            player.yaw = Math.atan2(monster.x - player.x, monster.z - player.z) + Math.PI;
            game.camera.rotation.set(0, player.yaw, 0);
            game.camera.updateMatrixWorld(true);
          }
          o.beforeMonster();
          monster.update(DT, player);
          o.afterMonster();
          assert.equal(level.sealed, null);
          assert.equal(game.mode, 'playing', 'nobody is caught inside');
          if (!monster.throughWalls) assert.ok(!o.protects(monster), `inside at ${t.toFixed(1)} s`);
          visited.add(level.cellAt(monster.x, monster.z));
        }
        assert.ok(visited.size > 4, 'it still gets about');
      });
    }
  }
});

describe('anchors', () => {
  it('every mission says what it needs', () => {
    assert.deepEqual(Object.keys(MODE_ANCHOR_NEEDS).sort(), MISSIONS.map(({ id }) => id).sort());
    assert.equal(MISSIONS.length, 10);
  });

  for (const [id, map] of Object.entries(ALL_MAPS)) {
    it(`${id}: everything can be reached, and nothing shares a spot`, () => {
      const level = new Level(map);
      const reachable = walkDistances(level, level.find('S')[0]);
      for (const { id: mission } of MISSIONS) {
        const anchors = resolveModeAnchors(level, mission);
        const spots = [];
        for (const { key, count } of MODE_ANCHOR_NEEDS[mission]) {
          const cells = key === 'safeRoom' ? [anchors.safeRoom.cell] : [anchors[key]].flat();
          assert.equal(cells.length, count, `${mission}.${key}`);
          spots.push(...cells);
        }
        for (const cell of spots) assert.ok(reachable.has(cell), `${mission} at ${cell.row},${cell.col}`);
        assert.equal(new Set(spots).size, spots.length, mission);
      }
      assert.ok(walkDistances(level, exitApproach(level)).get(besideExit(level)) <= 5, 'the car is by the exit');
      assert.equal(splitsFloor(level, resolveSafeRoom(level).cells), false, 'the safe room cuts nothing off');
    });
  }

  it('a map can place anything, by cell or by position, and leave out the rest', () => {
    const plain = new Level(MAPS.school);
    const [a, b, c, d, e] = plain.floor.filter((cell) => cell.char === '.').filter((_, i) => i % 9 === 0);
    const level = new Level({
      ...MAPS.school,
      anchors: {
        getaway: { vehicle: [a.row, a.col], fuel: [{ row: b.row, col: b.col }] },
        supply: { safeRoom: { cell: { x: c.x, z: c.z }, radius: 1 } },
        rescue: { survivor: [d.row, d.col] },
        lockdown: { blastDoor: [e.row, e.col] },
      },
    });
    const at = (cell) => [cell.row, cell.col];
    const getaway = resolveModeAnchors(level, 'getaway');
    assert.deepEqual([at(getaway.vehicle), at(getaway.fuel[0])], [at(a), at(b)]);
    assert.ok(getaway.fuel[1] && getaway.keys, 'the rest is filled in');
    assert.deepEqual(at(resolveSafeRoom(level).cell), at(c));
    const { o } = play('rescue', { map: level.map });
    assert.deepEqual([o.survivor.x, o.survivor.z], [d.x, d.z], 'the older missions use them too');
    assert.deepEqual([play('lockdown', { map: level.map }).o.blastThing].map(({ x, z }) => [x, z]), [[e.x, e.z]]);
  });

  it('the original building can have them too', () => {
    const base = MAPS.original;
    const sample = new Level(base).floor.find((spot) => spot.char === '.');
    const level = new Level({
      ...base,
      anchors: { ...base.anchors, getaway: { ...(base.anchors?.getaway ?? {}), keys: [sample.row, sample.col] } },
    });
    const keys = resolveModeAnchors(level, 'getaway').keys;
    assert.equal(keys.row, sample.row);
    assert.equal(keys.col, sample.col);
  });
});
