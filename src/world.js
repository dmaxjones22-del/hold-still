// Assembles the building from the level layout, then runs everything in it that moves, glows or gets picked up.
import * as THREE from 'three';
import { bake } from './bake.js';
import { CELL, SIDES, WALL_HEIGHT } from './level.js';
import { decorateMap } from './mapDecor.js';
import { buildZonedShell } from './mapShell.js';
import * as props from './props.js';
import { addExtraItems } from './items.js';
import { animateContainers, placeContainers, placeLootFurniture, stockContainers } from './loot/stock.js';
import { ceilingTexture, floorTexture, scrawlTexture, smearTexture, wallTexture } from './textures.js';

const wallH = (level) => level.wallHeight ?? WALL_HEIGHT;

export const FUSES_NEEDED = 3;

const LAMP_COLOUR = 0xd3e4c4;
const ALARM_COLOUR = 0xff2412;
const LAMP_INTENSITY = 50;
/** Lamps this close to The Moth (metres) buzz and fail — its proximity tell. */
const HAUNT_RANGE = 7;

const [NORTH, SOUTH, , EAST] = SIDES;
// Writing on the walls doubles as the tutorial: [row, col, wall, text].
const SCRAWLS = [
  [18, 13, SOUTH, 'NO POWER\nNO DOOR'],
  [18, 17, SOUTH, 'IT IS\nBLIND'],
  [13, 14, SOUTH, 'IT HEARS\nEVERYTHING'],
  [13, 13, NORTH, 'HOLD\nSTILL'],
  [7, 13, NORTH, '3 FUSES'],
  [1, 2, NORTH, 'IT CANT\nSEE YOU'],
  [5, 13, NORTH, 'GLASS\nFOOLS IT'],
  [10, 6, EAST, 'IT LISTENS\nAT THE DOORS'],
  [12, 27, SOUTH, 'DONT\nBREATHE'],
  [18, 26, SOUTH, 'IT WAS\nONE OF US'],
];
// Blood trails on the floor: [x, z, turn].
const SMEARS = [[30.4, 26.9, 1.5], [44.6, 31, 0.2], [5, 17.6, -0.4], [17.2, 13, 0.1], [22.6, 11.2, 1.4]];

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const placer = new THREE.Object3D();
function matrixAt(x, y, z, rotX = 0, rotY = 0, rotZ = 0) {
  placer.position.set(x, y, z);
  placer.rotation.set(rotX, rotY, rotZ);
  placer.updateMatrix();
  return placer.matrix.clone();
}

function instanced(geometry, material, matrices) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export class World {
  constructor(scene, level, onShatter, onFlight = null) {
    this.level = level;
    this.onShatter = onShatter;
    this.onFlight = onFlight;
    this.group = new THREE.Group();
    scene.add(this.group);
    // Furniture that never moves goes in here, and gets merged once it is all in place.
    this.fixed = new THREE.Group();
    this.group.add(this.fixed);

    this.ambient = new THREE.AmbientLight(0x8ea4bd, 0);
    this.group.add(this.ambient);
    this.items = [];
    this.containers = [];
    this.charmSpots = [];
    this.flying = [];
    this.shards = [];

    this.buildShell();
    this.buildPipes();
    this.buildMarkings();
    this.buildFurniture();
    this.buildLamps();
    this.buildItems();
    this.buildExit();
    bake(this.fixed, [
      ...level.lockers.map((locker) => locker.door),
      ...this.exit.leaves,
      ...this.generator.sockets.map((socket) => socket.fuse),
      ...this.cabinets.map((cabinet) => cabinet.object),
      ...(this.containers ?? []).map((c) => c.lid).filter(Boolean),
    ]);
    if (level.map) decorateMap(this, scene);
    this.reset();
  }

  // ---------------------------------------------------------------- construction

  /** Cells the player can see into, as opposed to solid wall, lockers and the exit. */
  isRoom(row, col) {
    const cell = this.level.at(row, col);
    return !!cell && !'#^v<>X'.includes(cell.char);
  }

  place(object, x, y, z, yaw = 0, parent = this.fixed) {
    object.position.set(x, y, z);
    object.rotation.y = yaw;
    parent.add(object);
    return object;
  }

  buildShell() {
    const { level } = this;
    if (level.map?.zones) {
      buildZonedShell(this);
      return;
    }
    const height = wallH(level);
    const lockerFronts = new Set(level.lockers.map((locker) => `${locker.x},${locker.z}`));
    const walls = [[], [], []];
    const floors = [[], []];
    const ceilings = [[], []];

    for (const { row, col, x, z } of level.cells) {
      if (!this.isRoom(row, col)) continue;
      const quarterTurn = () => (Math.floor(Math.random() * 4) * Math.PI) / 2;
      pick(floors).push(matrixAt(x, 0, z, -Math.PI / 2, 0, quarterTurn()));
      // Outdoor maps keep no ceiling — sky shows through.
      if (!level.outdoor) pick(ceilings).push(matrixAt(x, height, z, Math.PI / 2, 0, quarterTurn()));
      for (const [dr, dc] of SIDES) {
        const wallX = x + (dc * CELL) / 2;
        const wallZ = z + (dr * CELL) / 2;
        const isExit = level.at(row + dr, col + dc).char === 'X';
        if (this.isRoom(row + dr, col + dc) || isExit || lockerFronts.has(`${wallX},${wallZ}`)) continue;
        pick(walls).push(matrixAt(wallX, height / 2, wallZ, 0, Math.atan2(-dc, -dr)));
      }
    }

    const panel = new THREE.PlaneGeometry(CELL, height);
    const tile = new THREE.PlaneGeometry(CELL, CELL);
    // Record the shell so additional maps can apply their own surfaces.
    const firstShell = this.group.children.length;
    const kinds = [];
    for (const set of walls) {
      if (!set.length) continue;
      this.group.add(instanced(panel, new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.85 }), set));
      kinds.push('wall');
    }
    for (const set of floors) {
      if (!set.length) continue;
      this.group.add(instanced(tile, new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.42 }), set));
      kinds.push('floor');
    }
    for (const set of ceilings) {
      if (!set.length) continue;
      this.group.add(instanced(tile, new THREE.MeshStandardMaterial({ map: ceilingTexture(), roughness: 1 }), set));
      kinds.push('ceiling');
    }
    if (level.map) {
      this.shell = this.group.children.slice(firstShell).map((mesh, i) => ({ mesh, kind: kinds[i] }));
    }
  }

  /** Runs pipes along the ceiling of every corridor. */
  buildPipes() {
    // Outdoor maps have open sky — no ductwork.
    if (this.level.outdoor || this.level.map?.zones) return;
    const isRoom = (row, col) => this.isRoom(row, col);
    const height = wallH(this.level);
    const isOpenArea = (row, col) => [[-1, -1], [-1, 1], [1, -1], [1, 1]]
      .some(([dr, dc]) => isRoom(row + dr, col) && isRoom(row, col + dc) && isRoom(row + dr, col + dc));
    const isCorridor = (row, col) => isRoom(row, col) && !isOpenArea(row, col);

    const wide = [];
    const thin = [];
    for (const { row, col, x, z } of this.level.cells) {
      if (!isCorridor(row, col)) continue;
      const pipeY = height - 0.2;
      const thinY = height - 0.38;
      if (isCorridor(row, col - 1) && isCorridor(row, col + 1)) {
        wide.push(matrixAt(x, pipeY, z - 0.82, 0, 0, Math.PI / 2));
        thin.push(matrixAt(x, thinY, z - 0.9, 0, 0, Math.PI / 2));
      } else if (isCorridor(row - 1, col) && isCorridor(row + 1, col)) {
        wide.push(matrixAt(x - 0.82, pipeY, z, Math.PI / 2));
        thin.push(matrixAt(x - 0.9, thinY, z, Math.PI / 2));
      }
    }
    const material = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.6, metalness: 0.2 });
    this.group.add(
      instanced(new THREE.CylinderGeometry(0.09, 0.09, CELL, 8), material, wide),
      instanced(new THREE.CylinderGeometry(0.045, 0.045, CELL, 6), material, thin),
    );
  }

  buildMarkings() {
    const decal = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.6 });
    for (const [row, col, [dr, dc], text] of this.level.map?.scrawls ?? SCRAWLS) {
      const { x, y, z } = this.level.at(row, col);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), decal(scrawlTexture(text)));
      this.place(mesh, x + dc * (CELL / 2 - 0.015), y + 1.85, z + dr * (CELL / 2 - 0.015), Math.atan2(-dc, -dr), this.group);
    }
    for (const [x, z, turn] of this.level.map?.smears ?? SMEARS) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.6), decal(smearTexture()));
      mesh.position.set(x, (this.level.map?.theme.style === 'flooded' || this.level.map?.theme.floodedTrack) ? 0.045 : this.level.heightAt(x, z) + 0.012, z);
      mesh.rotation.set(-Math.PI / 2, 0, turn);
      this.group.add(mesh);
    }
  }

  buildFurniture() {
    const { level } = this;
    for (const locker of level.lockers) {
      const { group, door } = props.buildLocker();
      this.place(group, locker.x, locker.front.y, locker.z, locker.yaw);
      locker.door = door;
    }
    for (const { x, y, z } of level.find('C')) this.place(props.buildCrates(), x, y, z);
    level.find('H').forEach(({ x, y, z }, i) => this.place(props.buildBed(i === 1), x, y, z));

    const [spot] = level.find('P');
    this.generator = props.buildGenerator();
    this.generator.x = spot.x;
    this.generator.z = spot.z;
    this.place(this.generator.group, spot.x, spot.y, spot.z);
  }

  buildLamps() {
    this.lamps = this.level.find('*').map((cell, i) => {
      const { x, y, z } = cell;
      // Under a high roof or the open sky a lamp hangs low enough to light the floor.
      const height = Math.min(cell.top, y + (cell.zone?.lamp ?? wallH(this.level)));
      const { group, tubeMaterial } = props.buildLamp();
      this.place(group, x, height, z, i % 2 ? Math.PI / 2 : 0);
      const light = new THREE.SpotLight(LAMP_COLOUR, 0, Math.max(11, (height - y) * 3.2), 1.15, 0.7, 1.3);
      light.position.set(x, height - 0.15, z);
      light.target.position.set(x, y, z);
      light.castShadow = true;
      light.shadow.mapSize.set(512, 512);
      light.shadow.camera.near = 0.1;
      light.shadow.bias = -0.004;
      // Nothing under a lamp moves except the monster, so shadows are only redrawn while it is near.
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true;
      this.group.add(light, light.target);
      return { x, y: height, z, light, tubeMaterial, level: 1, nextFlicker: 0, haunted: false };
    });
  }

  buildItems() {
    const add = (kind, object, x, y, z, yaw) => {
      const ground = this.level.heightAt(x, z);
      const lift = y > 0.4 ? y : 0;
      this.items.push({ kind, x, y: ground + y, z, object, taken: false });
      this.place(object, x, ground + lift, z, yaw, this.group);
    };

    addExtraItems(this, add);
    placeLootFurniture(this);
    placeContainers(this);

    this.cabinets = this.level.find('F').map((cell) => {
      const [dr, dc] = SIDES.find(([r, c]) => this.level.at(cell.row + r, cell.col + c).char === '#');
      const { group, fuse } = props.buildCabinet();
      this.place(group, cell.x + (dc * CELL) / 2, cell.y, cell.z + (dr * CELL) / 2, Math.atan2(-dc, -dr));
      const item = { kind: 'fuse', x: cell.x + dc * 0.85, y: cell.y + 1.4, z: cell.z + dr * 0.85, object: fuse, taken: false };
      this.items.push(item);
      return item;
    });
    if (this.cabinets.length < FUSES_NEEDED) throw new Error(`The map needs at least ${FUSES_NEEDED} fuse cabinets (F)`);
    this.fuseLights = Array.from({ length: FUSES_NEEDED }, () => new THREE.PointLight(0xff9a3c, 0, 4.5, 1.6));
    this.group.add(...this.fuseLights);
  }

  buildExit() {
    const [cell] = this.level.find('X');
    const z = cell.z - CELL / 2;
    this.exit = { ...props.buildExit(), x: cell.x, z, openness: 0 };
    this.place(this.exit.group, cell.x, cell.y, z, Math.PI);

    const light = new THREE.SpotLight(0xdfeaff, 0, 24, 0.75, 0.5, 1.1);
    light.position.set(cell.x, cell.y + 2.1, z + 1.8);
    light.target.position.set(cell.x, cell.y + 0.6, z - 4);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.camera.near = 0.1;
    light.shadow.bias = -0.004;
    light.shadow.autoUpdate = false;
    this.exit.light = light;
    this.group.add(light, light.target);
  }

  // ---------------------------------------------------------------- state

  /** `seed` makes fuse stock deterministic (co-op). Without it, stock is random each run. */
  reset(seed = null) {
    this.powered = false;
    this.blackout = false;
    this.eyeAdjustment = 0; // 0..1, how used to the dark the player's eyes are
    this.level.exitOpen = false;
    this.exit.openness = 0;
    this.exit.sign.material.map = this.exit.signOff;

    for (const item of this.items) this.setTaken(item, false);
    const shuffled = [...this.cabinets];
    if (seed == null) shuffled.sort(() => Math.random() - 0.5);
    else {
      let s = seed >>> 0 || 1;
      const rand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
      };
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
    }
    shuffled.forEach((item, i) => this.setTaken(item, i >= FUSES_NEEDED));
    this.stocked = shuffled.slice(0, FUSES_NEEDED);
    this.stocked.forEach((item, i) => this.fuseLights[i].position.set(item.x, item.y, item.z));

    stockContainers(this, seed);
    this.setInstalledFuses(0);
    for (const lamp of this.lamps) lamp.light.color.setHex(this.level.map?.theme.lamp ?? LAMP_COLOUR);
    this.ambient.color.setHex(this.level.map?.theme.ambient ?? 0x8ea4bd);
    this.group.remove(...this.flying.map((bottle) => bottle.mesh), ...this.shards.map((burst) => burst.mesh));
    for (const burst of this.shards) burst.mesh.dispose();
    this.flying = [];
    this.shards = [];
  }

  setTaken(item, taken) {
    item.taken = taken;
    if (item.object) item.object.visible = !taken;
  }

  setInstalledFuses(count) {
    this.generator.sockets.forEach(({ fuse, light }, i) => {
      fuse.visible = i < count;
      light.material.emissive.setHex(i < count ? 0x3cff6a : 0xff2a1a);
    });
  }

  restorePower() {
    this.powered = true;
    this.level.exitOpen = true;
    this.exit.sign.material.map = this.exit.signOn;
    for (const lamp of this.lamps) lamp.light.color.setHex(ALARM_COLOUR);
    this.ambient.color.setHex(0xff4a34);
  }

  // ---------------------------------------------------------------- per frame

  update(dt, time, monster, tellFx = null) {
    if (this.water) this.water.offset.set(time * 0.025, time * 0.015);
    if (this.snowParticles) {
      const pos = this.snowParticles.geometry.attributes.position;
      const depth = this.level.rows * CELL;
      for (let i = 0; i < pos.count; i++) {
        pos.array[i * 3 + 1] -= dt * (0.6 + (i % 5) * 0.15);
        if (pos.array[i * 3 + 1] < -0.8) pos.array[i * 3 + 1] = 8 + (i % 7);
        pos.array[i * 3] += Math.sin(time + i) * dt * 0.15;
        if (pos.array[i * 3 + 2] > depth) pos.array[i * 3 + 2] = 0;
      }
      pos.needsUpdate = true;
    }
    if (this.atmosphereLights) {
      for (const entry of this.atmosphereLights) {
        if (entry.kind === 'blink') entry.light.intensity = entry.base * (Math.sin(time * 3.2) > 0.2 ? 1 : 0.08);
        else if (entry.kind === 'fire') entry.light.intensity = entry.base * (0.75 + Math.sin(time * 11 + entry.light.position.x) * 0.25);
        else if (entry.kind === 'flicker') entry.light.intensity = entry.base * (0.45 + Math.random() * 0.55);
        else if (entry.kind === 'sodium') entry.light.intensity = entry.base * (0.85 + Math.sin(time * 2 + entry.light.position.z) * 0.15);
      }
    }
    for (const tick of this.decorTicks ?? []) tick(dt, time, monster);
    this.updateLamps(dt, time, monster, tellFx);
    this.updateBottles(dt);
    this.updateShards(dt);
    animateContainers(this, dt);

    this.stocked.forEach((item, i) => {
      this.fuseLights[i].intensity = item.taken ? 0 : 0.9 + Math.sin(time * 3 + i) * 0.25;
    });
    for (const locker of this.level.lockers) {
      const target = locker.open ? -1.9 : 0;
      locker.door.rotation.y += (target - locker.door.rotation.y) * (1 - Math.exp(-12 * dt));
    }

    const { exit } = this;
    if (this.powered && exit.openness < 1) {
      exit.openness = Math.min(1, exit.openness + dt * 0.6);
      exit.light.shadow.needsUpdate = true;
    }
    exit.leaves.forEach((leaf, i) => { leaf.position.x = (i ? 1 : -1) * (0.5 + exit.openness * 0.97); });
    exit.light.intensity = exit.openness * 70;
    exit.daylight.material.color.setRGB(3, 3.2, 3.6).multiplyScalar(exit.openness);
  }

  updateLamps(dt, time, monster, tellFx = null) {
    const alarm = 0.55 + 0.45 * Math.sin(time * 4.5);
    const skyFill = this.level.outdoor ? (this.outdoorSkyFill ?? 0) : 0;
    const nightBoost = this.nightAmbientBoost ?? 0;
    this.ambient.intensity = (this.blackout ? 0.06 : this.powered ? 0.25 + alarm * 0.9 : 0.3) + this.eyeAdjustment * 0.75 + skyFill + nightBoost;
    // Only The Moth's proximity tell haunts lamps (generic chase haunt was a giveaway).
    const moth = tellFx?.moth;
    const mothRange = moth ? HAUNT_RANGE * (0.55 + moth.strength * 0.7) : 0;
    for (const lamp of this.lamps) {
      const mothHaunted = moth && Math.hypot(moth.x - lamp.x, moth.z - lamp.z) < mothRange;
      const haunted = mothHaunted;
      // One extra redraw as it leaves, or its shadow would stay behind.
      if (haunted || lamp.haunted) lamp.light.shadow.needsUpdate = true;
      lamp.haunted = haunted;

      lamp.nextFlicker -= dt;
      if (lamp.nextFlicker <= 0) {
        const failing = Math.random() < (haunted ? 0.55 : 0.12);
        lamp.level = failing ? rand(0.05, 0.4) : rand(0.85, 1);
        lamp.nextFlicker = failing ? rand(0.04, 0.1) : rand(0.08, haunted ? 0.28 : 1.6);
      }
      const level = this.blackout ? 0 : this.powered ? alarm : lamp.level;
      lamp.light.intensity = LAMP_INTENSITY * level * (this.powered ? 2.5 : 1);
      lamp.tubeMaterial.emissiveIntensity = level * 3;
    }
    void monster;
  }

  throwBottle(origin, direction) {
    const mesh = props.buildBottle();
    mesh.position.copy(origin);
    this.group.add(mesh);
    const velocity = direction.clone().multiplyScalar(11);
    velocity.y += 2;
    this.flying.push({ mesh, velocity, hitMonster: false });
  }

  updateBottles(dt) {
    for (const bottle of [...this.flying]) {
      const { mesh, velocity } = bottle;
      velocity.y -= 12 * dt;
      const next = mesh.position.clone().addScaledVector(velocity, dt);
      const hit = next.y < this.level.heightAt(next.x, next.z) + 0.06 || next.y > this.level.topAt(next.x, next.z) || this.level.blocksSight(this.level.cellAt(next.x, next.z));
      if (!hit) {
        mesh.position.copy(next);
        mesh.rotation.x += dt * 14;
        if (!bottle.hitMonster && this.onFlight?.(mesh.position)) bottle.hitMonster = true;
        continue;
      }
      this.group.remove(mesh);
      this.flying.splice(this.flying.indexOf(bottle), 1);
      this.scatterShards(mesh.position);
      this.onShatter(mesh.position);
    }
  }

  scatterShards(origin) {
    const pieces = Array.from({ length: 18 }, () => ({
      position: origin.clone(),
      velocity: new THREE.Vector3(rand(-2.2, 2.2), rand(0.5, 3), rand(-2.2, 2.2)),
      spin: rand(0, 6),
    }));
    const mesh = props.buildShards(pieces.length);
    this.group.add(mesh);
    this.shards.push({ mesh, pieces, age: 0, floor: this.level.heightAt(origin.x, origin.z) + 0.02 });
  }

  updateShards(dt) {
    for (const burst of this.shards) {
      if (burst.age > 1.5) continue;
      const floor = burst.floor;
      burst.age += dt;
      burst.pieces.forEach((piece, i) => {
        piece.velocity.y -= 12 * dt;
        piece.position.addScaledVector(piece.velocity, dt);
        if (piece.position.y < floor) {
          piece.position.y = floor;
          piece.velocity.set(piece.velocity.x * 0.5, 0, piece.velocity.z * 0.5);
        }
        burst.mesh.setMatrixAt(i, matrixAt(piece.position.x, piece.position.y, piece.position.z, piece.spin, piece.spin * 2));
      });
      burst.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
