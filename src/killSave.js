// Co-op kill-interrupt rules: a teammate can break a grab in the first third of the clip.
// Two tiers: before first contact the victim is freed; after contact they go down.
// Heavy stoppers always save; light throwables roll; utility never does. Solo is unchanged.
import { contactTime } from './models/killContact.js';

export { contactTime, KILL_CONTACT } from './models/killContact.js';

export const SAVE_WINDOW_FRAC = 1 / 3;
export const LIGHT_CHANCE_MAIN = 0.3;
export const LIGHT_CHANCE_STRAY = 0.5;
export const BLEED_SECONDS = 30;
export const DOWN_REVIVE_MUL = 1.5;
export const DOWN_NOISE_BASE = 10;
export const SAVE_STUN_SECONDS = 3.2;
export const SAVE_KNOCKBACK = 2.1;
export const FALLBACK_KILL_DURATION = 3.2;

/** Snare / stun grenade (and the same class if a flashbang is added later). */
export const HEAVY_SAVE = new Set(['snare', 'soundgrenade']);

/** Thrown junk that can interrupt with a chance. */
export const LIGHT_SAVE = new Set(['bottle', 'flare', 'smokebomb', 'salts']);

/** Please-the-stray / support items never break a kill. */
export const NEVER_SAVE = new Set([
  'musicbox', 'soulcandle', 'salt', 'mirror', 'sheet', 'bandage', 'battery',
  'adrenaline', 'walkietalkie', 'airfreshener', 'handwarmer', 'ducttape', 'crowbar',
  'worklamp', 'fuel',
]);

/** Optional per-clip window (seconds). Unlisted clips use duration * SAVE_WINDOW_FRAC. */
export const SAVE_WINDOW_BY_CLIP = {
  // Short lunges would otherwise close before a throw lands.
  kill: 0.55,
  Kill: 1.1, // Anesthetist Kill follows Grab; give a teammate a beat to throw.
};

export function saveClass(kind) {
  if (HEAVY_SAVE.has(kind)) return 'heavy';
  if (LIGHT_SAVE.has(kind)) return 'light';
  return 'never';
}

export function saveChance(kind, { stray = false } = {}) {
  const cls = saveClass(kind);
  if (cls === 'heavy') return 1;
  if (cls === 'never') return 0;
  return stray ? LIGHT_CHANCE_STRAY : LIGHT_CHANCE_MAIN;
}

export function saveWindowSeconds(duration, clipName) {
  const dur = Number.isFinite(duration) && duration > 0.2 ? duration : FALLBACK_KILL_DURATION;
  if (clipName && SAVE_WINDOW_BY_CLIP[clipName] != null) {
    return Math.min(SAVE_WINDOW_BY_CLIP[clipName], dur * 0.9);
  }
  return dur * SAVE_WINDOW_FRAC;
}

export function inSaveWindow(elapsed, duration, clipName) {
  return elapsed >= 0 && elapsed <= saveWindowSeconds(duration, clipName) + 1e-6;
}

/** `free` before the clip touches them; `downed` after contact, still inside the window. */
export function saveTier(elapsed, { duration, clipName, contact } = {}) {
  if (!inSaveWindow(elapsed, duration, clipName)) return null;
  const hitAt = contact ?? contactTime(clipName, duration);
  return elapsed < hitAt ? 'free' : 'downed';
}

/**
 * Host-only roll. After the window, or a spent grab, always fails.
 * `rng` is injected so tests stay deterministic.
 */
export function rollKillSave({
  kind, elapsed, duration, clipName, contact, stray = false, alreadySaved = false, rng = Math.random,
} = {}) {
  if (alreadySaved) return { ok: false, reason: 'spent', tier: null };
  if (!inSaveWindow(elapsed, duration, clipName)) return { ok: false, reason: 'window', tier: null };
  const chance = saveChance(kind, { stray });
  const tier = saveTier(elapsed, { duration, clipName, contact });
  if (chance <= 0) return { ok: false, reason: 'item', tier };
  if (chance >= 1) return { ok: true, reason: 'heavy', tier };
  const roll = rng();
  if (roll < chance) return { ok: true, reason: 'light', tier };
  return { ok: false, reason: 'miss', tier };
}

export function reviveDuration(baseSeconds, downCount, perkMul = 1) {
  const n = Math.max(0, downCount | 0);
  const mul = DOWN_REVIVE_MUL ** n;
  const perk = perkMul > 0 ? perkMul : 1;
  return (baseSeconds * mul) / perk;
}

export function downedNoiseRadius(downCount) {
  const n = Math.max(0, downCount | 0);
  return DOWN_NOISE_BASE * (DOWN_REVIVE_MUL ** n);
}

export function killClipDuration(monster) {
  const clip = monster?.model?._current?.getClip?.();
  const dur = clip?.duration;
  if (Number.isFinite(dur) && dur > 0.2) return dur;
  return FALLBACK_KILL_DURATION;
}

/** Push the killer off the victim so the crawl is not inside the mesh. */
export function knockKillerBack(killer, from, metres = SAVE_KNOCKBACK) {
  if (!killer || !from) return;
  const dx = killer.x - from.x;
  const dz = killer.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  killer.x = from.x + (dx / len) * metres;
  killer.z = from.z + (dz / len) * metres;
  killer.speed = 0;
}
