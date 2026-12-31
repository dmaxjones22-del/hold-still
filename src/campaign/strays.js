// Campaign Stray (wildcard) policy. Chapters 1–4 never roll Strays.

export const EARLY_STRAY_POOL = Object.freeze([
  'collector', 'hunger', 'faceless', 'hostess', 'warden',
]);

export function strayPolicyForChapter(chapterId) {
  const n = Math.floor(Number(chapterId));
  if (!Number.isFinite(n) || n < 5) {
    return { chance: 0, max: 0, pool: null };
  }
  if (n <= 8) {
    return { chance: 0.25, max: 1, pool: EARLY_STRAY_POOL };
  }
  if (n <= 14) {
    return { chance: 0.35, max: 1, pool: null };
  }
  return { chance: 0.5, max: 2, pool: null };
}
