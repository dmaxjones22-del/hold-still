// Lockdown: set the switches on two breaker panels in the right order, force the blast door, and get out.
import * as THREE from 'three';
import { CELL } from '../level.js';
import { resolveModeAnchors } from '../modeAnchors.js';
import { gauntletAnchorOpts } from '../gauntlet/quick.js';
import { HoldAction, mat, mesh, openSide } from './common.js';
import { exitApproach } from './placement.js';
import { LOCKDOWN_BLAST_HOLD, LOCKDOWN_BLAST_NOISE, LOCKDOWN_BREAKERS, LOCKDOWN_SWITCHES, lockdownToggleSwitch } from './logic.js';

const SWITCH_GAP = 0.45;
const DOOR_LIFT = 2.7;
const ALARM_EVERY = 0.7;

function buildBreaker(switchCount = LOCKDOWN_SWITCHES) {
  const group = new THREE.Group();
  group.add(mesh(new THREE.BoxGeometry(1.5, 1.3, 0.2), mat({ color: 0x3a3a3a, metalness: 0.4 }), 0, 0.95, -0.3));
  group.userData.switches = Array.from({ length: switchCount }, (_, i) => {
    const x = (i - (switchCount - 1) / 2) * SWITCH_GAP;
    const lever = mesh(new THREE.BoxGeometry(0.14, 0.34, 0.12), mat({ color: 0x222222, emissive: 0x331100 }), x, 1.1, -0.16);
    // One, two or three dots under each switch, so they can be told apart.
    for (let dot = 0; dot <= i; dot++) {
      group.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0xd9d2c0 }), x + (dot - i / 2) * 0.08, 0.78, -0.19));
    }
    group.add(lever);
    return lever;
  });
  return group;
}

function buildBlastDoor() {
  const group = new THREE.Group();
  const lamp = mesh(new THREE.SphereGeometry(0.08, 8, 6), mat({ color: 0x330000, emissive: 0xff2200, emissiveIntensity: 2 }), 0, 2.3, -0.16);
  group.add(
    mesh(new THREE.BoxGeometry(CELL, 2.6, 0.2), mat({ color: 0x2a2e34, metalness: 0.55 }), 0, 1.3, 0),
    mesh(new THREE.BoxGeometry(0.4, 0.5, 0.12), mat({ color: 0xc08a1a, metalness: 0.4 }), 0.6, 1.2, -0.14),
    lamp,
  );
  group.userData.lamp = lamp;
  return group;
}

function shuffledOrder(n) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function setup(o) {
  const { level } = o.game;
  const anchors = resolveModeAnchors(level, 'lockdown', gauntletAnchorOpts(o.game, o.itemSpots()));
  o.breakersNeeded = o.game.handicap?.lockdownBreakers ?? LOCKDOWN_BREAKERS;
  o.switchCount = o.game.handicap?.lockdownSwitches ?? LOCKDOWN_SWITCHES;
  o.doorOpen = false;
  o.blastHold = new HoldAction((o.game.handicap?.lockdownBlast ?? LOCKDOWN_BLAST_HOLD) * (o.game.handicap?.objectiveMul ?? 1), LOCKDOWN_BLAST_NOISE);
  o.alarmIn = 0;

  o.breakers = anchors.breakers.map((cell, index) => {
    const [dx, dz] = openSide(level, cell);
    const panel = o.placeProp(buildBreaker(o.switchCount), cell);
    panel.rotation.y = Math.atan2(dx, dz);
    for (let i = 0; i < o.switchCount; i++) {
      const side = (i - (o.switchCount - 1) / 2) * SWITCH_GAP;
      o.addThing({
        kind: 'breakerSwitch', index: index * LOCKDOWN_SWITCHES + i, breaker: index, number: i,
        x: cell.x - dx * 0.16 + dz * side, z: cell.z - dz * 0.16 - dx * side, reach: 2.2,
      });
    }
    return { panel, light: o.glow(cell, 0xffaa44, 1.2), order: shuffledOrder(o.switchCount), progress: 0, solved: false, revealed: false };
  });

  // By default it stands right in front of the exit; a declared spot gets it in the middle of that cell.
  const cell = anchors.blastDoor;
  const [exit] = level.find('X');
  const atExit = cell === exitApproach(level);
  const [dx, dz] = atExit ? [Math.sign(exit.col - cell.col), Math.sign(exit.row - cell.row)] : openSide(level, cell).map((n) => -n);
  const shift = atExit ? CELL * 0.4 : 0;
  const place = { x: cell.x + dx * shift, z: cell.z + dz * shift };
  o.blastDoor = o.placeProp(buildBlastDoor(), place);
  o.blastDoor.rotation.y = Math.atan2(dx, dz);
  o.blastThing = o.addThing({ kind: 'blastDoor', ...place, reach: 2.8, holdable: true });
  o.glow(cell, 0xff4422, 1.0);
  o.game.hud.say(o.breakersNeeded === 1
    ? 'The power is out. Set the breaker panel, then force the blast door at the exit.'
    : 'The power is out. Set both breaker panels, then force the blast door at the exit.', 8);
}

const solvedCount = (o) => o.breakers.filter((breaker) => breaker.solved).length;
const powered = (o) => solvedCount(o) >= o.breakersNeeded;
const orderText = ({ order }) => order.map((n) => n + 1).join(' – ');

export function update(o, dt, keys) {
  if (!powered(o) || o.doorOpen) return;
  if (!o.blastHold.tick(dt, o.holderOf(o.blastThing, keys), o.game)) return;
  o.doorOpen = true;
  o.blastThing.taken = true;
  o.unlockExit();
  o.game.monster.anger = Math.max(o.game.monster.anger, 0.85);
  o.game.announce('The blast door is open, and everything heard it. GO.', 5);
}

export function tick(o, dt) {
  for (const { panel, light, progress, solved, order } of o.breakers) {
    panel.userData.switches.forEach((lever, i) => {
      const on = solved || order.indexOf(i) < progress;
      lever.rotation.x = on ? -0.5 : 0.5;
      lever.material.emissive.setHex(solved ? 0x22ff66 : on ? 0xffaa22 : 0x331100);
    });
    light.color.setHex(solved ? 0x22ff66 : 0xffaa44);
  }
  o.blastDoor.userData.lamp.material.emissive.setHex(o.doorOpen ? 0x22ff66 : powered(o) ? 0xffaa22 : 0xff2200);
  const { position } = o.blastDoor;
  if (o.doorOpen) position.y = Math.min(DOOR_LIFT, position.y + dt * 1.8);
  else position.y = o.blastHold.progress * 0.35;

  o.alarmIn -= dt;
  if (o.doorOpen || !o.blastHold.active || o.alarmIn > 0) return;
  o.alarmIn = ALARM_EVERY;
  o.game.audio.tone({ at: o.blastThing, type: 'square', from: 620, to: 430, duration: 0.5, gain: 0.7, attack: 0.02, echo: 0.8 });
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'breakerSwitch': {
      const breaker = o.breakers[target.breaker];
      if (!breaker.revealed) return '[E] Read the switch order';
      return `[E] Switch ${target.number + 1} (${breaker.progress}/${o.switchCount} set)`;
    }
    case 'blastDoor':
      if (!powered(o)) return `No power: breaker panels ${solvedCount(o)}/${o.breakersNeeded}`;
      return o.blastHold.active ? `Forcing the door… ${Math.ceil(o.blastHold.left)}s` : 'Hold [E] Force the blast door (alarms)';
    default: return undefined;
  }
}

export function interact(o, target, actor) {
  const { game } = o;
  if (target.kind === 'blastDoor') {
      if (!powered(o)) o.tell(actor, o.breakersNeeded === 1 ? 'It has no power. Set the breaker panel.' : 'It has no power. Set both breaker panels.', 2.5, true);
    return true;
  }
  if (target.kind !== 'breakerSwitch') return false;
  const breaker = o.breakers[target.breaker];
  if (breaker.solved) return true;
  if (!breaker.revealed) {
    breaker.revealed = true;
    game.announce(`The panel reads: ${orderText(breaker)}`, 6);
    return true;
  }
  Object.assign(breaker, lockdownToggleSwitch(breaker, target.number));
  game.makeNoise(actor.x, actor.z, 14);
  if (breaker.solved) {
    for (const thing of o.things) if (thing.breaker === target.breaker) thing.taken = true;
    game.audio.powerUp(target);
    game.announce(powered(o) ? 'Power is back. Force the blast door. It will scream.' : `Breaker panel ${solvedCount(o)}/${o.breakersNeeded} set.`, 5);
  } else if (breaker.progress > 0) game.audio.installFuse(target);
  else o.tell(actor, `Wrong switch. It reads: ${orderText(breaker)}`, 4, true);
  return true;
}

export const ending = () => ['You got out', 'The blast door is still screaming behind you.'];

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    doorOpen: o.doorOpen,
    breakers: o.breakers.map(({ order, progress, solved, revealed }) => ({ order, progress, solved, revealed })),
    blastProgress: o.blastHold.progress,
  };
}

export function applySnapshot(o, state) {
  o.exitUnlocked = state.exitUnlocked;
  o.doorOpen = state.doorOpen;
  o.blastHold.progress = state.blastProgress;
  o.breakers.forEach((breaker, i) => Object.assign(breaker, state.breakers[i]));
  o.things.forEach((thing, i) => { thing.taken = !!state.taken[i]; });
}

export function hud(o) {
  return {
    title: 'Lockdown',
    lines: [
      `<span class="line ${powered(o) ? 'done' : ''}">Breaker panels ${solvedCount(o)}/${o.breakersNeeded}</span>`,
      `<span class="line ${o.doorOpen ? 'done' : ''}">${o.doorOpen ? 'Exit open. Get out.' : 'Force the blast door'}</span>`,
    ],
  };
}

export function hudState(o) {
  return {
    breakersSolved: solvedCount(o),
    breakersNeeded: o.breakersNeeded,
    doorOpen: o.doorOpen,
    blastProgress: o.blastHold.progress,
  };
}
