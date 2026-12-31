// The ten maps, all generated from a seed (see maps/gen). Only the map being played is built; the rest wait until something
// asks for their grid. Exits sit in the south border because the exit door faces north.
import { GENERATORS } from './maps/gen/index.js';
import { chosenSeed } from './maps/gen/plan.js';

/**
 * The layout each map has when the address has no ?seed=. Everyone in a co-op game must load the same map and the same
 * seed, so send both along with the invite if you let the host pick a seed.
 */
export const DEFAULT_SEEDS = { original: 3, school: 4, mine: 5, flooded: 3, forest: 6, warehouse: 4, hospital: 7, farm: 5, subway: 2, lodge: 4 };

const INFO = {
  original: ['Hospital Basement', 'Under the old hospital: rooms that open into rooms, a roaring boiler hall and a steam tunnel all the way round. Watch the pressure gauges.'],
  flooded: ['Blackwater Pump Station', 'A drowned pumping station built in three rings round a deep sump. Lockers are scarce, but the water shows you where something is walking.'],
  school: ['St. Agnes School', 'Closed after the last bell. Three classroom wings, an assembly hall and a playground where the swing still moves. Watch the clocks.'],
  mine: ['Red Hollow Mine', 'Caves and tunnels dug round an open shaft. A cart still rolls on the old rails. If a canary drops off its perch, get out.'],
  forest: ['Blackpine Woods', 'Trails wandering through black pine: a cabin, a lookout, an abandoned bus and older things. Fireflies go dark when something passes.'],
  warehouse: ['Dock 9 Warehouse', 'Six bays of racking, a conveyor that will not switch off and a yard full of containers. The aisle lights come on for anything that moves.'],
  hospital: ['Mercy Ward', 'A condemned hospital around a glazed courtyard. Follow the coloured lines on the floor and watch the call lights over the doors.'],
  farm: ['Harrow Farm', 'A dusk farmstead round a corn maze that is never cut the same way twice. The corn moves when something is in it, and the scarecrows know where.'],
  subway: ['Line 4 Subway', 'Service rooms, open track, two platforms and a stalled train you have to climb through. The departure boards still count down, but not to a train.'],
  lodge: ['Kestrel Ski Lodge', 'A snowed-in lodge: a great hall under a gallery of guest rooms, and a slope where the lift still turns. Whatever is out there leaves footprints.'],
};

const built = {};
export const MAPS = {};
for (const id of Object.keys(INFO)) {
  Object.defineProperty(MAPS, id, { enumerable: true, get: () => (built[id] ??= GENERATORS[id](chosenSeed(DEFAULT_SEEDS[id]))) });
}

export const DEFAULT_MAP = 'original';

/** Free-play home threat per map. Campaign chapters keep their own monster table. */
export const MONSTER_FOR_MAP = {
  original: 'watcher',
  school: 'still',
  flooded: 'moth',
  mine: 'crawler',
  forest: 'hollow',
  warehouse: 'taxidermist',
  hospital: 'lullaby',
  farm: 'rot',
  subway: 'echo',
  lodge: 'cold',
};

export const MAP_CHOICES = Object.entries(INFO).map(([id, [name, description]]) => ({
  id, name, description, monster: MONSTER_FOR_MAP[id],
}));

/** No ?map=, or an unknown one, loads the default map. */
function selectMap() {
  const id = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('map')) || DEFAULT_MAP;
  return MAPS[Object.hasOwn(MAPS, id) ? id : DEFAULT_MAP];
}

export const selectedMap = selectMap();

/** Layout seed in use for `mapId` (URL ?seed= or the map default). Co-op passes this in lobby settings. */
export function layoutSeed(mapId = selectedMap.id) {
  return chosenSeed(DEFAULT_SEEDS[mapId] ?? DEFAULT_SEEDS[DEFAULT_MAP]);
}
