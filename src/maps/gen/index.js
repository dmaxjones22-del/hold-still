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

/** One generator per map id. */
export const GENERATORS = {
  original: generateBasement, school: generateSchool, mine: generateMine, flooded: generateFlooded, forest: generateForest,
  warehouse: generateWarehouse, hospital: generateMercyWard, farm: generateFarm, subway: generateSubway, lodge: generateLodge,
};
