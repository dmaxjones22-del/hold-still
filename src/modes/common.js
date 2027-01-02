// Shared pieces of the mission modes: hold-to-use, carrying mission items, winning, and small prop builders.
import * as THREE from 'three';
import { ITEMS } from '../inventory.js';

export const mat = (options) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...options });

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const NOISE_EVERY = 0.55;

/** Hold-[E] progress. Only the host (or a solo game) ticks it; clients copy `progress` from the snapshot. */
export class HoldAction {
  constructor(seconds, noise) {
    this.seconds = seconds;
    this.noise = noise;
    this.reset();
  }

  reset() {
    this.progress = 0;
    this.noiseIn = 0;
  }

  /** `holder` is where the person holding [E] stands, or null if nobody is. Returns true once it is done. */
  tick(dt, holder, game) {
    if (!holder) {
      this.reset();
      return false;
    }
    this.progress = Math.min(1, this.progress + dt / this.seconds);
    this.noiseIn -= dt;
    if (this.noiseIn <= 0) {
      this.noiseIn = NOISE_EVERY;
      const noiseMul = holder.perkMods?.interactNoiseMul ?? game.perkMods?.interactNoiseMul ?? 1;
      game.makeNoise(holder.x, holder.z, this.noise * noiseMul);
    }
    return this.progress >= 1;
  }

  get active() { return this.progress > 0; }
  get left() { return (1 - this.progress) * this.seconds; }
}

/** The pockets of whoever pressed [E]: the local player, or a teammate as the host knows them. */
export function inventoryFor(game, actor) {
  const remote = actor === game.player ? null : game.coop?.remotes.get(actor.id);
  if (!remote) return game.player.inventory;
  const slots = remote.inventory;
  return {
    slots,
    add(kind) {
      const free = slots.indexOf(null);
      if (free >= 0) {
        slots[free] = kind;
        remote.charges[free] = null;
      }
      return free >= 0;
    },
    count: (kind) => slots.filter((slot) => slot === kind).length,
  };
}

/** Removes one of a kind. Returns whether there was one. */
export function takeFromInventory({ slots }, kind) {
  const i = slots.indexOf(kind);
  if (i >= 0) slots[i] = null;
  return i >= 0;
}

/** Everyone's pockets, for things that concern the whole team. */
export function teamInventories(game) {
  const remotes = game.coop?.active ? [...game.coop.remotes.values()] : [];
  return [game.player.inventory.slots, ...remotes.map((remote) => remote.inventory)];
}

export function setTaken(thing, taken) {
  thing.taken = taken;
  if (thing.object) thing.object.visible = !taken;
  if (thing.light) thing.light.intensity = taken ? 0 : 1.2;
}

/** Client: takes the host's word for which things are gone. */
export function applyTaken(things, taken) {
  things.forEach((thing, i) => { if (!!thing.taken !== !!taken[i]) setTaken(thing, !!taken[i]); });
}

/** Puts a mission item in the actor's pocket. Returns false, and says why, if there is no room. */
export function pickUp(o, thing, actor, text) {
  const { game } = o;
  if (!inventoryFor(game, actor).add(thing.kind)) {
    o.tell(actor, 'Inventory full. Use an item to free a slot.', 2.5, true);
    return false;
  }
  setTaken(thing, true);
  if (actor === game.player) game.audio.pickUp();
  game.makeNoise(actor.x, actor.z, 6);
  game.announce(text, 4);
  return true;
}

/** Host: a mission item that left with its carrier goes back where it was, so the mission can still be finished. */
export function returnLost(o, things, consumed) {
  const taken = things.filter((thing) => thing.taken);
  if (taken.length === consumed) return;
  const { kind } = things[0];
  const carried = teamInventories(o.game).flat().filter((slot) => slot === kind).length;
  for (let lost = taken.length - consumed - carried; lost > 0; lost--) {
    setTaken(taken.pop(), false);
    o.game.announce(`${ITEMS[kind].label}: back where it was found.`, 4);
  }
}

/** Host: ends the round as a win for everyone still standing, without the exit door. */
export function everyoneOut({ game }) {
  const { coop } = game;
  if (!coop?.active) {
    game.escape();
    return;
  }
  const remotes = [...coop.remotes.values()].filter((remote) => remote.living);
  if (!coop.out) coop.markEscaped(coop.playerId);
  for (const remote of remotes) coop.markEscaped(remote.id);
}

/** Which way a prop in this cell should face, as [dx, dz]: towards the side with the most open floor. */
export function openSide(level, cell) {
  const reach = ([dr, dc]) => {
    let steps = 0;
    while (steps < 4 && !level.blocksMovement(level.at(cell.row + dr * (steps + 1), cell.col + dc * (steps + 1)))) steps++;
    return steps;
  };
  const [dr, dc] = [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((best, side) => (reach(side) > reach(best) ? side : best));
  return [dc, dr];
}
