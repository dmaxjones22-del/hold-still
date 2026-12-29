// Shared helpers for mission modes: hold-to-use, inventory, and small prop builders.
import * as THREE from 'three';
export { between, clock, walkDistances, spreadSpots, exitApproach } from './placement.js';

export const mat = (options) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...options });

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Hold-[E] progress tracker. `keys` may be null on clients that only follow snapshots. */
export class HoldAction {
  constructor(seconds, { noise = 0, noiseOnNoise = true } = {}) {
    this.seconds = seconds;
    this.noise = noise;
    this.noiseOnNoise = noiseOnNoise;
    this.progress = 0;
    this.active = false;
    this.noiseAcc = 0;
  }

  reset() {
    this.progress = 0;
    this.active = false;
    this.noiseAcc = 0;
  }

  /**
   * Advance while the actor holds interact on `target`. Returns true when complete.
   * `holding` is whether KeyE / interact is down.
   */
  tick(dt, { holding, onTarget, at, game } = {}) {
    if (!holding || !onTarget) {
      this.reset();
      return false;
    }
    this.active = true;
    this.progress = Math.min(1, this.progress + dt / this.seconds);
    if (this.noise > 0 && at && game) {
      this.noiseAcc += dt;
      if (this.noiseAcc >= 0.55) {
        this.noiseAcc = 0;
        game.makeNoise(at.x, at.z, this.noise);
      }
    }
    return this.progress >= 1;
  }

  get left() {
    return Math.max(0, (1 - this.progress) * this.seconds);
  }
}

/** How many living survivors are still in the round (solo = 1 if playing). */
export function livingCount(game) {
  if (game.coop?.active) return game.coop.livingSurvivors?.().length ?? 0;
  return game.mode === 'playing' ? 1 : 0;
}

/** True when KeyE (or remapped interact stored as KeyE in the input set) is held. */
export function isHoldingInteract(keys) {
  return !!keys && (keys.has('KeyE') || keys.has('interact'));
}

/** Remove one matching kind from inventory; returns whether it was removed. */
export function takeFromInventory(inventory, kind) {
  const slots = inventory.slots ?? inventory;
  const i = slots.indexOf(kind);
  if (i < 0) return false;
  slots[i] = null;
  return true;
}

/** Count of a kind currently carried. */
export function inventoryCount(inventory, kind) {
  const slots = inventory.slots ?? inventory;
  return slots.filter((slot) => slot === kind).length;
}

/**
 * Inventory for whoever pressed [E]: the local player, or a co-op remote's slot array
 * wrapped with the same add/count surface modes expect.
 */
export function inventoryFor(game, actor) {
  const local = game.player;
  if (!actor || actor === local || actor.id === game.coop?.playerId) return local.inventory;
  const remote = game.coop?.remotes.get(actor.id);
  if (!remote) return local.inventory;
  return {
    slots: remote.inventory,
    get current() { return remote.inventory[remote.selected ?? 0]; },
    add(kind) {
      const free = remote.inventory.indexOf(null);
      if (free < 0) return false;
      remote.inventory[free] = kind;
      return true;
    },
    count(kind) { return remote.inventory.filter((slot) => slot === kind).length; },
  };
}
