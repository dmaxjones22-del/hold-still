// Dressing for the generated maps, one file each.
import { bake } from '../bake.js';
import * as THREE from 'three';
import { fitHitboxes } from '../hitboxes.js';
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
import { dressKinds } from './rooms.js';
import { Dresser, strayProps } from './toolkit.js';
import { placeMapFurniture } from '../furniture/place.js';
import { applyDoorColliders, planMapDoors } from '../furniture/doors.js';
import { buildDoorLeaves } from '../furniture/doorView.js';

const DRESSERS = {
  original: dressBasement, school: dressSchool, mine: dressMine, flooded: dressFlooded, forest: dressForest,
  warehouse: dressWarehouse, hospital: dressHospital, farm: dressFarm, subway: dressSubway, lodge: dressLodge,
  apartments: dressApartments, asylum: dressAsylum, carnival: dressCarnival, cemetery: dressCemetery, garden: dressGarden, lighthouse: dressLighthouse, moor: dressMoor, museum: dressMuseum, orphanage: dressOrphanage, village: dressVillage,
};

export function dressMap(world, scene) {
  const root = new THREE.Group(), before = new Set(world.group.children);
  world.group.add(root);
  const D = new Dresser(world, root);
  // Floors that were added to a map are dressed by what kind of rooms they have; the one it always had, by hand.
  const { map } = world.level;
  if (map.main !== undefined ? map.main : true) DRESSERS[map.id](D, scene);
  dressKinds(D, scene);
  strayProps(D);
  D.leftovers();
  D.posts();
  D.doorPlans ??= planMapDoors(world.level);
  for (const plan of D.doorPlans.values()) plan.hasLeaf = plan.kind === 'swing';
  applyDoorColliders(world.level, D.doorPlans);
  placeMapFurniture(world, D.doorPlans);
  fitHitboxes(world.level, world.group.children.filter((object) => !before.has(object)), world.group);
  bake(root, world.atmosphereMoving);
  world.doorVisuals = buildDoorLeaves(world, D.doorPlans);
}
