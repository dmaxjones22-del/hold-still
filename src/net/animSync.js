// Co-op animation sync: clip indices and quantised times, plus drift smoothing.
// Receivers play the authority's clip instead of guessing it from pose and speed.

export const CLIP_TIME_HZ = 60;
export const CLIP_SNAP_SECONDS = 0.25;
export const CLIP_RATE_GAIN = 4;
export const CLIP_RATE_MIN = 0.75;
export const CLIP_RATE_MAX = 1.25;
export const MAX_CLIP_INDEX = 512;
export const MAX_CLIP_TICKS = 60 * 120;

export const SURVIVOR_BODY_CLIPS = [
  'Crouch', 'Crouch walk', 'Death', 'Flashlight', 'Hide in locker', 'Hold still',
  'Hurt', 'Idle', 'Run', 'Throw', 'Use', 'Walk',
];

export const POSSESSED_CLIP_NAMES = [
  'Possessed Attack', 'Possessed Idle', 'Possessed Rise', 'Possessed Walk',
];

const extraSurvivorClips = new Set();
const clipDurations = new Map();

export function registerSurvivorClipNames(names) {
  for (const name of names ?? []) {
    if (typeof name === 'string' && name && name.length <= 80) extraSurvivorClips.add(name);
  }
}

export function registerClipDurations(clips) {
  for (const clip of clips ?? []) {
    if (clip?.name && clip.duration > 0) clipDurations.set(clip.name, clip.duration);
  }
}

export function clipDurationOf(name) {
  return clipDurations.get(name) ?? 0;
}

export function survivorClipCatalog() {
  const extras = [...extraSurvivorClips]
    .filter((name) => !SURVIVOR_BODY_CLIPS.includes(name) && !POSSESSED_CLIP_NAMES.includes(name))
    .sort();
  return [...SURVIVOR_BODY_CLIPS, ...POSSESSED_CLIP_NAMES, ...extras];
}

/**
 * Who is being revived, from the authority's revive claims.
 * Each helper carries `reviving: { id, p }`; `id` is the downed target.
 * A later claim for the same target wins only when no earlier helper is already listed.
 */
export function reviveTargetsFromPlayers(players) {
  const targets = new Map();
  for (const player of players ?? []) {
    const helperId = player?.id;
    const targetId = player?.reviving?.id;
    const progress = player?.reviving?.p ?? 0;
    if (!Number.isInteger(helperId) || !Number.isInteger(targetId)) continue;
    if (targetId === helperId || !(progress >= 0)) continue;
    if (!targets.has(targetId)) targets.set(targetId, helperId);
  }
  return targets;
}

/** Clip to play for a revive. Playback falls back when the body has not loaded that action yet. */
export function reviveClipName({ downed = false, helped = false, reviveProgress = 0 } = {}) {
  if (downed && helped) return 'Revive Helped Up';
  if (reviveProgress > 0) return 'Revive Tend';
  return null;
}

/** If the body has no action for a revive clip, keep the previous locomotion clip. */
export function survivorClipFallback(name, actions) {
  if (!name || actions?.[name]) return name;
  if (name === 'Revive Helped Up') return actions?.Hurt ? 'Hurt' : name;
  if (name === 'Revive Tend' || name === 'Revive Get Up') return actions?.Use ? 'Use' : name;
  return name;
}

export function threatClipCatalog(model) {
  const names = Object.keys(model?.actions ?? {});
  return names.sort();
}

export function clipIndexOf(catalog, name) {
  if (!name || !Array.isArray(catalog)) return -1;
  return catalog.indexOf(name);
}

export function clipNameOf(catalog, index) {
  if (!Array.isArray(catalog) || !Number.isInteger(index) || index < 0 || index >= catalog.length) return null;
  return catalog[index] ?? null;
}

export function quantiseClipTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.min(MAX_CLIP_TICKS, Math.round(seconds * CLIP_TIME_HZ));
}

export function dequantiseClipTime(ticks) {
  if (!Number.isFinite(ticks) || ticks < 0) return 0;
  return Math.min(MAX_CLIP_TICKS, ticks) / CLIP_TIME_HZ;
}

export function writeClipState(name, time, catalog, { once = false } = {}) {
  const clipI = clipIndexOf(catalog, name);
  if (clipI < 0) return null;
  return { clipI, clipT: quantiseClipTime(time), clipO: once ? 1 : 0 };
}

export function readClipState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Number.isInteger(raw.clipI) || raw.clipI < 0 || raw.clipI > MAX_CLIP_INDEX) return null;
  const clipT = Number.isInteger(raw.clipT) ? Math.min(MAX_CLIP_TICKS, Math.max(0, raw.clipT)) : 0;
  return { clipI: raw.clipI, clipT, clipO: raw.clipO === 1 || raw.clipO === true ? 1 : 0 };
}

/** Shortest signed distance from `from` to `to` on a looping timeline. */
export function clipTimeDelta(from, to, duration, loop) {
  let delta = to - from;
  if (loop && duration > 0) {
    const half = duration / 2;
    while (delta > half) delta -= duration;
    while (delta < -half) delta += duration;
  }
  return delta;
}

/**
 * Snap when the receiver is more than 0.25 s off; otherwise nudge playback rate
 * so small drift closes without a visible jump.
 */
export function smoothClipTime(current, target, duration, loop, baseRate = 1) {
  const time = Number.isFinite(current) ? current : 0;
  let goal = Number.isFinite(target) ? target : 0;
  if (loop && duration > 0) goal = ((goal % duration) + duration) % duration;
  else if (duration > 0) goal = Math.min(duration, Math.max(0, goal));
  const delta = clipTimeDelta(time, goal, duration, loop);
  if (Math.abs(delta) > CLIP_SNAP_SECONDS) {
    return { time: goal, rate: baseRate, snapped: true };
  }
  const rate = Math.min(CLIP_RATE_MAX, Math.max(CLIP_RATE_MIN, baseRate + delta * CLIP_RATE_GAIN));
  return { time, rate, snapped: false };
}

/**
 * A later victim must not restart a kill clip that is already playing for the same body.
 * killN still advances so clients agree a new death happened; the clip itself keeps its time.
 */
export function killClipShouldRestart({
  playing = false, currentName = null, nextName = null, clipTime = 0, currentVictim = null, nextVictim = null,
} = {}) {
  if (!playing || !currentName || currentName !== nextName) return true;
  if (!(clipTime > 0.05)) return true;
  if (currentVictim != null && nextVictim != null && currentVictim !== nextVictim) return true;
  return false;
}

export function applyActionTime(action, targetSeconds, { loop = false, baseRate = 1 } = {}) {
  if (!action) return null;
  const duration = action.getClip?.()?.duration ?? 0;
  const result = smoothClipTime(action.time ?? 0, targetSeconds, duration, loop, baseRate);
  if (result.snapped) action.time = result.time;
  action.timeScale = result.rate;
  return result;
}

/** Authority-side clock for a body that has no mixer of its own (the local first-person survivor). */
export function tickClipClock(clock, clip, dt, duration = 0) {
  const name = clip?.name ?? 'Idle';
  const once = !!clip?.once;
  const speed = clip?.speed ?? 1;
  if (!clock || clock.name !== name) {
    return { name, time: 0, once, speed };
  }
  let time = clock.time + dt * (clock.speed ?? speed);
  if (!once && duration > 0) time %= duration;
  if (once && duration > 0) time = Math.min(time, duration);
  return { name, time, once, speed };
}
