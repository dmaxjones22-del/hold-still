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
  'hunger-patch-mouths': 'animated/hunger-patch-mouths.glb',
  'hunger-patch-swallowed': 'animated/hunger-patch-swallowed.glb',
  'hunger-patch-tongues': 'animated/hunger-patch-tongues.glb',
};

export function animatedPathForKey(key) {
  return ANIMATED_FILE[key] ?? null;
}