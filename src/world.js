// Assembles the building from the level layout, then runs everything in it that moves, glows or gets picked up.
import * as THREE from 'three';
import { bake } from './bake.js';
import { CELL, Level, SIDES, WALL_HEIGHT } from './level.js';
import { decorateMap } from './mapDecor.js';
import { reservedGameplayCells } from './furniture/reserved.js';
import { DoorControl } from './furniture/doorControl.js';
import { buildZonedShell } from './mapShell.js';
import * as props from './props.js';
import { addExtraItems } from './items.js';
import { acrossFloors } from './maps/gen/floors.js';
import { animateContainers, placeContainers, placeLootFurniture, stockContainers } from './loot/stock.js';
import { cloneFurniture } from './furniture/loader.js';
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

/** Stands in for the monster on storeys it is not on. */
const ELSEWHERE = { x: 1e5, z: 1e5, state: 'away', speed: 0 };
const WAVER = {
  blink: (t) => (Math.sin(t * 3.2) > 0.2 ? 1 : 0.08),
  fire: (t, p) => 0.75 + Math.sin(t * 11 + p.x) * 0.25,
  flicker: () => 0.45 + Math.random() * 0.55,
  sodium: (t, p) => 0.85 + Math.sin(t * 2 + p.z) * 0.15,
};
const LIGHT_KINDS = ['SpotLight', 'PointLight', 'HemisphereLight', 'DirectionalLight'];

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

    // Each storey is built and dressed on its own, through a stand-in for this world whose level is that storey alone and
    // whose group stands at its height. So nothing that builds or dresses a map needs to know there are others.
    this.storeys = (level.storeys ?? []).map((plan, index) => {
      const group = new THREE.Group(), fixed = new THREE.Group();
      group.add(fixed);
      group.position.set(index * level.stride, plan.base, 0);
      this.group.add(group);
      return { index, plan, group, fixed };
    });
    for (const storey of this.storeys) {
      const own = { group: storey.group, fixed: storey.group, level: new Level(storey.plan.map), storeys: [], atmosphereLights: null, decorTicks: null };
      storey.world = Object.create(this, Object.fromEntries(Object.entries(own).map(([key, value]) => [key, { value, writable: true }])));
    }
    for (const part of this.storeys.length ? this.storeys.map((storey) => storey.world) : [this]) {
      part.buildShell();
      part.buildPipes();
      part.buildMarkings();
    }
    this.buildFurniture();
    this.buildLamps();
    this.buildItems();
    this.buildExit();
    const moving = [
      ...level.lockers.map((locker) => locker.door),
      ...this.exit.leaves,
      ...this.generator.sockets.map((socket) => socket.fuse),
      ...this.cabinets.map((cabinet) => cabinet.object),
      ...(this.containers ?? []).flatMap((c) => c.moves?.map((move) => move.node) ?? (c.lid ? [c.lid] : [])),
      ...level.lockers.flatMap((locker) => locker.furniture?.moves.map((move) => move.node) ?? []),
    ];
    for (const group of this.storeys.length ? this.storeys.map((storey) => storey.fixed) : [this.fixed]) bake(group, moving);
    if (this.storeys.length) this.dressStoreys(scene);
    else if (level.map) decorateMap(this, scene);
    this.setupDoors();
    this.reset();
  }

  setupDoors() {
    const entries = [];
    const parts = this.storeys.length
      ? this.storeys.map((s) => ({ world: s.world, offset: s.index * this.level.map.stride }))
      : [{ world: this, offset: 0 }];
    for (const part of parts) {
      const local = part.world.level;
      for (const v of part.world.doorVisuals ?? []) {
        const cell = this.level.at(v.localCell.row, v.localCell.col + part.offset);
        const lt = v.plan.targetCell;
        const target = lt ? this.level.at(lt.row, lt.col + part.offset) : null;
        const colliders = [];
        if (lt && v.plan.leafBox) {
          colliders.push({ cell: lt, box: v.plan.leafBox });
          if (target && target !== lt) colliders.push({ cell: target, box: v.plan.leafBox });
        }
        entries.push({ ...v, cell, localLevel: local, colliders });
      }
    }
    this.doors = new DoorControl(this.level, entries);
    for (const door of this.doors.doors) door.control = this.doors;
  }

  // ---------------------------------------------------------------- storeys

  dressStoreys(scene) {
    const reserved = reservedGameplayCells(this.level);
    for (const storey of this.storeys) {
      const own = storey.world.level, offset = storey.index * this.level.map.stride;
      own.reservedGameplay = [...reserved].filter((cell) => cell.col >= offset && cell.col < offset + own.cols).map((cell) => ({ row: cell.row, col: cell.col - offset }));
      own.reservedGameplay.push(...[...(this.items ?? []), ...(this.containers ?? [])].map((spot) => this.level.cellAt(spot.x, spot.z)).filter((cell) => cell && cell.col >= offset && cell.col < offset + own.cols).map((cell) => ({ row: cell.row, col: cell.col - offset })));
      decorateMap(storey.world, scene);
      const { level } = storey.world;
      for (const cell of level.cells) {
        const dest = this.level.at(cell.row, cell.col + storey.index * this.level.map.stride);
        if (!dest) continue;
        if (cell.box) dest.box = cell.box;
        if (cell.furnitureSolid) dest.furnitureSolid = true;
        if (cell.furnitureOpaque) dest.furnitureOpaque = true;
        if (cell.solidBoxes?.length) dest.solidBoxes = [...(dest.solidBoxes ?? []), ...cell.solidBoxes];
        if (cell.doorSweeps?.length && dest !== cell) dest.doorSweeps = [...(dest.doorSweeps ?? []), ...cell.doorSweeps];
      }
      storey.look = { fog: scene.fog.color.getHex(), density: scene.fog.density, sky: scene.background.clone() };
      storey.lights = this.lamps.filter((lamp) => lamp.storey === storey.index).map((lamp) => lamp.light);
      storey.group.traverse((object) => { if (object.isLight) storey.lights.push(object); });
    }
    // Only the storey being looked at is lit. Three.js rebuilds every material whenever the number of lights changes, so
    // each storey is topped up with dead ones until they all have as many of every kind.
    for (const kind of LIGHT_KINDS) for (const shadow of [true, false]) {
      const mine = (storey) => storey.lights.filter((light) => light.type === kind && light.castShadow === shadow).length;
      const most = Math.max(...this.storeys.map(mine));
      for (const storey of this.storeys) for (let n = mine(storey); n < most; n++) {
        const light = new THREE[kind](0x000000, 0);
        light.castShadow = shadow;
        if (shadow) { light.shadow.mapSize.set(16, 16); light.shadow.autoUpdate = false; }
        storey.group.add(light);
        storey.lights.push(light);
      }
    }
    for (const storey of this.storeys) {
      const { cells } = storey.world.level;
      storey.openings = cells.filter((cell) => (cell.phantom || cell.twin || cell.open || cell.sky || cell.char === '~') && (cell.row + cell.col) % 2 === 0)
        .map((cell) => ({ x: cell.x + storey.index * this.level.stride, z: cell.z }));
    }
    this.level.refreshFloor();
    this.scene = scene;
    this.showStorey(this.level.storeyOf(this.level.find('S')[0].x));
  }

  showStorey(index) {
    if (this.storey === index) return;
    this.storey = index;
    this.settle = 0.25;
    this.lookIn = 0;
    this.storeys.forEach((storey, i) => {
      for (const light of storey.lights) light.visible = i === index;
    });
    for (const lamp of this.lamps) if (lamp.storey === index) lamp.light.shadow.needsUpdate = true;
    const { fog, density, sky } = this.storeys[index].look;
    this.scene.fog.color.setHex(fog);
    this.scene.fog.density = density;
    this.scene.background.copy(sky);
    this.outdoorSkyFill = this.storeys[index].world.outdoorSkyFill ?? 0;
  }

  /**
   * Stacks the building for one picture: every other storey, and whatever is walking about on it, is moved straight above
   * or below the one the camera is on. Returns a function that puts it all back. See Level.linkStoreys.
   */
  foldStoreys(scene, camera) {
    if (!this.storeys.length) return () => {};
    const { level } = this, here = level.storeyOf(camera.position.x), moved = [];
    this.showStorey(here);
    // The other storeys are only drawn while there is a staircase, a hole or a window onto the open air in sight.
    if ((this.lookIn -= 1) <= 0) {
      this.lookIn = 12;
      const { x, z } = camera.position;
      const spot = this.storeys[here].openings.find((cell) => level.canSee(x, z, cell.x, cell.z));
      this.openFor = spot ? 5 : Math.max(0, (this.openFor ?? 0) - 1);
    }
    this.storeys.forEach(({ group, plan }, i) => {
      group.position.x = here * level.stride;
      group.visible = i === here || (this.openFor > 0 && (Math.abs(i - here) === 1 || !!plan.map.farSeen));
    });
    const own = new Set(this.storeys.map((storey) => storey.group));
    const fold = (object, deep) => {
      // Teammates' flashlights sit in the scene (a fixed pool), so they fold along with the bodies that hold them.
      const pooled = object.name === 'remote-flashlight' || object.name === 'remote-flashlight-target';
      if (own.has(object) || object === this.group || (object.isLight && !pooled) || object === camera) return;
      const { position } = object;
      if (!position.x && !position.z) {
        // Something that only holds other things; they have places of their own.
        if (deep) for (const child of object.children) fold(child, false);
        return;
      }
      const storeys = level.storeyOf(position.x) - here;
      if (!storeys) return;
      moved.push([position, position.x]);
      position.x -= storeys * level.stride;
    };
    for (const object of scene.children) fold(object, true);
    for (const object of this.group.children) fold(object, true);
    return () => { for (const [position, x] of moved) position.x = x; };
  }

  // ---------------------------------------------------------------- construction

  /** Cells the player can see into, as opposed to solid wall, lockers and the exit. */
  isRoom(row, col) {
    const cell = this.level.at(row, col);
    return !!cell && !'#^v<>X'.includes(cell.char);
  }

  place(object, x, y, z, yaw = 0, parent = this.fixed) {
    // Anything carrying a light of its own stays out: a hidden storey would take the light with it, and the number of
    // lights must never change. foldStoreys puts it in the right place all the same.
    let shines = false;
    if (this.storeys.length) object.traverse((part) => { shines ||= part.isLight; });
    if (this.storeys.length && !shines && (parent === this.fixed || parent === this.group)) {
      const storey = this.storeys[this.level.storeyOf(x)];
      parent = parent === this.fixed ? storey.fixed : storey.group;
      x -= storey.index * this.level.stride;
      y -= storey.plan.base;
    }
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
      const hideId = level.outdoor ? 'hide_hut' : 'hide_locker';
      const made = cloneFurniture(hideId) ?? cloneFurniture('hide_locker');
      if (made) {
        this.place(made.group, locker.x, locker.front.y, locker.z, locker.yaw);
        const hinge = made.moves[0]?.node;
        locker.door = hinge ?? made.group;
        locker.furniture = made;
        locker.hide = true;
      } else {
        const { group, door } = props.buildLocker();
        this.place(group, locker.x, locker.front.y, locker.z, locker.yaw);
        locker.door = door;
      }
    }
    for (const { x, y, z } of level.find('C')) {
      const made = cloneFurniture('crate_grid') ?? cloneFurniture('crate_wood');
      this.place(made ? made.group : props.buildCrates(), x, y, z);
    }
    level.find('H').forEach(({ x, y, z }, i) => {
      const made = cloneFurniture(i === 1 ? 'bed_mine' : 'bed_standard');
      this.place(made ? made.group : props.buildBed(i === 1), x, y, z);
    });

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
      return { x, y: height, z, storey: this.level.storeyOf(x), light, tubeMaterial, level: 1, nextFlicker: 0, haunted: false };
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
      const made = cloneFurniture('fuse_cabinet');
      let group, fuse;
      if (made) {
        group = made.group;
        fuse = props.buildFuse();
        const anchor = made.anchors.objective_1;
        if (anchor) anchor.add(fuse);
        else group.add(fuse);
        group.userData.furniture = made;
      } else {
        ({ group, fuse } = props.buildCabinet());
      }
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
    this.doors?.reset();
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
    // One on every other floor before two on any.
    shuffled.splice(0, Infinity, ...acrossFloors(this.level.map, shuffled, ({ x, z }) => this.level.cellAt(x, z)));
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
    this.doors?.update(dt);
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
    if (this.storeys.length) {
      this.settle = Math.min(1, this.settle + dt * 1.6);
      const on = this.level.storeyOf(monster.x);
      const felt = Object.assign(Object.create(monster), { x: monster.x - on * this.level.stride });
      for (const { index, group, world } of this.storeys) {
        if (!group.visible) continue;
        for (const tick of world.decorTicks ?? []) tick(dt, time, index === on ? felt : ELSEWHERE);
        for (const { light, base, kind } of world.atmosphereLights ?? []) light.intensity = base * this.settle * WAVER[kind](time, light.position);
      }
    }
    this.updateLamps(dt, time, monster, tellFx);
    this.updateBottles(dt);
    this.updateShards(dt);
    animateContainers(this, dt);

    this.stocked.forEach((item, i) => {
      this.fuseLights[i].intensity = item.taken ? 0 : 0.9 + Math.sin(time * 3 + i) * 0.25;
    });
    for (const locker of this.level.lockers) {
      const target = locker.open ? -1.9 : 0;
      if (locker.furniture) {
        const blend = 1 - Math.exp(-12 * dt);
        for (const { node, move } of locker.furniture.moves) {
          const want = locker.open ? move.open : move.closed;
          if (move.type === 'slide') node.position[move.axis] += (want - node.position[move.axis]) * blend;
          else node.rotation[move.axis] += (want - node.rotation[move.axis]) * blend;
        }
      } else locker.door.rotation.y += (target - locker.door.rotation.y) * (1 - Math.exp(-12 * dt));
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
      if (this.storeys.length && lamp.storey !== this.storey) continue;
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
      lamp.light.intensity = LAMP_INTENSITY * (this.settle ?? 1) * level * (this.powered ? 2.5 : 1);
      lamp.tubeMaterial.emissiveIntensity = level * 3;
    }
    void monster;
  }

  throwBottle(origin, direction, who = null) {
    const mesh = props.buildBottle();
    mesh.position.copy(origin);
    this.group.add(mesh);
    const throwMul = who?.perkMods?.throwSpeedMul ?? 1;
    const spread = who?.perkMods?.throwSpread ?? 0;
    const dir = direction.clone();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * 2 * spread;
      dir.z += (Math.random() - 0.5) * 2 * spread;
      dir.normalize();
    }
    const velocity = dir.multiplyScalar(11 * throwMul);
    velocity.y += 2;
    this.flying.push({ mesh, velocity, hitMonster: false });
  }

  updateBottles(dt) {
    for (const bottle of [...this.flying]) {
      const { mesh, velocity } = bottle;
      velocity.y -= 12 * dt;
      const next = mesh.position.clone().addScaledVector(velocity, dt);
      const falls = this.level.map?.holes && this.level.cellAt(next.x, next.z)?.char === '~';
      if (falls && next.y < this.level.heightAt(next.x, next.z) - 0.5) next.x -= this.level.stride; // over the edge, down a storey
      const hit = !falls && next.y < this.level.heightAt(next.x, next.z) + 0.06 || next.y > this.level.topAt(next.x, next.z) || this.level.hidesPoint(next.x, next.z);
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
