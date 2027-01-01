// Floor-gate mini games: assignment, each game's win condition, and connectors that stay shut until the station is solved.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { Level } = await import('../src/level.js');
const { GENERATORS } = await import('../src/maps/gen/index.js');
const { fromFloor } = await import('../src/maps/gen/floors.js');
const { assignMiniGames, FloorGates, GAMES } = await import('../src/minigames/index.js');

function fakeGame(map) {
  const level = new Level(map);
  const game = {
    level,
    player: { x: level.find('S')[0].x, z: level.find('S')[0].z, isStill: true, lungs: 1, velocity: { x: 0, z: 0 } },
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

test('each unlock station gets one fitting mini game, and the same seed picks the same games', () => {
  const map = GENERATORS.hospital(3);
  assignMiniGames(map, 3);
  const first = map.miniGameStations.filter((s) => s.serves.purpose === 'unlock').map((s) => s.miniGames.join());
  assert.ok(first.length >= 1);
  assert.ok(first.every((id) => id in GAMES));
  assignMiniGames(map, 3);
  assert.deepEqual(map.miniGameStations.filter((s) => s.serves.purpose === 'unlock').map((s) => s.miniGames.join()), first);
  const again = GENERATORS.hospital(3);
  assignMiniGames(again, 3);
  assert.deepEqual(again.miniGameStations.filter((s) => s.serves.purpose === 'unlock').map((s) => s.miniGames.join()), first);
});

test('gas stairwell is only chosen where the floor can hold gas', () => {
  for (const id of Object.keys(GENERATORS)) {
    const map = GENERATORS[id](2);
    assignMiniGames(map, 2);
    for (const station of map.miniGameStations) {
      if (station.miniGames[0] === 'gasStairwell') assert.equal(GAMES.gasStairwell.fits(map, station.floor), true, id);
    }
  }
});

test('a gated connector stays shut until its station is solved, then opens', () => {
  const map = GENERATORS.school(4);
  const game = fakeGame(map);
  game.gates.start(4);
  const run = game.gates.runs[0];
  const shut = game.gates.shutFor(run.station);
  assert.ok(shut.length > 0, 'the gate has cells to close');
  assert.equal(game.level.blocksMovement(shut[0]), true);
  const [row, col] = fromFloor(map, { floor: run.station.serves.floor, cell: map.floors[run.station.serves.floor].grid ? [1, 1] : [1, 1] });
  void row; void col;
  game.gates.solve(run);
  assert.equal(run.solved, true);
  assert.equal(game.level.blocksMovement(shut[0]), false);
});

test('each mini game can be finished', () => {
  const map = GENERATORS.hospital(5);
  const game = fakeGame(map);
  game.gates.start(5);
  for (const run of game.gates.runs) {
    const ctx = { gates: game.gates, station: run.station, game };
    if (run.id === 'redLight') {
      run.state.crossed = true;
      assert.equal(run.spec.update(run.state, 0.1, ctx), true);
    } else if (run.id === 'crankLift') {
      assert.equal(run.spec.hold(run.state, 8, ctx, game.player), true);
    } else if (run.id === 'wallCode') {
      assert.equal(run.spec.solve(run.state), true);
    } else if (run.id === 'chimes') {
      let done = false;
      for (const index of run.state.order) done = run.spec.ring(run.state, index, ctx);
      assert.equal(done, true);
    } else if (run.id === 'carryFlame') {
      for (const brazier of run.state.braziers) brazier.lit = true;
      assert.equal(run.spec.update(run.state, 0.1, ctx), true);
    } else if (run.id === 'barricade') {
      let done = false;
      for (let i = 0; i < 6; i++) done = run.spec.hold(run.state, 0.7, ctx, game.player);
      assert.equal(done, true);
    } else if (run.id === 'gasStairwell') {
      run.state.reached = true;
      assert.equal(run.spec.update(run.state, 0.1, ctx), true);
    } else if (run.id === 'twoPlates') {
      game.player.x = run.state.plates[0].x;
      game.player.z = run.state.plates[0].z;
      run.state.crate.x = run.state.plates[1].x;
      run.state.crate.z = run.state.plates[1].z;
      assert.equal(run.spec.update(run.state, 3, ctx), true);
    } else {
      assert.fail(`no finish for ${run.id}`);
    }
  }
});

test('a guest copy of the gates opens when the host snapshot says the station is solved', () => {
  const map = GENERATORS.original(6);
  const host = fakeGame(map);
  host.gates.start(6);
  const guestMap = GENERATORS.original(6);
  const guest = fakeGame(guestMap);
  guest.gates.start(6);
  const shut = guest.gates.shutFor(guest.gates.runs[0].station)[0];
  assert.equal(guest.level.blocksMovement(shut), true);
  host.gates.solve(host.gates.runs[0]);
  guest.gates.applySnapshot(host.gates.snapshot());
  assert.equal(guest.gates.runs[0].solved, true);
  assert.equal(guest.level.blocksMovement(shut), false);
});
