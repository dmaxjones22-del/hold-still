// Supply Run: bring four medicines, one at a time, to a safe room the monster can't enter.
// Each delivery saves a checkpoint: getting caught (in co-op, the whole team going down) uses it up and starts you
// again in the safe room, with everything delivered so far still there.
import * as THREE from 'three';
import { CELL } from '../level.js';
import { resolveModeAnchors } from '../modeAnchors.js';
import { gauntletAnchorOpts } from '../gauntlet/quick.js';
import { applyTaken, inventoryFor, mat, mesh, pickUp, returnLost, takeFromInventory, teamInventories } from './common.js';
import { between } from './placement.js';
import { SUPPLY_NEEDED } from './logic.js';

/** Where the monsters keep the places they are heading for. One inside the safe room would leave them stuck at its door. */
const GOALS = ['goal', 'prowlGoal', 'chaseGoal', 'lureSpot', 'wanderGoal', 'away', 'grate', 'tune'];

export function buildMedicine() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.BoxGeometry(0.18, 0.32, 0.12), mat({ color: 0xe8eef5, metalness: 0.1 }), 0, 0.16, 0),
    mesh(new THREE.BoxGeometry(0.18, 0.04, 0.12), mat({ color: 0xc4392b }), 0, 0.28, 0),
    mesh(new THREE.BoxGeometry(0.04, 0.14, 0.02), mat({ color: 0xc4392b }), 0, 0.14, 0.065),
    mesh(new THREE.BoxGeometry(0.12, 0.04, 0.02), mat({ color: 0xc4392b }), 0, 0.14, 0.065),
  );
  return g;
}

function buildSafeMarker() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.05, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0x6dff8a }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  g.add(mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), mat({ color: 0x2a4038, metalness: 0.2 }), 0, 0.55, 0));
  const lamp = mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x113311, emissive: 0x44ff88, emissiveIntensity: 2 }),
    0, 1.2, 0.2,
  );
  g.add(lamp);
  return g;
}

function buildSafeFloor(cells) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0x2f8a55, transparent: true, opacity: 0.16, depthWrite: false });
  for (const cell of cells) {
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), material);
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(cell.x, 0.025, cell.z);
    group.add(tile);
  }
  return group;
}

export function setup(o) {
  o.medicineNeeded = o.game.handicap?.supplyNeeded ?? SUPPLY_NEEDED;
  const { safeRoom, medicine } = resolveModeAnchors(o.game.level, 'supply', {
    ...gauntletAnchorOpts(o.game, o.itemSpots()),
    extraCounts: { medicine: o.medicineNeeded },
  });
  o.safeRoom = safeRoom;
  o.delivered = 0;
  o.checkpoint = false;
  o.placeProp(buildSafeMarker(), safeRoom.cell);
  o.group.add(buildSafeFloor(safeRoom.cells));
  o.glow(safeRoom.cell, 0x6dff8a, 1.4);
  o.dropThing = o.addThing({ kind: 'safeDrop', x: safeRoom.cell.x, z: safeRoom.cell.z, reach: 2.4 });
  o.medicineThings = medicine.map((cell, index) => o.addThing({
    kind: 'medicine', index, x: cell.x, z: cell.z, object: o.placeProp(buildMedicine(), cell, 0.05), light: o.glow(cell, 0xff6677, 0.45),
  }));
  o.game.hud.say(o.medicineNeeded === 1
    ? 'It can’t enter the green room. Bring one medicine back to it.'
    : 'It can’t enter the green room. Bring four medicines back to it, one at a time.', 8);
}

export function update(o) {
  returnLost(o, o.medicineThings, o.delivered);
}

// ---------------------------------------------------------------- keeping it out

export const protects = (o, { x, z }) => o.safeRoom.contains(x, z);

const crawling = (monster) => !!monster.throughWalls;

/** Nearest floor outside the room, as a plain point. */
function outside({ level }, { cells }, from) {
  const { x, z } = level.floor.filter((cell) => !cells.has(cell)).reduce((best, cell) => (between(cell, from) < between(best, from) ? cell : best));
  return { x, z };
}

/** Closes the room to the monster while it moves. */
export function beforeMonster(o) {
  const { game, safeRoom } = o;
  const { monster } = game;
  const inRoom = (place) => place && safeRoom.contains(place.x, place.z);
  for (const key of GOALS) if (inRoom(monster[key])) monster[key] = outside(game, safeRoom, monster[key]);
  if (Array.isArray(monster.plan)) monster.plan = monster.plan.filter((place) => !inRoom(place));
  game.level.sealed = safeRoom.cells;
}

export function afterMonster(o) {
  const { game, safeRoom } = o;
  const { monster } = game;
  game.level.sealed = null;
  if (crawling(monster)) return; // up in the vents
  if (safeRoom.contains(monster.x, monster.z)) Object.assign(monster, outside(game, safeRoom, monster));
  // The Crawler never gives up on someone this close, so it would wait at the door for ever.
  if (monster.state === 'chase' && monster.outLeft <= 0 && protects(o, game.player)) monster.leave?.();
}

// ---------------------------------------------------------------- checkpoints

/** Everyone has been caught. Uses up the checkpoint, if there is one, and returns where they start again. */
export function recover(o) {
  if (!o.checkpoint) return null;
  const { monster } = o.game;
  o.checkpoint = false;
  // What they carried goes back where it was found, on the next update.
  for (const slots of teamInventories(o.game)) while (takeFromInventory({ slots }, 'medicine'));
  const { anger } = monster;
  monster.reset();
  monster.anger = anger;
  o.game.announce('You wake up in the safe room. The next delivery is your next second chance.', 6);
  return o.safeRoom.cell;
}

// ---------------------------------------------------------------- interaction

export function prompt(o, target) {
  const carrying = o.game.player.inventory.count('medicine') > 0;
  const complete = o.delivered >= o.medicineNeeded;
  switch (target.kind) {
    case 'medicine': return carrying ? 'One at a time. Deliver the one you have' : '[E] Take medicine';
    case 'safeDrop':
      if (complete) return 'All delivered. Unlock the exit.';
      return carrying ? `[E] Deliver medicine (${o.delivered}/${o.medicineNeeded})` : `Safe room. ${o.delivered}/${o.medicineNeeded} delivered`;
    case 'lockedExit':
      if (o.exitUnlocked) return '';
      return complete ? '[E] Unlock the exit' : `Locked: deliver the medicine (${o.delivered}/${o.medicineNeeded})`;
    default: return undefined;
  }
}

export function interact(o, target, actor) {
  const { game } = o;
  const inventory = inventoryFor(game, actor);
  switch (target.kind) {
    case 'medicine':
      if (inventory.count('medicine')) o.tell(actor, 'One at a time. Get that one to the safe room.', 2.5, true);
      else pickUp(o, target, actor, 'Medicine. Get it to the safe room.');
      return true;
    case 'safeDrop':
      if (o.delivered >= o.medicineNeeded) return true;
      if (!takeFromInventory(inventory, 'medicine')) {
        o.tell(actor, 'Nothing to deliver yet.', 2, true);
        return true;
      }
      o.delivered++;
      o.checkpoint = !(o.game.gauntletLevel || o.game.weekly);
      game.audio.installFuse(o.dropThing);
      game.makeNoise(actor.x, actor.z, 8);
      game.announce(o.delivered >= o.medicineNeeded ? 'That is all of it. Unlock the exit.' : `Delivered ${o.delivered}/${o.medicineNeeded}. Checkpoint saved.`, 4);
      return true;
    case 'lockedExit':
      if (o.exitUnlocked) return true;
      if (o.delivered >= o.medicineNeeded) {
        o.unlockExit();
        game.announce('The door is open. GO.', 4);
      } else o.tell(actor, `${o.medicineNeeded - o.delivered} still to deliver.`, 2, true);
      return true;
    default: return false;
  }
}

export const ending = () => ['You got out', 'The safe room is stocked for whoever comes next.'];

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    delivered: o.delivered,
    checkpoint: o.checkpoint,
  };
}

export function applySnapshot(o, state) {
  o.exitUnlocked = state.exitUnlocked;
  o.delivered = state.delivered;
  o.checkpoint = state.checkpoint;
  applyTaken(o.things, state.taken);
}

export function hud(o) {
  return {
    title: 'Supply Run',
    lines: [
      `<span class="line ${o.delivered >= o.medicineNeeded ? 'done' : ''}">Medicine ${o.delivered}/${o.medicineNeeded}</span>`,
      `<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? 'Exit open. Get out.' : 'Unlock the exit'}</span>`,
    ],
  };
}

export function hudState(o) {
  return {
    delivered: o.delivered,
    medicineNeeded: o.medicineNeeded,
    checkpoint: o.checkpoint,
    inSafeRoom: protects(o, o.game.player),
  };
}
