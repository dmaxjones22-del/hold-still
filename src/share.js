// Drop a carried item, or hand it to a nearby teammate. The flashlight stays in its own pocket.
import { isFlashlight, isInventoryItem, ITEMS } from './inventory.js';
import { itemMesh } from './items.js';

export const HAND_RANGE = 2.2;
export const DROP_REACH = 2.1;
export const MAX_DROPS = 24;
export const SHARE_COOLDOWN_MS = 250;

export const canShareItem = (kind) => isInventoryItem(kind) && !isFlashlight(kind);

export function takeSlot(slots, charges, index) {
  if (!Array.isArray(slots) || !Number.isInteger(index) || index < 0 || index >= slots.length) return null;
  const kind = slots[index];
  if (!canShareItem(kind)) return null;
  const left = charges?.[index] ?? null;
  slots[index] = null;
  if (charges) charges[index] = null;
  return { kind, charges: left, slot: index };
}

export function putSlot(slots, charges, kind, left = null) {
  if (!canShareItem(kind) || !Array.isArray(slots)) return -1;
  const free = slots.indexOf(null);
  if (free < 0) return -1;
  slots[free] = kind;
  if (charges) charges[free] = left ?? null;
  return free;
}

export function dropPlace(who) {
  const yaw = who.yaw ?? 0;
  return {
    x: who.x - Math.sin(yaw) * 0.55,
    z: who.z - Math.cos(yaw) * 0.55,
  };
}

export function nearestHandTarget(from, others, range = HAND_RANGE) {
  let best = null;
  let bestDist = range;
  for (const other of others ?? []) {
    if (!other || other.dead || other.escaped || other.downed) continue;
    const at = other.at ?? other;
    const dist = Math.hypot(at.x - from.x, at.z - from.z);
    if (dist <= bestDist) {
      best = other;
      bestDist = dist;
    }
  }
  return best;
}

export class DropBoard {
  constructor(world) {
    this.world = world;
    this.drops = [];
    this.nextId = 1;
  }

  reset() {
    for (const drop of this.drops) this.#hide(drop);
    this.drops = [];
  }

  spawn({ kind, charges = null, x, z, from = null }) {
    if (!canShareItem(kind) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const y = (this.world?.level?.heightAt?.(x, z) ?? 0) + 0.12;
    const drop = {
      id: this.nextId++,
      kind: 'drop',
      itemKind: kind,
      charges: Number.isInteger(charges) ? charges : null,
      x, y, z,
      from,
      taken: false,
      reach: DROP_REACH,
      object: null,
    };
    this.#show(drop);
    this.drops.push(drop);
    while (this.drops.filter((d) => !d.taken).length > MAX_DROPS) {
      const oldest = this.drops.find((d) => !d.taken);
      if (!oldest) break;
      oldest.taken = true;
      this.#hide(oldest);
    }
    return drop;
  }

  get(id) {
    return this.drops.find((drop) => drop.id === id) ?? null;
  }

  take(id) {
    const drop = this.get(id);
    if (!drop || drop.taken) return null;
    drop.taken = true;
    this.#hide(drop);
    return drop;
  }

  interactables() {
    return this.drops.filter((drop) => !drop.taken);
  }

  snapshot() {
    return this.drops.filter((drop) => !drop.taken).map((drop) => ({
      id: drop.id,
      kind: drop.itemKind,
      charges: drop.charges,
      x: Math.round(drop.x * 1000) / 1000,
      y: Math.round(drop.y * 1000) / 1000,
      z: Math.round(drop.z * 1000) / 1000,
    }));
  }

  apply(list) {
    const incoming = Array.isArray(list) ? list : [];
    const keep = new Set(incoming.map((row) => row.id));
    for (const drop of this.drops) {
      if (!keep.has(drop.id) && !drop.taken) {
        drop.taken = true;
        this.#hide(drop);
      }
    }
    for (const row of incoming) {
      if (!canShareItem(row.kind) || !Number.isInteger(row.id)) continue;
      let drop = this.get(row.id);
      if (!drop) {
        drop = {
          id: row.id,
          kind: 'drop',
          itemKind: row.kind,
          charges: row.charges ?? null,
          x: row.x, y: row.y ?? 0.12, z: row.z,
          taken: false,
          reach: DROP_REACH,
          object: null,
        };
        this.drops.push(drop);
        this.nextId = Math.max(this.nextId, row.id + 1);
        this.#show(drop);
      } else {
        drop.taken = false;
        drop.itemKind = row.kind;
        drop.charges = row.charges ?? null;
        drop.x = row.x;
        drop.y = row.y ?? drop.y;
        drop.z = row.z;
        this.#show(drop);
      }
    }
  }

  prompt(drop) {
    const item = ITEMS[drop?.itemKind];
    return item ? `[E] Take ${item.label}` : '';
  }

  #show(drop) {
    if (!this.world || typeof document === 'undefined') return;
    if (!drop.object) {
      drop.object = itemMesh(drop.itemKind);
      if (drop.object) this.world.place(drop.object, drop.x, drop.y, drop.z, 0, this.world.group);
    } else {
      drop.object.position.set(drop.x, drop.y, drop.z);
      drop.object.visible = true;
    }
  }

  #hide(drop) {
    if (drop.object) drop.object.visible = false;
  }
}
