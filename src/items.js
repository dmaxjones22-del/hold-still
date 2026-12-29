// Extra consumables: placement from the current map, models, and what using each item does.
// Map legend: O bottle, B battery, N noisemaker, A adrenaline.
// If a map has no N or A markers, those items are spread over its reachable empty floor cells.
import * as THREE from 'three';
import { bake } from './bake.js';
import { CELL, SIDES, WALL_HEIGHT } from './level.js';
import { ADRENALINE_SECONDS, BATTERY_CHARGE, ITEMS, NOISEMAKER_RADIUS, NOISEMAKER_SECONDS } from './inventory.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function extraItemSpawns(level, existing = []) {
  const starts = level.find('S');
  const start = starts[0];
  const walked = new Map([[start, 0]]);
  const queue = [start];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (level.blocksMovement(next) || walked.has(next)) continue;
      walked.set(next, walked.get(cell) + 1);
      queue.push(next);
    }
  }

  const spawns = [];
  const kinds = Object.keys(ITEMS).filter((kind) => ITEMS[kind].fallback);
  for (const kind of kinds) {
    for (const cell of level.find(ITEMS[kind].marker)) spawns.push({ kind, cell });
  }

  const exits = level.find('X');
  const fixed = [...existing, ...exits, ...level.find('SPMH'), ...level.lockers.map((locker) => locker.front)];
  const candidates = level.floor.filter((cell) => cell.char === '.' && walked.has(cell)
    && walked.get(cell) >= 2
    && !fixed.some((spot) => distance(spot, cell) < CELL * 1.5));

  const missing = kinds.filter((kind) => level.find(ITEMS[kind].marker).length === 0);
  const order = [];
  const rounds = Math.max(0, ...missing.map((kind) => ITEMS[kind].fallback));
  for (let i = 0; i < rounds; i++) {
    for (const kind of missing) if (i < ITEMS[kind].fallback) order.push(kind);
  }

  for (const kind of order) {
    if (!candidates.length) break;
    const same = spawns.filter((spawn) => spawn.kind === kind);
    let best = 0;
    let bestScore = -Infinity;
    candidates.forEach((cell, i) => {
      let score;
      if (same.length === 0) {
        // The first of each new kind is reasonably near the start, so the player can discover it.
        const wanted = kind === kinds[0] ? 5 : 8;
        score = -Math.abs(walked.get(cell) - wanted) * CELL;
        for (const spawn of spawns) {
          if (distance(spawn.cell, cell) < CELL * 3) score -= 20;
        }
      } else {
        score = Math.min(distance(cell, start), ...spawns.map((spawn) => distance(cell, spawn.cell)));
        // Prefer spots near a wall, which look a little more natural.
        if (SIDES.some(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#')) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    const [cell] = candidates.splice(best, 1);
    spawns.push({ kind, cell });
  }
  return spawns;
}

const mat = (color, emissive = 0x000000) => new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.55 });
function part(group, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

let noisemakerTemplate;
let adrenalineTemplate;

function buildNoisemaker() {
  if (!noisemakerTemplate) {
    const g = new THREE.Group();
    const red = mat(0xa83224, 0x3b0b05);
    const metal = mat(0x9b927d, 0x211e15);
    const face = mat(0xd9d2c0, 0x3d392d);
    const dark = mat(0x171512);
    const body = part(g, new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), red, 0, 0.15, 0);
    body.rotation.x = Math.PI / 2;
    const dial = part(g, new THREE.CylinderGeometry(0.095, 0.095, 0.012, 12), face, 0, 0.15, 0.056);
    dial.rotation.x = Math.PI / 2;
    part(g, new THREE.BoxGeometry(0.012, 0.065, 0.008), dark, 0, 0.175, 0.066);
    part(g, new THREE.BoxGeometry(0.05, 0.012, 0.008), dark, 0.022, 0.15, 0.066);
    for (const side of [-1, 1]) {
      part(g, new THREE.SphereGeometry(0.055, 10, 6), metal, side * 0.09, 0.27, 0);
      part(g, new THREE.BoxGeometry(0.025, 0.06, 0.06), metal, side * 0.075, 0.03, 0);
    }
    noisemakerTemplate = bake(g, []);
  }
  return noisemakerTemplate.clone();
}

function buildAdrenaline() {
  if (!adrenalineTemplate) {
    const g = new THREE.Group();
    const liquid = mat(0x3fa6c9, 0x0c455c);
    const white = mat(0xd9d2c0, 0x292721);
    const metal = mat(0xaaa9a0, 0x222222);
    // Lying along X, slightly raised so it sits above shallow water.
    const tube = (radius, length, material, x) => {
      const mesh = part(g, new THREE.CylinderGeometry(radius, radius, length, 10), material, x, 0.07, 0);
      mesh.rotation.z = Math.PI / 2;
      return mesh;
    };
    tube(0.045, 0.22, liquid, 0);
    tube(0.05, 0.025, white, -0.12);
    tube(0.05, 0.025, white, 0.12);
    tube(0.014, 0.11, white, -0.185);
    tube(0.055, 0.02, white, -0.245);
    tube(0.009, 0.11, metal, 0.185);
    adrenalineTemplate = bake(g, []);
  }
  return adrenalineTemplate.clone();
}

/** Called at the end of World.buildItems. */
export function addExtraItems(world, add) {
  for (const { kind, cell } of extraItemSpawns(world.level, world.items)) {
    const object = kind === 'noisemaker' ? buildNoisemaker() : buildAdrenaline();
    add(kind, object, cell.x, 0.12, cell.z);
  }
}

export class ActiveItems {
  constructor(game) {
    this.game = game;
    this.active = [];
  }

  reset() {
    for (const item of this.active) item.mesh.removeFromParent();
    this.active = [];
  }

  throwNoisemaker(origin = this.game.camera.position, direction = this.game.player.forward()) {
    const { game } = this;
    const mesh = buildNoisemaker();
    mesh.position.copy(origin);
    mesh.position.y -= 0.2;
    const velocity = direction.clone().multiplyScalar(11);
    velocity.y += 2;
    game.scene.add(mesh);
    this.active.push({ mesh, velocity, landed: false, elapsed: 0, rings: 0 });
  }

  ring(item) {
    const { game } = this;
    const at = item.mesh.position;
    for (let i = 0; i < 6; i++) {
      game.audio.tone({ at, type: 'square', from: i % 2 ? 1850 : 1450, duration: 0.09, gain: 0.18, delay: i * 0.09 });
    }
    item.rings++;
    // Don't pull it into a new chase when it has already reached this noisemaker.
    const monster = game.monster;
    if (item.rings > 1 && monster.distanceTo(at) < 2) {
      if (['alert', 'hunt'].includes(monster.state)) game.makeNoise(at.x, at.z, NOISEMAKER_RADIUS);
      return;
    }
    game.makeNoise(at.x, at.z, NOISEMAKER_RADIUS);
  }

  update(dt) {
    const { game } = this;
    if (game.mode !== 'playing') return;
    for (const item of [...this.active]) {
      const { mesh, velocity } = item;
      if (!item.landed) {
        const steps = Math.max(1, Math.ceil(dt / 0.02));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          velocity.y -= 12 * h;
          const next = mesh.position.clone().addScaledVector(velocity, h);
          if (game.level.blocksMovement(game.level.cellAt(next.x, next.z))) {
            velocity.x = 0;
            velocity.z = 0;
          } else {
            mesh.position.x = next.x;
            mesh.position.z = next.z;
          }
          mesh.position.y = next.y;
          if (mesh.position.y > WALL_HEIGHT - 0.3) {
            mesh.position.y = WALL_HEIGHT - 0.3;
            velocity.y = Math.min(0, velocity.y);
          }
          if (mesh.position.y <= 0.04) {
            mesh.position.y = 0.04;
            // Beds are solid for pathfinding; make sure the ringing spot can be reached.
            if (game.level.blocksMovement(game.level.cellAt(mesh.position.x, mesh.position.z))) {
              const near = game.level.nearestFloor(mesh.position.x, mesh.position.z);
              mesh.position.x = near.x;
              mesh.position.z = near.z;
            }
            item.landed = true;
            this.ring(item);
            break;
          }
        }
        continue;
      }
      item.elapsed += dt;
      const base = item.baseX ?? (item.baseX = mesh.position.x);
      mesh.position.x = base + Math.sin(item.elapsed * 70) * 0.012;
      if (item.elapsed >= NOISEMAKER_SECONDS) {
        mesh.removeFromParent();
        this.active.splice(this.active.indexOf(item), 1);
      } else if (item.elapsed >= item.rings * 1.5) {
        this.ring(item);
      }
    }
  }
}

/** Uses and consumes the selected item. A failed use leaves it in the inventory. */
export function useSelectedItem(game) {
  const { player, audio, world } = game;
  const inventory = player.inventory;
  const kind = inventory.current;
  const deny = (message) => {
    audio.denied();
    if (message) game.hud.say(message, 2.5);
  };

  if (!kind) return deny();
  if (player.locker && kind !== 'battery') return deny('Get out of the locker to use that.');

  switch (kind) {
    case 'bottle':
      audio.throwBottle();
      world.throwBottle(game.camera.position, player.forward());
      break;
    case 'battery': {
      if (player.battery >= 0.999) return deny('Your flashlight is already fully charged.');
      const wasDead = player.battery === 0;
      player.chargeBattery(BATTERY_CHARGE);
      if (wasDead && !player.locker) player.flashlightOn = true;
      audio.burst({ duration: 0.06, freq: 1800, type: 'bandpass', gain: 0.3 });
      audio.burst({ duration: 0.05, freq: 2600, type: 'bandpass', gain: 0.3, delay: 0.12 });
      break;
    }
    case 'noisemaker':
      audio.throwBottle();
      game.activeItems.throwNoisemaker();
      break;
    case 'adrenaline':
      if (player.adrenaline > 0) return deny('The adrenaline is still working.');
      player.adrenaline = ADRENALINE_SECONDS;
      player.stamina = 1;
      player.exhausted = false;
      player.crouching = false;
      audio.burst({ duration: 0.55, freq: 900, sweepTo: 1600, type: 'bandpass', gain: 0.3, attack: 0.08 });
      break;
    default:
      return deny();
  }
  const index = inventory.selected;
  inventory.slots[index] = null;
  return true;
}
