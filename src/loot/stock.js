import { CELL, SIDES } from '../level.js';
import { HoldAction } from '../modes/common.js';
import { counterKindsFor, itemMesh } from '../items.js';
import {
  SEARCH_NOISE, SEARCH_SECONDS, containerSpec, lootModifiers, rollContainerLoot, seededRandom,
} from './table.js';
import { displaySurfaceFor, planContainers } from './place.js';
import { getCharmSpawnSpots, spawnCharm } from './hidden.js';
import { buildContainer, buildTable, buildWorkbench } from './models.js';
import { cloneFurniture, LOOT_MODEL, poseFurniture } from '../furniture/loader.js';

const SLOT_Y = { drawer: 0.28, locker: 0.7, cabinet: 0.55, medicineCabinet: 1.32, firstAid: 1.12, toolbox: 0.28, crate: 0.28, fridge: 0.7, pantry: 0.7, linenCloset: 0.7, shrine: 0.95, chapel: 0.95, kitchen: 0.55, garage: 0.7, workshop: 0.28, bedroom: 0.28 };

function lootWallDir(level, cell) {
  const hard = SIDES.find(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#');
  if (hard) return hard;
  return SIDES.find(([dr, dc]) => {
    const adj = level.at(cell.row + dr, cell.col + dc);
    return adj && level.blocksMovement(adj);
  }) ?? null;
}

function preservesLocalConnectivity(level, blockedCell) {
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const adj = level.at(blockedCell.row + dr, blockedCell.col + dc);
    if (adj && '+/XSMFP'.includes(adj.char)) return false;
  }
  const open = SIDES
    .map(([dr, dc]) => level.step(blockedCell, dr, dc))
    .filter((c) => c && !c.phantom && !level.blocksMovement(c));
  if (open.length <= 1) return false;
  const start = open[0];
  const seen = new Set([start]);
  const queue = [[start, 0]];
  for (const [cell, dist] of queue) {
    if (dist >= 16) continue;
    for (const [dr, dc] of SIDES) {
      const next = level.step(cell, dr, dc);
      if (!next || next === blockedCell || next.phantom || level.blocksMovement(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push([next, dist + 1]);
    }
  }
  return open.every((c) => seen.has(c));
}

export function placeLootFurniture(world) {
  const { level } = world;
  const seen = new Set();
  let floorChanged = false;
  for (const item of world.items) {
    if (!item.onFurniture) continue;
    const cell = level.cellAt(item.x, item.z);
    if (!cell) continue;
    const key = `${cell.row},${cell.col}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = displaySurfaceFor(item.kind);
    const made = cloneFurniture(kind === 'workbench' ? 'display_workbench' : 'display_table');
    const bench = made ? made.group : (kind === 'workbench' ? buildWorkbench() : buildTable());
    const hx = kind === 'workbench' ? 0.52 : 0.44;
    const hz = kind === 'workbench' ? 0.30 : 0.25;
    const wall = lootWallDir(level, cell);
    if (wall) {
      const [dr, dc] = wall;
      const half = CELL / 2;
      const offset = half - hz;
      const ox = dc * offset;
      const oz = dr * offset;
      const yaw = dr !== 0 ? 0 : Math.PI / 2;
      world.place(bench, cell.x + ox, cell.y, cell.z + oz, yaw);
      for (const other of world.items) {
        if (!other.onFurniture || other.containerIndex != null) continue;
        if (level.cellAt(other.x, other.z) !== cell) continue;
        other.x += ox;
        other.z += oz;
        if (other.object) {
          other.object.position.x += ox;
          other.object.position.z += oz;
        }
      }
      if (!level.blocksMovement(cell)) {
        cell.solidBoxes ??= [];
        const depth = 2 * hz;
        const box = dr < 0 ? [-hx, -half, hx, -half + depth]
          : dr > 0 ? [-hx, half - depth, hx, half]
          : dc < 0 ? [-half, -hx, -half + depth, hx]
          : [half - depth, -hx, half, hx];
        cell.solidBoxes.push(box);
      }
    } else {
      world.place(bench, cell.x, cell.y, cell.z);
      if (!level.blocksMovement(cell) && preservesLocalConnectivity(level, cell)) {
        cell.furnitureSolid = true;
        cell.box = [-hx, -hz, hx, hz];
        floorChanged = true;
      }
    }
  }
  if (floorChanged) level.refreshFloor();
}

export function placeContainers(world) {
  const plans = planContainers(world.level, world.items);
  world.containers = plans.map((plan, index) => {
    const made = cloneFurniture(LOOT_MODEL[plan.type] ?? 'loot_cabinet');
    const built = made ? { group: made.group, lid: made.moves[0]?.node ?? made.group, moves: made.moves } : buildContainer(plan.type);
    const { group, lid } = built;
    world.place(group, plan.x, plan.y, plan.z, plan.yaw, world.group);
    if (plan.cell && !world.level.blocksMovement(plan.cell)) {
      plan.cell.solidBoxes ??= [];
      const { dirX: dc, dirZ: dr } = plan;
      const cbox = dr < 0 ? [-0.36, -1.0, 0.36, -0.50]
        : dr > 0 ? [-0.36, 0.50, 0.36, 1.0]
        : dc < 0 ? [-1.0, -0.36, -0.50, 0.36]
        : [0.50, -0.36, 1.0, 0.36];
      plan.cell.solidBoxes.push(cbox);
    }
    const spec = containerSpec(plan.type);
    const box = {
      ...plan,
      index,
      kind: 'container',
      holdable: true,
      reach: 2.0,
      label: spec.label,
      group,
      lid,
      moves: built.moves ?? null,
      furnitureId: made?.spec.id ?? null,
      hide: false,
      open: false,
      searched: false,
      openness: 0,
      slots: [],
      hold: new HoldAction(SEARCH_SECONDS, SEARCH_NOISE),
    };
    const slotY = SLOT_Y[plan.type] ?? 0.4;
    for (let s = 0; s < 2; s++) {
      const dummy = itemMesh('bottle');
      const x = plan.x + plan.dirX * 0.15 + (s ? 0.12 : -0.12) * plan.dirZ;
      const z = plan.z + plan.dirZ * 0.15 + (s ? 0.12 : -0.12) * plan.dirX;
      const y = plan.y + slotY;
      world.items.push({
        kind: 'bottle', x, y, z, object: dummy, taken: true, pendingSearch: true,
        containerIndex: index, slot: s, onFurniture: true,
      });
      dummy.visible = false;
      world.place(dummy, x, y, z, 0, world.group);
      box.slots.push(world.items.at(-1));
    }
    return box;
  });
  // Four hardest containers hold monster specials (slot 0).
  const specials = [...world.containers].sort((a, b) => b.difficulty - a.difficulty).slice(0, 4);
  specials.forEach((box, i) => {
    box.specialSpot = i;
    box.slots[0].specialSpot = i;
  });
  world.charmSpots = getCharmSpawnSpots(world.level, world.containers);
}

export function stockContainers(world, seed, perkMods = {}, charms = [], counters = {}) {
  const rand = seed == null ? Math.random : seededRandom((seed >>> 0) ^ 0x9e3779b9);
  const mods = lootModifiers(perkMods, charms);
  const weightBoosts = counters.boosts ?? counterKindsFor(counters.main, counters.strays, counters.extraMains);
  applyContainerSpawnMul(world, mods.containerSpawnMul ?? 1);
  for (const box of world.containers ?? []) {
    box.searched = false;
    box.open = false;
    box.holdable = true;
    box.openness = 0;
    const salvage = Number(mods.salvageMul);
    if (Number.isFinite(salvage) && salvage > 0) box.hold.seconds = SEARCH_SECONDS * salvage;
    box.hold.reset();
    if (box.disabled) continue;
    if (box.lid) box.lid.rotation.y = 0;
    const loot = rollContainerLoot(box.type, rand, { ...mods, weightBoosts });
    box.slots.forEach((item, i) => {
      const kind = loot[i];
      if (!kind || !itemMesh(kind)) {
        item.kind = null;
        item.pendingSearch = false;
        world.setTaken(item, true);
        return;
      }
      if (item.kind !== kind) {
        item.object.removeFromParent();
        item.kind = kind;
        item.object = itemMesh(kind);
        world.place(item.object, item.x, item.y, item.z, 0, world.group);
      }
      item.pendingSearch = true;
      world.setTaken(item, true);
    });
  }
}

/**
 * Former Stray-counter guarantee. Counters now use a 1.5× spawn weight while stocking.
 * Kept as a no-op so older callers cannot put a missing counter into a free container.
 * In co-op the host still decides loot, and guests get it with the container snapshot.
 */
export function stockStrayCounters(_world, _strays = [], _random = Math.random) {}

function applyContainerSpawnMul(world, mul) {
  for (const box of world.containers ?? []) {
    box.disabled = false;
    if (box.group) box.group.visible = true;
    box.holdable = true;
  }
  if (!(mul < 0.99)) return;
  const ranked = [...(world.containers ?? [])]
    .filter((box) => box.specialSpot === undefined)
    .sort((a, b) => (a.difficulty ?? 0) - (b.difficulty ?? 0));
  const keep = Math.max(6, Math.round((world.containers?.length ?? 0) * mul));
  const drop = Math.max(0, (world.containers?.length ?? 0) - keep);
  for (let i = 0; i < drop; i++) {
    const box = ranked[i];
    if (!box) break;
    box.disabled = true;
    box.holdable = false;
    if (box.group) box.group.visible = false;
    for (const item of box.slots ?? []) world.setTaken(item, true);
  }
}

export function revealContainer(world, box, game = null) {
  box.searched = true;
  box.open = true;
  box.holdable = false;
  for (const item of box.slots) {
    if (!item.kind || !item.pendingSearch) continue;
    item.pendingSearch = false;
    world.setTaken(item, false);
  }
  for (const charm of game?.charmPickups ?? []) {
    if (!charm.pendingSearch) continue;
    const sameBox = charm.containerIndex === box.index
      || (Math.hypot((charm.x ?? 0) - box.x, (charm.z ?? 0) - box.z) < 0.55);
    if (!sameBox) continue;
    charm.pendingSearch = false;
    if (charm.mesh) charm.mesh.visible = true;
  }
}

export function animateContainers(world, dt) {
  for (const box of world.containers ?? []) {
    if (box.moves) {
      poseFurniture(box.moves, box.open, dt);
      box.openness = box.open ? 1 : 0;
      continue;
    }
    const target = box.open ? -1.35 : 0;
    if (!box.lid) continue;
    box.lid.rotation.y += (target - box.lid.rotation.y) * (1 - Math.exp(-10 * dt));
    box.openness = box.open ? 1 : 0;
  }
}

/**
 * Every container, compactly: flags that are false and `taken` lists with nothing taken are left out (the reader
 * treats them as false), and trailing empty loot slots are dropped.
 */
export function containerSnapshot(world) {
  return (world.containers ?? []).map((box) => {
    const row = { i: box.index };
    if (box.open === true) row.open = true;
    if (box.searched === true) row.searched = true;
    const loot = box.slots.map((item) => (item.pendingSearch || !item.taken ? item.kind : null));
    while (loot.length && loot[loot.length - 1] == null) loot.pop();
    if (loot.length) row.loot = loot;
    const taken = box.slots.map((item) => item.taken === true);
    if (taken.some(Boolean)) row.taken = taken;
    return row;
  });
}

export function applyContainerSnapshot(world, list) {
  if (!Array.isArray(list)) return;
  for (const row of list) {
    const box = world.containers?.[row.i];
    if (!box) continue;
    box.open = row.open === true;
    box.searched = row.searched === true;
    box.holdable = !box.searched;
    (row.loot ?? []).forEach((kind, i) => {
      const item = box.slots[i];
      if (!item || !kind) return;
      if (item.kind !== kind && itemMesh(kind)) {
        item.object.removeFromParent();
        item.kind = kind;
        item.object = itemMesh(kind);
        world.place(item.object, item.x, item.y, item.z, 0, world.group);
      }
    });
    // A missing `taken` list means nothing in this container is taken.
    box.slots.forEach((item, i) => {
      if (!item) return;
      const taken = row.taken?.[i] === true;
      item.pendingSearch = box.searched ? false : taken;
      if (item.taken !== taken) world.setTaken(item, taken);
    });
  }
}

/** Hook for the charms PR: spawn into a hidden spot (stub unless charms exist). */
export function trySpawnCharms(world, count = 0) {
  if (!count) return [];
  const spots = world.charmSpots ?? getCharmSpawnSpots(world.level, world.containers ?? []);
  return spots.slice(0, count).map((spot) => spawnCharm(spot, world));
}
