// Thrown-item direct hits: every flying inventory item can stun a monster on contact.
// Forgiving radius, per-monster cooldown, item-specific extras, co-op sync via host events.
import { exposeToSalts, applySaltsHitEvent } from '../salts.js';
import { noteMonsterStun } from '../progression/runStats.js';

export const HIT_RADIUS = 1.35;
export const STUN_DEFAULT = 2.0;
export const STUN_LOUD = 4.0; // sound grenade
export const STUN_WALL_KNOCK = 5.0; // crawler knocked off a wall
export const STUN_COOLDOWN = 6.0;
export const COOLDOWN_STUN_MUL = 0.5;

/** Half stun while the monster is still inside its 6 s hit cooldown. */
export function cooldownStunScale(threat, game) {
  const now = game?.seconds ?? threat?.alive ?? 0;
  return (threat?.hitCooldownUntil ?? 0) > now ? COOLDOWN_STUN_MUL : 1;
}

const LOUD_KINDS = new Set(['soundgrenade']);

/** Seconds of stun for this thrown kind (before monster-specific tweaks). */
export function stunForKind(kind, { onWall = false, stunMul = 1 } = {}) {
  if (onWall) return STUN_WALL_KNOCK * stunMul;
  if (LOUD_KINDS.has(kind)) return STUN_LOUD * stunMul;
  return STUN_DEFAULT * stunMul;
}

/**
 * Try a direct hit from a flying item at `at` against one threat.
 * Returns true if the hit landed (cooldown permitting).
 */
export function tryHitMonster(threat, kind, at, { game } = {}) {
  if (!threat || threat.banished || threat.bodiless) return false;
  if (!at || !Number.isFinite(at.x + at.z)) return false;
  const dx = threat.x - at.x;
  const dy = (threat.height ?? 0) - (at.y ?? 0);
  const dz = threat.z - at.z;
  // Forgiving cylinder: horizontal radius + some vertical slack for wall/ceiling crawlers.
  if (Math.hypot(dx, dz) > HIT_RADIUS) return false;
  if (Math.abs(dy) > 2.8) return false;

  const grab = game?.coop?.grabForThreat?.(threat) ?? (game?.coop?.grab?.killer === threat ? game.coop.grab : null);
  if (grab) {
    const saved = game.coop.tryKillSaveHit(threat, kind);
    if (saved) return true;
    return false;
  }

  const now = game?.seconds ?? threat.alive ?? 0;
  if ((threat.hitCooldownUntil ?? 0) > now) return false;

  // Salts: stun → frenzy pipeline (same as standing in the cloud).
  if (kind === 'salts') {
    if (exposeToSalts(threat, game)) {
      threat.hitCooldownUntil = now + STUN_COOLDOWN;
      return true;
    }
    return false;
  }

  const onWall = threat.surface && threat.surface !== 'floor';
  const stunMul = game?.perkMods?.stunMul ?? 1;
  const crowbarMul = kind === 'crowbar' ? (game?.perkMods?.crowbarStunMul ?? 1) : 1;
  const seconds = stunForKind(kind, { onWall, stunMul: stunMul * crowbarMul });
  applyThrownHit(threat, kind, seconds, { at, game, onWall });
  return true;
}

/** Apply hit to every living threat; returns the first one hit (if any). */
export function tryHitThreats(game, kind, at) {
  if (!game) return null;
  for (const threat of game.threats?.() ?? []) {
    if (tryHitMonster(threat, kind, at, { game })) return threat;
  }
  return null;
}

/** Item stun/deafen — never the flashlight squeal hook some monsters use for `stun()`. */
export function applyItemStun(threat, seconds) {
  if (typeof threat.hitStun === 'function') {
    threat.hitStun(seconds);
    return;
  }
  if (typeof threat.deafen === 'function') {
    threat.deafen(seconds);
    return;
  }
  if (typeof threat.stun === 'function') {
    threat.stun(seconds);
    return;
  }
  threat.stunFor = seconds;
  threat.enter?.('stunned');
}

export function applyThrownHit(threat, kind, seconds, { at, game, onWall = false } = {}) {
  const now = game?.seconds ?? threat.alive ?? 0;
  threat.hitCooldownUntil = now + STUN_COOLDOWN;
  threat.lastHitKind = kind;

  // Character reactions + shared stun.
  const id = threat.kind;
  if (id === 'still') {
    // Still One just freezes harder.
    threat.pinned = Math.max(threat.pinned ?? 0, seconds);
    threat.watched = true;
  } else if (id === 'hunger') {
    threat.sated = Math.max(threat.sated ?? 0, seconds);
    threat.hitFlinch = seconds;
    threat.enter?.('dormant');
  } else if (id === 'twins') {
    threat.linkBlind = Math.max(threat.linkBlind ?? 0, 4.5);
    applyItemStun(threat, seconds);
  } else if (id === 'grinner' || id === 'echo') {
    threat.blinkOut = Math.max(threat.blinkOut ?? 0, 1.2);
    threat.visible = false;
    if (threat.model?.root) threat.model.root.visible = false;
    applyItemStun(threat, seconds);
  } else if (id === 'crawler' && onWall) {
    threat.knockToFloor?.(seconds);
  } else {
    applyItemStun(threat, seconds);
  }

  // Item-specific extras (on top of stun).
  if (kind === 'flare') {
    threat.burnGlow = Math.max(threat.burnGlow ?? 0, 3.5);
    // Light-hunters lose lock.
    if (id === 'moth') {
      threat.lock = null;
      threat.enter?.('drift');
    }
    threat.onFlareHit?.();
  }
  if (kind === 'bottle') threat.onBottleHit?.();
  if (kind === 'musicbox' && threat.kind === 'lullaby') {
    threat.wound = Math.max(threat.wound ?? 0, 0.85);
    threat.calmFromBox = Math.max(threat.calmFromBox ?? 0, 20);
  }
  if (kind === 'salts' && threat.kind === 'anesthetist') {
    applyItemStun(threat, Math.max(seconds, 1.6));
  }

  playHitFeedback(threat, kind, at, game);
  if (!game?._applyingHitEvent) noteMonsterStun(game);

  // Co-op: host queues a compact hit event for guests.
  if (!game?._applyingHitEvent) {
    game?.coop?.reportHit?.({
      kind,
      monster: threat.kind,
      wildcard: !!threat.wildcard,
      x: threat.x,
      z: threat.z,
      seconds,
      onWall: !!onWall,
    });
  }
}

function playHitFeedback(threat, kind, at, game) {
  const audio = threat.audio ?? game?.audio;
  const pos = at ?? threat;
  if (audio?.burst) {
    audio.burst({ at: pos, duration: 0.12, freq: 900, sweepTo: 200, gain: 4, echo: 0.5 });
    audio.burst({ at: pos, duration: 0.08, freq: 2400, type: 'bandpass', gain: 2.2, echo: 0.3 });
  }
  if (threat.model) threat.model.hitFlash = 1;
}

/** Guest-side apply from a host hit event. */
export function applyHitEvent(game, event) {
  if (!event || !game) return;
  const list = game.threats?.() ?? [];
  const threat = list.find((m) => m.kind === event.monster && !!m.wildcard === !!event.wildcard)
    ?? list.find((m) => m.kind === event.monster);
  if (!threat) return;
  threat.x = event.x ?? threat.x;
  threat.z = event.z ?? threat.z;
  game._applyingHitEvent = true;
  try {
    if (event.salts || event.kind === 'salts') {
      applySaltsHitEvent(threat, event, game);
    } else {
      applyThrownHit(threat, event.kind, event.seconds ?? STUN_DEFAULT, {
        at: { x: event.x, z: event.z },
        game,
        onWall: event.onWall,
      });
    }
  } finally {
    game._applyingHitEvent = false;
  }
}
