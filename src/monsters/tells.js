// Diegetic proximity tells — one distinct cue per main monster and Stray.
// Each client renders locally from synced threat positions (co-op safe).
// Tells scale with distance, stay subtle, and deliberately avoid precise beacons:
// audio is jittered, visual cues are soft edge / environmental, never a ping marker.

import * as THREE from 'three';
import { familyCue, lookupInherited, parentOf } from './families.js';

const FAR = 20;
const NEAR = 3.5;
const rand = (min, max) => min + Math.random() * (max - min);

/** 0 beyond FAR, 1 at NEAR and closer. Soft curve so far cues stay sparse. */
export function tellStrength(distance) {
  if (!(distance >= 0) || distance >= FAR) return 0;
  if (distance <= NEAR) return 1;
  const t = 1 - (distance - NEAR) / (FAR - NEAR);
  return t * t;
}

/** Approximate source: offset from the threat so direction is fuzzy. */
function fuzzyAt(threat, meters = 2.8) {
  const a = Math.random() * Math.PI * 2;
  const r = meters * (0.35 + Math.random() * 0.65);
  return { x: threat.x + Math.cos(a) * r, z: threat.z + Math.sin(a) * r };
}

function ensureTimer(state, key, min, max) {
  if (state[key] == null) state[key] = rand(min, max);
}

function tickTimer(state, key, dt, min, max) {
  ensureTimer(state, key, min, max);
  state[key] -= dt;
  if (state[key] > 0) return false;
  state[key] = rand(min, max);
  return true;
}

function stateFor(threat) {
  if (!threat._tell) threat._tell = {};
  return threat._tell;
}

/** Screen-space direction of a threat relative to the camera (for edge cues). */
function viewEdgeDir(player, threat) {
  const forward = player.forward?.() ?? {
    x: -Math.sin(player.yaw ?? 0),
    z: -Math.cos(player.yaw ?? 0),
  };
  const right = { x: forward.z, z: -forward.x };
  const dx = threat.x - player.x;
  const dz = threat.z - player.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;
  const side = nx * right.x + nz * right.z;
  const ahead = nx * forward.x + nz * forward.z;
  // Prefer horizontal rim; when ahead/behind, bias slightly up/down via y unused — keep 2D.
  return { x: THREE.MathUtils.clamp(side * 1.2, -1, 1), y: THREE.MathUtils.clamp(-ahead * 0.35, -0.6, 0.6) };
}

function softBurst(audio, at, {
  duration = 0.12, freq = 800, sweepTo, type = 'bandpass', q = 2, gain = 0.8, echo = 0.35, delay = 0,
} = {}) {
  if (!audio?.ctx) return;
  audio.burst({
    at, duration, freq, sweepTo: sweepTo ?? freq, type, q,
    gain: gain * 0.55, attack: 0.04, echo, delay, bus: audio.sfx,
  });
}

function softTone(audio, at, {
  type = 'sine', from = 220, to, duration = 0.4, gain = 0.12, echo = 0.5, delay = 0,
} = {}) {
  if (!audio?.ctx) return;
  audio.tone({
    at, type, from, to: to ?? from, duration,
    gain: gain * 0.55, attack: 0.06, echo, delay, bus: audio.sfx,
  });
}

// ---------------------------------------------------------------- per-kind tells

const TELLS = {
  // Main monsters
  watcher: {
    blurb: 'Faint wet lens clicks and a soft coat rustle — half-blind eyes adjusting.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.9, 3.6 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 3.2);
      softBurst(audio, at, { duration: 0.07, freq: 2400, type: 'bandpass', q: 5, gain: 0.7 + strength * 0.8, echo: 0.25 });
      softBurst(audio, at, { duration: 0.14, freq: 420, sweepTo: 280, type: 'bandpass', q: 1.4, gain: 0.9 * strength, echo: 0.4 });
    },
  },

  still: {
    blurb: 'Stone grit settling in the dark — only while you are not looking at it.',
    update(ctx) {
      const { audio, threat, strength, state, player } = ctx;
      if (ctx.game?.isInFront?.(threat)) return;
      if (!tickTimer(state, 'in', ctx.dt, 2.2 - strength, 4.5 - strength * 1.5)) return;
      const at = fuzzyAt(threat, 3.5);
      softBurst(audio, at, { duration: 0.35, freq: 180, sweepTo: 90, type: 'lowpass', gain: 1.4 * strength, echo: 0.55 });
      softTone(audio, at, { type: 'triangle', from: 70, to: 45, duration: 0.5, gain: 0.1 * strength, echo: 0.45 });
    },
  },

  patientzero: {
    blurb: 'Wet chewing and a dragging foot. Flies get louder around the body it is heading for.',
    update(ctx) {
      const { audio, threat, strength, state, game } = ctx;
      if (tickTimer(state, 'in', ctx.dt, 1.6 - strength * 0.6, 3.2 - strength)) {
        const at = fuzzyAt(threat, 2.4);
        softBurst(audio, at, { duration: 0.22, freq: 140, sweepTo: 70, type: 'lowpass', gain: 1.1 * strength, echo: 0.4 });
        softTone(audio, at, { type: 'sawtooth', from: 90, to: 55, duration: 0.18, gain: 0.06 * strength, echo: 0.3 });
      }
      const targetId = game?.infected?.raiseTarget;
      const body = (game?.infected?.bodies ?? []).find((row) => row.id === targetId)
        ?? (game?.infected?.bodies ?? []).find((row) => row.status === 'lying' || row.status === 'raising');
      if (!body || (threat.state !== 'seek' && threat.state !== 'raise')) return;
      if (!tickTimer(state, 'flies', ctx.dt, 0.35, 0.7)) return;
      softBurst(audio, body, { duration: 0.16, freq: 2400, type: 'bandpass', q: 2, gain: 0.7 + strength * 0.5, echo: 0.2 });
    },
  },

  hollow: {
    blurb: 'Dry throat clicking of a blind sound-hunter tasting the air.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.4 - strength * 0.7, 3.1 - strength)) return;
      const at = fuzzyAt(threat, 2.6);
      for (let i = 0; i < 2 + Math.floor(strength * 2); i++) {
        softTone(audio, at, {
          type: 'square', from: 900 + i * 60, to: 520, duration: 0.04,
          gain: 0.08 + strength * 0.1, echo: 0.35, delay: i * 0.05,
        });
      }
    },
  },

  crawler: {
    blurb: 'Soft duct ticks and sheet-metal pings through the vents.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.6 - strength * 0.8, 3.4 - strength * 1.2)) return;
      const at = fuzzyAt(threat, 4);
      softBurst(audio, at, { duration: 0.08, freq: 1600, type: 'bandpass', q: 4, gain: 1.1 * strength, echo: 0.7 });
      if (strength > 0.35) {
        softBurst(audio, at, { duration: 0.2, freq: 380, sweepTo: 220, type: 'bandpass', q: 3, gain: 1.2 * strength, echo: 0.8 });
      }
    },
  },

  mimic: {
    blurb: 'A mismatched footfall and a thin wrong-name whisper.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength, 4.2 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 3);
      // Off-gait step: two uneven taps.
      softBurst(audio, at, { duration: 0.09, freq: 340, gain: 1.6 * strength, echo: 0.3 });
      softBurst(audio, at, { duration: 0.07, freq: 520, gain: 0.9 * strength, echo: 0.25 });
      if (strength > 0.45) {
        softTone(audio, at, { type: 'sawtooth', from: 160, to: 90, duration: 0.35, gain: 0.08 * strength, echo: 0.55 });
      }
    },
  },

  tally: {
    blurb: 'Faint counting under the breath, and a measured inhale.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.5 - strength * 0.6, 2.8 - strength)) return;
      const at = fuzzyAt(threat, 2.4);
      softBurst(audio, at, {
        duration: 0.28, freq: 480, sweepTo: 820, type: 'bandpass', q: 2,
        gain: 0.9 + strength * 0.7, echo: 0.25,
      });
      // Soft spoken count ticks.
      const n = 1 + Math.floor(strength * 3);
      for (let i = 0; i < n; i++) {
        softTone(audio, at, {
          type: 'sine', from: 210 + i * 18, to: 180, duration: 0.07,
          gain: 0.05 + strength * 0.06, echo: 0.2, delay: i * 0.11,
        });
      }
    },
  },

  lantern: {
    blurb: 'A wick pops in the dark, then hush — it hunts where the lamps die.',
    update(ctx) {
      const { audio, threat, strength, state, player, game } = ctx;
      if (player && game?.level && !game.level.canSee(player.x, player.z, threat.x, threat.z)) return;
      if (!tickTimer(state, 'in', ctx.dt, 1.6 - strength * 0.6, 3.2 - strength)) return;
      softBurst(audio, fuzzyAt(threat, 2.4), { duration: 0.08, freq: 1900, type: 'bandpass', q: 6, gain: 0.6 + strength, echo: 0.3 });
    },
  },
  twins: {
    blurb: 'Two sets of breath: one still, one circling.',
    update(ctx) {
      const { audio, threat, strength, state, player, game } = ctx;
      if (player && game?.level && !game.level.canSee(player.x, player.z, threat.x, threat.z)) return;
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength, 3.8 - strength * 1.2)) return;
      softBurst(audio, fuzzyAt(threat, 3), { duration: 0.1, freq: 280, gain: 1.1 * strength, echo: 0.4 });
      if (threat.watch) softTone(audio, { x: threat.watch.x, z: threat.watch.z }, { type: 'sine', from: 140, to: 110, duration: 0.3, gain: 0.06 * strength, echo: 0.5 });
    },
  },
  understudy: {
    blurb: 'Footfalls copy yours a half-beat late, then peel toward a locker.',
    update(ctx) {
      const { audio, threat, strength, state, player, game } = ctx;
      if (player && game?.level && !game.level.canSee(player.x, player.z, threat.x, threat.z)) return;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength, 4 - strength)) return;
      softBurst(audio, fuzzyAt(threat, 2.8), { duration: 0.09, freq: 360, gain: 1.3 * strength, echo: 0.28 });
    },
  },
  warden: {
    blurb: 'A bolt slides. Somewhere a room goes dark.',
    update(ctx) {
      const { audio, threat, strength, state, player, game } = ctx;
      if (player && game?.level && !game.level.canSee(player.x, player.z, threat.x, threat.z)) return;
      if (!tickTimer(state, 'in', ctx.dt, 2.2 - strength, 4.4 - strength)) return;
      softBurst(audio, fuzzyAt(threat, 4), { duration: 0.12, freq: 220, sweepTo: 90, type: 'lowpass', gain: 1.2 * strength, echo: 0.6 });
    },
  },
  moth: {
    blurb: 'Nearby lights buzz and flicker; dust motes thicken in the beam.',
    update(ctx) {
      const { audio, threat, strength, state, fx } = ctx;
      fx.moth = { x: threat.x, z: threat.z, strength };
      fx.dust = Math.max(fx.dust ?? 0, strength);
      if (!tickTimer(state, 'buzz', ctx.dt, 0.55 - strength * 0.25, 1.4 - strength * 0.5)) return;
      softBurst(audio, fuzzyAt(threat, 1.5), {
        duration: 0.18, freq: 110, type: 'bandpass', q: 2.2,
        gain: 1.5 * strength, echo: 0.2,
      });
      softTone(audio, fuzzyAt(threat, 2), {
        type: 'sawtooth', from: 85, to: 70, duration: 0.22, gain: 0.07 * strength, echo: 0.15,
      });
    },
  },

  lullaby: {
    blurb: 'A far music-box tinkle, separate from the wound box on the floor.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.4 - strength, 5 - strength * 1.6)) return;
      const at = fuzzyAt(threat, 5.5); // further offset — never a precise beacon
      const notes = [660, 740, 880, 990];
      const note = notes[Math.floor(Math.random() * notes.length)];
      softTone(audio, at, {
        type: 'triangle', from: note, to: note * 0.92, duration: 0.55 + strength * 0.2,
        gain: 0.07 + strength * 0.1, echo: 0.85,
      });
    },
  },

  anesthetist: {
    blurb: 'Hissing vents, then a green haze that fills the rooms they feed.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.2 - strength, 4.6 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 4.2);
      softBurst(audio, at, {
        duration: 0.45, freq: 1600, sweepTo: 700, type: 'bandpass', q: 0.7,
        gain: 0.12 + strength * 0.16, echo: 0.45,
      });
    },
  },

  taxidermist: {
    blurb: 'Sawdust sift and a soft needle tick of stuffing settling.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.7, 3.8 - strength * 1.2)) return;
      const at = fuzzyAt(threat, 2.8);
      softBurst(audio, at, { duration: 0.2, freq: 900, sweepTo: 400, type: 'bandpass', q: 1.5, gain: 1.1 * strength, echo: 0.35 });
      softTone(audio, at, { type: 'triangle', from: 1400, to: 900, duration: 0.08, gain: 0.06 * strength, echo: 0.25 });
    },
  },

  grinner: {
    blurb: 'A peripheral enamel glint on the screen edge and a thin teeth squeak.',
    update(ctx) {
      const { audio, threat, strength, state, fx, player } = ctx;
      const dir = viewEdgeDir(player, threat);
      // Bias toward the rim — Grinner lives in peripheral vision.
      const rim = Math.max(Math.abs(dir.x), Math.abs(dir.y) * 0.5);
      fx.edge = Math.max(fx.edge ?? 0, strength * (0.35 + rim * 0.65));
      fx.edgeDir = dir;
      fx.edgeMode = 'glint';
      if (!tickTimer(state, 'in', ctx.dt, 1.7 - strength * 0.7, 3.5 - strength)) return;
      softTone(audio, fuzzyAt(threat, 3.5), {
        type: 'sine', from: 1900, to: 2500, duration: 0.1, gain: 0.06 + strength * 0.08, echo: 0.2,
      });
    },
  },

  wraith: {
    blurb: 'A thin draught with nowhere to come from, and a held note underneath it.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength, 4 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 3);
      softBurst(audio, at, { duration: 1.1, freq: 500, sweepTo: 900, type: 'bandpass', q: 3, gain: 1.1 * strength, echo: 0.8 });
      softTone(audio, at, { type: 'sine', from: 310, to: 295, duration: 1.2, gain: 0.05 + strength * 0.06, echo: 0.9 });
    },
  },

  mourner: {
    blurb: 'Quiet weeping, broken off by a slow breath through the nose.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength * 0.8, 4 - strength * 1.3)) return;
      const at = fuzzyAt(threat, 3);
      for (let i = 0; i < 2; i++) softTone(audio, at, { type: 'triangle', from: 390 - i * 45, to: 300 - i * 45, duration: 0.3, gain: 0.07 + strength * 0.07, echo: 0.6, delay: i * 0.34 });
      if (strength > 0.3) softBurst(audio, at, { duration: 0.45, freq: 600, sweepTo: 1100, type: 'bandpass', q: 2.2, gain: 1.2 * strength, echo: 0.25, delay: 0.8 });
    },
  },

  cold: {
    blurb: 'Your breath shows, and frost closes in from the edges of your sight.',
    update(ctx) {
      const { audio, threat, strength, state, fx, player, game } = ctx;
      const warm = game.worldEffects?.heatOf(player) ?? 0;
      fx.frost = Math.max(fx.frost, strength * (0.45 + (threat.frost ?? 0) * 0.55) * (1 - warm * 0.8));
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.8, 3.8 - strength * 1.3)) return;
      const at = fuzzyAt(threat, 3);
      for (let i = 0; i < 3; i++) softBurst(audio, at, { duration: 0.04, freq: rand(2600, 4000), type: 'bandpass', q: 6, gain: 1.2 * strength, echo: 0.4, delay: rand(0, 0.5) });
    },
  },

  inquisitor: {
    blurb: 'A few links of chain settling, each time it stops to feel for you.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      const stopped = threat.state === 'pause' && state.was !== 'pause';
      state.was = threat.state;
      if (!stopped && !tickTimer(state, 'in', ctx.dt, 2.4 - strength, 4.6 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 2.8);
      for (let i = 0; i < 3; i++) softBurst(audio, at, { duration: 0.05, freq: 2200 + i * 260, type: 'bandpass', q: 7, gain: 1.2 * strength, echo: 0.4, delay: i * 0.09 });
    },
  },

  sleeper: {
    blurb: 'Slow breathing. The nearer it is to waking, the quicker it comes.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      const wake = threat.wake ?? 0;
      const breath = 4.4 - wake * 3;
      if (!tickTimer(state, 'in', ctx.dt, breath, breath + 0.2)) return;
      const at = fuzzyAt(threat, 2);
      const gain = (0.9 + wake) * strength;
      softBurst(audio, at, { duration: breath * 0.35, freq: 240, sweepTo: 420, type: 'bandpass', q: 1.6, gain: 1.5 * gain, echo: 0.4 });
      softBurst(audio, at, { duration: breath * 0.4, freq: 380, sweepTo: 180, type: 'bandpass', q: 1.4, gain: 1.7 * gain, echo: 0.4, delay: breath * 0.42 });
    },
  },

  rot: {
    blurb: 'Wet creaking in the walls, and spores hanging in the beam.',
    update(ctx) {
      const { audio, threat, strength, state, fx } = ctx;
      fx.dust = Math.max(fx.dust, strength);
      fx.dustColor = 0x9fae7a;
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.7, 3.8 - strength * 1.2)) return;
      const at = fuzzyAt(threat, 2.5);
      softTone(audio, at, { type: 'triangle', from: 95, to: 52, duration: 0.7, gain: 0.12 * strength, echo: 0.6 });
      softBurst(audio, at, { duration: 0.09, freq: 620, sweepTo: 210, gain: 1.3 * strength, echo: 0.35, delay: 0.4 });
    },
  },

  // Strays (internal id group: wildcards)
  hunger: {
    blurb: 'Wet stomach gurgle and viscous drips from the growth.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.6 - strength * 0.6, 3.2 - strength)) return;
      const at = fuzzyAt(threat, 2.2);
      softBurst(audio, at, { duration: 0.3, freq: 70, sweepTo: 40, gain: 2.2 * strength, echo: 0.45 });
      softBurst(audio, at, { duration: 0.08, freq: 500, sweepTo: 180, gain: 1.1 * strength, echo: 0.3 });
    },
  },

  faceless: {
    blurb: 'A brief dead-air pressure drop — ambient falls away for a moment.',
    update(ctx) {
      const { audio, threat, strength, state, look } = ctx;
      look.desaturate = Math.max(look.desaturate ?? 0, strength * 0.22);
      if (!tickTimer(state, 'in', ctx.dt, 2.5 - strength, 5 - strength * 1.5)) return;
      // Soft high static hole, not a scream.
      softBurst(audio, fuzzyAt(threat, 3), {
        duration: 0.35, freq: 3200, sweepTo: 1800, type: 'highpass',
        gain: 0.7 * strength, echo: 0.15,
      });
    },
  },

  tenant: {
    blurb: 'Distant key jingles and a tumbler click from the wrong door.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength * 0.8, 4.2 - strength * 1.3)) return;
      const at = fuzzyAt(threat, 4.5);
      for (let i = 0; i < 2 + Math.floor(strength * 2); i++) {
        softTone(audio, at, {
          type: 'triangle', from: 1100 + i * 160, to: 850, duration: 0.06,
          gain: 0.07 + strength * 0.08, echo: 0.4, delay: i * 0.05,
        });
      }
      if (strength > 0.4) {
        softBurst(audio, at, { duration: 0.1, freq: 480, gain: 1.5 * strength, echo: 0.4 });
      }
    },
  },

  collector: {
    blurb: 'Stolen jars and trinkets softly clinking in a nest.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.7 - strength * 0.7, 3.6 - strength)) return;
      const at = fuzzyAt(threat, 3);
      for (let i = 0; i < 3; i++) {
        softBurst(audio, at, {
          duration: 0.035, freq: 1600 + i * 120, type: 'bandpass', q: 5,
          gain: 1.2 * strength, echo: 0.3, delay: i * 0.06,
        });
      }
    },
  },

  hostess: {
    blurb: 'A polite low hum and soft broom-bristle whisks behind you.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.2 - strength, 4.5 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 3.2);
      softTone(audio, at, { type: 'sine', from: 118, to: 108, duration: 0.9, gain: 0.09 * strength, echo: 0.7 });
      softBurst(audio, at, { duration: 0.2, freq: 700, sweepTo: 300, type: 'bandpass', gain: 0.8 * strength, echo: 0.35 });
    },
  },

  echo: {
    blurb: 'Your own footstep returning a beat late from the wrong place.',
    update(ctx) {
      const { audio, threat, strength, state, player } = ctx;
      // Latch onto the player's recent stride reset.
      const stride = player.stride ?? 0;
      if (state.lastStride != null && stride < state.lastStride - 0.2) {
        state.pending = rand(0.35, 0.85);
        state.vol = (player._lastStepVol ?? 0.15) * (0.35 + strength * 0.45);
      }
      state.lastStride = stride;
      if (state.pending == null) return;
      state.pending -= ctx.dt;
      if (state.pending > 0) return;
      state.pending = null;
      if (strength < 0.12) return;
      softBurst(audio, fuzzyAt(threat, 2.5), {
        duration: 0.1, freq: rand(280, 420), gain: 2.2 * (state.vol ?? 0.1), echo: 0.35,
      });
    },
  },

  hush: {
    blurb: 'A thin tinnitus ring that rises before the silence takes hold.',
    update(ctx) {
      const { audio, threat, strength, state, look } = ctx;
      look.desaturate = Math.max(look.desaturate ?? 0, strength * 0.15);
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.7, 3.5 - strength)) return;
      softTone(audio, fuzzyAt(threat, 2), {
        type: 'sine', from: 4100, to: 3900, duration: 0.45,
        gain: 0.03 + strength * 0.05, echo: 0.7,
      });
    },
  },

  shadow: {
    blurb: 'Cold edge darkening on the side of the frame it peels toward.',
    update(ctx) {
      const { threat, strength, fx, player, state, audio } = ctx;
      const dir = viewEdgeDir(player, threat);
      fx.edge = Math.max(fx.edge ?? 0, strength * 0.85);
      fx.edgeDir = dir;
      fx.edgeMode = 'cold';
      if (!tickTimer(state, 'in', ctx.dt, 2.4 - strength, 4.8 - strength * 1.4)) return;
      softTone(audio, fuzzyAt(threat, 3), {
        type: 'triangle', from: 80, to: 40, duration: 0.55, gain: 0.08 * strength, echo: 0.5,
      });
    },
  },

  puppeteer: {
    blurb: 'Wood creaks and a taut string twang from somewhere above.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.9 - strength * 0.8, 4 - strength * 1.3)) return;
      const at = fuzzyAt(threat, 3.5);
      softTone(audio, at, { type: 'sine', from: 380, to: 320, duration: 0.28, gain: 0.08 * strength, echo: 0.7 });
      softBurst(audio, at, { duration: 0.12, freq: 900, type: 'bandpass', gain: 0.9 * strength, echo: 0.35 });
    },
  },

  swarm: {
    blurb: 'A distant mosquito-cloud whisper, quieter than its full boil.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 0.9 - strength * 0.35, 2.1 - strength * 0.7)) return;
      const at = fuzzyAt(threat, 3);
      for (let i = 0; i < 3; i++) {
        softBurst(audio, at, {
          duration: 0.035, freq: 1700 + i * 70, type: 'bandpass',
          gain: 0.7 * strength, echo: 0.15, delay: i * 0.04,
        });
      }
    },
  },

  caller: {
    blurb: 'Someone murmuring, just too low to make out, saying the same thing twice.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.4 - strength, 4.8 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 3.5);
      const note = rand(170, 230);
      for (const start of [0, 0.6]) {
        for (let i = 0; i < 2; i++) softTone(audio, at, { type: 'triangle', from: note + i * 30, to: note, duration: 0.18, gain: 0.07 + strength * 0.08, echo: 0.5, delay: start + i * 0.2 });
      }
    },
  },

  reflection: {
    blurb: 'A fingertip dragging slowly down the inside of a pane of glass.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.2 - strength, 4.6 - strength * 1.3)) return;
      const at = fuzzyAt(threat, 2.5);
      softTone(audio, at, { type: 'sine', from: 1250, to: 980, duration: 0.5, gain: 0.03 + strength * 0.05, echo: 0.5 });
      softBurst(audio, at, { duration: 0.4, freq: 2600, sweepTo: 1700, type: 'bandpass', q: 5, gain: 0.7 * strength, echo: 0.4 });
    },
  },

  wendigo: {
    blurb: 'A dry branch scrape overhead, then a heavier shift on the rafters.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.7, 3.8 - strength * 1.2)) return;
      const at = fuzzyAt(threat, 3.2);
      at.y = (threat.height ?? 2) + 1;
      softBurst(audio, at, { duration: 0.22, freq: 280, sweepTo: 110, type: 'lowpass', gain: 1.1 * strength, echo: 0.5 });
    },
  },
  shuck: {
    blurb: 'A far-off hound, only when it is not in front of you.',
    update(ctx) {
      const { audio, threat, strength, state, player } = ctx;
      if (ctx.game?.isInFront?.(threat)) return;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength, 4.2 - strength * 1.3)) return;
      softTone(audio, fuzzyAt(threat, 4), { type: 'triangle', from: 90, to: 55, duration: 0.55, gain: 0.1 * strength, echo: 0.6 });
      void player;
    },
  },
  gashadokuro: {
    blurb: 'Teeth chattering, huge and dry, from outside the walls.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 0.7 - strength * 0.2, 1.5 - strength * 0.4)) return;
      const at = fuzzyAt(threat, 5);
      for (let i = 0; i < 3; i++) {
        softBurst(audio, at, { duration: 0.04, freq: 1800 + i * 80, type: 'bandpass', q: 6, gain: 0.8 * strength, echo: 0.2, delay: i * 0.05 });
      }
    },
  },
  llorona: {
    blurb: 'A woman weeping, always a room away.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.2 - strength, 4.6 - strength * 1.3)) return;
      softTone(audio, fuzzyAt(threat, 3.5), { type: 'sine', from: 320, to: 210, duration: 0.7, gain: 0.08 + strength * 0.08, echo: 0.75 });
    },
  },
  kuchisake: {
    blurb: 'Scissors snicking shut, then a polite question you almost hear.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength * 0.8, 4 - strength)) return;
      const at = fuzzyAt(threat, 2.8);
      softBurst(audio, at, { duration: 0.06, freq: 2400, type: 'bandpass', q: 4, gain: 0.9 * strength, echo: 0.25 });
    },
  },
  domovoi: {
    blurb: 'A small thing settling by the hearth, like a log taking the flame.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.4 - strength, 5 - strength * 1.4)) return;
      softBurst(audio, fuzzyAt(threat, 2), { duration: 0.2, freq: 160, sweepTo: 80, type: 'lowpass', gain: 0.9 * strength, echo: 0.45 });
    },
  },
  hungryghost: {
    blurb: 'A wet inhale that never finishes, and a greenish hush.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.6 - strength * 0.5, 3.2 - strength)) return;
      softTone(audio, fuzzyAt(threat, 3), { type: 'sawtooth', from: 70, to: 40, duration: 0.8, gain: 0.07 * strength, echo: 0.7 });
    },
  },
  banshee: {
    blurb: 'A thin wail, far off, that wants a name.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.6 - strength, 5.2 - strength * 1.5)) return;
      softTone(audio, fuzzyAt(threat, 4), { type: 'sine', from: 680, to: 420, duration: 0.9, gain: 0.06 + strength * 0.07, echo: 0.85 });
    },
  },
  krasue: {
    blurb: 'Organs dripping, and a hover just above the floor.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.4 - strength * 0.4, 3 - strength * 0.8)) return;
      softBurst(audio, fuzzyAt(threat, 2.5), { duration: 0.12, freq: 900, sweepTo: 300, type: 'bandpass', gain: 0.8 * strength, echo: 0.4 });
    },
  },
  jorogumo: {
    blurb: 'Silk stretching in a hallway you have not reached.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2 - strength, 4.2 - strength * 1.2)) return;
      softTone(audio, fuzzyAt(threat, 3), { type: 'triangle', from: 520, to: 480, duration: 0.4, gain: 0.07 * strength, echo: 0.55 });
    },
  },
  kappa: {
    blurb: 'Water slopping in a shallow dish, then a frog-wet hop.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 1.8 - strength * 0.6, 3.6 - strength)) return;
      softBurst(audio, fuzzyAt(threat, 2.8), { duration: 0.15, freq: 700, sweepTo: 220, type: 'bandpass', gain: 0.85 * strength, echo: 0.4 });
    },
  },
  illusioner: {
    blurb: 'A faint humming in the air, as from the rim of a wet glass.',
    update(ctx) {
      const { audio, threat, strength, state } = ctx;
      if (!tickTimer(state, 'in', ctx.dt, 2.4 - strength, 4.8 - strength * 1.4)) return;
      const at = fuzzyAt(threat, 4);
      softTone(audio, at, { type: 'sine', from: 740, to: 752, duration: 1.1, gain: 0.03 + strength * 0.05, echo: 0.9 });
      softTone(audio, at, { type: 'sine', from: 747, to: 738, duration: 1.1, gain: 0.03 + strength * 0.04, echo: 0.9 });
    },
  },
};

export const TELL_KINDS = Object.keys(TELLS);

export function tellDef(kind) {
  return lookupInherited(TELLS, kind, null);
}

function layerFamilyCue({ audio, threat, strength, state, dt }) {
  if (!tickTimer(state, 'family', dt, 2.4 - strength, 4.8 - strength)) return;
  const at = fuzzyAt(threat, 3.4);
  softBurst(audio, at, { duration: 0.09, freq: 680, sweepTo: 420, type: 'bandpass', q: 1.6, gain: 0.35 + strength * 0.4, echo: 0.45 });
}

export function tellBlurb(kind) {
  const own = TELLS[kind]?.blurb;
  if (own) return own;
  const inherited = tellDef(kind)?.blurb ?? null;
  const cue = parentOf(kind) ? familyCue(kind) : null;
  if (inherited && cue) return inherited + ' ' + cue;
  return inherited;
}

// ---------------------------------------------------------------- dust motes (Moth)

function ensureDust(game) {
  if (game._tellDust) return game._tellDust;
  const count = 48;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 4;
    positions[i * 3 + 1] = Math.random() * 2.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xc9b896,
    size: 0.035,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  game.scene?.add(points);
  game._tellDust = { points, mat, geo, positions, count };
  return game._tellDust;
}

function updateDust(game, dt, player, amount, color = 0xc9b896) {
  const dust = ensureDust(game);
  dust.mat.color.setHex(color);
  const target = Math.min(1, Math.max(0, amount)) * 0.55;
  dust.mat.opacity += (target - dust.mat.opacity) * (1 - Math.exp(-6 * dt));
  dust.points.visible = dust.mat.opacity > 0.02;
  if (!dust.points.visible) return;
  dust.points.position.set(player.x, 0.2, player.z);
  const pos = dust.positions;
  for (let i = 0; i < dust.count; i++) {
    pos[i * 3 + 1] += dt * (0.15 + (i % 5) * 0.04);
    if (pos[i * 3 + 1] > 2.4) pos[i * 3 + 1] = 0.1;
    pos[i * 3] += Math.sin(game.time * 1.7 + i) * dt * 0.08;
    pos[i * 3 + 2] += Math.cos(game.time * 1.3 + i) * dt * 0.08;
  }
  dust.geo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- breath in the cold (Cold One)

const BREATH_EVERY = 2.6;
const BREATH_SECONDS = 1.5;

function softDisc() {
  const size = 32;
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const out = Math.hypot((i % size) - 15.5, Math.floor(i / size) - 15.5) / 15.5;
    data[i * 4 + 3] = Math.max(0, 1 - out) ** 1.6 * 255;
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.needsUpdate = true;
  return texture;
}

function updateBreath(game, dt, cold) {
  const { camera, scene } = game;
  if (!game._tellBreath) {
    if (cold < 0.25 || !camera || !scene) return;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDisc(), color: 0xaebcc4, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(sprite);
    game._tellBreath = { sprite, t: BREATH_EVERY, drift: new THREE.Vector3() };
  }
  const breath = game._tellBreath;
  breath.t += dt;
  if (breath.t > BREATH_EVERY && cold > 0.25) {
    breath.t = 0;
    camera.getWorldDirection(breath.drift);
    breath.sprite.position.copy(camera.position).addScaledVector(breath.drift, 0.55);
    breath.sprite.position.y -= 0.2;
  }
  const life = Math.min(1, breath.t / BREATH_SECONDS);
  breath.sprite.visible = life < 1;
  breath.sprite.position.addScaledVector(breath.drift, dt * 0.25);
  breath.sprite.position.y += dt * 0.09;
  breath.sprite.scale.setScalar(0.12 + life * 0.5);
  breath.sprite.material.opacity = Math.sin(life * Math.PI) * 0.22 * Math.min(1, cold * 1.6);
}

export function clearTells(game) {
  if (game._tellBreath) {
    const { sprite } = game._tellBreath;
    sprite.removeFromParent();
    sprite.material.map.dispose();
    sprite.material.dispose();
    game._tellBreath = null;
  }
  if (game._tellDust) {
    game.scene?.remove(game._tellDust.points);
    game._tellDust.geo.dispose();
    game._tellDust.mat.dispose();
    game._tellDust = null;
  }
  game.tellFx = null;
  if (game.look) {
    game.look.tellEdge = 0;
    game.look.frost = 0;
    game.look.tellEdgeDir = null;
    game.look.tellEdgeMode = null;
  }
}

/**
 * Advance every living threat's proximity tell for the local client.
 * Mutates `game.tellFx` (for world lamp haunt) and soft fields on `game.look` (for post).
 */
export function updateTells(game, dt) {
  const player = game.player;
  const audio = game.audio;
  const look = game.look;
  if (!player || !look || game.mode !== 'playing') {
    updateDust(game, dt, player ?? { x: 0, z: 0 }, 0);
    game.tellFx = null;
    look.tellEdge = 0;
    return;
  }

  // Soft-reset edge cue each frame; kinds re-assert.
  look.tellEdge = 0;
  look.tellEdgeDir = null;
  look.tellEdgeMode = null;

  const fx = { frost: 0, moth: null, dust: 0, edge: 0, edgeDir: null, edgeMode: null };

  for (const threat of game.threats?.() ?? []) {
    if (!threat || threat.banished) continue;
    const kind = threat.kind;
    const def = tellDef(kind);
    if (!def) continue;
    const dist = typeof threat.distanceTo === 'function'
      ? threat.distanceTo(player)
      : Math.hypot((threat.x ?? 0) - player.x, (threat.z ?? 0) - player.z);
    const strength = tellStrength(dist);
    if (strength <= 0) continue;
    def.update({
      dt, game, audio, player, threat, strength, dist, look, fx,
      state: stateFor(threat),
    });
    if (parentOf(kind)) layerFamilyCue({ audio, threat, strength, state: stateFor(threat), dt, kind });
  }

  if (fx.edge > 0) {
    look.tellEdge = fx.edge;
    look.tellEdgeDir = fx.edgeDir;
    look.tellEdgeMode = fx.edgeMode;
  }
  look.frost = (look.frost ?? 0) + (fx.frost - (look.frost ?? 0)) * (1 - Math.exp(-1.2 * dt));
  updateBreath(game, dt, look.frost);
  updateDust(game, dt, player, fx.dust, fx.dustColor);
  game.tellFx = fx;
}
