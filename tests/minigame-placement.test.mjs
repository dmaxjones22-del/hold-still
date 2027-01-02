// Mini-game props sit on real surfaces: nothing floats, wall pieces hang on a wall face at least as wide as the piece,
// and nothing overlaps furniture or a door swing. Checked on every map over several seeds, with the furniture and doors
// from the furniture fix applied the same way the game applies them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
const warn = console.warn;
console.warn = () => {};
const { loadObjectiveModels } = await import('../src/minigames/objectiveModels.js');
await loadObjectiveModels();
console.warn = warn;

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { GENERATORS } = await import('../src/maps/gen/index.js');
const { FloorGates } = await import('../src/minigames/index.js');
const { planMapFurniture } = await import('../src/furniture/place.js');
const { planMapDoors, applyDoorColliders } = await import('../src/furniture/doors.js');
const { markReservedGameplay } = await import('../src/furniture/reserved.js');

const catalog = JSON.parse(readFileSync(new URL('../assets/models/furniture/furniture.json', import.meta.url), 'utf8'));
const SEEDS = [1, 2, 3, 4, 7];
const WALL = new Set(['crank', 'keypad', 'bell', 'vent', 'digit']);
const FLOOR = new Set(['brazier', 'plate', 'crate', 'shutter_crank']);
const WIDTH = { crank: 0.44, keypad: 0.28, bell: 0.434, vent: 0.7, digit: 0.5 };

function furnish(level) {
  const storeys = level.storeys ? level.storeys.map((s) => new Level(s.map)) : [level];
  storeys.forEach((sLevel, i) => markReservedGameplay(level, sLevel, i));
  const furniture = [];
  storeys.forEach((sLevel, i) => {
    const doors = planMapDoors(sLevel);
    for (const plan of doors.values()) plan.hasLeaf = plan.kind === 'swing';
    applyDoorColliders(sLevel, doors);
    const offset = level.storeys && sLevel !== level ? i * level.map.stride : 0;
    for (const item of planMapFurniture(sLevel, catalog, { doorPlans: doors })) {
      const dest = level.at(item.row, item.col + offset);
      if (!dest) continue;
      if (item.solid && item.box) { dest.furnitureSolid = true; dest.box = item.box; }
      if (item.box) furniture.push({ id: item.id, rect: [dest.x + item.box[0], dest.z + item.box[1], dest.x + item.box[2], dest.z + item.box[3]] });
    }
    for (const cell of sLevel.cells) {
      const dest = level.at(cell.row, cell.col + offset);
      if (dest && cell.solidBoxes?.length) dest.solidBoxes = [...(dest.solidBoxes ?? []), ...cell.solidBoxes];
      if (dest && cell.doorSweeps?.length && dest !== cell) dest.doorSweeps = [...(dest.doorSweeps ?? []), ...cell.doorSweeps];
    }
  });
  return furniture;
}

function fakeGame(level) {
  const game = {
    level,
    player: { x: 0, z: 0, isStill: true, lungs: 1, velocity: { x: 0, z: 0 } },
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

const overlaps = (a, b, eps = 0.02) => a[0] < b[2] - eps && a[2] > b[0] + eps && a[1] < b[3] - eps && a[3] > b[1] + eps;

function setup(mapId, seed) {
  const level = new Level(GENERATORS[mapId](seed));
  const furniture = furnish(level);
  const game = fakeGame(level);
  game.gates.start(seed);
  return { level, furniture, gates: game.gates };
}

test('mini-game props rest on a surface, wall pieces hang on a wide enough wall, and nothing overlaps furniture', () => {
  const problems = [];
  let checked = 0;
  const box = new THREE.Box3();
  for (const mapId of Object.keys(GENERATORS)) for (const seed of SEEDS) {
    const { level, furniture, gates } = setup(mapId, seed);
    const where = (run, p) => `${mapId} seed ${seed} ${run.id} ${p.userData.objectiveProp}`;
    for (const run of gates.runs) {
      for (const p of run.state.props ?? []) {
        const kind = p.userData.objectiveProp;
        checked++;
        box.setFromObject(p);
        const rect = [box.min.x, box.min.z, box.max.x, box.max.z];
        const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
        if (p.userData.unmounted) problems.push(`${where(run, p)} found no wall`);

        if (FLOOR.has(kind) || kind === 'plank') {
          const gap = box.min.y - level.heightAt(cx, cz);
          // Boards are stacked, so only the lowest board has to touch the floor; it is checked below.
          if (kind !== 'plank' && gap > 0.05) problems.push(`${where(run, p)} floats ${gap.toFixed(3)} m`);
        }

        if (WALL.has(kind)) {
          const side = p.userData.wallSide;
          const model = p.userData.decal ?? p.children[0];
          if (!side || !model) { problems.push(`${where(run, p)} is not mounted on a wall`); continue; }
          const nx = Math.sin(side.yaw), nz = Math.cos(side.yaw);
          const bx = p.position.x + model.position.x, bz = p.position.z + model.position.z;
          const wall = level.cellAt(bx - nx * 0.06, bz - nz * 0.06);
          const front = level.cellAt(bx + nx * 0.3, bz + nz * 0.3);
          if (wall?.char !== '#') { problems.push(`${where(run, p)} hangs on ${wall?.char ?? 'nothing'}, not a wall`); continue; }
          if (!front || level.blocksMovement(front)) problems.push(`${where(run, p)} does not face walkable floor`);
          const face = nx !== 0 ? (nx > 0 ? wall.x + 1 : wall.x - 1) : (nz > 0 ? wall.z + 1 : wall.z - 1);
          const gap = ((nx !== 0 ? bx : bz) - face) * (nx !== 0 ? nx : nz);
          if (gap > 0.05 || gap < -0.02) problems.push(`${where(run, p)} is ${gap.toFixed(3)} m off its wall`);
          // Face width: a '#' cell is a full 2 m face unless a fitted box narrows it.
          let width = 2;
          if (wall.box) width = nx !== 0 ? wall.box[3] - wall.box[1] : wall.box[2] - wall.box[0];
          if (width < WIDTH[kind]) problems.push(`${where(run, p)} hangs on a ${width.toFixed(2)} m face, narrower than the ${WIDTH[kind]} m piece`);
        }

        if (kind === 'plank' && run.state.props[0] === p) {
          const cell = level.cellAt(p.position.x, p.position.z);
          if (cell?.char !== '+') problems.push(`${where(run, p)} is not in a doorway (${cell?.char})`);
          const gap = box.min.y - level.heightAt(p.position.x, p.position.z);
          if (gap > 0.05) problems.push(`${where(run, p)} floats ${gap.toFixed(3)} m`);
        }

        for (const f of furniture) {
          if (overlaps(rect, f.rect)) problems.push(`${where(run, p)} overlaps furniture ${f.id}`);
        }
        const cell = level.cellAt(cx, cz);
        if (cell) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const n = level.at(cell.row + dr, cell.col + dc);
          if (kind !== 'plank') for (const b of n?.doorSweeps ?? []) {
            if (overlaps(rect, [n.x + b[0], n.z + b[1], n.x + b[2], n.z + b[3]])) problems.push(where(run, p) + ' overlaps the full swing of an interactive door');
          }
          for (const b of n?.solidBoxes ?? []) {
            if (overlaps(rect, [n.x + b[0], n.z + b[1], n.x + b[2], n.z + b[3]])) problems.push(`${where(run, p)} overlaps a door frame or swing`);
          }
        }
      }
    }
  }
  assert.ok(checked > 100, `checked ${checked} props`);
  assert.deepEqual(problems, []);
});

test('snapped props are deterministic and interaction targets stay with the visuals', () => {
  for (const mapId of ['hospital', 'school', 'lodge', 'forest']) for (const seed of [3, 4]) {
    const a = setup(mapId, seed), b = setup(mapId, seed);
    const spots = (gates) => gates.runs.flatMap((run) => (run.state.props ?? []).map((p) => [p.position.x, p.position.y, p.position.z].map((v) => +v.toFixed(4)).join(',')));
    assert.deepEqual(spots(a.gates), spots(b.gates), `${mapId} ${seed}`);
    for (const run of a.gates.runs) {
      const things = a.gates.interactables().filter((t) => t.run === run);
      for (const t of things) {
        if (t.role === 'bell') {
          const bell = run.state.bells[t.slot];
          assert.ok(Math.hypot(t.x - bell.x, t.z - bell.z) < 1e-6);
        }
        if (t.role === 'digit') {
          const mark = run.state.marks[t.slot];
          assert.ok(Math.hypot(t.x - mark.x, t.z - mark.z) < 1e-6);
        }
        if (t.role === 'station' && ['barricade', 'crankLift', 'wallCode'].includes(run.id) && run.state.at) {
          assert.ok(Math.hypot(t.x - run.state.at.x, t.z - run.state.at.z) < 1e-6, `${mapId} ${run.id} station target`);
          const visual = run.state.props[0];
          assert.ok(Math.hypot(visual.position.x - t.x, visual.position.z - t.z) < 0.05, `${mapId} ${run.id} visual away from target`);
        }
      }
      if (run.id === 'chimes') for (const bell of run.state.bells) assert.ok(Math.hypot(bell.mesh.position.x - bell.x, bell.mesh.position.z - bell.z) < 0.05);
      if (run.id === 'wallCode') run.state.marks.forEach((mark, i) => {
        const decal = run.state.props[i + 1];
        assert.ok(Math.hypot(decal.position.x - mark.x, decal.position.z - mark.z) < 0.05);
      });
    }
  }
});
