/** Cut from the live picker / stray pool. Code and assets stay; ?monster= / ?wildcard= still resolve for tests. */
export const DISABLED_MAINS = Object.freeze(['cold', 'tally', 'shuck', 'watcher']);
export const DISABLED_STRAYS = Object.freeze(['tenant', 'domovoi', 'shadow']);

/** When campaign / Gauntlet tables land, swap these chapter/pool ids. */
export const CHAPTER_MONSTER_SWAP = Object.freeze({
  cold: 'lantern',
  tally: 'twins',
  shuck: 'understudy',
  watcher: 'hollow',
});
export const STRAY_SWAP = Object.freeze({
  tenant: 'warden',
  domovoi: 'llorona',
  shadow: 'hungryghost',
  secondShadow: 'hungryghost',
});

/** Saved picker / Free Play / Gauntlet ids that should follow a retirement. */
export const RETIRED_ID_MAP = Object.freeze({
  watcher: 'hollow',
  listener: 'hollow',
  domovoi: 'llorona',
  shadow: 'hungryghost',
  secondShadow: 'hungryghost',
});

export function mapRetiredId(id) {
  if (!id) return id;
  return RETIRED_ID_MAP[id] ?? id;
}
