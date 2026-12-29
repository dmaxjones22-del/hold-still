// Supply Run — safe room the monster cannot enter; deliver 4 medicine one at a time.
import * as THREE from 'three';
import { resolveModeAnchors, resolveSafeRoom } from '../modeAnchors.js';
import { inventoryFor, mat, mesh, takeFromInventory } from './common.js';
import { ensureMissionItems } from './items.js';
import { SUPPLY_NEEDED, supplyInSafeRoom } from './logic.js';

ensureMissionItems();

export const meta = {
  id: 'supply',
  name: 'Supply Run',
  blurb: 'A safe room the monster cannot enter. Bring back four medicines, one at a time.',
};

function buildMedicine() {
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

export function setup(o) {
  const { level, world } = o.game;
  const avoid = world.items.filter((i) => i.kind !== 'fuse');
  const anchors = resolveModeAnchors(level, 'supply', { avoid });
  o.safeRoom = anchors.safeRoom ?? resolveSafeRoom(level, 'supply');
  o.medicineNeeded = SUPPLY_NEEDED;
  o.delivered = 0;

  o.safeMarker = o.placeProp(buildSafeMarker(), o.safeRoom.cell);
  o.safeLight = o.glow(o.safeRoom.cell, 0x6dff8a, 1.4);
  o.dropThing = o.addThing({
    kind: 'safeDrop',
    x: o.safeRoom.cell.x,
    z: o.safeRoom.cell.z,
    reach: Math.max(2.4, o.safeRoom.radius * 0.75),
    cell: o.safeRoom.cell,
  });

  o.medicineThings = (anchors.medicine ?? []).map((cell, index) => {
    const object = o.placeProp(buildMedicine(), cell, 0.05);
    o.glow(cell, 0xff6677, 0.45);
    return o.addThing({ kind: 'medicine', index, x: cell.x, z: cell.z, object, cell });
  });

  o.game.hud.say('The safe room keeps it out. Bring back four medicines — one pocket at a time.', 8);
}

/** Keep the monster outside the safe room every frame (authority only). */
export function update(o) {
  const { monster } = o.game;
  if (!o.safeRoom || !monster) return;
  if (!supplyInSafeRoom(o.safeRoom, monster.x, monster.z)) return;
  // Push it to the rim along the vector from the centre, and clear any hunt into the room.
  const dx = monster.x - o.safeRoom.cell.x;
  const dz = monster.z - o.safeRoom.cell.z;
  const d = Math.hypot(dx, dz) || 1;
  const rim = o.safeRoom.radius + 0.6;
  monster.x = o.safeRoom.cell.x + (dx / d) * rim;
  monster.z = o.safeRoom.cell.z + (dz / d) * rim;
  if (monster.goal && supplyInSafeRoom(o.safeRoom, monster.goal.x, monster.goal.z)) {
    monster.goal = { x: monster.x, z: monster.z };
  }
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'medicine': return '[E] Take medicine';
    case 'safeDrop': {
      const carrying = o.game.player.inventory.count('medicine');
      if (o.delivered >= o.medicineNeeded) return 'Supplies secured. Get to the exit.';
      if (carrying > 0) return `[E] Deliver medicine (${o.delivered}/${o.medicineNeeded})`;
      return `Safe room · ${o.delivered}/${o.medicineNeeded} delivered`;
    }
    case 'lockedExit':
      if (o.exitUnlocked) return undefined;
      if (o.delivered >= o.medicineNeeded) return '[E] Unlock the exit';
      return `Locked: deliver medicine ${o.delivered}/${o.medicineNeeded}`;
    default: return undefined;
  }
}

export function interact(o, target, actor) {
  const { game } = o;
  const inv = inventoryFor(game, actor);
  switch (target.kind) {
    case 'medicine': {
      if (!inv.add('medicine')) {
        game.audio.denied();
        game.hud.say('Inventory full. Deliver what you have, or use an item.', 2.5);
        return true;
      }
      target.taken = true;
      if (target.object) target.object.visible = false;
      game.audio.pickUp();
      game.makeNoise(actor.x, actor.z, 6);
      game.announce('Medicine. Bring it to the safe room — one at a time.', 4);
      return true;
    }
    case 'safeDrop': {
      if (o.delivered >= o.medicineNeeded) {
        game.hud.say('Supplies are in. Unlock the exit.', 3);
        return true;
      }
      if (!takeFromInventory(inv, 'medicine')) {
        game.audio.denied();
        return true;
      }
      o.delivered++;
      game.audio.installFuse(o.dropThing);
      game.makeNoise(actor.x, actor.z, 8);
      game.announce(`Delivered ${o.delivered}/${o.medicineNeeded}. Checkpoint.`, 3);
      if (o.delivered >= o.medicineNeeded) {
        game.announce('All supplies secured. Unlock the exit.', 5);
      }
      return true;
    }
    case 'lockedExit':
      if (o.exitUnlocked) return true;
      if (o.delivered >= o.medicineNeeded) {
        o.unlockExit();
        game.announce('The door is open. GO.', 4);
      } else game.audio.denied();
      return true;
    default:
      return false;
  }
}

export function ending(escaped) {
  if (!escaped) return null;
  return ['You got out', 'The safe room held. The rest of the building did not.'];
}

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    delivered: o.delivered,
  };
}

export function applySnapshot(o, state) {
  if (!state) return;
  o.exitUnlocked = state.exitUnlocked;
  o.delivered = state.delivered ?? o.delivered;
  o.things.forEach((thing, i) => {
    if (state.taken[i] === !!thing.taken) return;
    thing.taken = state.taken[i];
    if (thing.object) thing.object.visible = !thing.taken;
  });
}

export function hud(o) {
  const title = 'Supply Run';
  const lines = [
    `<span class="line">Safe room — it cannot enter</span>`,
    `<span class="line ${o.delivered >= o.medicineNeeded ? 'done' : ''}">${o.delivered >= o.medicineNeeded ? '✓' : '•'} Medicine ${o.delivered}/${o.medicineNeeded}</span>`,
    `<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? '✓ Exit unlocked. Get out.' : 'Unlock the exit'}</span>`,
  ];
  return { title, lines };
}

export function carrying(o) {
  return Array.from({ length: o.medicineNeeded }, (_, i) => {
    const s = i < o.delivered ? 'fitted' : '';
    return `<i class="${s}"></i>`;
  }).join('');
}

export function hudState(o) {
  return {
    delivered: o.delivered,
    medicineNeeded: o.medicineNeeded,
    inSafeRoom: supplyInSafeRoom(o.safeRoom, o.game.player.x, o.game.player.z),
  };
}
