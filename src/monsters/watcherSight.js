// The Watcher’s poor eyes: short range, narrow forward cone, line of sight only.
import * as THREE from 'three';
import { isWatched } from './common.js';
import { getSenseMul } from '../senses.js';

/** Metres it can make out movement or noise-lit shapes in its forward cone. */
export const WATCHER_SIGHT_RANGE = 8;
/** With your flashlight on it (or on you in its cone), it spots you from further away. */
export const WATCHER_SIGHT_LIT_RANGE = 12;
/** A still survivor in the dark beyond this stays invisible. */
export const WATCHER_SIGHT_STILL_DARK = 3;
/** Full field of view; half-angle used against `monster.heading`. */
export const WATCHER_SIGHT_FOV_DEG = 70;

const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const halfFovRad = (WATCHER_SIGHT_FOV_DEG / 2) * (Math.PI / 180);

function flashlightHelps(player, monster, level) {
  if (!player?.camera) return (player?.flashlightOn || (player?.burst ?? 0) > 0.2);
  const lit = player.flashlightOn || (player.burst ?? 0) > 0.2;
  if (!lit) return false;
  return isWatched(player.camera, level, { x: monster.x, z: monster.z, centreHeight: 1.55 }, { range: WATCHER_SIGHT_LIT_RANGE + 2 });
}

function sightRange(monster, player, level) {
  const dist = between(monster, player);
  const moving = !player.isStill;
  const lit = flashlightHelps(player, monster, level);
  const sense = getSenseMul(player, 'sight');
  if (!moving && !lit && dist > WATCHER_SIGHT_STILL_DARK * sense) return 0;
  if (lit) return WATCHER_SIGHT_LIT_RANGE * sense;
  if (moving) return WATCHER_SIGHT_RANGE * sense;
  return WATCHER_SIGHT_STILL_DARK * sense;
}

/** True when the Watcher’s cone and line of sight reach the survivor. */
export function watcherSeesPlayer(monster, player, level) {
  if (!player || player.downed || player.escaped || player.locker) return false;
  const dist = between(monster, player);
  if (dist > sightRange(monster, player, level)) return false;

  const dx = player.x - monster.x;
  const dz = player.z - monster.z;
  const toPlayer = Math.atan2(dx, dz);
  if (Math.abs(wrapAngle(toPlayer - monster.heading)) > halfFovRad) return false;

  return level.canSee(monster.x, monster.z, player.x, player.z);
}