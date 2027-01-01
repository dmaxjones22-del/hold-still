import { generateGarden } from './garden.js';
import { generateApartments } from './apartments.js';
import { generateLighthouse } from './lighthouse.js';
import { generateOrphanage } from './orphanage.js';
import { generateMuseum } from './museum.js';
import { generateCarnival } from './carnival.js';
import { generateAsylum } from './asylum.js';
import { generateCemetery } from './cemetery.js';
import { generateMoor } from './moor.js';
import { generateVillage } from './village.js';
import { generateBasement } from './basement.js';
import { generateFarm } from './farm.js';
import { generateFlooded } from './flooded.js';
import { generateForest } from './forest.js';
import { generateLodge } from './lodge.js';
import { generateMercyWard } from './mercyWard.js';
import { generateMine } from './mine.js';
import { generateSchool } from './school.js';
import { generateSubway } from './subway.js';
import { generateWarehouse } from './warehouse.js';
import { expanded } from './expand.js';
import { withFloors } from './floors.js';
import { shareStrays } from './stack.js';
import { addStrays } from './strays.js';

/** One generator per map id. */
const MAKERS = {
  original: generateBasement, school: generateSchool, mine: generateMine, flooded: generateFlooded, forest: generateForest,
  warehouse: generateWarehouse, hospital: generateMercyWard, farm: generateFarm, subway: generateSubway, lodge: generateLodge,
  garden: generateGarden, apartments: generateApartments, lighthouse: generateLighthouse, orphanage: generateOrphanage, museum: generateMuseum,
  carnival: generateCarnival, asylum: generateAsylum, cemetery: generateCemetery, moor: generateMoor, village: generateVillage,
};

/**
 * Home main for each map (kind ids). Roster-swap pairing is already here:
 * lantern → flooded, twins → moor, understudy → lodge.
 */
export const MONSTER_FOR_MAP = {
  original: 'watcher', garden: 'still', mine: 'hollow', apartments: 'crawler', school: 'mimic',
  flooded: 'lantern', lighthouse: 'moth', orphanage: 'lullaby', museum: 'taxidermist', carnival: 'grinner',
  asylum: 'wraith', cemetery: 'mourner', lodge: 'understudy', warehouse: 'inquisitor', hospital: 'sleeper',
  farm: 'rot', subway: 'echo', forest: 'wendigo', moor: 'twins', village: 'gashadokuro',
};

export const GENERATORS = Object.fromEntries(Object.entries(MAKERS).map(([id, make]) => [
  id,
  (seed) => withFloors(Object.assign(shareStrays(addStrays(expanded(id, make)(seed))), { monster: MONSTER_FOR_MAP[id] })),
]));
