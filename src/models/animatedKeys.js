// Cache keys → animated GLB paths (metres, in-place, 24 fps).
export const ANIMATED_FILE = {
  watcher: 'animated/watcher.glb',
  still: 'animated/still-one.glb',
  hollow: 'animated/hollow.glb',
  crawler: 'animated/crawler.glb',
  mimic: 'animated/mimic.glb',
  'mimic-grey': 'animated/mimic-grey.glb',
  'mimic-olive': 'animated/mimic-olive.glb',
  'mimic-rust': 'animated/mimic-rust.glb',
  tally: 'animated/tally.glb',
  moth: 'animated/moth.glb',
  lullaby: 'animated/lullaby.glb',
  anesthetist: 'animated/anesthetist.glb',
  taxidermist: 'animated/taxidermist.glb',
  grinner: 'animated/grinner.glb',
  // Jacket colour is a dye on one parts mesh; mimic still keys off the old variant names.
  survivor: 'animated/survivor_parts.glb',
  'survivor-grey': 'animated/survivor_parts.glb',
  'survivor-olive': 'animated/survivor_parts.glb',
  'survivor-rust': 'animated/survivor_parts.glb',
  collector: 'animated/collector.glb',
  puppeteer: 'animated/puppeteer.glb',
  hunger: 'animated/hunger.glb',
  faceless: 'animated/faceless.glb',
  'faceless-grey': 'animated/faceless-grey.glb',
  'faceless-olive': 'animated/faceless-olive.glb',
  'faceless-rust': 'animated/faceless-rust.glb',
  tenant: 'animated/tenant.glb',
  hostess: 'animated/hostess.glb',
  echo: 'animated/echo.glb',
  'echo-trail': 'animated/echo-trail.glb',
  hush: 'animated/hush.glb',
  shadow: 'animated/second-shadow.glb',
  swarm: 'animated/swarm.glb',
  wraith: 'animated/wraith.glb',
  mourner: 'animated/mourner.glb',
  cold: 'animated/cold-one.glb',
  inquisitor: 'animated/inquisitor.glb',
  caller: 'animated/caller.glb',
  reflection: 'animated/reflection.glb',
  'reflection-grey': 'animated/reflection-grey.glb',
  'reflection-olive': 'animated/reflection-olive.glb',
  'reflection-rust': 'animated/reflection-rust.glb',
  sleeper: 'animated/sleeper.glb',
  illusioner: 'animated/illusioner.glb',
  'illusioner-exposed': 'animated/illusioner-exposed.glb',
  rot: 'animated/rot.glb',
  'rot-floor-1-film': 'animated/rot/rot-floor-1-film.glb',
  'rot-floor-1-film-dead': 'animated/rot/rot-floor-1-film-dead.glb',
  'rot-floor-2-growth': 'animated/rot/rot-floor-2-growth.glb',
  'rot-floor-2-growth-dead': 'animated/rot/rot-floor-2-growth-dead.glb',
  'rot-floor-3-thick': 'animated/rot/rot-floor-3-thick.glb',
  'rot-floor-3-thick-dead': 'animated/rot/rot-floor-3-thick-dead.glb',
  'rot-wall-1-film': 'animated/rot/rot-wall-1-film.glb',
  'rot-wall-1-film-dead': 'animated/rot/rot-wall-1-film-dead.glb',
  'rot-wall-2-growth': 'animated/rot/rot-wall-2-growth.glb',
  'rot-wall-2-growth-dead': 'animated/rot/rot-wall-2-growth-dead.glb',
  'rot-wall-3-thick': 'animated/rot/rot-wall-3-thick.glb',
  'rot-wall-3-thick-dead': 'animated/rot/rot-wall-3-thick-dead.glb',
  'rot-ceiling-1-film': 'animated/rot/rot-ceiling-1-film.glb',
  'rot-ceiling-1-film-dead': 'animated/rot/rot-ceiling-1-film-dead.glb',
  'rot-ceiling-2-growth': 'animated/rot/rot-ceiling-2-growth.glb',
  'rot-ceiling-2-growth-dead': 'animated/rot/rot-ceiling-2-growth-dead.glb',
  'rot-ceiling-3-thick': 'animated/rot/rot-ceiling-3-thick.glb',
  'rot-ceiling-3-thick-dead': 'animated/rot/rot-ceiling-3-thick-dead.glb',
  'rot-edge': 'animated/rot/rot-edge.glb',
  'rot-edge-dead': 'animated/rot/rot-edge-dead.glb',
  'rot-seed': 'animated/rot/rot-seed.glb',
  'rot-seed-dead': 'animated/rot/rot-seed-dead.glb',
  'rot-spores': 'animated/rot/rot-spores.glb',
  'rot-tendril': 'animated/rot/rot-tendril.glb',
  'rot-tendril-dead': 'animated/rot/rot-tendril-dead.glb',
  'hunger-patch-mouths': 'animated/hunger-patch-mouths.glb',
  'hunger-patch-swallowed': 'animated/hunger-patch-swallowed.glb',
  'hunger-patch-tongues': 'animated/hunger-patch-tongues.glb',
  'wendigo-stage-1': 'animated/wendigo-stage-1.glb',
  'wendigo-stage-2': 'animated/wendigo-stage-2.glb',
  'wendigo-stage-3': 'animated/wendigo-stage-3.glb',
  shuck: 'animated/black-shuck.glb',
  'shuck-half': 'animated/black-shuck-half-seen.glb',
  gashadokuro: 'animated/gashadokuro.glb',
  llorona: 'animated/la-llorona.glb',
  'llorona-angry': 'animated/la-llorona-angry.glb',
  kuchisake: 'animated/kuchisake-onna.glb',
  domovoi: 'animated/domovoi.glb',
  hungryghost: 'animated/hungry-ghost.glb',
  banshee: 'animated/banshee.glb',
  krasue: 'animated/krasue.glb',
  'krasue-body': 'animated/krasue-body.glb',
  jorogumo: 'animated/jorogumo.glb',
  kappa: 'animated/kappa.glb',
  'lantern-man': 'animated/lantern-man.glb',
  'twins-hunter': 'animated/twins-hunter.glb',
  'twins-watcher': 'animated/twins-watcher.glb',
  'twins-cord': 'animated/twins-cord.glb',
  understudy: 'animated/understudy.glb',
  warden: 'animated/warden.glb',
  patientzero: 'animated/patient_zero.glb',
  'warden-keyring': 'animated/warden-keyring.glb',
  'jorogumo-web-hallway': 'animated/jorogumo/web-hallway.glb',
  'jorogumo-web-hallway-torn': 'animated/jorogumo/web-hallway-torn.glb',
  'jorogumo-web-corner': 'animated/jorogumo/web-corner.glb',
  'jorogumo-web-strands': 'animated/jorogumo/web-strands.glb',
  'jorogumo-nest': 'animated/jorogumo/nest.glb',
  'jorogumo-nest-burnt': 'animated/jorogumo/nest-burnt.glb',
};

export const JOROGUMO_PROP_KEYS = [
  'jorogumo-web-hallway', 'jorogumo-web-hallway-torn', 'jorogumo-web-corner',
  'jorogumo-web-strands', 'jorogumo-nest', 'jorogumo-nest-burnt',
];

export const ROT_KEYS = [
'rot-floor-1-film', 'rot-floor-1-film-dead', 'rot-floor-2-growth', 'rot-floor-2-growth-dead', 'rot-floor-3-thick', 'rot-floor-3-thick-dead', 'rot-wall-1-film', 'rot-wall-1-film-dead', 'rot-wall-2-growth', 'rot-wall-2-growth-dead', 'rot-wall-3-thick', 'rot-wall-3-thick-dead', 'rot-ceiling-1-film', 'rot-ceiling-1-film-dead', 'rot-ceiling-2-growth', 'rot-ceiling-2-growth-dead', 'rot-ceiling-3-thick', 'rot-ceiling-3-thick-dead', 'rot-edge', 'rot-edge-dead', 'rot-seed', 'rot-seed-dead', 'rot-spores', 'rot-tendril', 'rot-tendril-dead'
];

export function animatedPathForKey(key) {
  return ANIMATED_FILE[key] ?? null;
}

/** Roster kinds whose GLB cache key is not the kind id. */
export const KIND_ANIMATED_KEY = {
  lantern: 'lantern-man',
  twins: 'twins-hunter',
  'twins-watch': 'twins-watcher',
};

export function animatedKeyForKind(kind, parentOf = null) {
  if (KIND_ANIMATED_KEY[kind]) return KIND_ANIMATED_KEY[kind];
  const parent = typeof parentOf === 'function' ? parentOf(kind) : null;
  if (parent) return animatedKeyForKind(parent, parentOf);
  return kind;
}