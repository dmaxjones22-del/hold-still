// Getaway — fuel + keys into a vehicle, noisy hold-E to start, then escape.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import {
  HoldAction, inventoryCount, inventoryFor, isHoldingInteract, mat, mesh, takeFromInventory,
} from './common.js';
import { ensureMissionItems } from './items.js';
import {
  GETAWAY_FUEL_NEEDED, GETAWAY_START_HOLD, GETAWAY_START_NOISE, getawayCanStart,
} from './logic.js';

ensureMissionItems();

export const meta = {
  id: 'getaway',
  name: 'Getaway',
  blurb: 'Find fuel and the car keys, fill the vehicle, then hold the ignition — it is loud — and drive out.',
};

function buildFuel() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.BoxGeometry(0.28, 0.42, 0.2), mat({ color: 0x6a3a12, metalness: 0.2 }), 0, 0.21, 0),
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 6), mat({ color: 0x333333, metalness: 0.5 }), 0.06, 0.48, 0),
  );
  return g;
}

function buildKeys() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 12), mat({ color: 0xc0c0c0, metalness: 0.7 }), 0, 0.08, 0),
    mesh(new THREE.BoxGeometry(0.06, 0.02, 0.22), mat({ color: 0xb0b0b0, metalness: 0.6 }), 0.12, 0.08, 0),
  );
  return g;
}

function buildVehicle() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.BoxGeometry(2.2, 0.7, 1.1), mat({ color: 0x2a3038, metalness: 0.35 }), 0, 0.45, 0),
    mesh(new THREE.BoxGeometry(1.1, 0.55, 1.0), mat({ color: 0x1a222c, metalness: 0.25 }), -0.2, 1.0, 0),
    mesh(new THREE.BoxGeometry(0.08, 0.35, 0.9), mat({ color: 0x111111 }), 1.05, 0.55, 0),
  );
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.04, 6, 28), new THREE.MeshBasicMaterial({ color: 0xe79a37 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);
  g.userData.ring = ring;
  return g;
}

export function setup(o) {
  const { level, world } = o.game;
  const avoid = world.items.filter((i) => i.kind !== 'fuse');
  const anchors = resolveModeAnchors(level, 'getaway', { avoid });
  o.fuelNeeded = GETAWAY_FUEL_NEEDED;
  o.fuelLoaded = 0;
  o.keysLoaded = false;
  o.vehicleStarted = false;
  o.startHold = new HoldAction(GETAWAY_START_HOLD, { noise: GETAWAY_START_NOISE });

  o.fuelThings = (anchors.fuel ?? []).map((cell, index) => {
    const object = o.placeProp(buildFuel(), cell);
    o.glow(cell, 0xff8844, 0.45);
    return o.addThing({ kind: 'fuel', index, x: cell.x, z: cell.z, object, cell });
  });

  const keyCell = anchors.keys;
  const keyObj = o.placeProp(buildKeys(), keyCell, 0.05);
  o.glow(keyCell, 0xffe2a0, 0.4);
  o.keysThing = o.addThing({ kind: 'carkeys', x: keyCell.x, z: keyCell.z, object: keyObj, cell: keyCell });

  const vehicleCell = anchors.vehicle ?? anchors.keys;
  // Prefer near exit when the map didn't declare a vehicle — resolveModeAnchors already falls back.
  o.vehicle = o.placeProp(buildVehicle(), vehicleCell);
  o.vehicleThing = o.addThing({
    kind: 'vehicle', x: vehicleCell.x, z: vehicleCell.z, reach: 2.8, cell: vehicleCell,
  });
  o.glow(vehicleCell, 0xe79a37, 1.0);

  o.game.hud.say('Find fuel and the car keys. Fill the vehicle, start it, and get out.', 8);
}

export function update(o, dt, keys) {
  if (o.vehicleStarted || !o.vehicleThing) return;
  const target = o.game.target;
  const onVehicle = target?.kind === 'vehicle';
  const can = getawayCanStart({
    fuelLoaded: o.fuelLoaded, keysLoaded: o.keysLoaded, fuelNeeded: o.fuelNeeded,
  });
  if (!can) {
    o.startHold.reset();
    return;
  }
  const holding = isHoldingInteract(keys);
  if (o.startHold.tick(dt, {
    holding, onTarget: onVehicle, at: o.game.player, game: o.game,
  })) {
    o.vehicleStarted = true;
    o.unlockExit();
    o.game.monster.anger = Math.max(o.game.monster.anger ?? 0, 0.7);
    o.game.announce('The engine catches. It heard that. GO.', 5);
    if (o.vehicle?.userData.ring) o.vehicle.userData.ring.material.color.setHex(0x6dff8a);
  }
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'fuel': return '[E] Take fuel can';
    case 'carkeys': return '[E] Take car keys';
    case 'vehicle': {
      if (o.vehicleStarted) return 'The engine is running. Get to the exit.';
      const fuel = inventoryCount(o.game.player.inventory, 'fuel');
      const keys = inventoryCount(o.game.player.inventory, 'carkeys');
      if (o.fuelLoaded < o.fuelNeeded && fuel > 0) return `[E] Pour fuel (${o.fuelLoaded}/${o.fuelNeeded})`;
      if (!o.keysLoaded && keys > 0) return '[E] Put the keys in';
      if (!getawayCanStart({ fuelLoaded: o.fuelLoaded, keysLoaded: o.keysLoaded, fuelNeeded: o.fuelNeeded })) {
        const needFuel = Math.max(0, o.fuelNeeded - o.fuelLoaded);
        const parts = [];
        if (needFuel) parts.push(`${needFuel} fuel`);
        if (!o.keysLoaded) parts.push('keys');
        return `Needs ${parts.join(' and ')}`;
      }
      if (o.startHold.active) return `Starting engine… ${Math.ceil(o.startHold.left)}s`;
      return 'Hold [E] Start the engine (loud)';
    }
    case 'lockedExit':
      if (o.exitUnlocked) return undefined;
      return o.vehicleStarted ? '' : 'The exit is sealed. Start the vehicle first.';
    default: return undefined;
  }
}

export function interact(o, target, actor) {
  const { game } = o;
  const inv = inventoryFor(game, actor);
  switch (target.kind) {
    case 'fuel': {
      if (!inv.add('fuel')) {
        game.audio.denied();
        game.hud.say('Inventory full. Use an item to free a slot.', 2.5);
        return true;
      }
      target.taken = true;
      if (target.object) target.object.visible = false;
      game.audio.pickUp();
      game.makeNoise(actor.x, actor.z, 6);
      game.announce('Fuel. Get it to the vehicle.', 3);
      return true;
    }
    case 'carkeys': {
      if (!inv.add('carkeys')) {
        game.audio.denied();
        game.hud.say('Inventory full. Use an item to free a slot.', 2.5);
        return true;
      }
      target.taken = true;
      if (target.object) target.object.visible = false;
      game.audio.pickUp();
      game.makeNoise(actor.x, actor.z, 6);
      game.announce('Car keys. Now fuel the vehicle and start it.', 4);
      return true;
    }
    case 'vehicle': {
      if (o.vehicleStarted) return true;
      if (o.fuelLoaded < o.fuelNeeded && takeFromInventory(inv, 'fuel')) {
        o.fuelLoaded++;
        game.audio.installFuse(o.vehicleThing);
        game.makeNoise(actor.x, actor.z, 10);
        game.announce(`Fuel ${o.fuelLoaded}/${o.fuelNeeded}.`, 3);
        return true;
      }
      if (!o.keysLoaded && takeFromInventory(inv, 'carkeys')) {
        o.keysLoaded = true;
        game.audio.pickUp();
        game.makeNoise(actor.x, actor.z, 6);
        game.announce('Keys in. Hold [E] to start the engine — it will be loud.', 4);
        return true;
      }
      // Local players hold [E] in update(); co-op remotes advance with repeated [E] taps.
      if (!getawayCanStart({ fuelLoaded: o.fuelLoaded, keysLoaded: o.keysLoaded, fuelNeeded: o.fuelNeeded })) {
        game.audio.denied();
        return true;
      }
      if (actor !== game.player && o.startHold) {
        o.startHold.progress = Math.min(1, o.startHold.progress + 0.28);
        game.makeNoise(actor.x, actor.z, GETAWAY_START_NOISE * 0.6);
        if (o.startHold.progress >= 1) {
          o.vehicleStarted = true;
          o.unlockExit();
          game.monster.anger = Math.max(game.monster.anger ?? 0, 0.7);
          game.announce('The engine catches. It heard that. GO.', 5);
          if (o.vehicle?.userData.ring) o.vehicle.userData.ring.material.color.setHex(0x6dff8a);
        }
      }
      return true;
    }
    case 'lockedExit':
      if (o.exitUnlocked) return true;
      game.audio.denied();
      return true;
    default:
      return false;
  }
}

export function ending(escaped) {
  if (!escaped) return null;
  return ['You got out', 'The engine is still running somewhere behind you.'];
}

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    fuelLoaded: o.fuelLoaded,
    keysLoaded: o.keysLoaded,
    vehicleStarted: o.vehicleStarted,
    startProgress: o.startHold?.progress ?? 0,
  };
}

export function applySnapshot(o, state) {
  if (!state) return;
  o.exitUnlocked = state.exitUnlocked;
  o.fuelLoaded = state.fuelLoaded ?? o.fuelLoaded;
  o.keysLoaded = !!state.keysLoaded;
  o.vehicleStarted = !!state.vehicleStarted;
  if (o.startHold) o.startHold.progress = state.startProgress ?? 0;
  o.things.forEach((thing, i) => {
    if (state.taken[i] === !!thing.taken) return;
    thing.taken = state.taken[i];
    if (thing.object) thing.object.visible = !thing.taken;
  });
  if (o.vehicleStarted && o.vehicle?.userData.ring) o.vehicle.userData.ring.material.color.setHex(0x6dff8a);
}

export function hud(o) {
  const title = 'Getaway';
  const lines = [
    `<span class="line ${o.fuelLoaded >= o.fuelNeeded ? 'done' : ''}">${o.fuelLoaded >= o.fuelNeeded ? '✓' : '•'} Fuel ${o.fuelLoaded}/${o.fuelNeeded}</span>`,
    `<span class="line ${o.keysLoaded ? 'done' : ''}">${o.keysLoaded ? '✓' : '•'} Car keys</span>`,
    `<span class="line ${o.vehicleStarted ? 'done' : o.startHold?.active ? 'warn' : ''}">${o.vehicleStarted ? '✓ Engine running' : 'Start the vehicle'}</span>`,
    `<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? '✓ Exit open. Get out.' : 'Escape'}</span>`,
  ];
  return { title, lines };
}

export function carrying(o) {
  const fuelPip = o.fuelLoaded >= o.fuelNeeded ? 'fitted' : o.fuelLoaded > 0 ? 'carried' : '';
  const keyPip = o.keysLoaded ? 'fitted' : '';
  const startPip = o.vehicleStarted ? 'fitted' : o.startHold?.active ? 'carried' : '';
  return [fuelPip, keyPip, startPip].map((s) => `<i class="${s}"></i>`).join('');
}

export function hudState(o) {
  return {
    fuelLoaded: o.fuelLoaded,
    fuelNeeded: o.fuelNeeded,
    keysLoaded: !!o.keysLoaded,
    vehicleStarted: !!o.vehicleStarted,
    startProgress: o.startHold?.progress ?? 0,
  };
}
