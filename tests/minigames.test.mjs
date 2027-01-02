// Floor-gate mini games: assignment, each game's win condition, and connectors that stay shut until the station is solved.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
const { loadObjectiveModels } = await import('../src/minigames/objectiveModels.js');
const warn = console.warn;
console.warn = (...args) => { if (!String(args[0]).includes("Couldn't load texture blob")) warn(...args); };
await loadObjectiveModels();
console.warn = warn;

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


function listenToChimes(game, run) {
  const heard = [];
  const oldAudio = game.audio;
  game.audio = game.audio ?? {};
  const current = game.audio;
  current.tone = (opts) => {
    const index = run.state.bells.findIndex((b) => b.x === opts.at?.x && b.z === opts.at?.z);
    if (index >= 0 && opts.type === 'sine' && opts.duration === 1.1) heard.push({ index, time });
  };
  let time = 0;
  let elapsed = 0;
  let swung = false;
  const messages = [];
  const oldHud = game.hud;
  game.hud = { say(text) { messages.push(text); } };
  try {
    if (!run.state.demo.playing) {
      const center = game.level.at(...run.station.grid);
      game.player.x = center.x;
      game.player.z = center.z;
    }
    do {
      game.gates.update(1 / 30);
      elapsed += 1 / 30;
      time = elapsed;
      game.gates.poseFigures(1 / 30);
      if (run.state.bells.some((b) => b.ringing && Math.abs(b.mesh.userData?.nodes?.bell?.rotation.z ?? 0) > 0.01)) swung = true;
    } while (run.state.demo.playing && elapsed < 10);
  } finally {
    game.audio = oldAudio;
    game.hud = oldHud;
  }
  return { order: heard.map((h) => h.index), times: heard.map((h) => h.time), swung, messages };
}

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
      const learned = listenToChimes(game, run);
      assert.equal(learned.order.length, run.state.bells.length > 5 ? 5 : run.state.bells.length);
      let done = false;
      for (const index of learned.order) {
        const bell = game.gates.interactables().find((t) => t.run === run && t.role === 'bell' && t.slot === index);
        game.gates.interact(bell, game.player);
        done = run.solved;
      }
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

test('chimes reveal their order, block input during playback, and replay after a wrong ring or returning', () => {
  const map = GENERATORS.school(6);
  const game = fakeGame(map);
  game.gates.start(6);
  const run = game.gates.runs.find((r) => r.id === 'chimes');
  assert.ok(run, 'school seed 6 has chimes');
  game.gates.openFloors.add(run.station.floor);
  const guestGame = fakeGame(GENERATORS.school(6));
  guestGame.gates.start(6);
  const guestRun = guestGame.gates.runs.find((r) => r.station.id === run.station.id);
  guestGame.coop = { active: true, isHost: false, remotes: new Map() };

  const noises = [];
  game.makeNoise = (x, z, loudness) => noises.push({ x, z, loudness });
  const center = game.level.at(...run.station.grid);
  const far = () => { game.player.x = 100000; game.player.z = 100000; };
  far();
  game.gates.update(1);
  assert.equal(run.state.demo.play, 0);

  const tick = () => {
    game.gates.update(1 / 30);
    game.gates.poseFigures(1 / 30);
    guestGame.gates.applySnapshot(JSON.parse(JSON.stringify(game.gates.snapshot())));
    guestGame.gates.update(1 / 30);
    guestGame.gates.poseFigures(1 / 30);
  };
  game.player.x = center.x;
  game.player.z = center.z;
  const learned = [];
  const seen = new Set();
  let blocked = false;
  const guestSounds = [];
  guestGame.audio = { tone(opts) { if (opts.duration === 1.1) guestSounds.push(opts.at); } };
  let time = 0;
  const times = [];
  for (let i = 0; i < 300; i++) {
    tick();
    time += 1 / 30;
    for (const bell of guestRun.state.bells) {
      if (bell.ringSeq && !seen.has(bell.ringSeq)) {
        seen.add(bell.ringSeq);
        learned.push(bell.i);
        times.push(time);
      }
    }
    if (run.state.demo.playing && !blocked) {
      const piece = game.gates.interactables().find((t) => t.run === run && t.role === 'bell' && t.slot === run.state.order[0]);
      game.gates.interact(piece, game.player);
      assert.equal(run.state.step, 0);
      assert.equal(game.gates.prompt(piece), 'Listen to the bells…');
      blocked = true;
    }
    if (i > 0 && !run.state.demo.playing) break;
  }
  assert.equal(blocked, true);
  assert.deepEqual(learned, run.state.order);
  assert.equal(times.length, run.state.order.length);
  for (let i = 1; i < times.length; i++) assert.ok(Math.abs(times[i] - times[i - 1] - 0.8) < 0.07);
  assert.deepEqual(noises, learned.map((i) => ({ x: run.state.bells[i].x, z: run.state.bells[i].z, loudness: 28 })));
  assert.deepEqual(guestSounds, learned.map((i) => ({ x: run.state.bells[i].x, z: run.state.bells[i].z })));

  const ring = (slot) => game.gates.interact(game.gates.interactables().find((t) => t.run === run && t.role === 'bell' && t.slot === slot), game.player);
  const finish = () => {
    const order = [];
    let last = run.state.ringSeq;
    for (let i = 0; i < 300; i++) {
      tick();
      for (const { seq, index } of run.state.ringLog) if (seq > last) { order.push(index); last = seq; }
      if (!run.state.demo.playing) break;
    }
    return order;
  };

  ring(learned[0]);
  assert.equal(run.state.step, 1);
  ring(learned[0]);
  assert.equal(run.state.step, 0);
  assert.equal(run.state.demo.playing, true);
  assert.deepEqual(finish(), learned);

  far(); tick();
  game.player.x = center.x; game.player.z = center.z; tick();
  assert.equal(run.state.demo.play, 2, 'returning during the cooldown does not replay');

  far(); tick();
  for (let i = 0; i < 30 * 11; i++) tick();
  assert.equal(run.state.demo.play, 2, 'staying away does not replay');
  game.player.x = center.x; game.player.z = center.z; tick();
  assert.equal(run.state.demo.play, 3, 'returning after the cooldown replays');
  assert.deepEqual(finish(), learned);

  for (const slot of learned) ring(slot);
  assert.equal(run.solved, true);
});
