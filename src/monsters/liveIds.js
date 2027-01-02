// Lightweight live-roster ids. Keep in sync with ACTIVE_ROSTER / WILDCARD_POOL.
// Campaign code uses this instead of monsters/index.js so Node tests stay off Three.js.
import { WILDCARD_POOL } from './wildcard.js';

/** Live picker mains, matching ACTIVE_ROSTER. */
export const LIVE_MAIN_IDS = Object.freeze([
  'still', 'hollow', 'crawler', 'mimic', 'twins', 'moth', 'lullaby', 'taxidermist',
  'grinner', 'wraith', 'mourner', 'lantern', 'inquisitor', 'sleeper', 'rot', 'echo',
  'wendigo', 'understudy', 'gashadokuro', 'patientzero', 'anesthetist',
]);

const LIVE_MAIN_SET = new Set(LIVE_MAIN_IDS);

/** True when this id is a live main or a live Stray. */
export function monsterExistsInRoster(id) {
  if (!id || typeof id !== 'string') return false;
  return LIVE_MAIN_SET.has(id) || WILDCARD_POOL.includes(id);
}
