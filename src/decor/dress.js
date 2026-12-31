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
import { dressApartments } from './maps/apartments.js';
import { dressAsylum } from './maps/asylum.js';
import { dressCarnival } from './maps/carnival.js';
import { dressCemetery } from './maps/cemetery.js';
import { dressGarden } from './maps/garden.js';
import { dressLighthouse } from './maps/lighthouse.js';
import { dressMoor } from './maps/moor.js';
import { dressMuseum } from './maps/museum.js';
import { dressOrphanage } from './maps/orphanage.js';
import { dressVillage } from './maps/village.js';
import { Dresser, strayProps } from './toolkit.js';

const DRESSERS = {
  original: dressBasement, school: dressSchool, mine: dressMine, flooded: dressFlooded, forest: dressForest,
  warehouse: dressWarehouse, hospital: dressHospital, farm: dressFarm, subway: dressSubway, lodge: dressLodge,
  apartments: dressApartments, asylum: dressAsylum, carnival: dressCarnival, cemetery: dressCemetery, garden: dressGarden, lighthouse: dressLighthouse, moor: dressMoor, museum: dressMuseum, orphanage: dressOrphanage, village: dressVillage,
};

export function dressMap(world, scene) {
  const root = new THREE.Group();
  world.group.add(root);
  const D = new Dresser(world, root);
  DRESSERS[world.level.map.id](D, scene);
  strayProps(D);
  D.leftovers();
  D.posts();
  bake(root, world.atmosphereMoving);
}
