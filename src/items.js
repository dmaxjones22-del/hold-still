// Extra consumables: placement from the current map, models, and what using each item does.
// Map legend: O bottle, B battery, N noisemaker, A adrenaline.
// If a map has no N or A markers, those items are spread over its reachable empty floor cells.
import * as THREE from 'three';
import { bake } from './bake.js';
import { CELL, SIDES, WALL_HEIGHT } from './level.js';
import {
  ADRENALINE_SECONDS, BATTERY_CHARGE, FLARE_RANGE, FLARE_SECONDS, ITEMS, MUSIC_BOX_RANGE, MUSIC_BOX_SECONDS, NOISEMAKER_RADIUS,
  NOISEMAKER_SECONDS, SNARE_RANGE, SNARE_SECONDS, SOUND_GRENADE_RANGE, SOUND_GRENADE_SECONDS,
} from './inventory.js';

/** What turns up in the special spots for each monster, repeated in order until the spots run out. */
const SPECIALS = {
  watcher: ['soundgrenade'],
  hollow: ['musicbox', 'soundgrenade'],
  still: ['flare'],
  crawler: ['snare'],
  mimic: ['soundgrenade'],
  tally: ['soundgrenade'],
  moth: ['flare'],
  lullaby: ['soundgrenade'],
  // Wildcards (and legacy ids) — only used if stockSpecials is called with that kind in tests.
  hunger: [],
  rot: [],
  hostess: ['soundgrenade'],
  echo: [],
  collector: ['soundgrenade'],
  tenant: ['soundgrenade'],
  faceless: ['flare'],
  patient: ['soundgrenade'],
  undertow: ['soundgrenade'],
  weeper: ['musicbox'],
  swarm: ['flare'],
};
const SPECIAL_SPOTS = 4;
/** A missed or misused grenade is as loud as breaking glass. */
const GRENADE_NOISE = 45;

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
  // Whole cells rather than exact positions, which are scattered at random and would differ between co-op players.
  const fixed = [...existing.map((item) => level.cellAt(item.x, item.z)), ...exits, ...level.find('SPMH'), ...level.lockers.map((locker) => locker.front)];
  const candidates = level.floor.filter((cell) => cell.char === '.' && walked.has(cell)
    && walked.get(cell) >= 2
    && !fixed.some((spot) => distance(spot, cell) < CELL * 1.5));

  const missing = kinds.filter((kind) => level.find(ITEMS[kind].marker).length === 0);
  const order = [];
  const rounds = Math.max(0, ...missing.map((kind) => ITEMS[kind].fallback));
  for (let i = 0; i < rounds; i++) {
    for (const kind of missing) if (i < ITEMS[kind].fallback) order.push(kind);
  }
  for (let i = 0; i < SPECIAL_SPOTS; i++) order.push('special');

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

const templates = {};
/** Builds a prop once and hands out copies, which share its geometry and materials. */
function copyOf(kind, build) {
  if (!templates[kind]) {
    const g = new THREE.Group();
    build(g);
    templates[kind] = bake(g, []);
  }
  return templates[kind].clone();
}

const buildSoundGrenade = () => copyOf('soundgrenade', (g) => {
  const body = mat(0x4d6b4a, 0x16240f);
  const band = mat(0xe0b13a, 0x4a3406);
  const metal = mat(0x9b9b93, 0x222220);
  part(g, new THREE.CylinderGeometry(0.075, 0.075, 0.22, 12), body, 0, 0.12, 0);
  for (const y of [0.07, 0.17]) part(g, new THREE.CylinderGeometry(0.079, 0.079, 0.025, 12), band, 0, y, 0);
  part(g, new THREE.CylinderGeometry(0.035, 0.05, 0.06, 8), metal, 0, 0.26, 0);
  part(g, new THREE.BoxGeometry(0.02, 0.15, 0.035), metal, 0.085, 0.21, 0);
  part(g, new THREE.TorusGeometry(0.035, 0.007, 5, 12), metal, -0.07, 0.27, 0);
});

const buildMusicBox = () => copyOf('musicbox', (g) => {
  const wood = mat(0x7a3b2c, 0x2a0f08);
  const brass = mat(0xc9a24a, 0x40300c);
  part(g, new THREE.BoxGeometry(0.3, 0.14, 0.2), wood, 0, 0.09, 0);
  part(g, new THREE.BoxGeometry(0.31, 0.02, 0.21), brass, 0, 0.16, 0);
  part(g, new THREE.BoxGeometry(0.3, 0.2, 0.02), wood, 0, 0.26, -0.1).rotation.x = -0.25;
  part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), brass, 0, 0.18, 0.02).rotation.z = Math.PI / 2;
  part(g, new THREE.CylinderGeometry(0.01, 0.01, 0.1, 5), brass, 0.2, 0.1, 0).rotation.z = Math.PI / 2;
  part(g, new THREE.SphereGeometry(0.022, 6, 5), brass, 0.25, 0.1, 0);
});

const buildFlare = (lit = false) => copyOf(lit ? 'flare-lit' : 'flare', (g) => {
  const tip = lit ? new THREE.MeshBasicMaterial({ color: 0xffc9a0 }) : mat(0xd9d2c0, 0x4a4438);
  part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.32, 8), mat(0xb5281c, 0x4a0c06), 0, 0.06, 0).rotation.z = Math.PI / 2;
  part(g, new THREE.CylinderGeometry(0.032, 0.032, 0.05, 8), tip, 0.18, 0.06, 0).rotation.z = Math.PI / 2;
});

const buildSnare = () => copyOf('snare', (g) => {
  const steel = mat(0x8b8375, 0x26221b);
  const rust = mat(0x7a4326, 0x24100a);
  part(g, new THREE.TorusGeometry(0.26, 0.018, 5, 20), steel, 0, 0.035, 0).rotation.x = Math.PI / 2;
  part(g, new THREE.CylinderGeometry(0.08, 0.08, 0.02, 10), rust, 0, 0.03, 0);
  part(g, new THREE.BoxGeometry(0.62, 0.02, 0.05), rust, 0, 0.02, 0);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    part(g, new THREE.ConeGeometry(0.02, 0.1, 4), steel, Math.cos(angle) * 0.26, 0.09, Math.sin(angle) * 0.26);
  }
});

const BUILDERS = {
  noisemaker: buildNoisemaker, adrenaline: buildAdrenaline, soundgrenade: buildSoundGrenade, musicbox: buildMusicBox, flare: buildFlare, snare: buildSnare,
};

/** Items that stay in play after they are used. The rest take effect at once. */
export const DEPLOYABLE = ['noisemaker', 'soundgrenade', 'musicbox', 'flare', 'snare'];

/** Called at the end of World.buildItems. */
export function addExtraItems(world, add) {
  let spot = 0;
  for (const { kind, cell } of extraItemSpawns(world.level, world.items)) {
    if (kind !== 'special') {
      add(kind, BUILDERS[kind](), cell.x, 0.12, cell.z);
      continue;
    }
    // The monster can still be changed on the title screen, so every special that could go here is built up front.
    const kinds = [...new Set(Object.values(SPECIALS).flatMap((list) => (list.length ? [list[spot % list.length]] : [])))];
    for (const special of kinds) {
      add(special, BUILDERS[special](), cell.x, 0.12, cell.z);
      world.items.at(-1).specialSpot = spot;
    }
    spot++;
  }
}

/** Leaves out only the special items made for this monster. Called at the start of every run. */
export function stockSpecials(world, monsterKind) {
  const list = SPECIALS[monsterKind] ?? SPECIALS.watcher;
  for (const item of world.items) {
    if (item.specialSpot === undefined) continue;
    if (!list.length) {
      world.setTaken(item, true);
      continue;
    }
    world.setTaken(item, item.kind !== list[item.specialSpot % list.length]);
  }
}

const TUNE = [784, 659, 988, 880, 784, 587, 659, 523];

export class ActiveItems {
  constructor(game) {
    this.game = game;
    this.active = [];
    this.nextId = 1;
    // Made once and kept dark: adding a light mid-run makes the renderer rebuild every material, which freezes the game.
    this.lights = Array.from({ length: 2 }, () => {
      const light = new THREE.PointLight(0xff4a2a, 0, 12, 1.3);
      game.scene.add(light);
      return { light, item: null };
    });
  }

  reset() {
    for (const item of [...this.active]) this.remove(item);
  }

  remove(item) {
    item.mesh.removeFromParent();
    this.active.splice(this.active.indexOf(item), 1);
    for (const slot of this.lights) {
      if (slot.item !== item) continue;
      slot.item = null;
      slot.light.intensity = 0;
    }
  }

  /** Gives an item one of the spare lights, taking the oldest if both are burning. */
  lightUp(item, colour) {
    const slot = this.lights.find((entry) => !entry.item)
      ?? this.lights.reduce((a, b) => (a.item.elapsed > b.item.elapsed ? a : b));
    slot.item = item;
    slot.light.color.setHex(colour);
    slot.light.position.copy(item.mesh.position).setY(0.5);
  }

  lightOf(item) {
    return this.lights.find((slot) => slot.item === item)?.light;
  }

  /** In co-op only the host's items affect the world. The host also puts guests' items into play (see CoopSession), and guests show copies. */
  get isGuest() {
    const { coop } = this.game;
    return Boolean(coop?.active && !coop.isHost);
  }

  add({ id = this.nextId++, kind, x, y, z, velocity = null }) {
    const mesh = kind === 'flare' ? buildFlare(true) : BUILDERS[kind]();
    mesh.position.set(x, y, z);
    this.game.scene.add(mesh);
    const item = { id, kind, mesh, velocity: velocity && new THREE.Vector3(...velocity), landed: !velocity, elapsed: 0, rings: 0 };
    this.active.push(item);
    return item;
  }

  throwItem(kind, origin = this.game.camera.position, direction = this.game.player.forward()) {
    if (this.isGuest) return;
    const velocity = direction.clone().multiplyScalar(11);
    velocity.y += 2;
    const { x, y, z } = origin;
    this.add({ kind, x, y: y - 0.2, z, velocity: velocity.toArray() });
  }

  /** Sets a snare on the floor a step ahead, or underfoot when there is no room. */
  setSnare(who = this.game.player) {
    if (this.isGuest) return;
    const { level } = this.game;
    const ahead = { x: who.x - Math.sin(who.yaw) * 0.9, z: who.z - Math.cos(who.yaw) * 0.9 };
    const { x, z } = level.canWalk(who.x, who.z, ahead.x, ahead.z, 0.25) ? ahead : who;
    this.add({ kind: 'snare', x, y: 0, z });
  }

  /** Host: what guests need to draw the items in play. */
  snapshot() {
    return this.active.map(({ id, kind, mesh, landed, sprung }) => ({
      id, kind, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, landed, sprung: Boolean(sprung),
    }));
  }

  /** Guest: matches the items in play to the host's list. */
  mirror(list) {
    for (const item of [...this.active]) if (!list.some((entry) => entry.id === item.id)) this.remove(item);
    for (const entry of list) {
      const item = this.active.find((other) => other.id === entry.id)
        ?? Object.assign(this.add(entry), { landed: entry.kind === 'snare' });
      item.mesh.position.set(entry.x, entry.y, entry.z);
      if (entry.landed && !item.landed) {
        item.landed = true;
        this.land(item);
      }
      if (entry.sprung && !item.sprung) this.spring(item);
    }
  }

  spring(item) {
    const { audio, hud } = this.game;
    const at = item.mesh.position;
    audio.burst({ at, duration: 0.12, freq: 2200, type: 'bandpass', gain: 5, echo: 0.8 });
    audio.tone({ at, type: 'square', from: 320, to: 110, duration: 0.25, gain: 0.8, echo: 0.6 });
    hud.say('It’s caught in the snare. Get away from it.', 3);
    item.sprung = true;
    item.elapsed = 0;
  }

  land(item) {
    const at = item.mesh.position;
    const { game } = this;
    if (!this.isGuest) this.tryFeedHunger(item.kind, at.x, at.z);
    if (item.kind === 'noisemaker') this.ring(item);
    else if (item.kind === 'soundgrenade') this.detonate(item);
    else if (item.kind === 'flare') {
      this.lightUp(item, 0xff4a2a);
      game.audio.burst({ at, duration: 0.5, freq: 3200, type: 'highpass', gain: 1.4, attack: 0.02 });
    }
  }

  /** The Hunger eats thrown gear that lands on its growth. */
  tryFeedHunger(kind, x, z) {
    for (const monster of this.game.threats?.() ?? [this.game.monster, this.game.wildcard]) {
      if (monster?.feed?.(kind, x, z)) {
        this.game.hud.say('It feeds. The growth goes quiet.', 2.5);
        return true;
      }
    }
    return false;
  }

  detonate(item) {
    const { game } = this;
    const at = item.mesh.position;
    const { audio, monster, look } = game;
    audio.burst({ at, duration: 0.5, freq: 1600, sweepTo: 160, gain: 6, echo: 1.2 });
    for (const from of [3100, 3170]) audio.tone({ at, type: 'square', from, to: 2600, duration: 1.6, gain: 0.7, echo: 1 });
    this.lightUp(item, 0xffffff);
    item.mesh.visible = false;
    if (distance(at, game.player) < SOUND_GRENADE_RANGE) {
      look.tint.setRGB(1, 1, 1);
      look.tintAmount = Math.max(look.tintAmount, 0.45);
    }
    if (monster.deafen && monster.distanceTo(at) < SOUND_GRENADE_RANGE) {
      if (!this.isGuest) monster.deafen(SOUND_GRENADE_SECONDS);
      game.hud.say('It can’t hear anything. Move.', 3);
    } else if (!this.isGuest) game.makeNoise(at.x, at.z, GRENADE_NOISE);
  }

  /** Runs an item that has landed. Returns true once it is used up. */
  run(item) {
    const { game } = this;
    const { monster, audio, level } = game;
    const at = item.mesh.position;
    const light = this.lightOf(item);
    switch (item.kind) {
      case 'soundgrenade':
        if (light) light.intensity = 90 * Math.max(0, 1 - item.elapsed / 0.35);
        return item.elapsed > 0.4;
      case 'musicbox':
        if (item.elapsed >= item.rings * 0.42) {
          audio.tone({ at, type: 'triangle', from: TUNE[item.rings % TUNE.length], duration: 0.8, gain: 0.5, echo: 0.7 });
          item.rings++;
        }
        if (!this.isGuest && monster.entrance && monster.distanceTo(at) < MUSIC_BOX_RANGE) monster.entrance(at, Math.max(0, MUSIC_BOX_SECONDS - item.elapsed));
        return item.elapsed >= MUSIC_BOX_SECONDS;
      case 'flare': {
        const left = FLARE_SECONDS - item.elapsed;
        if (light) light.intensity = (14 + Math.random() * 5) * Math.min(1, left / 2);
        if (item.elapsed >= item.rings * 0.35) {
          audio.burst({ at, duration: 0.4, freq: 3800, type: 'highpass', gain: 0.35, attack: 0.1, echo: 0.1 });
          item.rings++;
        }
        if (!this.isGuest && monster.hold && monster.distanceTo(at) < FLARE_RANGE && level.canSee(at.x, at.z, monster.x, monster.z)) monster.hold(0.15);
        // Swarm banish: a burning flare in its path counts once per flare (not every frame).
        if (!this.isGuest && !item._swarmHit) {
          for (const threat of game.threats?.() ?? []) {
            if (threat?.flareHit?.(at)) item._swarmHit = true;
          }
        }
        return left <= 0;
      }
      case 'snare':
        if (item.sprung) return item.elapsed >= SNARE_SECONDS;
        if (this.isGuest || !monster.snare || monster.distanceTo(at) > SNARE_RANGE || !monster.snare(SNARE_SECONDS)) return false;
        this.spring(item);
        return false;
      default:
        return false;
    }
  }

  ring(item) {
    const { game } = this;
    const at = item.mesh.position;
    for (let i = 0; i < 6; i++) {
      game.audio.tone({ at, type: 'square', from: i % 2 ? 1850 : 1450, duration: 0.09, gain: 0.18, delay: i * 0.09 });
    }
    item.rings++;
    if (this.isGuest) return;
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
        if (this.isGuest) continue; // the host moves it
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
            this.land(item);
            break;
          }
        }
        continue;
      }
      item.elapsed += dt;
      if (item.kind !== 'noisemaker') {
        if (this.run(item) && !this.isGuest) this.remove(item);
        continue;
      }
      const base = item.baseX ?? (item.baseX = mesh.position.x);
      mesh.position.x = base + Math.sin(item.elapsed * 70) * 0.012;
      if (item.elapsed >= NOISEMAKER_SECONDS) {
        if (!this.isGuest) this.remove(item);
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
    case 'soundgrenade':
    case 'musicbox':
    case 'flare':
      audio.throwBottle();
      game.activeItems.throwItem(kind);
      break;
    case 'snare':
      audio.burst({ duration: 0.15, freq: 1200, type: 'bandpass', q: 3, gain: 0.4 });
      game.activeItems.setSnare();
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
