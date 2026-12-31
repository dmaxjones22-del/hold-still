// Evidence: find the camera, photograph the anomalies (every flash is noise and light), then get the proof out.
import * as THREE from 'three';
import { resolveModeAnchors } from '../modeAnchors.js';
import { gauntletAnchorOpts } from '../gauntlet/quick.js';
import { applyTaken, mat, mesh, pickUp, returnLost } from './common.js';
import { between } from './placement.js';
import {
  EVIDENCE_AIM_DOT, EVIDENCE_AIM_RANGE, EVIDENCE_FLASH_COOLDOWN, EVIDENCE_FLASH_NOISE, EVIDENCE_FLASH_RANGE, EVIDENCE_NEEDED,
} from './logic.js';

const FLASH_SECONDS = 0.18;
/** How long the flash holds something that freezes when it is seen. */
const FLASH_PIN = 1.2;

const ANOMALY_STYLES = [
  { name: 'glyph', color: 0x66ffcc, build: buildGlyph },
  { name: 'doll', color: 0xff6688, build: buildDoll },
  { name: 'rift', color: 0xaa66ff, build: buildRift },
  { name: 'mark', color: 0xffcc44, build: buildMark },
  { name: 'eye', color: 0xff4444, build: buildEye },
];

export function buildCamera() {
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

export function setup(o) {
  o.photosNeeded = o.game.handicap?.evidenceNeeded ?? EVIDENCE_NEEDED;
  const anchors = resolveModeAnchors(o.game.level, 'evidence', {
    ...gauntletAnchorOpts(o.game, o.itemSpots()),
    extraCounts: { anomalies: o.photosNeeded },
  });
  o.flashes = 0;
  o.flashSpot = { x: 0, z: 0 };
  o.flashedAt = -Infinity;
  // Lives in the scene for the whole run: adding a light later makes every material recompile.
  o.flashLight = new THREE.PointLight(0xffffff, 0, EVIDENCE_FLASH_RANGE, 1.5);
  o.group.add(o.flashLight);

  const { camera } = anchors;
  const prop = o.placeProp(buildCamera(), camera, 0.7);
  prop.add(mesh(new THREE.BoxGeometry(0.5, 0.7, 0.4), mat({ color: 0x4a3b2a, roughness: 0.95 }), 0, -0.35, 0));
  o.cameraThing = o.addThing({ kind: 'camera', x: camera.x, z: camera.z, object: prop, light: o.glow(camera, 0x88aaff, 0.5) });
  o.anomalies = anchors.anomalies.map((cell, index) => {
    const style = ANOMALY_STYLES[index % ANOMALY_STYLES.length];
    return o.addThing({
      kind: 'anomaly', index, x: cell.x, z: cell.z, object: o.placeProp(style.build(), cell), glow: o.glow(cell, style.color, 0.9),
    });
  });
  o.game.hud.say('Find the camera. Photograph every anomaly, then get out. The flash will call it.', 8);
}

/** An anomaly that has been photographed counts as taken, but stays where it is. */
const photosOf = (o) => o.anomalies.filter((anomaly) => anomaly.taken).length;
const complete = (o) => photosOf(o) >= o.photosNeeded;

export function update(o) {
  returnLost(o, [o.cameraThing], 0);
}

export function tick(o) {
  o.flashLight.intensity = o.time - o.flashedAt < FLASH_SECONDS ? 40 : 0;
}

export function prompt(o, target) {
  switch (target.kind) {
    case 'camera': return '[E] Take camera';
    case 'anomaly': return o.game.player.inventory.count('camera') ? 'Aim, and use the camera' : 'Needs the camera';
    case 'lockedExit':
      if (o.exitUnlocked) return '';
      return complete(o) ? '[E] Unlock the exit' : `Locked: photograph the anomalies (${photosOf(o)}/${o.photosNeeded})`;
    default: return undefined;
  }
}

export function interact(o, target, actor) {
  switch (target.kind) {
    case 'camera': pickUp(o, target, actor, 'A camera. Select it, aim at the anomalies and use it.'); return true;
    case 'anomaly': o.tell(actor, 'Select the camera, aim at the anomaly and use it.', 3, true); return true;
    case 'lockedExit':
      if (o.exitUnlocked) return true;
      if (complete(o)) {
        o.unlockExit();
        o.game.announce('You have the proof. The door is open. GO.', 5);
      } else o.tell(actor, `${o.photosNeeded - photosOf(o)} still to photograph.`, 2, true);
      return true;
    default: return false;
  }
}

/** The use key. `actor` is a teammate when the host works out their photo. Returns true if it was the camera. */
export function handleUse(o, actor) {
  const { game } = o;
  const own = actor === game.player;
  if (own && game.player.inventory.current !== 'camera') return false;
  if (own && game.player.locker) {
    o.tell(actor, 'Get out of the locker to use the camera.', 2, true);
    return true;
  }
  if (o.time - o.flashedAt < EVIDENCE_FLASH_COOLDOWN) return true;
  showFlash(o, actor);
  if (own) {
    game.look.tint.setRGB(1, 0.98, 0.9);
    game.look.tintAmount = 0.85;
  }
  if (game.coop?.active && !game.coop.isHost) return true; // the host decides what is in the picture

  o.flashes++;
  startle(game, actor);
  const anomaly = inFrame(o, actor);
  if (!anomaly) {
    o.tell(actor, 'Nothing new in the frame.', 2);
    return true;
  }
  anomaly.taken = true;
  dim(anomaly);
  game.announce(complete(o) ? 'That is all of them. Unlock the exit.' : `Photo ${photosOf(o)}/${o.photosNeeded}.`, 4);
  return true;
}

function showFlash(o, { x, z }) {
  o.flashedAt = o.time;
  o.flashSpot = { x, z };
  o.flashLight.position.set(x, 1.5, z);
  o.game.audio.burst({ at: { x, z }, duration: 0.08, freq: 900, type: 'bandpass', gain: 1.4 });
}

/** What the flash does to the monster: the noise always carries, and the light matters if it can see it. */
function startle(game, at) {
  const { level, monster } = game;
  game.makeNoise(at.x, at.z, EVIDENCE_FLASH_NOISE);
  if (between(monster, at) > EVIDENCE_FLASH_RANGE || !level.canSee(at.x, at.z, monster.x, monster.z)) return;
  if (monster.seeFlash) monster.seeFlash(at);
  else if ('pinned' in monster) monster.pinned = Math.max(monster.pinned, FLASH_PIN);
}

function inFrame(o, actor) {
  let best = null;
  let bestFacing = EVIDENCE_AIM_DOT;
  for (const anomaly of o.anomalies) {
    const dx = anomaly.x - actor.x;
    const dz = anomaly.z - actor.z;
    const distance = Math.hypot(dx, dz);
    if (anomaly.taken || distance > EVIDENCE_AIM_RANGE) continue;
    const facing = distance < 0.5 ? 1 : (-dx * Math.sin(actor.yaw) - dz * Math.cos(actor.yaw)) / distance;
    if (facing < bestFacing || !o.game.level.canSee(actor.x, actor.z, anomaly.x, anomaly.z)) continue;
    best = anomaly;
    bestFacing = facing;
  }
  return best;
}

function dim(anomaly) {
  anomaly.glow.intensity = 0.15;
  anomaly.object.scale.setScalar(0.85);
}

export const ending = () => ['You got the proof out', 'The photos are still warm. Something in them has moved.'];

export function snapshot(o) {
  return {
    taken: o.things.map((thing) => !!thing.taken),
    exitUnlocked: o.exitUnlocked,
    flashes: o.flashes,
    flashSpot: o.flashSpot,
  };
}

export function applySnapshot(o, state) {
  o.exitUnlocked = state.exitUnlocked;
  applyTaken([o.cameraThing], state.taken);
  o.anomalies.forEach((anomaly, i) => {
    if (!state.taken[i + 1] || anomaly.taken) return; // the camera is the first thing
    anomaly.taken = true;
    dim(anomaly);
  });
  // Our own flash was already shown when the key was pressed.
  if (state.flashes > o.flashes && o.time - o.flashedAt > EVIDENCE_FLASH_COOLDOWN) showFlash(o, state.flashSpot);
  o.flashes = state.flashes;
}

export function hud(o) {
  return {
    title: 'Evidence',
    lines: [
      `<span class="line ${o.cameraThing.taken ? 'done' : ''}">Camera</span>`,
      `<span class="line ${complete(o) ? 'done' : ''}">Photos ${photosOf(o)}/${o.photosNeeded}</span>`,
      `<span class="line ${o.exitUnlocked ? 'done' : ''}">${o.exitUnlocked ? 'Exit open. Get out.' : 'Unlock the exit'}</span>`,
    ],
  };
}

export function hudState(o) {
  return { hasCamera: !!o.cameraThing.taken, photos: photosOf(o), photosNeeded: o.photosNeeded };
}
