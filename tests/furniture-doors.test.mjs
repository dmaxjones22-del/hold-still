// Verifies deterministic wall-hugging furniture placement, conflict-free door swings,
// full reachability across all 20 maps & multiple seeds, and player/monster collision against furniture & doors.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { CELL, Level, SIDES } = await import('../src/level.js');
const { GENERATORS } = await import('../src/maps/gen/index.js');
const { applyDoorColliders, isCorridorCell, planMapDoors, roomOwnerMap } = await import('../src/furniture/doors.js');
const { planMapFurniture } = await import('../src/furniture/place.js');
const { reservedGameplayCells, markReservedGameplay } = await import('../src/furniture/reserved.js');
const { soundOcclusion } = await import('../src/occlusion.js');

const catalog = JSON.parse(readFileSync(new URL('../assets/models/furniture/furniture.json', import.meta.url), 'utf8'));
const MAP_IDS = Object.keys(GENERATORS);
const SEEDS = [1, 7, 19, 42];

function rectsOverlap(a, b, eps = 0.02) {
  return a[0] < b[2] - eps && a[2] > b[0] + eps && a[1] < b[3] - eps && a[3] > b[1] + eps;
}

function floodFill(level, start) {
  const seen = new Set([start]);
  const queue = [start];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.step(cell, dr, dc);
      if (!next || next.phantom || level.blocksMovement(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

test('furniture placement: wall-hugging, never in corridors/doorways/stairs/objectives, deterministic, full reachability across all maps & seeds', () => {
  let totalPlaced = 0;
  for (const id of MAP_IDS) {
    for (const seed of SEEDS) {
      const map = GENERATORS[id](seed);
      const level = new Level(map);
      const storeys = level.storeys ? level.storeys.map((s) => new Level(s.map)) : [level];
      const reserved = reservedGameplayCells(level);
      storeys.forEach((sLevel, i) => markReservedGameplay(level, sLevel, i));

      for (const sLevel of storeys) {
        const owner = roomOwnerMap(sLevel);
        const doorPlans = planMapDoors(sLevel);
        const plan1 = planMapFurniture(sLevel, catalog, { doorPlans });
        const plan2 = planMapFurniture(sLevel, catalog, { doorPlans });

        // Determinism (critical for co-op host/guest parity)
        assert.deepEqual(
          plan1.map((p) => [p.id, p.row, p.col, +p.x.toFixed(4), +p.z.toFixed(4), +p.yaw.toFixed(4), p.solid]),
          plan2.map((p) => [p.id, p.row, p.col, +p.x.toFixed(4), +p.z.toFixed(4), +p.yaw.toFixed(4), p.solid]),
          `${id} seed ${seed} furniture placement must be deterministic`
        );

        const seenCells = new Set();
        for (const p of plan1) {
          totalPlaced++;
          const cell = p.cell;
          assert.equal(cell.char, '.', `${id} seed ${seed}: ${p.id} must sit on '.' cell, got ${cell.char}`);
          assert.ok(!cell.phantom && !cell.ramp && !cell.twin, `${id} seed ${seed}: ${p.id} on stair/phantom`);
          assert.ok(!isCorridorCell(sLevel, cell, owner), `${id} seed ${seed}: ${p.id} placed in corridor at (${p.row},${p.col})`);
          assert.ok(!seenCells.has(cell), `${id} seed ${seed}: duplicate furniture on (${p.row},${p.col})`);
          seenCells.add(cell);
          const whole = level.storeys ? level.at(p.row, p.col + storeys.indexOf(sLevel) * level.map.stride) : cell;
          assert.ok(!reserved.has(whole), `${id} seed ${seed}: ${p.id} placed on an objective, mini-game or spawn cell (${p.row},${p.col})`);

          // Must sit against a '#' wall and face away from it into open floor
          const [dr, dc] = p.wallDir;
          const wall = sLevel.at(cell.row + dr, cell.col + dc);
          assert.equal(wall?.char, '#', `${id} seed ${seed}: ${p.id} not against wall`);
          const front = sLevel.at(cell.row - dr, cell.col - dc);
          assert.ok(front && !sLevel.blocksMovement(front), `${id} seed ${seed}: ${p.id} faces into solid`);

          // Never adjacent to doorways, exits, stairs, spawns, generator, fuse cabinets
          for (let nr = -1; nr <= 1; nr++) {
            for (let nc = -1; nc <= 1; nc++) {
              const adj = sLevel.at(cell.row + nr, cell.col + nc);
              if (!adj) continue;
              assert.ok(!'+/XSMFP'.includes(adj.char), `${id} seed ${seed}: ${p.id} too close to '${adj.char}' at (${adj.row},${adj.col})`);
            }
          }

          if (p.solid) {
            assert.ok(p.box && p.box.length === 4, `${id} seed ${seed}: solid ${p.id} missing box`);
            assert.ok(p.box[0] < p.box[2] && p.box[1] < p.box[3], `${id} seed ${seed}: invalid box`);
            cell.furnitureSolid = true;
            cell.furnitureOpaque = p.opaque;
            cell.box = p.box;
          }
        }
        sLevel.refreshFloor();

        // Copy back to main level for full multi-storey reachability check
        if (level.storeys) {
          const idx = storeys.indexOf(sLevel);
          for (const c of sLevel.cells) {
            const dest = level.at(c.row, c.col + idx * level.map.stride);
            if (!dest) continue;
            if (c.box) dest.box = c.box;
            if (c.furnitureSolid) dest.furnitureSolid = true;
            if (c.furnitureOpaque) dest.furnitureOpaque = true;
          }
        }
      }

      level.refreshFloor();
      const [start] = level.find('S');
      const reached = floodFill(level, start);

      // Every non-solid floor cell, every doorway, every stair, and adjacent cells to exit/generator/lockers must be reachable
      for (const cell of level.floor) {
        if ('X'.includes(cell.char)) continue;
        assert.ok(reached.has(cell), `${id} seed ${seed}: cell (${cell.row},${cell.col}) '${cell.char}' became unreachable after furniture placement`);
      }
      // Exit X must have at least one reachable cardinal neighbor
      const [exit] = level.find('X');
      const exitReachable = SIDES.some(([dr, dc]) => reached.has(level.step(exit, dr, dc)));
      assert.ok(exitReachable, `${id} seed ${seed}: exit X is not reachable`);
    }
  }
  assert.ok(totalPlaced > 100, `Expected substantial furniture placed across all maps, got ${totalPlaced}`);
});

test('doors: deterministic, no swing overlapping another doorway/stair/locker or neighbouring door across all maps & seeds', () => {
  let totalDoors = 0;
  let totalSwings = 0;
  let totalArches = 0;
  const HALF = CELL / 2;

  for (const id of MAP_IDS) {
    for (const seed of SEEDS) {
      const map = GENERATORS[id](seed);
      const level = new Level(map);
      const storeys = level.storeys ? level.storeys.map((s) => new Level(s.map)) : [level];

      for (const sLevel of storeys) {
        const plans1 = planMapDoors(sLevel);
        const plans2 = planMapDoors(sLevel);
        assert.equal(plans1.size, plans2.size);

        const swingPlans = [];
        for (const [key, p1] of plans1) {
          totalDoors++;
          const p2 = plans2.get(key);
          assert.equal(p1.kind, p2.kind, `${id} seed ${seed} door ${key} kind deterministic`);
          assert.equal(p1.swingSide, p2.swingSide, `${id} seed ${seed} door ${key} swingSide deterministic`);
          assert.equal(p1.hingeSide, p2.hingeSide, `${id} seed ${seed} door ${key} hingeSide deterministic`);

          if (p1.kind === 'arch') {
            totalArches++;
            continue;
          }
          totalSwings++;
          assert.ok(p1.targetCell && !sLevel.blocksMovement(p1.targetCell), `${id} seed ${seed}: door ${key} swings into solid`);
          assert.ok(!'+/X^v<>'.includes(p1.targetCell.char) && !p1.targetCell.ramp, `${id} seed ${seed}: door ${key} swings into portal/stair`);

          // Verify sweepRect never overlaps any other doorway, stair, exit, or locker
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              if (dr === 0 && dc === 0) continue;
              const near = sLevel.at(p1.door.row + dr, p1.door.col + dc);
              if (!near || near.phantom || (!'+/X^v<>'.includes(near.char) && !near.ramp)) continue;
              const nearRect = [near.x - HALF, near.z - HALF, near.x + HALF, near.z + HALF];
              assert.ok(
                !rectsOverlap(p1.sweepRect, nearRect, 0.05),
                `${id} seed ${seed}: door ${key} sweep overlaps '${near.char}' at (${near.row},${near.col})`
              );
            }
          }
          swingPlans.push(p1);
        }

        // Verify no two doors' sweeps/leaves clash with each other
        for (let i = 0; i < swingPlans.length; i++) {
          for (let j = i + 1; j < swingPlans.length; j++) {
            const a = swingPlans[i], b = swingPlans[j];
            assert.ok(
              !rectsOverlap(a.leafRect, b.sweepRect, 0.02) && !rectsOverlap(b.leafRect, a.sweepRect, 0.02),
              `${id} seed ${seed}: door (${a.door.row},${a.door.col}) clashes with door (${b.door.row},${b.door.col})`
            );
          }
        }
      }
    }
  }
  assert.ok(totalDoors > 500, `Expected many doors checked, got ${totalDoors}`);
  assert.ok(totalSwings > 400, `Expected swinging doors, got ${totalSwings} (arches: ${totalArches})`);
});

test('collision: walking into furniture, a closed door, or an open door leaf stops the player and monster', () => {
  const map = GENERATORS.original(7);
  const level = new Level(map);
  const storeyLevel = new Level(level.storeys[0].map);
  const doorPlans = planMapDoors(storeyLevel);
  for (const p of doorPlans.values()) if (p.kind === 'swing') p.hasLeaf = true;
  applyDoorColliders(storeyLevel, doorPlans);

  const furnPlan = planMapFurniture(storeyLevel, catalog, { doorPlans });
  const solidFurn = furnPlan.find((p) => p.solid && p.box);
  assert.ok(solidFurn, 'Should place at least one solid furniture piece on original seed 7');

  solidFurn.cell.furnitureSolid = true;
  solidFurn.cell.furnitureOpaque = solidFurn.opaque;
  solidFurn.cell.box = solidFurn.box;
  storeyLevel.refreshFloor();

  // 1. Player walking straight into placed furniture is stopped by level.collide
  const [dr, dc] = solidFurn.wallDir;
  const frontCell = storeyLevel.at(solidFurn.row - dr, solidFurn.col - dc);
  const player = { x: frontCell.x, z: frontCell.z };
  const targetX = solidFurn.cell.x + dc * 0.8;
  const targetZ = solidFurn.cell.z + dr * 0.8;
  for (let step = 0; step < 60; step++) {
    player.x += dc * 0.08;
    player.z += dr * 0.08;
    storeyLevel.collide(player, 0.32);
  }
  assert.ok(!storeyLevel.isInsideSolid(player.x, player.z), 'Player must not enter furniture box');
  assert.ok(Math.hypot(player.x - targetX, player.z - targetZ) > 0.3, 'Player must be stopped before reaching furniture back');

  // 2. Monster pathfinding routes around solid furniture cell
  assert.equal(storeyLevel.blocksMovement(solidFurn.cell), true);
  assert.equal(storeyLevel.canWalk(frontCell.x, frontCell.z, solidFurn.cell.x, solidFurn.cell.z, 0.25), false);

  // 3. Closed door blocks player, monster, sight, and sound occlusion
  const swingDoor = [...doorPlans.values()].find((p) => p.kind === 'swing' && p.leafBox);
  assert.ok(swingDoor, 'Should have a swinging door');
  const dCell = swingDoor.doorCell;
  const sideA = swingDoor.targetCell;
  const sideB = storeyLevel.at(2 * dCell.row - sideA.row, 2 * dCell.col - sideA.col);
  assert.ok(sideB && !storeyLevel.blocksMovement(sideB));

  // Open doorway: player can walk straight through the center from sideA to sideB
  const walker = { x: sideA.x, z: sideA.z };
  const dirX = Math.sign(sideB.x - sideA.x), dirZ = Math.sign(sideB.z - sideA.z);
  for (let step = 0; step < 60; step++) {
    walker.x += dirX * 0.08;
    walker.z += dirZ * 0.08;
    storeyLevel.collide(walker, 0.32);
  }
  assert.ok(Math.hypot(walker.x - sideB.x, walker.z - sideB.z) < 0.8, 'Player should pass through open doorway');

  // Open doorway leaf slab: walking into the open leaf resting against the wall stops the player
  const [w, n, e, s] = swingDoor.leafBox;
  const leafMidX = sideA.x + (w + e) / 2;
  const leafMidZ = sideA.z + (n + s) / 2;
  assert.equal(storeyLevel.isInsideSolid(leafMidX, leafMidZ), true, 'Open door leaf slab must register as solid');
  const leafProbe = { x: sideA.x, z: sideA.z };
  const ldx = leafMidX - sideA.x, ldz = leafMidZ - sideA.z;
  const llen = Math.hypot(ldx, ldz) || 1;
  for (let step = 0; step < 40; step++) {
    leafProbe.x += (ldx / llen) * 0.06;
    leafProbe.z += (ldz / llen) * 0.06;
    storeyLevel.collide(leafProbe, 0.32);
  }
  assert.ok(!storeyLevel.isInsideSolid(leafProbe.x, leafProbe.z), 'Player must not clip into open door leaf');

  // Closed door: stops player completely, blocks sight, and occludes sound
  const openOcc = soundOcclusion(storeyLevel, sideA.x, sideA.z, sideB.x, sideB.z).transmission;
  storeyLevel.setDoorClosed(dCell, true);
  assert.equal(storeyLevel.blocksMovement(dCell), true);
  assert.equal(storeyLevel.canSee(sideA.x, sideA.z, sideB.x, sideB.z), false);
  const closedOcc = soundOcclusion(storeyLevel, sideA.x, sideA.z, sideB.x, sideB.z).transmission;
  assert.ok(closedOcc < openOcc, `Closed door should occlude sound (open=${openOcc}, closed=${closedOcc})`);

  const stopped = { x: sideA.x, z: sideA.z };
  for (let step = 0; step < 60; step++) {
    stopped.x += dirX * 0.08;
    stopped.z += dirZ * 0.08;
    storeyLevel.collide(stopped, 0.32);
  }
  // Must remain on sideA of the closed door
  const dotPastDoor = (stopped.x - dCell.x) * dirX + (stopped.z - dCell.z) * dirZ;
  assert.ok(dotPastDoor < -0.5, `Closed door must stop player before crossing (dot=${dotPastDoor})`);
  storeyLevel.setDoorClosed(dCell, false);
});
