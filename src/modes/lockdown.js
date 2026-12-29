// Lockdown — solve 2 breaker switch-order puzzles, hold-E the blast door, escape.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import { HoldAction, isHoldingInteract, mat, mesh } from './common.js';
import {
  LOCKDOWN_BLAST_HOLD, LOCKDOWN_BLAST_NOISE, LOCKDOWN_BREAKERS, LOCKDOWN_SWITCHES,
  lockdownPowerRestored, lockdownToggleSwitch,
} from './logic.js';

export const meta = {
  id: 'lockdown',
  name: 'Lockdown',
  blurb: 'Restore power at two breaker panels, force the blast door open, and get out.',
};

function buildBreaker() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.7, 1.1, 0.2), mat({ color: 0x3a3a3a, metalness: 0.4 }), 0, 0.7, 0));
  const lamps = [];
  for (let i = 0; i < LOCKDOWN_SWITCHES; i++) {
    const sw = mesh(
      new THREE.BoxGeometry(0.12, 0.28, 0.08),
      mat({ color: 0x222222, emissive: 0x331100, emissiveIntensity: 0.4 }),
      -0.2 + i * 0.2, 0.75, 0.12,
    );
    g.add(sw);
    lamps.push(sw);
  }
  g.userData.lamps = lamps;
  return g;
}

function buildBlastDoor() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.BoxGeometry(2.4, 2.6, 0.25), mat({ color: 0x2a2e34, metalness: 0.55 }), 0, 1.3, 0),
    mesh(new THREE.BoxGeometry(0.3, 0.5, 0.15), mat({ color: 0x111111, metalness: 0.6 }), 0.7, 1.2, 0.15),
  );
  const lamp = mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2200, emissiveIntensity: 2 }),
    0, 2.4, 0.2,
  );
  g.add(lamp);
  g.userData.lamp = lamp;
  return g;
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
  const { level, world } = o.game;
  const avoid = world.items.filter((i) => i.kind !== 'fuse');
  const anchors = resolveModeAnchors(level, 'lockdown', { avoid });
  o.breakersNeeded = LOCKDOWN_BREAKERS;
  o.blastHold = new HoldAction(LOCKDOWN_BLAST_HOLD, { noise: LOCKDOWN_BLAST_NOISE });
  o.doorOpen = false;

  o.breakerThings = (anchors.breakers ?? []).map((cell, index) => {
    const object = o.placeProp(buildBreaker(), cell);
    const light = o.glow(cell, 0xffaa44, 0.7);
    const order = shuffledOrder(LOCKDOWN_SWITCHES);
    const puzzle = { order, progress: 0, solved: false };
    const breaker = o.addThing({
      kind: 'breaker', index, x: cell.x, z: cell.z, object, light, cell, puzzle, reach: 2.2,
    });
    // One interactable per physical switch, slightly offset so aiming picks them apart.
    breaker.switches = order.map((_, switchIndex) => o.addThing({
      kind: 'breakerSwitch',
      breakerIndex: index,
      switchIndex,
      x: cell.x + (switchIndex - 1) * 0.22,
      z: cell.z + 0.35,
      reach: 2.0,
      parent: breaker,
    }));
    // Reveal the order once when they first approach — shown in prompt via revealed flag.
    breaker.revealed = false;
    return breaker;
  });

  const doorCell = anchors.blastDoor;
  o.blastDoor = o.placeProp(buildBlastDoor(), doorCell);
  o.blastThing = o.addThing({
    kind: 'blastDoor', x: doorCell.x, z: doorCell.z, cell: doorCell, reach: 2.8,
  });
  o.blastLight = o.glow(doorCell, 0xff4422, 1.0);

  o.game.hud.say('Power is dead. Restore both breakers, then force the blast door.', 8);
}

export function update(o, dt, keys) {
  const target = o.game.target;
  const holding = isHoldingInteract(keys);
  const power = lockdownPowerRestored({
    solved: solvedCount(o), needed: o.breakersNeeded,
  });

  if (!power || o.doorOpen) {
    o.blastHold.reset();
    return;
  }
  const onDoor = target?.kind === 'blastDoor';
  if (o.blastHold.tick(dt, { holding, onTarget: onDoor, at: o.game.player, game: o.game })) {
    o.doorOpen = true;
    o.unlockExit();
    o.game.monster.anger = Math.max(o.game.monster.anger ?? 0, 0.85);
    o.game.announce('Blast door open. Alarms. GO.', 5);
    if (o.blastDoor?.userData.lamp) {
      o.blastDoor.userData.lamp.material.emissive.setHex(0x22ff66);
    }
  }
}

function solvedCount(o) {
  return o.breakerThings.filter((b) => b.puzzle.solved).length;
}

function paintBreaker(breaker) {
  const lamps = breaker.object?.userData.lamps ?? [];
  lamps.forEach((lamp, i) => {
    const on = i < breaker.puzzle.progress || breaker.puzzle.solved;
    lamp.material.emissiveIntensity = on ? 3 : 0.4;
    lamp.material.emissive.setHex(breaker.puzzle.solved ? 0x22ff66 : on ? 0xffaa22 : 0x331100);
  });
  if (breaker.light) breaker.light.intensity = breaker.puzzle.solved ? 1.6 : 0.7;
}

function orderHint(puzzle) {
  return puzzle.order.map((n) => n + 1).join('-');
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'breaker':
    case 'breakerSwitch': {
      const breaker = target.kind === 'breaker' ? target : o.breakerThings[target.breakerIndex];
      if (!breaker) return '';
      if (breaker.puzzle.solved) return 'Breaker restored';
      if (!breaker.revealed) return '[E] Read the switch order';
      if (target.kind === 'breakerSwitch') {
        return `[E] Flip switch ${target.switchIndex + 1} · need ${orderHint(breaker.puzzle)}`;
      }
      return `Order ${orderHint(breaker.puzzle)} — flip the switches`;
    }
    case 'blastDoor': {
      if (o.doorOpen) return 'Blast door open';
      if (!lockdownPowerRestored({ solved: solvedCount(o), needed: o.breakersNeeded })) {
        return `Sealed — restore breakers ${solvedCount(o)}/${o.breakersNeeded}`;
      }
      if (o.blastHold.active) return `Forcing door… ${Math.ceil(o.blastHold.left)}s`;
      return 'Hold [E] Force the blast door (alarms)';
    }
    case 'lockedExit':
      if (o.exitUnlocked) return undefined;
      return o.doorOpen ? '' : 'The exit is behind the blast door.';
    default: return undefined;
  }
}

export function interact(o, target, actor) {
  const { game } = o;
  switch (target.kind) {
    case 'breaker': {
      if (target.puzzle.solved) return true;
      if (!target.revealed) {
        target.revealed = true;
        game.announce(`Breaker order: ${orderHint(target.puzzle)}`, 5);
        return true;
      }
      return true;
    }
    case 'breakerSwitch': {
      const breaker = o.breakerThings[target.breakerIndex];
      if (!breaker || breaker.puzzle.solved) return true;
      if (!breaker.revealed) {
        breaker.revealed = true;
        game.announce(`Breaker order: ${orderHint(breaker.puzzle)}`, 5);
        return true;
      }
      const before = breaker.puzzle.progress;
      breaker.puzzle = lockdownToggleSwitch(breaker.puzzle, target.switchIndex);
      paintBreaker(breaker);
      game.makeNoise(actor.x, actor.z, 14);
      if (breaker.puzzle.solved) {
        // Mark switch things taken so prompts quiet down.
        for (const sw of breaker.switches ?? []) sw.taken = true;
        breaker.taken = true;
        game.audio.powerUp?.(breaker);
        game.announce(`Breaker ${solvedCount(o)}/${o.breakersNeeded} restored.`, 4);
        if (lockdownPowerRestored({ solved: solvedCount(o), needed: o.breakersNeeded })) {
          game.announce('Power is back. Force the blast door — it will scream.', 5);
        }
      } else if (breaker.puzzle.progress > before) {
        game.audio.pickUp();
        game.hud.say(`Switch ok · ${breaker.puzzle.progress}/${LOCKDOWN_SWITCHES}`, 1.5);
      } else {
        game.audio.denied();
        game.hud.say('Wrong switch. Sequence reset.', 2);
      }
      return true;
    }
    case 'blastDoor':
      if (o.doorOpen) return true;
      if (!lockdownPowerRestored({ solved: solvedCount(o), needed: o.breakersNeeded })) {
        game.audio.denied();
        return true;
      }
      // Co-op remotes tap to force the door; local players hold [E] in update().
      if (actor !== game.player && o.blastHold) {
        o.blastHold.progress = Math.min(1, o.blastHold.progress + 0.22);
        game.makeNoise(actor.x, actor.z, LOCKDOWN_BLAST_NOISE * 0.7);
        if (o.blastHold.progress >= 1) {
          o.doorOpen = true;
          o.unlockExit();
          game.monster.anger = Math.max(game.monster.anger ?? 0, 0.85);
          game.announce('Blast door open. Alarms. GO.', 5);
          if (o.blastDoor?.userData.lamp) o.blastDoor.userData.lamp.material.emissive.setHex(0x22ff66);
        }
      }
      return true;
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
  return ['You got out', 'The blast door is still screaming behind you.'];
}

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    doorOpen: o.doorOpen,
    breakers: o.breakerThings.map((b) => ({
      progress: b.puzzle.progress,
      solved: b.puzzle.solved,
      order: b.puzzle.order,
      revealed: !!b.revealed,
    })),
    blastProgress: o.blastHold?.progress ?? 0,
  };
}

export function applySnapshot(o, state) {
  if (!state) return;
  o.exitUnlocked = state.exitUnlocked;
  o.doorOpen = !!state.doorOpen;
  if (o.blastHold) o.blastHold.progress = state.blastProgress ?? 0;
  o.breakerThings.forEach((b, i) => {
    const remote = state.breakers?.[i];
    if (!remote) return;
    b.puzzle.progress = remote.progress;
    b.puzzle.solved = remote.solved;
    if (Array.isArray(remote.order)) b.puzzle.order = remote.order;
    b.revealed = !!remote.revealed;
    paintBreaker(b);
    if (b.puzzle.solved) for (const sw of b.switches ?? []) sw.taken = true;
  });
  if (o.doorOpen && o.blastDoor?.userData.lamp) {
    o.blastDoor.userData.lamp.material.emissive.setHex(0x22ff66);
  }
}

export function hud(o) {
  const solved = solvedCount(o);
  const title = 'Lockdown';
  const lines = [
    `<span class="line ${solved >= o.breakersNeeded ? 'done' : ''}">${solved >= o.breakersNeeded ? '✓' : '•'} Breakers ${solved}/${o.breakersNeeded}</span>`,
    `<span class="line ${o.doorOpen ? 'done' : o.blastHold?.active ? 'warn' : ''}">${o.doorOpen ? '✓ Blast door open' : 'Force the blast door'}</span>`,
    `<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? '✓ Exit open. Get out.' : 'Escape'}</span>`,
  ];
  return { title, lines };
}

export function carrying(o) {
  const solved = solvedCount(o);
  return [
    solved >= 1 ? 'fitted' : '',
    solved >= 2 ? 'fitted' : '',
    o.doorOpen ? 'fitted' : o.blastHold?.active ? 'carried' : '',
  ].map((s) => `<i class="${s}"></i>`).join('');
}

export function hudState(o) {
  return {
    breakersSolved: solvedCount(o),
    breakersNeeded: o.breakersNeeded,
    doorOpen: !!o.doorOpen,
    blastProgress: o.blastHold?.progress ?? 0,
  };
}
