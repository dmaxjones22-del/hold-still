// Beacons: light three signal fires, then either last until the helicopter comes or get to the extraction point.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import { gauntletAnchorOpts } from '../gauntlet/quick.js';
import { HoldAction, everyoneOut, mat, mesh } from './common.js';
import { between, clock } from './placement.js';
import { BEACONS_EXTRACT_RANGE, BEACONS_HOLD, BEACONS_HOLD_NOISE, BEACONS_NEEDED, BEACONS_RESCUE_WAIT } from './logic.js';

const FIRE_LIGHT = 9;
const FIRE_RANGE = 11;

function buildBeacon() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.25, 8), mat({ color: 0x3a2a18 }), 0, 0.12, 0),
    mesh(new THREE.ConeGeometry(0.08, 0.7, 5), mat({ color: 0x5a4030 }), -0.15, 0.5, 0.1),
    mesh(new THREE.ConeGeometry(0.08, 0.55, 5), mat({ color: 0x5a4030 }), 0.12, 0.45, -0.08),
    mesh(new THREE.ConeGeometry(0.08, 0.6, 5), mat({ color: 0x5a4030 }), 0.05, 0.48, 0.14),
  );
  const flame = mesh(
    new THREE.ConeGeometry(0.18, 0.55, 6),
    new THREE.MeshStandardMaterial({ color: 0xff6622, emissive: 0xff4400, emissiveIntensity: 0 }),
    0, 0.85, 0,
  );
  g.add(flame);
  g.userData.flame = flame;
  return g;
}

function buildExtract() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 6, 28), new THREE.MeshBasicMaterial({ color: 0x6dff8a }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  g.add(mesh(new THREE.BoxGeometry(0.4, 1.2, 0.4), mat({ color: 0x2a4030, emissive: 0x113322 }), 0, 0.6, 0));
  return g;
}

export function setup(o) {
  const anchors = resolveModeAnchors(o.game.level, 'beacons', gauntletAnchorOpts(o.game, o.itemSpots()));
  o.beaconsNeeded = o.game.handicap?.beaconsNeeded ?? BEACONS_NEEDED;
  o.waitLeft = o.game.handicap?.beaconWait ?? BEACONS_RESCUE_WAIT;
  o.waitStarted = false;
  o.rescueArrived = false;

  o.beaconThings = anchors.beacons.map((cell, index) => {
    const light = o.glow(cell, 0xff6622, 1.2);
    light.intensity = 0.4;
    light.distance = FIRE_RANGE;
    return o.addThing({
      kind: 'beacon', index, x: cell.x, z: cell.z, reach: 2.4, holdable: true,
      fire: o.placeProp(buildBeacon(), cell), fireLight: light, hold: new HoldAction((o.game.handicap?.beaconHold ?? BEACONS_HOLD) * (o.game.handicap?.objectiveMul ?? 1), BEACONS_HOLD_NOISE),
    });
  });
  const { extract } = anchors;
  o.placeProp(buildExtract(), extract);
  o.extractThing = o.addThing({ kind: 'extract', x: extract.x, z: extract.z, reach: 2.6 });
  o.extractLight = o.glow(extract, 0x6dff8a, 0.6);
  o.game.hud.say(o.beaconsNeeded === 1
    ? 'Light the signal fire. Then hold out for the helicopter, or reach extraction by the exit.'
    : 'Light the three signal fires. Then hold out for the helicopter, or get to extraction by the exit.', 8);
}

const litCount = (o) => o.beaconThings.filter((beacon) => beacon.taken).length;

export function update(o, dt, keys) {
  const { game } = o;
  if (!o.waitStarted) {
    for (const beacon of o.beaconThings) {
      if (beacon.taken || !beacon.hold.tick(dt, o.holderOf(beacon, keys), game)) continue;
      beacon.taken = true;
      game.makeNoise(beacon.x, beacon.z, BEACONS_HOLD_NOISE * 1.3);
      o.waitStarted = litCount(o) >= o.beaconsNeeded;
      game.announce(o.waitStarted ? 'The fires are burning. Hold out for the helicopter, or get to extraction.' : `Signal fire ${litCount(o)}/${o.beaconsNeeded} lit.`, 5);
    }
    return;
  }

  o.waitLeft = Math.max(0, o.waitLeft - dt);
  if (o.waitLeft === 0) {
    o.rescueArrived = true;
    everyoneOut(o);
    return;
  }
  // Whoever gets to extraction is out. The others can follow, or wait for the helicopter.
  const { coop } = game;
  if (!coop?.active) {
    if (between(game.player, o.extractThing) < BEACONS_EXTRACT_RANGE) game.escape();
    return;
  }
  for (const survivor of coop.livingSurvivors()) {
    if (between(survivor.at ?? survivor, o.extractThing) < BEACONS_EXTRACT_RANGE) coop.markEscaped(survivor.id ?? coop.playerId);
  }
}

export function tick(o) {
  const flicker = 0.85 + Math.sin(o.time * 11) * 0.08 + Math.sin(o.time * 23) * 0.07;
  for (const { taken, hold, fire, fireLight } of o.beaconThings) {
    const strength = taken ? flicker : hold.progress * 0.4;
    fire.userData.flame.material.emissiveIntensity = strength * 4;
    fireLight.intensity = 0.4 + strength * FIRE_LIGHT;
  }
  o.extractLight.intensity = o.waitStarted ? 2.2 + Math.sin(o.time * 6) : 0.6;
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'beacon': return target.hold.active ? `Lighting… ${Math.ceil(target.hold.left)}s` : 'Hold [E] Light the signal fire';
    case 'extract': return o.waitStarted ? 'Step into the ring to get out' : 'Extraction. Light all the signal fires first';
    default: return undefined;
  }
}

/** Fires are held, and extraction only has to be reached, so there is nothing to do on a press. */
export const interact = (o, target) => target.kind === 'beacon' || target.kind === 'extract';

export const canEscape = () => false;

export function ending(o) {
  return o.rescueArrived
    ? ['The helicopter came', 'Three fires were enough. From the air the building looks empty.']
    : ['You reached extraction', 'The fires burn behind you. Something is standing beside one.'];
}

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    waitLeft: o.waitLeft,
    waitStarted: o.waitStarted,
    rescueArrived: o.rescueArrived,
    holdProgress: o.beaconThings.map((beacon) => beacon.hold.progress),
  };
}

export function applySnapshot(o, state) {
  o.waitLeft = state.waitLeft;
  o.waitStarted = state.waitStarted;
  o.rescueArrived = state.rescueArrived;
  o.beaconThings.forEach((beacon, i) => {
    beacon.taken = !!state.taken[i];
    beacon.hold.progress = state.holdProgress[i] ?? 0;
  });
}

export function hud(o) {
  return {
    title: 'Beacons',
    lines: [
      `<span class="line ${o.waitStarted ? 'done' : ''}">Signal fires ${litCount(o)}/${o.beaconsNeeded}</span>`,
      `<span class="line ${o.waitStarted ? 'warn' : ''}">${o.waitStarted ? `Rescue in ${clock(o.waitLeft)}, or reach extraction` : 'Then hold out for rescue'}</span>`,
    ],
  };
}

export function hudState(o) {
  return {
    beaconsLit: litCount(o),
    beaconsNeeded: o.beaconsNeeded,
    waitLeft: o.waitLeft,
    waitStarted: o.waitStarted,
    rescueArrived: o.rescueArrived,
  };
}
