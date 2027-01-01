// Puts furniture models into the dressed rooms. Gameplay props are swapped where they are built; this fills the rest.
import { cloneFurniture, furnitureCatalog, furnitureReady } from './loader.js';

const ROOM_MODEL = {
  desk: 'desk_school',
  cabinet: 'filing_cabinet',
  rack: 'rack_warehouse',
  books: 'bookcase_school',
  files: 'filing_cabinet',
  wardrobe: 'wardrobe_closed',
  fridge: 'fridge_decorative',
  stove: 'counter_kitchen_stove',
  sofa: 'sofa_three',
  table: 'table_dining',
  pew: 'pew',
  altar: 'altar_chapel',
  crates: 'crate_wood',
  crateStack: 'crate_fallback_tall',
  barrel: 'barrel_wood',
  pallet: 'pallet_loaded',
  conveyor: 'conveyor',
  bench: 'table_workbench',
  bench2: 'bench_basement',
  nightstand: 'bedside_hospital',
  trunk: 'trunk',
  toybox: 'toy_chest',
  washer: 'washer_industrial',
  slab: 'table_autopsy',
  drawers: 'morgue_drawers',
  lockers: 'loot_locker',
  counter: 'counter_reception',
  labbench: 'counter_lab',
  piano: 'piano_upright',
  blackboard: 'blackboard',
  toilet: 'toilet',
  bathtub: 'bath_apartment',
  sink: 'sink_wall',
  mirror: 'mirror_wall',
  hearth: 'hearth',
  trough: 'trough_farm',
  plinth: 'plinth_museum',
  casing: 'showcase_minerals',
  stall: 'stall_carnival',
  cage: 'cage_menagerie',
  lowtable: 'table_low_village',
  billiard: 'table_billiards',
};

const MAP_MODELS = {
  original: ['rack_basement_store', 'rack_basement_files', 'tool_board', 'cubicle_basement', 'bench_basement', 'counter_steel', 'chair_standard', 'crate_fallback_low', 'crate_fallback_tall', 'barrel_steel', 'mirror_wall', 'hearth', 'trough_wall', 'lamp_ceiling', 'toilet', 'sink_wall'],
  school: ['desk_school', 'bookcase_school', 'trophy_cabinet', 'coat_hooks_school', 'table_canteen', 'counter_canteen', 'counter_lab', 'cubicle_school', 'blackboard', 'piano_upright', 'desk_office'],
  hospital: ['gurney', 'wheelchair', 'iv_stand', 'table_operating', 'lamp_surgical', 'table_instrument', 'cabinet_anaesthesia', 'table_autopsy', 'morgue_drawers', 'monitor_icu', 'xray_arm', 'screen_xray', 'laundry_cart', 'washer_industrial', 'curtain_hospital', 'partition_ward', 'laundry_drying', 'cabinet_patient', 'bedside_hospital', 'rack_pharmacy', 'rack_records', 'counter_hospital', 'counter_pharmacy', 'sink_scrub', 'cabinet_fire_alarm', 'bench_courtyard', 'pew'],
  warehouse: ['rack_warehouse', 'pallet_loaded', 'pallet_empty', 'shipping_container', 'conveyor', 'rack_meat', 'vending_machine', 'desk_computer', 'filing_cabinet'],
  apartments: ['wardrobe_open', 'bin_green', 'mailboxes', 'bookcase_apartment', 'counter_kitchen', 'counter_kitchen_stove', 'cabinet_kitchen_upper', 'fridge_decorative', 'sofa_three', 'sofa_lobby', 'tv_stand', 'washer_small', 'bath_apartment', 'counter_reception'],
  lodge: ['wardrobe_open', 'bedside_lodge', 'bookcase_lodge', 'rack_ski', 'table_picnic', 'table_coffee_lodge', 'table_billiards', 'sofa_lodge', 'fridge_commercial', 'counter_steel', 'luggage'],
  farm: ['wardrobe_closed', 'bookcase_farm', 'rack_preserves', 'counter_farm_stove', 'crib_farm', 'trough_farm', 'sack_grain', 'barrel_wood', 'hide_hut'],
  mine: ['rack_mine', 'bed_mine', 'table_dining', 'barrel_wood'],
  basement: ['rack_basement_files', 'rack_basement_store', 'tool_board', 'table_workbench', 'counter_steel', 'cubicle_basement', 'sink_wall', 'toilet'],
  flooded: ['console_control', 'barrel_floating', 'table_dining'],
  forest: ['table_dining', 'stove_wood', 'altar_stone', 'crate_wood', 'hide_hut'],
  subway: ['desk_control', 'counter_kiosk', 'ticket_machine', 'cabinet_relay', 'rack_lost_property', 'bench_platform', 'bench_train', 'fridge_decorative', 'luggage', 'luggage_small', 'table_dining'],
  garden: ['bench_potting', 'rack_garden', 'crate_wood', 'hide_hut'],
  lighthouse: ['rack_lighthouse', 'sideboard_lighthouse', 'table_dining', 'hide_hut'],
  orphanage: ['desk_orphanage', 'table_orphanage_dining', 'crib_orphanage', 'crib_mobile', 'toy_chest', 'trunk', 'rack_orphanage', 'coat_hooks_orphanage', 'music_box', 'desk_office'],
  museum: ['showcase_birds', 'showcase_insects', 'showcase_minerals', 'showcase_aquarium', 'diorama', 'plinth_museum', 'wall_rack_hides', 'table_workbench', 'counter_reception', 'rack_museum'],
  carnival: ['stall_carnival', 'bench_circus', 'plinth_carnival', 'plinth_circus', 'table_fortune', 'cage_menagerie', 'hide_hut'],
  asylum: ['bookcase_asylum', 'rack_asylum', 'table_round', 'desk_office', 'table_restraint', 'wheelchair', 'pew', 'altar_chapel'],
  cemetery: ['pew', 'altar_stone', 'hide_hut'],
  moor: ['rack_moor', 'table_dining', 'counter_reception', 'barrel_wood', 'crate_wood', 'hide_hut'],
  village: ['chest_drawers_village', 'table_village_cushions', 'table_low_village', 'rack_village', 'wall_rack_dojo', 'futon', 'altar_village', 'hearth_village', 'bath_village', 'screen_folding', 'sack_grain', 'barrel_wood', 'hide_hut'],
};

function freeCells(level) {
  return level.floor.filter((cell) => cell.char === '.' && !level.lockers.some((locker) => Math.hypot(locker.front.x - cell.x, locker.front.z - cell.z) < 1.2));
}

/** Place one of each listed model on a free floor cell of this storey. Returns the ids that found a spot. */
export function placeMapFurniture(world) {
  if (!furnitureReady()) return [];
  const { level } = world;
  const mapId = level.map?.id ?? 'original';
  const wanted = [...(MAP_MODELS[mapId] ?? MAP_MODELS.original)];
  const cells = freeCells(level);
  const placed = [];
  let n = 0;
  for (const id of wanted) {
    const cell = cells[(n * 7 + 3) % Math.max(1, cells.length)];
    n += 1;
    if (!cell) continue;
    const made = cloneFurniture(id);
    if (!made) continue;
    world.place(made.group, cell.x, cell.y, cell.z, (n % 4) * Math.PI / 2, world.group);
    placed.push(id);
  }
  return placed;
}

export function roomModel(propName) {
  return ROOM_MODEL[propName] ?? null;
}

export function requiredFurnitureIds() {
  return (furnitureCatalog()?.models ?? []).filter((model) => model.required).map((model) => model.id);
}
