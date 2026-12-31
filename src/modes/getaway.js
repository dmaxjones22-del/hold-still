// Getaway: fuel and keys into a vehicle by the exit, a loud hold of [E] to start it, then out.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import { gauntletAnchorOpts } from '../gauntlet/quick.js';
import { HoldAction, applyTaken, inventoryFor, mat, mesh, openSide, pickUp, returnLost, takeFromInventory } from './common.js';
import { GETAWAY_FUEL_NEEDED, GETAWAY_START_HOLD, GETAWAY_START_NOISE } from './logic.js';

const CRANK_EVERY = 0.4;

export function buildFuel() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.BoxGeometry(0.28, 0.42, 0.2), mat({ color: 0x6a3a12, metalness: 0.2 }), 0, 0.21, 0),
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 6), mat({ color: 0x333333, metalness: 0.5 }), 0.06, 0.48, 0),
  );
  return g;
}

export function buildKeys() {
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
  const { level } = o.game;
  const anchors = resolveModeAnchors(level, 'getaway', gauntletAnchorOpts(o.game, o.itemSpots()));
  o.fuelNeeded = o.game.handicap?.getawayFuel ?? GETAWAY_FUEL_NEEDED;
  o.fuelLoaded = 0;
  o.keysLoaded = false;
  o.vehicleStarted = false;
  const objMul = o.game.handicap?.objectiveMul ?? 1;
  const hold = o.game.handicap?.getawayHold ?? GETAWAY_START_HOLD;
  o.startHold = new HoldAction(hold * objMul, GETAWAY_START_NOISE);
  o.crankIn = 0;

  o.fuelThings = anchors.fuel.map((cell, index) => o.addThing({
    kind: 'fuel', index, x: cell.x, z: cell.z, object: o.placeProp(buildFuel(), cell), light: o.glow(cell, 0xff8844, 0.45),
  }));
  const { keys, vehicle } = anchors;
  o.keysThing = o.addThing({
    kind: 'carkeys', x: keys.x, z: keys.z, object: o.placeProp(buildKeys(), keys, 0.05), light: o.glow(keys, 0xffe2a0, 0.4),
  });
  o.vehicle = o.placeProp(buildVehicle(), vehicle);
  const [dx, dz] = openSide(level, vehicle);
  o.vehicle.rotation.y = Math.atan2(-dz, dx); // the bonnet is on its +x side
  o.vehicleThing = o.addThing({ kind: 'vehicle', x: vehicle.x, z: vehicle.z, reach: 2.8, holdable: true });
  o.glow(vehicle, 0xe79a37, 1.0);
  o.game.hud.say('Find fuel and the car keys. The car is by the exit. Starting it will be loud.', 8);
}

const ready = (o) => o.fuelLoaded >= o.fuelNeeded && o.keysLoaded;

export function update(o, dt, keys) {
  if (o.vehicleStarted) return;
  returnLost(o, o.fuelThings, o.fuelLoaded);
  returnLost(o, [o.keysThing], o.keysLoaded ? 1 : 0);
  if (!ready(o) || !o.startHold.tick(dt, o.holderOf(o.vehicleThing, keys), o.game)) return;
  o.vehicleStarted = true;
  o.unlockExit();
  o.game.monster.anger = Math.max(o.game.monster.anger, 0.7);
  o.game.announce('The engine catches. It heard that. GO.', 5);
}

export function tick(o, dt) {
  o.vehicle.userData.ring.material.color.setHex(o.vehicleStarted ? 0x6dff8a : 0xe79a37);
  o.crankIn -= dt;
  if (o.vehicleStarted || !o.startHold.active || o.crankIn > 0) return;
  o.crankIn = CRANK_EVERY;
  o.game.audio.tone({ at: o.vehicleThing, type: 'sawtooth', from: 55, to: 90, duration: 0.32, gain: 1.4, echo: 0.6 });
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'fuel': return '[E] Take fuel can';
    case 'carkeys': return '[E] Take car keys';
    case 'vehicle': {
      if (o.vehicleStarted) return 'The engine is running. Get to the exit.';
      const { inventory } = o.game.player;
      if (o.fuelLoaded < o.fuelNeeded && inventory.count('fuel')) return `[E] Pour fuel (${o.fuelLoaded}/${o.fuelNeeded})`;
      if (!o.keysLoaded && inventory.count('carkeys')) return '[E] Put the keys in';
      if (!ready(o)) return needs(o);
      return o.startHold.active ? `Starting engine… ${Math.ceil(o.startHold.left)}s` : 'Hold [E] Start the engine (loud)';
    }
    case 'lockedExit': return o.vehicleStarted ? '' : 'The exit is sealed. Start the car first.';
    default: return undefined;
  }
}

function needs(o) {
  const missing = o.fuelNeeded - o.fuelLoaded;
  return 'The car needs ' + [missing > 0 && `${missing} more fuel`, !o.keysLoaded && 'the keys'].filter(Boolean).join(' and ');
}

export function interact(o, target, actor) {
  const { game } = o;
  switch (target.kind) {
    case 'fuel': pickUp(o, target, actor, 'Fuel. Get it to the car by the exit.'); return true;
    case 'carkeys': pickUp(o, target, actor, 'Car keys. The car is by the exit.'); return true;
    case 'vehicle': {
      const inventory = inventoryFor(game, actor);
      if (o.vehicleStarted) return true;
      if (o.fuelLoaded < o.fuelNeeded && takeFromInventory(inventory, 'fuel')) o.fuelLoaded++;
      else if (!o.keysLoaded && takeFromInventory(inventory, 'carkeys')) o.keysLoaded = true;
      else {
        if (!ready(o)) o.tell(actor, needs(o) + '.', 2.5, true);
        return true; // once it is ready, holding [E] does the rest
      }
      game.audio.installFuse(o.vehicleThing);
      game.makeNoise(actor.x, actor.z, 10);
      game.announce(ready(o) ? 'Fuelled, and the keys are in. Hold [E] to start it.' : needs(o) + '.', 4);
      return true;
    }
    default: return false;
  }
}

export const ending = () => ['You got away', 'The headlights find the road. Nothing follows them.'];

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    fuelLoaded: o.fuelLoaded,
    keysLoaded: o.keysLoaded,
    vehicleStarted: o.vehicleStarted,
    startProgress: o.startHold.progress,
  };
}

export function applySnapshot(o, state) {
  o.exitUnlocked = state.exitUnlocked;
  o.fuelLoaded = state.fuelLoaded;
  o.keysLoaded = state.keysLoaded;
  o.vehicleStarted = state.vehicleStarted;
  o.startHold.progress = state.startProgress;
  applyTaken(o.things, state.taken);
}

export function hud(o) {
  return {
    title: 'Getaway',
    lines: [
      `<span class="line ${o.fuelLoaded >= o.fuelNeeded ? 'done' : ''}">Fuel ${o.fuelLoaded}/${o.fuelNeeded}</span>`,
      `<span class="line ${o.keysLoaded ? 'done' : ''}">Car keys</span>`,
      `<span class="line ${o.vehicleStarted ? 'done' : ''}">${o.vehicleStarted ? 'Exit open. Get out.' : 'Start the car'}</span>`,
    ],
  };
}

export function hudState(o) {
  return {
    fuelLoaded: o.fuelLoaded,
    fuelNeeded: o.fuelNeeded,
    keysLoaded: o.keysLoaded,
    keysFound: !!o.keysThing.taken,
    vehicleStarted: o.vehicleStarted,
    startProgress: o.startHold.progress,
  };
}
