// Evidence — find a camera, photograph anomalies (flash = noise + light), then exit.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import { between, inventoryFor, mat, mesh } from './common.js';
import { ensureMissionItems } from './items.js';
import {
  EVIDENCE_AIM_DOT, EVIDENCE_AIM_RANGE, EVIDENCE_FLASH_NOISE, EVIDENCE_FLASH_RANGE,
  EVIDENCE_NEEDED, evidenceCanUnlock,
} from './logic.js';

ensureMissionItems();

export const meta = {
  id: 'evidence',
  name: 'Evidence',
  blurb: 'Find a camera, photograph the anomalies around the map, then get the proof to the exit.',
};

const ANOMALY_STYLES = [
  { name: 'glyph', color: 0x66ffcc, build: buildGlyph },
  { name: 'doll', color: 0xff6688, build: buildDoll },
  { name: 'rift', color: 0xaa66ff, build: buildRift },
  { name: 'mark', color: 0xffcc44, build: buildMark },
  { name: 'eye', color: 0xff4444, build: buildEye },
];

function buildCamera() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.BoxGeometry(0.36, 0.22, 0.22), mat({ color: 0x222222, metalness: 0.4 }), 0, 0.14, 0),
    mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 10), mat({ color: 0x111111, metalness: 0.5 }), 0, 0.14, 0.16),
    mesh(new THREE.BoxGeometry(0.12, 0.06, 0.08), mat({ color: 0x444444 }), -0.1, 0.28, 0),
  );
  return g;
}

function buildGlyph() {
  const g = new THREE.Group();
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.45, 6),
    new THREE.MeshBasicMaterial({ color: 0x66ffcc, side: THREE.DoubleSide }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  g.add(glow);
  g.add(mesh(new THREE.BoxGeometry(0.15, 1.1, 0.08), mat({ color: 0x1a332c, emissive: 0x226655 }), 0, 0.55, 0));
  return g;
}

function buildDoll() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.SphereGeometry(0.12, 8, 6), mat({ color: 0xe8dcc8, emissive: 0x331122 }), 0, 1.35, 0),
    mesh(new THREE.BoxGeometry(0.22, 0.45, 0.14), mat({ color: 0x6a2040, emissive: 0x220011 }), 0, 1.0, 0),
    mesh(new THREE.BoxGeometry(0.02, 0.5, 0.02), mat({ color: 0x333333 }), 0, 1.7, 0),
  );
  return g;
}

function buildRift() {
  const g = new THREE.Group();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xaa66ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  plane.position.y = 0.9;
  g.add(plane);
  return g;
}

function buildMark() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), mat({ color: 0x2a2210, emissive: 0x664400 }), 0, 0.04, 0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16), new THREE.MeshBasicMaterial({ color: 0xffcc44 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  g.add(ring);
  return g;
}

function buildEye() {
  const g = new THREE.Group();
  g.add(
    mesh(new THREE.SphereGeometry(0.22, 10, 8), mat({ color: 0x220000, emissive: 0xaa1111, emissiveIntensity: 2 }), 0, 1.1, 0),
    mesh(new THREE.SphereGeometry(0.08, 8, 6), mat({ color: 0x111111 }), 0, 1.1, 0.16),
  );
  return g;
}

function facingDot(player, target) {
  const dx = target.x - player.x;
  const dz = target.z - player.z;
  const dist = Math.hypot(dx, dz) || 1;
  return (-dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / dist;
}

export function setup(o) {
  const { level, world } = o.game;
  const avoid = world.items.filter((i) => i.kind !== 'fuse');
  const anchors = resolveModeAnchors(level, 'evidence', { avoid });
  o.photosNeeded = EVIDENCE_NEEDED;
  o.photos = 0;
  o.hasCamera = false;

  const camCell = anchors.camera;
  const cam = o.placeProp(buildCamera(), camCell, 0.7);
  cam.add(mesh(new THREE.BoxGeometry(0.5, 0.7, 0.4), mat({ color: 0x4a3b2a, roughness: 0.95 }), 0, -0.35, 0));
  o.cameraLight = o.glow(camCell, 0x88aaff, 0.5);
  o.cameraThing = o.addThing({ kind: 'camera', x: camCell.x, z: camCell.z, object: cam, cell: camCell });

  o.anomalies = (anchors.anomalies ?? []).map((cell, index) => {
    const style = ANOMALY_STYLES[index % ANOMALY_STYLES.length];
    const object = o.placeProp(style.build(), cell);
    const light = o.glow(cell, style.color, 0.9);
    return o.addThing({
      kind: 'anomaly', index, name: style.name, x: cell.x, z: cell.z, object, light, cell, photographed: false,
    });
  });

  o.game.hud.say('Find the camera. Photograph every anomaly, then get out. The flash will call it.', 8);
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'camera': return '[E] Take camera';
    case 'anomaly':
      if (target.photographed) return 'Already photographed';
      if (!o.hasCamera && inventoryCountSafe(o) === 0) return 'Needs the camera';
      return 'Aim and use the camera';
    case 'lockedExit':
      if (o.exitUnlocked) return undefined;
      if (evidenceCanUnlock({ photos: o.photos, needed: o.photosNeeded, hasCamera: o.hasCamera })) {
        return '[E] Seal the evidence and unlock the exit';
      }
      return `Locked: photograph anomalies ${o.photos}/${o.photosNeeded}`;
    default: return undefined;
  }
}

function inventoryCountSafe(o) {
  return o.game.player.inventory.count('camera');
}

export function interact(o, target, actor) {
  const { game } = o;
  const inv = inventoryFor(game, actor);
  switch (target.kind) {
    case 'camera': {
      if (!inv.add('camera')) {
        game.audio.denied();
        game.hud.say('Inventory full. Use an item to free a slot.', 2.5);
        return true;
      }
      target.taken = true;
      if (target.object) target.object.visible = false;
      if (o.cameraLight) o.cameraLight.intensity = 0;
      o.hasCamera = true;
      game.audio.pickUp();
      game.makeNoise(actor.x, actor.z, 6);
      game.announce('Camera ready. Aim at the anomalies and use it.', 5);
      return true;
    }
    case 'anomaly':
      game.audio.denied();
      game.hud.say('Select the camera and use it while aiming at the anomaly.', 3);
      return true;
    case 'lockedExit':
      if (o.exitUnlocked) return true;
      if (evidenceCanUnlock({ photos: o.photos, needed: o.photosNeeded, hasCamera: o.hasCamera })) {
        o.unlockExit();
        game.announce('Evidence sealed. The door is open. GO.', 5);
      } else game.audio.denied();
      return true;
    default:
      return false;
  }
}

/** Use-key handler: photograph the aimed anomaly when the camera is selected. */
export function handleUse(o, actor = o.game.player) {
  const { game } = o;
  const inv = actor === game.player ? game.player.inventory : null;
  if (actor === game.player && inv?.current !== 'camera') return false;
  if (actor === game.player && game.player.locker) {
    game.audio.denied();
    game.hud.say('Get out of the locker to use the camera.', 2);
    return true;
  }
  o.hasCamera = true;
  // Guests only flash locally; the host applies the photo via reportUse.
  if (game.coop?.active && !game.coop.isHost && actor === game.player) {
    flash(o, actor);
    return true;
  }
  const target = bestAnomaly(o, actor);
  // Flash always fires — noise and light even on a miss.
  flash(o, actor);
  if (!target) {
    if (actor === game.player) game.hud.say('Nothing in frame. Aim at a glowing anomaly.', 2.5);
    return true;
  }
  if (target.photographed) {
    if (actor === game.player) game.hud.say('Already photographed.', 2);
    return true;
  }
  target.photographed = true;
  target.taken = true;
  o.photos++;
  if (target.light) target.light.intensity = 0.15;
  if (target.object) target.object.scale.setScalar(0.85);
  game.announce(`Photo ${o.photos}/${o.photosNeeded}.`, 3);
  if (o.photos >= o.photosNeeded) {
    game.announce('All anomalies logged. Unlock the exit.', 5);
  }
  return true;
}

function bestAnomaly(o, actor = o.game.player) {
  let best = null;
  let bestScore = EVIDENCE_AIM_DOT;
  for (const anomaly of o.anomalies) {
    if (anomaly.photographed) continue;
    const dist = between(actor, anomaly);
    if (dist > EVIDENCE_AIM_RANGE) continue;
    const dot = facingDot(actor, anomaly);
    if (dot < bestScore) continue;
    if (!o.game.level.canSee(actor.x, actor.z, anomaly.x, anomaly.z)) continue;
    best = anomaly;
    bestScore = dot;
  }
  return best;
}

function flash(o, at) {
  const { game } = o;
  game.makeNoise(at.x, at.z, EVIDENCE_FLASH_NOISE);
  game.look.tint.setRGB(1, 0.98, 0.9);
  game.look.tintAmount = 0.85;
  game.audio.burst?.({ duration: 0.08, freq: 900, type: 'bandpass', gain: 0.55 });
  // Brief point light so Still One / vision hunters react to the flash.
  const light = new THREE.PointLight(0xffffff, 8, EVIDENCE_FLASH_RANGE, 1.5);
  light.position.set(at.x, 1.5, at.z);
  game.scene.add(light);
  setTimeout(() => game.scene.remove(light), 180);
  // Still One: treat a nearby flash as being watched briefly.
  if (game.monster.kind === 'still' && between(game.monster, at) < EVIDENCE_FLASH_RANGE) {
    game.monster.watched = true;
    game.monster.pinned = Math.max(game.monster.pinned ?? 0, 1.2);
  }
}

export function ending(escaped) {
  if (!escaped) return null;
  return ['You got out', 'The photos are still warm. Something in them moved.'];
}

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    photos: o.photos,
    hasCamera: o.hasCamera,
    photographed: o.anomalies.map((a) => !!a.photographed),
  };
}

export function applySnapshot(o, state) {
  if (!state) return;
  o.exitUnlocked = state.exitUnlocked;
  o.photos = state.photos ?? o.photos;
  o.hasCamera = !!state.hasCamera;
  o.things.forEach((thing, i) => {
    if (state.taken[i] === !!thing.taken) return;
    thing.taken = state.taken[i];
    if (thing.object) thing.object.visible = !thing.taken;
  });
  o.anomalies.forEach((a, i) => {
    a.photographed = !!state.photographed?.[i];
    if (a.photographed && a.light) a.light.intensity = 0.15;
  });
}

export function hud(o) {
  const title = 'Evidence';
  const lines = [
    `<span class="line ${o.hasCamera ? 'done' : ''}">${o.hasCamera ? '✓' : '•'} Camera</span>`,
    `<span class="line ${o.photos >= o.photosNeeded ? 'done' : ''}">${o.photos >= o.photosNeeded ? '✓' : '•'} Photos ${o.photos}/${o.photosNeeded}</span>`,
    `<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? '✓ Exit unlocked. Get out.' : 'Unlock the exit'}</span>`,
  ];
  return { title, lines };
}

export function carrying(o) {
  const states = [
    o.hasCamera ? 'fitted' : '',
    ...Array.from({ length: Math.min(3, o.photosNeeded) }, (_, i) => {
      const filled = Math.floor((o.photos / o.photosNeeded) * 3);
      return i < filled ? 'carried' : '';
    }),
  ];
  return states.map((s) => `<i class="${s}"></i>`).join('');
}

export function hudState(o) {
  return {
    hasCamera: !!o.hasCamera,
    photos: o.photos,
    photosNeeded: o.photosNeeded,
  };
}
