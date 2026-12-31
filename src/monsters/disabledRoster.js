/** Cut from the live picker / stray pool. Code and assets stay; ?monster= / ?wildcard= still resolve for tests. */
export const DISABLED_MAINS = Object.freeze(['hollow', 'grinner', 'shuck']);
export const DISABLED_STRAYS = Object.freeze(['tenant']);

/** When campaign / Gauntlet tables land, swap these chapter/pool ids. */
export const CHAPTER_MONSTER_SWAP = Object.freeze({
  hollow: 'lantern',
  grinner: 'twins',
  shuck: 'understudy',
});
export const STRAY_SWAP = Object.freeze({ tenant: 'warden' });
