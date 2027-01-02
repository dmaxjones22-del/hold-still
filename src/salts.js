// Smelling Salts — self buff / self-revive, and a thrown pungent cloud that stuns then frenzies.
import * as THREE from 'three';
import {
  SALTS_CLOUD_RANGE, SALTS_CLOUD_SECONDS, SALTS_CLOUD_STUN, SALTS_FRENZY_MAX, SALTS_FRENZY_MIN,
  SALTS_IMMUNE, SALTS_SECONDS,
} from './inventory.js';
import { applyItemStun } from './monsters/hits.js';
import { applyStimCrash, maxStaminaOf } from './stamina.js';
import { wakeFromSalts, ANESTHETIST } from './monsters/anesthetist.js';

const clouds = []; // { x, z, elapsed, mesh, light, hit: Set }

function wakeNearbySleepers(who, game) {
  if (!who || !game) return;
  const party = game.coop?.livingSurvivors?.() ?? [game.player];
  for (const other of party) {
    if (!other || other === who || !other.asleep) continue;
    const ax = other.x ?? other.at?.x;
    const az = other.z ?? other.at?.z;
    if (!Number.isFinite(ax) || !Number.isFinite(az)) continue;
    if (Math.hypot(ax - who.x, az - who.z) <= ANESTHETIST.wakeRange) wakeFromSalts(other);
  }
}

/** Apply the personal salts buff to a survivor. */
export function applySalts(player, game, { seconds = SALTS_SECONDS } = {}) {
  if (!player) return false;
  const dur = seconds * (player.perkMods?.stimDurationMul ?? 1);
  player.saltsFor = Math.max(player.saltsFor ?? 0, dur);
  player.rotSlow = 1;
  wakeFromSalts(player);
  wakeNearbySleepers(player, game);
  player.stamina = Math.max(player.stamina ?? 0, maxStaminaOf(player) * 0.35);
  player.exhausted = false;
  player._shadowDrainImmune = true;
  const audio = game?.audio;
  if (audio?.burst) {
    audio.burst({ duration: 0.08, freq: 2800, type: 'bandpass', q: 3, gain: 0.45 });
    audio.tone?.({ type: 'sine', from: 520, to: 180, duration: 0.35, gain: 0.22, echo: 0.2 });
  }
  if (game?.look) {
    game.look.tint.setRGB(0.95, 0.98, 1);
    game.look.tintAmount = Math.max(game.look.tintAmount ?? 0, 0.55);
    game.look.fade = 0;
    game.look.blink = 0;
  }
  game?.hud?.say?.('Smelling salts. Stay sharp.', 2.5);
  return true;
}

/** Tick the personal buff. */
export function tickSalts(player, dt) {
  if (!player?.saltsFor) {
    if (player) player._shadowDrainImmune = false;
    return;
  }
  player.saltsFor = Math.max(0, player.saltsFor - dt);
  if (player.saltsFor > 0) {
    player.rotSlow = 1;
    player._shadowDrainImmune = true;
  } else {
    player._shadowDrainImmune = false;
    applyStimCrash(player);
  }
}

function consumeSalts(player) {
  const inv = player?.inventory;
  if (inv?.consume) return inv.consume('salts');
  const slots = Array.isArray(inv) ? inv : inv?.slots;
  if (!slots) return false;
  const i = slots.indexOf('salts');
  if (i < 0) return false;
  slots[i] = null;
  if (Array.isArray(player.charges)) player.charges[i] = null;
  if (Array.isArray(inv?.charges)) inv.charges[i] = null;
  return true;
}

/**
 * If the player is about to go down and has salts, consume one and self-revive.
 * Returns true if the down was prevented.
 */
export function trySelfRevive(game, who = game?.player) {
  const player = who;
  if (!player) return false;
  if ((player.saltsSaveLeft ?? 1) <= 0) return false;
  if (!consumeSalts(player)) return false;
  player.saltsSaveLeft = 0;
  applySalts(player, game, { seconds: SALTS_SECONDS * 0.6 * (player.perkMods?.selfHealSpeedMul ?? 1) });
  player.fidget = 0;
  player.crouching = false;
  player.velocity = { x: 0, z: 0 };
  if (player === game?.player) game?.hud?.say?.('Smelling salts — you force yourself up.', 3.2);
  game?.audio?.burst?.({ duration: 0.12, freq: 1600, type: 'bandpass', gain: 0.6 });
  return true;
}

/** Shatter a thrown vial into a pungent cloud. */
export function shatterSalts(game, at) {
  if (!game || !at) return null;
  const mesh = buildVapour(at);
  game.scene?.add(mesh);
  const light = new THREE.PointLight(0xc8e8a0, 1.2, SALTS_CLOUD_RANGE * 1.4, 2);
  light.position.set(at.x, 0.6, at.z);
  game.scene?.add(light);
  const cloud = { x: at.x, z: at.z, elapsed: 0, mesh, light, hit: new Set() };
  clouds.push(cloud);
  game.audio?.burst?.({ at, duration: 0.2, freq: 1400, type: 'bandpass', gain: 2.5, echo: 0.5 });
  game.audio?.tone?.({ at, type: 'sine', from: 900, to: 220, duration: 0.45, gain: 0.35, echo: 0.4 });
  game.hud?.say?.('Pungent cloud. Keep clear.', 2.4);
  return cloud;
}

function buildVapour(at) {
  const g = new THREE.Group();
  g.position.set(at.x, 0.05, at.z);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xb8d4a0, transparent: true, opacity: 0.22, depthWrite: false, depthWrite: false,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(SALTS_CLOUD_RANGE * 0.55, 12, 8), mat);
  sphere.position.y = 0.7;
  g.add(sphere);
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.4 + Math.random() * 0.5, 6, 5),
      mat.clone(),
    );
    puff.material.opacity = 0.12 + Math.random() * 0.1;
    puff.position.set((Math.random() - 0.5) * 3, 0.3 + Math.random() * 1.2, (Math.random() - 0.5) * 3);
    g.add(puff);
  }
  return g;
}

/** Host: tick all clouds; expose any threat that enters. */
export function tickSaltsClouds(game, dt) {
  for (let i = clouds.length - 1; i >= 0; i--) {
    const cloud = clouds[i];
    cloud.elapsed += dt;
    const left = 1 - cloud.elapsed / SALTS_CLOUD_SECONDS;
    if (cloud.mesh) {
      cloud.mesh.scale.setScalar(0.85 + (1 - left) * 0.35);
      cloud.mesh.traverse((obj) => {
        if (obj.material?.opacity != null) obj.material.opacity = Math.max(0, (obj.material.opacity > 0.15 ? 0.22 : 0.12) * left);
      });
    }
    if (cloud.light) cloud.light.intensity = 1.2 * left;

    if (!game.coop?.active || game.coop.isHost) {
      for (const threat of game.threats?.() ?? []) {
        if (!threat || threat.banished) continue;
        if (Math.hypot(threat.x - cloud.x, threat.z - cloud.z) > SALTS_CLOUD_RANGE) continue;
        const key = threat;
        if (cloud.hit.has(key)) continue;
        if (exposeToSalts(threat, game)) cloud.hit.add(key);
      }
      const party = game.coop?.livingSurvivors?.() ?? (game.player ? [game.player] : []);
      for (const who of party) {
        if (!who?.asleep) continue;
        const ax = who.x ?? who.at?.x;
        const az = who.z ?? who.at?.z;
        if (!Number.isFinite(ax) || !Number.isFinite(az)) continue;
        if (Math.hypot(ax - cloud.x, az - cloud.z) <= SALTS_CLOUD_RANGE) applySalts(who, game);
      }
    }

    if (cloud.elapsed >= SALTS_CLOUD_SECONDS) {
      game.scene?.remove(cloud.mesh);
      game.scene?.remove(cloud.light);
      cloud.mesh?.traverse?.((obj) => {
        obj.geometry?.dispose?.();
        obj.material?.dispose?.();
      });
      clouds.splice(i, 1);
    }
  }
}

/** Clear clouds on run reset. */
export function clearSaltsClouds(game) {
  for (const cloud of clouds) {
    game?.scene?.remove(cloud.mesh);
    game?.scene?.remove(cloud.light);
  }
  clouds.length = 0;
}

/**
 * Stun → frenzy pipeline. Returns false if the threat is immune or already in the pipeline.
 * Wildcards get proportionally shorter stun/frenzy (~65%); immunity stays full length.
 */
export function exposeToSalts(threat, game) {
  if (!threat || threat.banished || threat.bodiless || threat.state === 'asleep') return false;
  const now = game?.seconds ?? threat.alive ?? 0;
  if ((threat.saltsImmuneUntil ?? 0) > now) return false;
  if ((threat.saltsStunFor ?? 0) > 0 || (threat.frenzyFor ?? 0) > 0) return false;

  const scale = threat.wildcard ? 0.65 : 1;
  const stun = SALTS_CLOUD_STUN * scale;
  const frenzy = (SALTS_FRENZY_MIN + Math.random() * (SALTS_FRENZY_MAX - SALTS_FRENZY_MIN)) * scale;

  threat.saltsStunFor = stun;
  threat.saltsFrenzyPending = frenzy;
  threat.lure = null;
  threat._preSaltsAnger = threat.anger ?? 0;

  // Character reactions for the stun beat.
  if (threat.kind === 'still') {
    threat.pinned = Math.max(threat.pinned ?? 0, stun);
    threat.watched = true;
  } else {
    applyItemStun(threat, stun);
  }

  game?.audio?.burst?.({
    at: { x: threat.x, z: threat.z },
    duration: 0.18, freq: 700, sweepTo: 180, gain: 3.5, echo: 0.45,
  });
  game?.hud?.say?.('It gags on the salts…', 2.2);

  if (!game?._applyingHitEvent) {
    game?.coop?.reportHit?.({
      kind: 'salts',
      monster: threat.kind,
      wildcard: !!threat.wildcard,
      x: threat.x,
      z: threat.z,
      seconds: stun,
      frenzy,
      salts: true,
    });
  }
  return true;
}

/**
 * Advance stun → frenzy → immunity on a threat.
 * Returns true if the caller should skip the monster's normal AI this frame (frenzy takes over).
 */
export function tickSaltsThreat(threat, dt, survivors, game) {
  if (!threat) return false;
  const now = game?.seconds ?? threat.alive ?? 0;

  // Stun beat.
  if ((threat.saltsStunFor ?? 0) > 0) {
    threat.saltsStunFor = Math.max(0, threat.saltsStunFor - dt);
    if (threat.saltsStunFor > 0) {
      threat.speed = 0;
      applyFrenzyLook(threat, 0.25); // pale gag tint during stun
      return true; // hold still while gagging
    }
    // Stun ended → start frenzy.
    const pending = threat.saltsFrenzyPending ?? ((SALTS_FRENZY_MIN + SALTS_FRENZY_MAX) / 2);
    threat.frenzyFor = pending;
    threat.saltsFrenzyPending = 0;
    threat.lure = null;
    threat.anger = Math.max(threat.anger ?? 0, 0.85);
    threat.enter?.('hunt');
    if (threat.kind === 'hunger') {
      threat.hunger = Math.min(1, (threat.hunger ?? 0) + 0.45);
      threat.sated = 0;
      threat._saltsSurge = 3.5;
    }
    if (threat.kind === 'still') {
      threat.pinned = 0;
      threat.unwatchedFor = Math.max(threat.unwatchedFor ?? 0, 4);
    }
    game?.audio?.burst?.({
      at: { x: threat.x, z: threat.z },
      duration: 0.25, freq: 420, sweepTo: 90, gain: 5, echo: 0.7,
    });
    game?.hud?.say?.('It’s frenzied — stay clear.', 2.8);
  }

  if ((threat.frenzyFor ?? 0) <= 0) {
    clearFrenzyLook(threat);
    return false;
  }

  threat.frenzyFor = Math.max(0, threat.frenzyFor - dt);
  applyFrenzyLook(threat, 1);
  threat.lure = null; // ignore lures for the whole frenzy

  if (threat.frenzyFor <= 0) {
    threat.saltsImmuneUntil = now + SALTS_IMMUNE;
    threat.anger = threat._preSaltsAnger ?? 0;
    clearFrenzyLook(threat);
    if (threat.kind === 'hunger') threat._saltsSurge = 0;
    return false;
  }

  // Frenzy AI: rush nearest survivor / recent noise, erratic weave.
  runFrenzy(threat, dt, survivors, game);
  return true;
}

function runFrenzy(threat, dt, survivors, game) {
  const living = (survivors ?? []).filter((s) => s && !s.downed && !s.escaped);
  let focus = living[0] || game?.player;
  let best = Infinity;
  for (const s of living) {
    const d = threat.distanceTo?.(s) ?? Math.hypot(threat.x - s.x, threat.z - s.z);
    if (d < best) {
      best = d;
      focus = s;
    }
  }

  // Hunger: brief spread surge instead of a chase body.
  if (threat.kind === 'hunger') {
    threat._saltsSurge = Math.max(0, (threat._saltsSurge ?? 0) - dt);
    if (threat._saltsSurge > 0) {
      threat.hunger = 1;
      // Extra spread ticks while surging.
      threat.accum = (threat.accum ?? 0) + dt * 2.5;
    }
    threat.animate?.(dt);
    return;
  }

  // Still One: freeze while watched; erratic stalk when unseen.
  if (threat.kind === 'still') {
    // Let its own update handle watch logic, but amp speed when unseen.
    threat._frenzyRush = 1.85;
    threat.anger = Math.max(threat.anger ?? 0, 1);
    // Fall through: caller returns true and we still need motion — drive stalk ourselves when unseen.
    if (!threat.watched && focus) {
      const jitter = {
        x: focus.x + (Math.random() - 0.5) * 3.5,
        z: focus.z + (Math.random() - 0.5) * 3.5,
      };
      const spot = threat.level?.nearestFloor?.(jitter.x, jitter.z) ?? jitter;
      threat.walkTo?.(spot, 4.2, dt, 0.5);
    }
    threat.animate?.(dt);
    return;
  }

  if (!focus) {
    threat.animate?.(dt);
    return;
  }

  const mul = threat.wildcard ? 1.35 : 1.7;
  const base = 3.4 * mul * (1 + (threat.anger ?? 0) * 0.15);
  // Erratic: weave toward nearest, occasionally lash at a random nearby floor cell.
  let target = focus;
  if (Math.random() < dt * 2.2) {
    const floor = threat.level?.floor;
    if (floor?.length) {
      const near = floor.filter((c) => Math.hypot(c.x - focus.x, c.z - focus.z) < 8);
      if (near.length) target = near[Math.floor(Math.random() * near.length)];
    }
  }
  threat.walkTo?.(target, base, dt, 0.45);
  // Lash: if close, try catch more aggressively.
  if (threat.distanceTo?.(focus) < 1.6 && !focus.locker) {
    if (typeof threat.tryCatch === 'function') threat.tryCatch(focus);
    else if (focus.id != null && threat.onCatchRemote) threat.onCatchRemote(focus.id, 'chase');
    else threat.onCatch?.('chase');
  }
  threat.animate?.(dt);
  // Louder / faster footfalls.
  if (threat.speed > 0.5 && Math.random() < dt * 6) threat.stepSound?.(1.2);
}

function applyFrenzyLook(threat, amount) {
  const model = threat.model;
  if (!model?.root) return;
  model.frenzyTint = amount;
  if (!model._saltsMats) {
    model._saltsMats = [];
    model.root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat.color) continue;
        if (!mat._saltsOrig) {
          mat._saltsOrig = {
            color: mat.color.getHex(),
            emissive: mat.emissive?.getHex?.() ?? 0,
            emissiveIntensity: mat.emissiveIntensity ?? 0,
          };
        }
        model._saltsMats.push(mat);
      }
    });
  }
  for (const mat of model._saltsMats) {
    const o = mat._saltsOrig;
    if (!o) continue;
    // Blend toward a sick red under the flashlight.
    const r = 1, g = 0.12, b = 0.08;
    const t = Math.min(1, amount);
    const oc = new THREE.Color(o.color);
    mat.color.setRGB(oc.r * (1 - t) + r * t, oc.g * (1 - t) + g * t, oc.b * (1 - t) + b * t);
    if (mat.emissive) {
      mat.emissive.setRGB(0.55 * t, 0.02 * t, 0.02 * t);
      mat.emissiveIntensity = (o.emissiveIntensity || 0) + 1.4 * t;
    }
  }
  // Hit-flash pulse while frenzied.
  if (amount > 0.5) model.hitFlash = Math.max(model.hitFlash ?? 0, 0.35 + Math.sin((threat.alive ?? 0) * 18) * 0.25);
}

export function clearFrenzyLook(threat) {
  const model = threat.model;
  if (!model?._saltsMats) return;
  for (const mat of model._saltsMats) {
    const o = mat._saltsOrig;
    if (!o) continue;
    mat.color.setHex(o.color);
    if (mat.emissive) {
      mat.emissive.setHex(o.emissive);
      mat.emissiveIntensity = o.emissiveIntensity;
    }
  }
  model.frenzyTint = 0;
}

/** Guest-side: apply salts expose from a host hit event. */
export function applySaltsHitEvent(threat, event, game) {
  if (!threat || !event) return;
  threat.saltsStunFor = event.seconds ?? SALTS_CLOUD_STUN;
  threat.saltsFrenzyPending = event.frenzy ?? ((SALTS_FRENZY_MIN + SALTS_FRENZY_MAX) / 2);
  if (threat.kind === 'still') {
    threat.pinned = Math.max(threat.pinned ?? 0, threat.saltsStunFor);
  } else if (typeof threat.stun === 'function') {
    threat.stun(threat.saltsStunFor);
  }
  applyFrenzyLook(threat, 0.3);
}
