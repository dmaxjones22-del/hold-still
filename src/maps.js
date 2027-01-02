// The twenty maps, one for each main monster, all generated from a seed (see maps/gen). Only the map being played is built; the rest wait until something
// asks for their grid. Exits sit in the south border because the exit door faces north.
import { GENERATORS, MONSTER_FOR_MAP } from './maps/gen/index.js';
import { chosenSeed } from './maps/gen/plan.js';

export function homeMonsterForMap(mapId) {
  return MONSTER_FOR_MAP[mapId] ?? 'hollow';
}

/** Campaign chapters: the map built for this main. Cut ids share the swap maps. */
export function mapIdForMonster(kind) {
  const want = { tally: 'lantern', shuck: 'twins', cold: 'understudy', watcher: 'hollow' }[kind] ?? kind;
  for (const [mapId, monster] of Object.entries(MONSTER_FOR_MAP)) {
    if (monster === want || monster === kind) return mapId;
  }
  return 'original';
}

/**
 * The layout each map has when the address has no ?seed=. Everyone in a co-op game must load the same map and the same
 * seed, so send both along with the invite if you let the host pick a seed.
 */
export const DEFAULT_SEEDS = { original: 3, school: 4, mine: 5, flooded: 3, forest: 6, warehouse: 4, hospital: 7, farm: 5, subway: 2, lodge: 4,
  garden: 3, apartments: 3, lighthouse: 3, orphanage: 3, museum: 3, carnival: 3, asylum: 3, cemetery: 3, moor: 3, village: 3 };

/** Missing, 0, or junk seed → the map's baked default. Real seeds are ≥ 1. */
export function resolveLayoutSeed(mapId, raw) {
  const n = Number.parseInt(raw ?? '', 10);
  if (Number.isInteger(n) && n >= 1) return n;
  return DEFAULT_SEEDS[mapId] ?? 3;
}

const INFO = {
  original: ['Hospital Basement', "Under the old hospital, and under that. A roaring boiler hall, a steam tunnel all the way round, and older tunnels below that nobody will admit to digging. Watch the pressure gauges."],
  flooded: ['Blackwater Pump Station', "A drowned pumping station built in rings round a deep sump, with a control level above and brick culverts below. The water shows you where something is walking."],
  school: ['St. Agnes School', "Closed after the last bell. Three classroom wings and an assembly hall, science and art rooms above looking down into the gym, and a basement full of old scenery. Watch the clocks."],
  mine: ['Red Hollow Mine', "Three levels dug round one shaft: old timbered workings at the top, crystal caves and black pools at the bottom. A cart still rolls on the rails. If a canary drops off its perch, get out."],
  forest: ['Blackpine Woods', "Trails wandering through black pine: a cabin, a lookout, an abandoned bus and older things. Fireflies go dark when something passes."],
  warehouse: ['Dock 9 Warehouse', "A loading level, six bays of racking, and offices above with catwalks out over the shop floor. The conveyor will not switch off, and the lights come on for anything that moves."],
  hospital: ['Mercy Ward', "A condemned hospital on four floors round one courtyard, from the mortuary to the roof. Follow the coloured lines, watch the call lights, and listen for steps overhead."],
  farm: ['Harrow Farm', "A corn maze that is never cut the same way twice, and beside it pumpkins, hay meadow, orchard and a red granary with a loft on top and cellars running under everything. The corn moves when something is in it."],
  subway: ['Line 4 Subway', "All of it underground: a ticket hall whose street stairs have caved in, two platforms with a stalled train you have to climb through, and service tunnels below. The boards still count down, but not to a train."],
  lodge: ['Kestrel Ski Lodge', "A snowed-in lodge with cellars below and an annexe of guest rooms, and outside a frozen pond, a pine run and equipment sheds under the slope where the lift still turns. Whatever is out there leaves footprints."],
  garden: ['Ashgrove Sculpture Garden', "Clipped hedges, colonnades, rose beds and far too many statues, with the sculptor’s workshop at the end and the tunnels where he kept the rest. When the doves go up, something moved."],
  apartments: ['Corliss Court', "Four floors of nobody round one light well. Small flats, thin walls, holes between neighbours, and ducts over every room. Listen to the ducts, and watch them shake."],
  lighthouse: ['Gannet Point Light', "A lighthouse on scattered rocks, with a boatyard, a foghorn and the bones of a whale along the shore, the keepers’ barracks beside it and a sea cave underneath. Moths gather at the lamps it is close to."],
  orphanage: ['Wren House', "An orphanage built like a cross, with a music box at its heart, long dormitories above looking down into the hall, and cellars nobody talks about. The toys start moving before it arrives."],
  museum: ['Harlan Museum', "Galleries of stuffed animals and wax people opening off a rotunda, a balcony of masks and armour above, and storage below for whatever is not on display. The great pendulum swings toward it."],
  carnival: ["Merriweather's Carnival", "A travelling carnival that stopped travelling. Tents, a carousel, a hall of mirrors that is never the same twice. The bulbs go out wherever it stands."],
  asylum: ['Thornfield Asylum', "Dozens of little cells and no straight way through them, a closed ward above and service tunnels below. It does not use the doors. The bell boards light up for whichever part it is in."],
  cemetery: ["St. Orrin's Cemetery", "Yew-dark paths that only ever loop, a soldiers’ field, flooded graves and a willow grove, and crypts running under all of it. It follows where you have walked. Grave candles go out as it passes."],
  moor: ['Fennow Moor', "Fog, heather and miles of low stone wall, with a dying fishing hamlet along one side. You will see it before it matters. Every weathervane points at it."],
  village: ['Kurohana Village', "Small wooden houses with paper windows, rice paddies, a bamboo grove, a market and a shrine hill, and a two-storey bathhouse at the far end. It is too big for the doors. The lanterns swing hardest where it is standing."],
};

const built = {};
export const MAPS = {};
for (const id of Object.keys(INFO)) {
  Object.defineProperty(MAPS, id, { enumerable: true, get: () => (built[id] ??= GENERATORS[id](chosenSeed(DEFAULT_SEEDS[id]))) });
}

export { MONSTER_FOR_MAP };
export const DEFAULT_MAP = 'original';

/** Short campaign lines keyed by map id, so chapter blurbs cannot drift from the live map. */
export const MAP_CAMPAIGN_BLURBS = {
  original: 'Hospital Basement — the Hollow listens in the boiler dark',
  garden: 'Ashgrove Sculpture Garden — the Still One waits among statues',
  lighthouse: 'Gannet Point Light — the Moth gathers at the lamps',
  orphanage: 'Wren House — the Lullaby waits by the music box',
  apartments: 'Corliss Court — the Crawler moves through the ducts',
  museum: 'Harlan Museum — the Taxidermist stands among exhibits',
  farm: 'Harrow Farm — the Rot spreads through the corn maze',
  cemetery: "St. Orrin's Cemetery — the Mourner follows where you walked",
  subway: 'Line 4 Subway — the Echo follows a few seconds behind',
  carnival: "Merriweather's Carnival — the Grinner lives at the edge of sight",
  hospital: 'Mercy Ward — the Sleeper waits in the quiet halls',
  asylum: 'Thornfield Asylum — the Wraith passes through thin walls',
  village: 'Kurohana Village — the Gashadokuro is too big for the doors',
  school: 'St. Agnes School — the Mimic wears a familiar face',
  warehouse: 'Dock 9 Warehouse — the Inquisitor feels iron in the racking',
  moor: 'Fennow Moor — the Twins hunt by every stolen glimpse',
  lodge: 'Kestrel Ski Lodge — the Understudy learns your hiding spots',
  flooded: 'Blackwater Pump Station — the Lantern Man sees only in the dark',
  mine: 'Red Hollow Mine — the Hollow hears further than anything',
  forest: 'Blackpine Woods — the Wendigo hunts from the high perches',
};

const MONSTER_BLURB_NAMES = {
  hollow: 'the Hollow', patientzero: 'Patient Zero', moth: 'the Moth', rot: 'the Rot', still: 'the Still One',
  gashadokuro: 'the Gashadokuro', understudy: 'the Understudy', mourner: 'the Mourner',
  taxidermist: 'the Taxidermist', grinner: 'the Grinner', twins: 'the Twins',
  lullaby: 'the Lullaby', anesthetist: 'the Anesthetist', wraith: 'the Wraith', lantern: 'the Lantern Man',
  mimic: 'the Mimic', inquisitor: 'the Inquisitor', crawler: 'the Crawler',
  echo: 'the Echo', sleeper: 'the Sleeper', wendigo: 'the Wendigo',
  rider: 'the Rider', operator: 'the Operator', fold: 'the Fold', peddler: 'the Peddler',
  lodger: 'the Lodger', bashful: 'the Bashful', groundskeeper: 'the Groundskeeper',
};

export function campaignBlurbForMap(mapId, monsterId = null) {
  const name = INFO[mapId]?.[0];
  if (monsterId && name && MONSTER_BLURB_NAMES[monsterId]) {
    return `${name} — ${MONSTER_BLURB_NAMES[monsterId]} is here`;
  }
  return MAP_CAMPAIGN_BLURBS[mapId] ?? INFO[mapId]?.[1] ?? '';
}

export const MAP_CHOICES = Object.entries(INFO).map(([id, [name, description]]) => ({
  id, name, description, monster: MONSTER_FOR_MAP[id], campaignBlurb: campaignBlurbForMap(id),
}));

/** No ?map=, or an unknown one, loads Hospital Basement (`original`). */
export function selectMap() {
  const id = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('map') : null;
  return MAPS[id && Object.hasOwn(MAPS, id) ? id : DEFAULT_MAP];
}

export const selectedMap = selectMap();
