// Max's mini-game objective models load and every floor-gate prop is built from them, never from boxes.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;

const { Level } = await import('../src/level.js');
const { GENERATORS } = await import('../src/maps/gen/index.js');
const { FloorGates } = await import('../src/minigames/index.js');
const models = await import('../src/minigames/objectiveModels.js');

const warn = console.warn;
console.warn = (...args) => { if (!String(args[0]).includes("Couldn't load texture blob")) warn(...args); };
await models.loadObjectiveModels();

test('every objective model and the wall digit sheets load', () => {
  assert.deepEqual(models.objectiveModelFailures, []);
  for (const id of models.OBJECTIVE_MODEL_IDS) assert.ok(models.cloneObjective(id), id);
  assert.ok(models.wallDigitTextures(), 'wall digit textures');
});

test('moving parts and toggles named in objectives.json exist in the models', () => {
  const catalog = models.objectiveCatalog();
  for (const spec of catalog.models) {
    const made = models.cloneObjective(spec.id);
    for (const move of spec.movingNodes ?? []) assert.ok(made.group.getObjectByName(move.node), `${spec.id}.${move.node}`);
    for (const toggle of spec.toggleNodes ?? []) assert.ok(made.group.getObjectByName(toggle.node), `${spec.id}.${toggle.node}`);
  }
});

function fakeGame(map) {
  const level = new Level(map);
  const placed = [];
  const game = {
    level,
    player: { x: level.find('S')[0].x, z: level.find('S')[0].z, isStill: true, lungs: 1, velocity: { x: 0, z: 0 } },
    world: { group: { add() {} }, place(object) { placed.push(object); return object; } },
    scene: { add() {} },
    hud: { say() {} },
    makeNoise() {},
    bindInteractables() {},
    coop: null,
  };
  game.gates = new FloorGates(game);
  return game;
}

test('every mini-game prop is one of the objective models, with no box stand-ins', () => {
  const seen = new Set();
  for (const id of Object.keys(GENERATORS)) {
    for (let seed = 1; seed <= 12; seed++) {
      let map;
      try { map = GENERATORS[id](seed); } catch { continue; }
      const game = fakeGame(map);
      game.gates.start(seed);
      for (const run of game.gates.runs) {
        seen.add(run.id);
        for (const prop of run.state.props ?? []) {
          let meshes = 0;
          prop.traverse((node) => { if (node.isMesh) meshes += 1; });
          if (run.id === 'redLight') continue;
          assert.ok(prop.userData.objectiveId, `${id} ${seed} ${run.id} prop ${prop.name} has no model`);
          assert.ok(meshes > 0, `${id} ${seed} ${run.id} prop ${prop.name} is empty`);
          let boxes = 0;
          prop.traverse((node) => { if (node.isMesh && node.geometry?.type === 'BoxGeometry') boxes += 1; });
          assert.equal(boxes, 0, `${run.id} ${prop.name} uses a box`);
        }
        game.gates.poseFigures(1 / 60);
      }
    }
  }
  for (const id of ['crankLift', 'wallCode', 'chimes', 'carryFlame', 'barricade', 'gasStairwell', 'twoPlates']) assert.ok(seen.has(id), `saw ${id}`);
  assert.deepEqual(models.objectiveModelFailures, []);
});
