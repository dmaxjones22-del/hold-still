// Drives every floor-gate mini game through its real interact/hold/update/ring API across 600 map seeds
// (20 maps x 30 seeds) and verifies every single station is reachable, solvable, and opens its gated connector.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { Level } = await import('../src/level.js');
const { GENERATORS } = await import('../src/maps/gen/index.js');
const { FloorGates, GAMES } = await import('../src/minigames/index.js');

function fakeGame(map) {
  const level = new Level(map);
  const start = level.find('S')[0];
  const game = {
    level,
    player: { x: start.x, z: start.z, isStill: true, flashlightOn: true, battery: 1, lungs: 1, health: 1, holdingBreath: false, velocity: { x: 0, z: 0 }, downed: false, locker: null },
    world: { group: { add() {} }, place(object) { return object; } },
    scene: { add() {} },
    hud: { say() {} },
    makeNoise() {},
    bindInteractables() {},
    coop: null,
  };
  game.gates = new FloorGates(game);
  return game;
}

function reachable(level, from) {
  const key = (c) => `${c.row},${c.col}`;
  const seen = new Set([key(from)]);
  const q = [from];
  while (q.length) {
    const c = q.pop();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = level.step(c, dr, dc);
      if (!n || seen.has(key(n))) continue;
      if (level.blocksMovement(n) && n.char !== 'X') continue;
      seen.add(key(n));
      q.push(n);
    }
  }
  return seen;
}

function solveWithRealApi(game, run) {
  const { gates, level, player } = game;
  const pieces = () => gates.interactables().filter((t) => t.run === run);
  const id = run.id;

  if (id === 'crankLift') {
    const st = pieces().find((t) => t.role === 'station');
    assert.ok(st, 'crankLift station interactable missing');
    assert.equal(gates.holding(st), true, 'crankLift must be holdable');
    for (let i = 0; i < 30 * 10 && !run.solved; i++) gates.hold(st, 1 / 30, player);
  } else if (id === 'barricade') {
    const st = pieces().find((t) => t.role === 'station');
    assert.ok(st, 'barricade station interactable missing');
    assert.equal(gates.holding(st), true, 'barricade must be holdable');
    for (let i = 0; i < 30 * 6 && !run.solved; i++) gates.hold(st, 1 / 30, player);
  } else if (id === 'wallCode') {
    const st = pieces().find((t) => t.role === 'station');
    assert.ok(st, 'wallCode station interactable missing');
    player.flashlightOn = true;
    for (const mark of run.state.marks) {
      player.x = mark.x;
      player.z = mark.z;
      gates.update(1 / 30);
    }
    assert.ok(run.state.marks.every((m) => m.seen), 'wallCode marks must reveal in flashlight');
    for (let i = 0; i < 5 && !run.solved; i++) gates.interact(st, player);
  } else if (id === 'chimes') {
    const bells = pieces().filter((t) => t.role === 'bell');
    assert.ok(bells.length >= 4, 'chimes needs >=4 bells');
    // Solve by trial and error (without peeking at state.order) to verify a real player can deduce it.
    const known = [];
    let tries = 0;
    while (!run.solved && tries < 40) {
      let found = false;
      for (const bell of bells) {
        if (known.includes(bell.slot)) continue;
        tries++;
        if (run.state.step === 0) {
          for (const slot of known) gates.interact(bells.find((b) => b.slot === slot), player);
        }
        gates.interact(bell, player);
        if (run.solved || run.state.step === known.length + 1) {
          known.push(bell.slot);
          found = true;
          break;
        }
      }
      assert.ok(found, 'chimes trial-and-error solver got stuck');
    }
  } else if (id === 'carryFlame') {
    const source = pieces().find((t) => t.role === 'source');
    const braziers = pieces().filter((t) => t.role === 'brazier');
    assert.ok(source && braziers.length === 3, 'carryFlame needs source + 3 braziers');
    player.isStill = true;
    player.velocity = { x: 0, z: 0 };
    for (const b of braziers) {
      gates.interact(source, player);
      assert.equal(run.state.carrying, true, 'must pick up flame from source');
      gates.update(1 / 30);
      gates.interact(b, player);
    }
  } else if (id === 'twoPlates') {
    const crate = pieces().find((t) => t.role === 'crate');
    assert.ok(crate, 'twoPlates crate missing');
    gates.interact(crate, player);
    player.x = run.state.plates[1].x;
    player.z = run.state.plates[1].z;
    for (let i = 0; i < 30 * 4 && !run.solved; i++) gates.update(1 / 30);
  } else if (id === 'redLight') {
    const end = level.at(...run.station.lane.end.grid);
    player.x = end.x;
    player.z = end.z;
    player.isStill = true;
    for (let i = 0; i < 10 && !run.solved; i++) gates.update(1 / 30);
  } else if (id === 'gasStairwell') {
    const end = level.at(...run.station.lane.end.grid);
    player.x = end.x;
    player.z = end.z;
    player.holdingBreath = true;
    for (let i = 0; i < 10 && !run.solved; i++) gates.update(1 / 30);
  } else {
    assert.fail(`unknown minigame ${id}`);
  }
}

test('all 8 floor-gate mini games are reachable and beatable across 600 map seeds (20 maps x 30 seeds)', () => {
  const counts = Object.fromEntries(Object.keys(GAMES).map((id) => [id, { tested: 0, passed: 0 }]));
  let totalMaps = 0;
  let totalRuns = 0;

  for (const mapId of Object.keys(GENERATORS)) {
    for (let seed = 1; seed <= 30; seed++) {
      totalMaps++;
      const map = GENERATORS[mapId](seed);
      const game = fakeGame(map);
      game.gates.start(seed);
      const startCell = game.level.find('S')[0];

      for (const run of game.gates.runs) {
        totalRuns++;
        counts[run.id].tested++;
        const shut = game.gates.shutFor(run.station);
        assert.ok(shut.length > 0, `${mapId}/${seed} ${run.id}: has shut cells`);
        assert.ok(shut.every((c) => game.level.blocksMovement(c)), `${mapId}/${seed} ${run.id}: starts shut`);

        // Every interactable and goal for this station must be reachable before solving it.
        const seen = reachable(game.level, startCell);
        const okSpot = (x, z) => {
          const c = game.level.cellAt(x, z);
          return c && seen.has(`${c.row},${c.col}`);
        };
        for (const t of game.gates.interactables().filter((x) => x.run === run)) {
          assert.ok(okSpot(t.x, t.z), `${mapId}/${seed} ${run.id}: ${t.role} unreachable`);
        }
        if (run.id === 'redLight' || run.id === 'gasStairwell') {
          const end = game.level.at(...run.station.lane.end.grid);
          assert.ok(seen.has(`${end.row},${end.col}`), `${mapId}/${seed} ${run.id}: lane end unreachable`);
        }
        if (run.id === 'twoPlates') {
          for (const p of run.state.plates) assert.ok(okSpot(p.x, p.z), `${mapId}/${seed} twoPlates: plate unreachable`);
        }

        solveWithRealApi(game, run);
        assert.equal(run.solved, true, `${mapId}/${seed} ${run.id}: did not solve`);
        const stillGated = new Set();
        for (const other of game.gates.runs) if (!other.solved) for (const c of game.gates.shutFor(other.station)) stillGated.add(c);
        const expectedOpen = shut.filter((c) => !stillGated.has(c));
        assert.ok(expectedOpen.length > 0, `${mapId}/${seed} ${run.id}: at least one connector cell must open`);
        assert.ok(expectedOpen.every((c) => !game.level.blocksMovement(c)), `${mapId}/${seed} ${run.id}: shut cells did not open`);
        assert.ok(game.gates.openFloors.has(run.station.serves.floor), `${mapId}/${seed} ${run.id}: served floor not opened`);
        counts[run.id].passed++;
      }
    }
  }

  for (const [id, c] of Object.entries(counts)) {
    assert.ok(c.tested > 0, `minigame ${id} was never tested`);
    assert.equal(c.passed, c.tested, `minigame ${id} had failures`);
  }
  console.log(`Verified ${totalMaps} map seeds, ${totalRuns} floor gates:`, JSON.stringify(counts));
});
