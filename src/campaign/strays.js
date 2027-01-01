// Campaign Stray (wildcard) policy. Chapters 1–4 never roll Strays.
import { unlockedVariantIds } from '../monsters/families.js';
import { actChapterById } from './epilogue.js';
import { CAMPAIGN_FINALE } from './limits.js';

export const CHAPTER5_STRAY_POOL = Object.freeze(['collector']);
export const CHAPTER6_STRAY_POOL = Object.freeze(['collector', 'hostess']);
/** Low-threat Strays: item counters, no room seals, no item-eating growth. */
export const EASY_STRAY_POOL = Object.freeze([
  'collector', 'hostess', 'caller', 'faceless', 'swarm',
  'kappa', 'hungryghost', 'kuchisake', 'reflection',
]);
/** Hunger and Warden stay out until chapter 12. */
export const MID_STRAY_POOL = Object.freeze([
  ...EASY_STRAY_POOL,
  'hush', 'puppeteer', 'llorona', 'banshee', 'illusioner',
]);
export const LATE_STRAY_POOL = Object.freeze([
  ...MID_STRAY_POOL,
  'hunger', 'warden', 'jorogumo', 'krasue',
]);

/** @deprecated Use CHAPTER5_STRAY_POOL / EASY_STRAY_POOL. Kept for older imports. */
export const EARLY_STRAY_POOL = EASY_STRAY_POOL;

export function strayPolicyForChapter(chapterId, doneChapters = null) {
  const n = Math.floor(Number(chapterId));
  if (!Number.isFinite(n) || n < 5) {
    return { chance: 0, max: 0, pool: null };
  }
  if (n > CAMPAIGN_FINALE) {
    const ch = actChapterById(n);
    if (ch?.forcedStray) {
      return { chance: 1, max: 1, pool: [ch.forcedStray], forced: ch.forcedStray };
    }
    // Familiar Strays only. New act Strays stay out of this random pool.
    return { chance: 0.5, max: 1, pool: LATE_STRAY_POOL };
  }
  const done = doneChapters ?? Array.from({ length: n }, (_, i) => i + 1);
  const variants = unlockedVariantIds(done, { role: 'stray' });
  const withVariants = (pool) => (variants.length ? [...pool, ...variants] : pool);
  if (n === 5) {
    return { chance: 0.25, max: 1, pool: withVariants(CHAPTER5_STRAY_POOL) };
  }
  if (n === 6) {
    return { chance: 0.25, max: 1, pool: withVariants(CHAPTER6_STRAY_POOL) };
  }
  if (n <= 8) {
    return { chance: 0.25, max: 1, pool: withVariants(EASY_STRAY_POOL) };
  }
  if (n <= 11) {
    return { chance: 0.35, max: 1, pool: withVariants(MID_STRAY_POOL) };
  }
  if (n <= 14) {
    return { chance: 0.35, max: 1, pool: withVariants(LATE_STRAY_POOL) };
  }
  // Keep future act Strays out of the main-campaign random pool.
  return { chance: 0.5, max: 2, pool: withVariants(LATE_STRAY_POOL) };
}

/** Unlocked Stray variants for free play / Gauntlet pools. */
export function unlockedStrayVariants(doneChapters, opts = {}) {
  return unlockedVariantIds(doneChapters, { role: 'stray', ...opts });
}
