// Floor snares: any threat that walks over an armed trap is pinned, then the trap is spent.
import { SNARE_RANGE } from './inventory.js';
import { cry } from './monsters/sounds.js';
import { clearFrenzyLook } from './salts.js';

export const SNARE_HOLD_SECONDS = 3.5;
export const SNARE_WILDCARD_HOLD_SECONDS = 2.5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function snareHoldFor(threat) {
  return threat?.wildcard ? SNARE_WILDCARD_HOLD_SECONDS : SNARE_HOLD_SECONDS;
}

/** Crawler on walls/ceilings never trips floor snares. */
export function canTripSnare(threat) {
  if (!threat || threat.banished) return false;
  if (threat.kind === 'crawler' && threat.surface !== 'floor') return false;
  return true;
}

/** Pin a threat at its feet for the snare duration. Frenzy does not grant immunity. */
export function catchInSnare(threat, at, seconds = snareHoldFor(threat)) {
  if (!canTripSnare(threat)) return false;
  if (distance(threat, at) > SNARE_RANGE) return false;

  threat.frenzyFor = 0;
  threat.saltsFrenzyPending = 0;
  threat.saltsStunFor = 0;
  clearFrenzyLook(threat);

  if (threat.kind === 'crawler' && typeof threat.snare === 'function') {
    return threat.snare(seconds);
  }

  threat.snarePin = { x: threat.x, z: threat.z };
  threat.snareHold = Math.max(threat.snareHold ?? 0, seconds);

  if (threat.kind === 'hollow' && typeof threat.deafen === 'function') {
    threat.deafen(seconds);
  } else if (threat.kind === 'still' && typeof threat.stun === 'function') {
    threat.stun(seconds);
  } else if (threat.kind === 'hunger') {
    threat.sated = Math.max(threat.sated ?? 0, seconds);
    threat.enter?.('dormant');
    cry(threat, 'hungerPulse', 0.5);
  } else if (typeof threat.stun === 'function') {
    threat.stun(seconds);
  } else {
    threat.stunFor = Math.max(threat.stunFor ?? 0, seconds);
    threat.enter?.('stunned');
    cry(threat, 'hurt');
  }
  return true;
}

/** Returns true when normal AI should be skipped this frame (pin active). */
export function tickSnarePin(threat, dt) {
  if (!(threat.snareHold > 0)) return false;
  threat.snareHold = Math.max(0, threat.snareHold - dt);
  if (threat.snarePin) {
    threat.x = threat.snarePin.x;
    threat.z = threat.snarePin.z;
    threat.speed = 0;
  }
  if (threat.kind === 'still') threat.pinned = Math.max(threat.pinned ?? 0, threat.snareHold);
  if (threat.snareHold > 0) return true;
  threat.snarePin = null;
  return false;
}

export function trySnareThreats(game, at) {
  for (const threat of game.threats?.() ?? []) {
    if (catchInSnare(threat, at, snareHoldFor(threat))) return threat;
  }
  return null;
}

export function animateSnareClamp(mesh, elapsed) {
  if (!mesh?.children?.length) return;
  const close = Math.min(1, elapsed / 0.22);
  const ring = mesh.children[0];
  const pad = mesh.children[1];
  if (ring) ring.scale.setScalar(1 - close * 0.35);
  if (pad) pad.position.y = 0.03 + close * 0.04;
  for (let i = 3; i < mesh.children.length; i++) {
    const spike = mesh.children[i];
    spike.position.y = 0.09 + (1 - close) * 0.06;
    spike.scale.y = 0.6 + close * 0.55;
  }
}