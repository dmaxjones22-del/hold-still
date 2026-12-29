// Beacons — light 3 signal fires (hold-E), then survive the wait or reach extract.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import { HoldAction, between, clock, isHoldingInteract, mat, mesh } from './common.js';
import {
  BEACONS_HOLD, BEACONS_HOLD_NOISE, BEACONS_NEEDED, BEACONS_RESCUE_WAIT, beaconsReady,
} from './logic.js';

export const meta = {
  id: 'beacons',
  name: 'Beacons',
  blurb: 'Light three signal fires, then hold out for rescue or reach the extraction point.',
};

function buildBeacon(lit = false) {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.25, 8), mat({ color: 0x3a2a18 }), 0, 0.12, 0),
    mesh(new THREE.ConeGeometry(0.08, 0.7, 5), mat({ color: 0x5a4030 }), -0.15, 0.5, 0.1),
    mesh(new THREE.ConeGeometry(0.08, 0.55, 5), mat({ color: 0x5a4030 }), 0.12, 0.45, -0.08),
    mesh(new THREE.ConeGeometry(0.08, 0.6, 5), mat({ color: 0x5a4030 }), 0.05, 0.48, 0.14),
  );
  const flame = mesh(
    new THREE.ConeGeometry(0.18, 0.55, 6),
    new THREE.MeshStandardMaterial({ color: 0xff6622, emissive: 0xff4400, emissiveIntensity: lit ? 3 : 0 }),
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
  const { level, world } = o.game;
  const avoid = world.items.filter((i) => i.kind !== 'fuse');
  const anchors = resolveModeAnchors(level, 'beacons', { avoid });
  o.beaconsNeeded = BEACONS_NEEDED;
  o.waitLeft = BEACONS_RESCUE_WAIT;
  o.waitStarted = false;
  o.rescueArrived = false;
  o.holds = [];

  o.beaconThings = (anchors.beacons ?? []).map((cell, index) => {
    const object = o.placeProp(buildBeacon(false), cell);
    const light = o.glow(cell, 0xff6622, 0.3);
    light.intensity = 0.2;
    const hold = new HoldAction(BEACONS_HOLD, { noise: BEACONS_HOLD_NOISE });
    o.holds.push(hold);
    return o.addThing({
      kind: 'beacon', index, x: cell.x, z: cell.z, object, light, cell, lit: false, hold, reach: 2.4,
    });
  });

  const extract = anchors.extract;
  o.extractProp = o.placeProp(buildExtract(), extract);
  o.extractThing = o.addThing({
    kind: 'extract', x: extract.x, z: extract.z, cell: extract, reach: 2.6,
  });
  o.extractLight = o.glow(extract, 0x6dff8a, 0.6);

  o.game.hud.say('Light the three signal fires. Then hold out for the helicopter, or reach extraction.', 8);
}

export function update(o, dt, keys) {
  const target = o.game.target;
  const holding = isHoldingInteract(keys);

  for (const beacon of o.beaconThings) {
    if (beacon.lit) continue;
    const on = target === beacon || (target?.kind === 'beacon' && target.index === beacon.index);
    if (beacon.hold.tick(dt, { holding, onTarget: on, at: o.game.player, game: o.game })) {
      lightBeacon(o, beacon);
    }
  }

  if (!o.waitStarted && beaconsReady({ lit: litCount(o), needed: o.beaconsNeeded })) {
    o.waitStarted = true;
    o.game.announce('Fires are lit. Survive the wait — or reach extraction.', 5);
  }

  if (o.waitStarted && !o.rescueArrived) {
    o.waitLeft = Math.max(0, o.waitLeft - dt);
    if (o.waitLeft <= 0) {
      o.rescueArrived = true;
      o.unlockExit();
      o.game.announce('The helicopter is here. Get to the exit.', 5);
    }
  }

  // Standing on extract after all beacons are lit also unlocks escape.
  if (o.waitStarted && !o.exitUnlocked) {
    const p = o.game.player;
    if (between(p, o.extractThing) < 2.2) {
      o.unlockExit();
      o.rescueArrived = true;
      o.game.announce('Extraction marked. Get out.', 4);
    }
  }
}

function litCount(o) {
  return o.beaconThings.filter((b) => b.lit).length;
}

function lightBeacon(o, beacon) {
  beacon.lit = true;
  beacon.taken = true;
  if (beacon.object?.userData.flame) {
    beacon.object.userData.flame.material.emissiveIntensity = 4;
  }
  if (beacon.light) beacon.light.intensity = 2.8;
  o.game.makeNoise(beacon.x, beacon.z, BEACONS_HOLD_NOISE * 1.4);
  o.game.announce(`Beacon ${litCount(o)}/${o.beaconsNeeded} lit.`, 3);
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'beacon':
      if (target.lit) return 'The signal fire is burning';
      if (target.hold?.active) return `Lighting… ${Math.ceil(target.hold.left)}s`;
      return 'Hold [E] Light the signal fire';
    case 'extract':
      if (!o.waitStarted) return 'Light all signal fires first';
      if (o.exitUnlocked) return 'Extraction ready — reach the exit';
      return '[E] Mark extraction (or wait for rescue)';
    case 'lockedExit':
      if (o.exitUnlocked) return undefined;
      if (!o.waitStarted) return 'The exit is sealed until the fires are lit.';
      return `Rescue in ${clock(o.waitLeft)} — or reach extraction`;
    default: return undefined;
  }
}

export function interact(o, target, actor = o.game.player) {
  switch (target.kind) {
    case 'beacon':
      // Local players hold [E] in update(); co-op remotes tap to advance.
      if (!target.lit && actor !== o.game.player && target.hold) {
        target.hold.progress = Math.min(1, target.hold.progress + 0.4);
        o.game.makeNoise(actor.x, actor.z, BEACONS_HOLD_NOISE);
        if (target.hold.progress >= 1) lightBeacon(o, target);
      }
      return true;
    case 'extract':
      if (!o.waitStarted) {
        o.game.audio.denied();
        return true;
      }
      if (!o.exitUnlocked) {
        o.unlockExit();
        o.rescueArrived = true;
        o.game.announce('Extraction marked. Get out.', 4);
      }
      return true;
    case 'lockedExit':
      if (o.exitUnlocked) return true;
      o.game.audio.denied();
      return true;
    default:
      return false;
  }
}

export function ending(escaped) {
  if (!escaped) return null;
  return ['You got out', 'The fires are still burning. Something will see them.'];
}

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    lit: o.beaconThings.map((b) => !!b.lit),
    waitLeft: o.waitLeft,
    waitStarted: o.waitStarted,
    rescueArrived: o.rescueArrived,
    holdProgress: o.beaconThings.map((b) => b.hold?.progress ?? 0),
  };
}

export function applySnapshot(o, state) {
  if (!state) return;
  o.exitUnlocked = state.exitUnlocked;
  o.waitLeft = state.waitLeft ?? o.waitLeft;
  o.waitStarted = !!state.waitStarted;
  o.rescueArrived = !!state.rescueArrived;
  o.beaconThings.forEach((b, i) => {
    if (state.lit?.[i] && !b.lit) lightBeacon(o, b);
    if (b.hold) b.hold.progress = state.holdProgress?.[i] ?? 0;
  });
  o.things.forEach((thing, i) => {
    if (state.taken[i] === !!thing.taken) return;
    thing.taken = state.taken[i];
    if (thing.object && thing.kind !== 'beacon') thing.object.visible = !thing.taken;
  });
}

export function hud(o) {
  const lit = litCount(o);
  const title = 'Beacons';
  const lines = [
    `<span class="line ${lit >= o.beaconsNeeded ? 'done' : ''}">${lit >= o.beaconsNeeded ? '✓' : '•'} Signal fires ${lit}/${o.beaconsNeeded}</span>`,
  ];
  if (o.waitStarted && !o.exitUnlocked) {
    lines.push(`<span class="line warn">Rescue in ${clock(o.waitLeft)} — or reach extract</span>`);
  } else {
    lines.push(`<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? '✓ Exit open. Get out.' : 'Hold out for rescue'}</span>`);
  }
  return { title, lines };
}

export function carrying(o) {
  return o.beaconThings.map((b) => `<i class="${b.lit ? 'fitted' : b.hold?.active ? 'carried' : ''}"></i>`).join('');
}

export function hudState(o) {
  return {
    beaconsLit: litCount(o),
    beaconsNeeded: o.beaconsNeeded,
    waitLeft: o.waitLeft,
    waitStarted: !!o.waitStarted,
    rescueArrived: !!o.rescueArrived,
  };
}
