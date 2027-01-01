// Extra loot for Unknown monster mode. Hidden until the main objective is done.
import { rollLootKind } from './loot.js';
import { spreadSpots } from './modes/placement.js';
import { itemMesh } from './items.js';
import { UNKNOWN_LOOT_COUNT } from './unknownMode.js';

function hideLootItem(world, item) {
  item.lootPhase = true;
  world.setTaken(item, true);
}

function seeded(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Place extra loot once per world; hide it until the loot phase. */
export function ensureUnknownLoot(game, seed = null) {
  const world = game?.world;
  if (!world?.level) return [];
  const existing = world.items.filter((item) => item.lootPhase);
  if (existing.length) {
    for (const item of existing) hideLootItem(world, item);
    return existing;
  }
  const rng = seeded(seed ?? 1);
  const spots = spreadSpots(world.level, UNKNOWN_LOOT_COUNT, { minFromStart: 5 });
  const placed = [];
  for (const cell of spots) {
    const kind = rollLootKind({ rng });
    const mesh = itemMesh(kind);
    if (!mesh) continue;
    const ground = world.level.heightAt(cell.x, cell.z);
    world.items.push({
      kind, x: cell.x, y: ground + 0.2, z: cell.z, object: mesh, taken: true, lootPhase: true,
    });
    world.place(mesh, cell.x, ground, cell.z, 0, world.group);
    hideLootItem(world, world.items.at(-1));
    placed.push(world.items.at(-1));
  }
  game.bindInteractables?.();
  return placed;
}

export function revealUnknownLoot(game) {
  const world = game?.world;
  if (!world) return 0;
  let n = 0;
  for (const item of world.items) {
    if (!item.lootPhase || !item.taken) continue;
    world.setTaken(item, false);
    n += 1;
  }
  return n;
}

export function hideUnknownLoot(game) {
  const world = game?.world;
  if (!world) return;
  for (const item of world.items) {
    if (item.lootPhase) world.setTaken(item, true);
  }
}
