// Puts furniture models into the dressed rooms against walls, facing into the room,
// out of corridors/doorways/stairs/objectives, with flood-fill connectivity checks and collision.
import { CELL, SIDES } from '../level.js';
import { cloneFurniture, furnitureCatalog, furnitureReady } from './loader.js';
import { reservedGameplayCells } from './reserved.js';
import { isCorridorCell, planMapDoors, roomOwnerMap } from './doors.js';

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

// Preferred room-type patterns per furniture category for natural room matching.
const ROOM_AFFINITY = [
  [/toilet|bath|sink_wall|mirror_wall|cubicle_/, /washroom|bath|hydro|changing/],
  [/kitchen|stove|fridge|canteen|table_dining|table_orphanage_dining|larder/, /kitchen|canteen|dining|larder|mess|breakroom|flat/],
  [/washer|laundry/, /laundry|washhouse|washroom|bath/],
  [/desk_school|blackboard|coat_hooks|trophy_cabinet|piano/, /class|school|music|library|office|staff/],
  [/counter_lab/, /science|lab|pharmacy|morgue/],
  [/desk_office|desk_computer|filing_cabinet|rack_records|rack_basement_files/, /office|records|files|staff|control|reception|entry/],
  [/bookcase/, /library|office|living|parlour|flat|guest|day|study|bedroom/],
  [/sofa|tv_stand|table_coffee|hearth/, /living|parlour|flat|lobby|entry|day|breakroom|guest|lounge|staff/],
  [/wardrobe|bedside|crib|toy_chest|futon|chest_drawers|bed_mine|music_box/, /bedroom|dormitory|nursery|guest|flat|sickroom|cell|bunk|tatami|house|ward/],
  [/gurney|wheelchair|iv_stand|table_operating|lamp_surgical|table_instrument|cabinet_anaesthesia|monitor_icu|xray|cabinet_patient|curtain_hospital|partition_ward|sink_scrub|table_restraint/, /ward|theatre|icu|treatment|electro|sickroom|cell|hydro|day/],
  [/table_autopsy|morgue_drawers/, /morgue|bones|ossuary/],
  [/rack_pharmacy|counter_pharmacy/, /pharmacy|store|stores|ward/],
  [/pew|altar/, /chapel|shrine/],
  [/rack_|pallet|crate|barrel|sack_grain|conveyor|trunk|luggage/, /store|stores|loading|cold|packing|cellar|wine|larder|attic|lost|boatstore|skistore|pantry|grain|seed|barn|warehouse|floor/],
  [/workbench|tool_board|counter_steel/, /workshop|plant|pipes|pumps|boiler|garage|taxidermy|store/],
  [/showcase|diorama|plinth|wall_rack_hides/, /gallery|ocean|masks|bones|armour|clocks|jars|statues|museum|rotunda|studio/],
  [/desk_control|console_control|cabinet_relay|ticket_machine|counter_kiosk/, /control|relay|signal|kiosk|tickets|watch|office/],
  [/billiard/, /billiards|games|day|lounge|living/],
  [/bench_potting|rack_garden/, /potting|orangery|garden|shed/],
];

const HALF = CELL / 2;
const THIN = 0.12;
const MAX_SINGLE_CELL_WIDTH = 2.15;
const MAX_SINGLE_CELL_DEPTH = 1.95;

function seededRng(seed) {
  let state = ((Math.abs(seed | 0) % 2147483646) + 1);
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function classifyModel(id, spec) {
  const size = spec?.measured?.size ?? [1.0, 1.0, 0.8];
  const min = spec?.measured?.min ?? [-size[0] / 2, 0, -size[2] / 2];
  const max = spec?.measured?.max ?? [size[0] / 2, size[1], size[2] / 2];
  const [w, h, d] = size;

  // Oversized multi-cell props (e.g. 5.9m shipping_container, 4.4m blackboard, 3.9m carnival stall, 2.4m hide_hut)
  // would protrude through walls or into corridors if dropped into a single 2m cell.
  if (w > MAX_SINGLE_CELL_WIDTH || d > MAX_SINGLE_CELL_DEPTH || id === 'hide_hut') {
    return { skip: true };
  }

  // Ceiling-mounted fixtures (hang from ceiling, no floor collision)
  if (min[1] < -0.02 || min[1] >= 1.8 || id === 'lamp_ceiling' || id === 'lamp_surgical' || id === 'crib_mobile') {
    return { skip: false, mount: 'ceiling', solid: false, opaque: false, w, h, d, min, max };
  }

  // High or ultra-thin wall-mounted decor (e.g. tool_board, mirror_wall, coat_hooks, mailboxes, upper cabinet)
  if (min[1] >= 0.9 || d <= 0.25) {
    return { skip: false, mount: 'wallDecor', solid: false, opaque: false, w, h, d, min, max };
  }

  // Standard floor-standing furniture against a wall
  return {
    skip: false,
    mount: 'floor',
    solid: true,
    opaque: max[1] >= 1.55,
    w, h, d, min, max,
  };
}

function affinityScore(id, roomType) {
  if (!roomType) return 0;
  const clean = roomType.replace(/^\$/, '').toLowerCase();
  for (const [idRe, roomRe] of ROOM_AFFINITY) {
    if (idRe.test(id)) return roomRe.test(clean) ? 100 : -5;
  }
  return 0;
}

/** Computes a tight cell-local collider box [west, north, east, south] for a wall-hugging floor model. */
function computeFurnitureBox(info, wallDir, push) {
  const [dr, dc] = wallDir;
  // yaw = atan2(-dc, -dr): local +Z faces (-dc, -dr), local -Z faces wall (+dc, +dr)
  // Local X is parallel to wall, local Z is perpendicular to wall.
  const halfW = Math.min(HALF - 0.02, Math.max(THIN, info.w / 2));
  const backExtent = Math.abs(info.min[2]);
  const frontExtent = Math.abs(info.max[2]);
  // In local coords along wall normal (+towards wall = +wallDir):
  // center is at +push along wallDir. Model extends to push + backExtent (toward wall) and push - frontExtent (into room).
  const towardWall = Math.min(HALF, push + backExtent);
  const intoRoom = Math.max(-HALF + 0.05, push - frontExtent);
  // Ensure minimum thickness
  const near = Math.min(towardWall - THIN * 2, intoRoom);

  if (dr === -1) {
    // Wall is North (-Z): towardWall is -Z
    return [-halfW, -towardWall, halfW, -near];
  }
  if (dr === 1) {
    // Wall is South (+Z)
    return [-halfW, near, halfW, towardWall];
  }
  if (dc === -1) {
    // Wall is West (-X)
    return [-towardWall, -halfW, -near, halfW];
  }
  // Wall is East (+X)
  return [near, -halfW, towardWall, halfW];
}

/** Flood-fill connectivity check over walkable cells on this level, treating `extraBlocked` as solid. */
function countReachable(level, anchor, extraBlocked) {
  if (!anchor || level.blocksMovement(anchor) || extraBlocked.has(anchor)) return 0;
  const seen = new Set([anchor]);
  const queue = [anchor];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.step(cell, dr, dc);
      if (!next || next.phantom || level.blocksMovement(next) || extraBlocked.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen.size;
}

/**
 * Pure, deterministic furniture planner. Works in Node (tests) and in the browser.
 * Returns an array of placement records: { id, cell, row, col, x, y, z, yaw, wallDir, mount, solid, opaque, box }.
 */
export function planMapFurniture(level, catalog, options = {}) {
  const models = catalog?.models ?? [];
  const byId = new Map(models.map((m) => [m.id, m]));
  const mapId = level.map?.id ?? 'original';
  const wanted = [...(MAP_MODELS[mapId] ?? MAP_MODELS.original)];
  const owner = roomOwnerMap(level);
  const doorPlans = options.doorPlans ?? planMapDoors(level);

  const seed = ((level.map?.seed ?? 1) * 2654435761) ^ hashString(`${mapId}:${level.map?.name ?? 'main'}:${level.map?.storey ?? 0}`);
  const rng = seededRng(seed);

  // Build excluded cell set (never place furniture on these cells)
  const excluded = new Set();
  const markRadius1 = (cell) => {
    if (!cell) return;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const near = level.at(cell.row + dr, cell.col + dc);
        if (near) excluded.add(near);
      }
    }
  };

  // Doorways, exits, stairs, spawns, generator, fuse cabinets, lockers
  for (const cell of level.cells) {
    if (cell.phantom || cell.twin || cell.ramp || cell.open) excluded.add(cell);
    if ('+/XSMFP'.includes(cell.char) || cell.ramp) markRadius1(cell);
  }
  for (const d of level.map?.doors ?? []) markRadius1(level.at(d.row, d.col));
  for (const plan of doorPlans.values()) {
    if (plan.targetCell) excluded.add(plan.targetCell);
  }
  for (const locker of level.lockers ?? []) markRadius1(locker.front);
  if (level.reservedGameplay) {
    for (const spot of level.reservedGameplay) { const cell = level.at(spot.row, spot.col); if (cell) excluded.add(cell); }
  } else for (const cell of reservedGameplayCells(level)) excluded.add(cell);
  for (const spot of options.existingSpots ?? []) {
    if (!spot) continue;
    const cell = spot.row !== undefined ? level.at(spot.row, spot.col) : level.cellAt(spot.x, spot.z);
    if (cell) excluded.add(cell);
  }

  // Used wall faces (scrawls, windows, fuse cabinets, vents, strays)
  const usedWalls = new Set();
  for (const [r, c, [dr, dc]] of level.map?.scrawls ?? []) usedWalls.add(`${r},${c},${dr},${dc}`);
  for (const w of level.map?.windows ?? []) {
    for (const [dr, dc] of SIDES) usedWalls.add(`${w.row - dr},${w.col - dc},${dr},${dc}`);
  }
  for (const f of level.find('F')) {
    for (const [dr, dc] of SIDES) usedWalls.add(`${f.row},${f.col},${dr},${dc}`);
  }
  for (const v of level.map?.vents ?? []) {
    if (v.side) usedWalls.add(`${v.row},${v.col},${v.side[0]},${v.side[1]}`);
  }
  const strays = level.map?.strays;
  if (strays) {
    for (const s of [...(strays.mirrors ?? []), strays.hearth, ...(strays.water ?? [])].filter(Boolean)) {
      if (s.side) usedWalls.add(`${s.row},${s.col},${s.side[0]},${s.side[1]}`);
    }
  }

  // Collect valid wall-hugging candidate slots in non-corridor rooms
  const slots = [];
  for (const cell of level.floor) {
    if (cell.char !== '.' || excluded.has(cell)) continue;
    if (isCorridorCell(level, cell, owner)) continue;
    const room = owner.get(cell);
    for (const [dr, dc] of SIDES) {
      const wall = level.at(cell.row + dr, cell.col + dc);
      if (wall?.char !== '#') continue;
      if (usedWalls.has(`${cell.row},${cell.col},${dr},${dc}`)) continue;
      // Front of furniture must face into open floor, not into another wall
      const front = level.at(cell.row - dr, cell.col - dc);
      if (!front || front.phantom || level.blocksMovement(front)) continue;
      slots.push({
        cell,
        wallDir: [dr, dc],
        roomType: room?.type ?? '',
        tie: rng(),
      });
    }
  }

  // Establish baseline connectivity anchor & reachable count per connected component
  const startCell = level.find('S')[0];
  const anchor = (startCell && !startCell.phantom && !level.blocksMovement(startCell))
    ? startCell
    : level.floor.find((c) => !c.phantom && !level.blocksMovement(c));

  const extraBlocked = new Set();
  const baseReachable = countReachable(level, anchor, extraBlocked);
  const usedCells = new Set();
  const frontReserved = new Set();
  const placed = [];

  for (const id of wanted) {
    const spec = byId.get(id);
    const info = classifyModel(id, spec);
    if (info.skip) continue;

    // Score and sort available slots for this model
    const candidates = [];
    for (const slot of slots) {
      if (usedCells.has(slot.cell) || (info.solid && frontReserved.has(slot.cell))) continue;
      const [dr, dc] = slot.wallDir;
      if (usedWalls.has(`${slot.cell.row},${slot.cell.col},${dr},${dc}`)) continue;
      const frontCell = level.at(slot.cell.row - dr, slot.cell.col - dc);
      if (!frontCell || extraBlocked.has(frontCell)) continue;
      // Don't place solid furniture right next to a cell already occupied on both sides forming a pinch
      let score = affinityScore(id, slot.roomType);
      // Slight preference for spreading across rooms
      const sameRoomCount = placed.filter((p) => p.roomType === slot.roomType).length;
      score -= sameRoomCount * 4;
      candidates.push({ slot, score });
    }
    candidates.sort((a, b) => b.score - a.score || a.slot.tie - b.slot.tie);

    for (const { slot } of candidates) {
      const { cell, wallDir } = slot;
      const [dr, dc] = wallDir;

      // For floor-blocking furniture, verify flood-fill connectivity stays intact
      if (info.solid) {
        extraBlocked.add(cell);
        const after = countReachable(level, anchor, extraBlocked);
        // Must preserve every single other reachable cell (only `cell` itself removed)
        if (after !== baseReachable - extraBlocked.size) {
          extraBlocked.delete(cell);
          continue;
        }
      }

      const yaw = Math.atan2(-dc, -dr);
      const backExtent = Math.abs(info.min[2]);
      const push = info.mount === 'ceiling'
        ? 0
        : Math.max(0, Math.min(HALF - 0.04, HALF - backExtent - 0.03));

      const x = cell.x + dc * push;
      const z = cell.z + dr * push;
      const y = info.mount === 'ceiling' && info.min[1] < 0 ? Math.min(cell.top, cell.y + 3.0) : cell.y;
      const box = info.solid ? computeFurnitureBox(info, wallDir, push) : null;

      usedCells.add(cell);
      const frontCell = level.at(cell.row - dr, cell.col - dc);
      if (frontCell) frontReserved.add(frontCell);
      usedWalls.add(`${cell.row},${cell.col},${dr},${dc}`);
      placed.push({
        id,
        cell,
        row: cell.row,
        col: cell.col,
        roomType: slot.roomType,
        x, y, z, yaw,
        wallDir,
        mount: info.mount,
        solid: info.solid,
        opaque: info.opaque,
        box,
      });
      break;
    }
  }

  return placed;
}

/** Places deterministic, wall-hugging, collision-registered furniture models on this storey. */
export function placeMapFurniture(world, doorPlans = null) {
  if (!furnitureReady()) return [];
  const { level } = world;
  const plan = planMapFurniture(level, furnitureCatalog(), {
    doorPlans,
    existingSpots: [...(world.items ?? []), ...(world.containers ?? [])],
  });
  const placed = [];
  for (const item of plan) {
    const made = cloneFurniture(item.id);
    if (!made) continue;
    world.place(made.group, item.x, item.y, item.z, item.yaw, world.group);
    if (item.solid && item.box) {
      item.cell.furnitureSolid = true;
      item.cell.furnitureOpaque = item.opaque;
      item.cell.box = item.box;
    }
    placed.push(item.id);
  }
  if (placed.length) level.refreshFloor();
  return placed;
}

export function roomModel(propName) {
  return ROOM_MODEL[propName] ?? null;
}

export function requiredFurnitureIds() {
  return (furnitureCatalog()?.models ?? []).filter((model) => model.required).map((model) => model.id);
}
