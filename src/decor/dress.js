// Dressing for the generated maps, one file each.
import { bake } from '../bake.js';
import * as THREE from 'three';
import { dressBasement } from './maps/basement.js';
import { dressFarm } from './maps/farm.js';
import { dressFlooded } from './maps/flooded.js';
import { dressForest } from './maps/forest.js';
import { dressHospital } from './maps/hospital.js';
import { dressLodge } from './maps/lodge.js';
import { dressMine } from './maps/mine.js';
import { dressSchool } from './maps/school.js';
import { dressSubway } from './maps/subway.js';
import { dressWarehouse } from './maps/warehouse.js';
import { Dresser } from './toolkit.js';

const DRESSERS = {
  original: dressBasement, school: dressSchool, mine: dressMine, flooded: dressFlooded, forest: dressForest,
  warehouse: dressWarehouse, hospital: dressHospital, farm: dressFarm, subway: dressSubway, lodge: dressLodge,
};

export function dressMap(world, scene) {
  const root = new THREE.Group();
  world.group.add(root);
  const D = new Dresser(world, root);
  DRESSERS[world.level.map.id](D, scene);
  D.leftovers();
  D.posts();
  bake(root, world.atmosphereMoving);
}
