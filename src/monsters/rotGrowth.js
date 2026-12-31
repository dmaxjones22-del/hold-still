// Draws the Rot from Max's 2 m tiles: film / growth / thick mass on floor, walls and ceiling, a creeping edge, a seed
// at the origin, a tendril that grabs, and spores in the flashlight. Burned-back tiles replace live ones after a flare.
// Only tiles near the camera are shown, so a building that is half covered still draws cheaply.
import * as THREE from 'three';
import { CELL, SIDES } from '../level.js';
import { cloneInstance, hasTemplate } from '../models/glbCache.js';

const NEAR = 22;
const SPORE_RANGE = 8;
const SHRINK_SECONDS = 0.8;

const stageOf = (thick) => (thick < 0.34 ? 1 : thick < 0.72 ? 2 : 3);
const stageKey = (face, stage, dead) => `rot-${face}-${stage}-${face === 'floor' || face === 'wall' || face === 'ceiling' ? ['film', 'growth', 'thick'][stage - 1] : ''}${dead ? '-dead' : ''}`.replace('--', '-');

function faceKey(face, stage, dead) {
  const names = { 1: 'film', 2: 'growth', 3: 'thick' };
  return `rot-${face}-${stage}-${names[stage]}${dead ? '-dead' : ''}`;
}

function play(inst, name) {
  if (!inst?.mixer) return;
  const action = inst.actions[name];
  if (!action) return;
  if (inst._clip === name) {
    inst.mixer.update(0);
    return;
  }
  inst._clip = name;
  action.reset().play();
}

function make(key) {
  if (!hasTemplate(key)) return null;
  const inst = cloneInstance(key);
  if (!inst) return null;
  inst.root.traverse((node) => { if (node.isMesh) node.castShadow = false; });
  return inst;
}

export class RotGrowth {
  constructor(game) {
    this.game = game;
    this.level = game.level;
    this.root = new THREE.Group();
    game.scene.add(this.root);
    this.shown = new Map(); // cell -> { parts: [{ inst, key, kind }] }
    this.pool = new Map(); // key -> inst[]
    this.seedCells = new Set();
    this.spores = null;
    this.tendril = null;
    this.time = 0;
  }

  take(key) {
    const spare = this.pool.get(key);
    const inst = spare?.pop() ?? make(key);
    if (!inst) return null;
    inst.root.visible = true;
    this.root.add(inst.root);
    return inst;
  }

  give(inst, key) {
    if (!inst) return;
    inst.root.removeFromParent();
    inst.root.visible = false;
    inst._clip = null;
    const list = this.pool.get(key) ?? [];
    list.push(inst);
    this.pool.set(key, list);
  }

  /** Original seeds keep the seed mesh so they don't look like the later film. */
  markSeeds(cells) {
    this.seedCells = new Set(cells);
  }

  place(inst, x, y, z, rotY = 0, rotX = 0) {
    inst.root.position.set(x, y, z);
    inst.root.rotation.set(rotX, rotY, 0);
  }

  partsFor(cell, thick, dead) {
    const { level } = this;
    const parts = [];
    const ground = level.heightAt(cell.x, cell.z);
    const stage = stageOf(thick);
    const add = (key, x, y, z, rotY = 0, rotX = 0, clip = null) => {
      const inst = this.take(key);
      if (!inst) return;
      this.place(inst, x, y, z, rotY, rotX);
      if (clip) play(inst, clip);
      parts.push({ inst, key, kind: key });
    };
    const floorKey = this.seedCells.has(cell) && stage < 3 ? (dead ? 'rot-seed-dead' : 'rot-seed') : faceKey('floor', stage, dead);
    if (!cell.ramp) add(floorKey, cell.x, ground, cell.z, 0, 0, floorKey.includes('seed') || stage > 1 ? 'Pulse' : null);
    for (const [dr, dc] of SIDES) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue;
      const reach = CELL / 2 - 0.02;
      add(faceKey('wall', stage, dead), cell.x + dc * reach, ground, cell.z + dr * reach, Math.atan2(-dc, -dr), 0, stage > 1 ? 'Pulse' : null);
    }
    const top = level.map?.zones ? cell.top : ground + level.wallHeight;
    if (!level.outdoor && Number.isFinite(top)) {
      add(faceKey('ceiling', stage, dead), cell.x, top, cell.z, 0, Math.PI, stage > 1 ? 'Pulse' : null);
    }
    const open = SIDES.find(([dr, dc]) => {
      const next = level.at(cell.row + dr, cell.col + dc);
      return next && !level.blocksMovement(next);
    });
    // A fading lip on the side that still has floor.
    if (open && thick < 0.5) {
      const [dr, dc] = open;
      add(dead ? 'rot-edge-dead' : 'rot-edge', cell.x + dc * 0.15, ground, cell.z + dr * 0.15, Math.atan2(dc, dr));
    }
    return parts;
  }

  /** `cells` maps each grown cell to its thickness, 0..1. `burnt` is cells that a flare has hit. */
  show(cells, dt, { burnt = new Set(), grab = false, at = null, lit = false } = {}) {
    this.time += dt;
    const here = at ?? this.game.player;
    const near = (cell) => Math.hypot(cell.x - here.x, cell.z - here.z) < NEAR;
    const wanted = new Set();
    for (const [cell, thick] of cells) {
      if (!near(cell) || thick <= 0) continue;
      wanted.add(cell);
      const dead = burnt.has(cell);
      const stamp = `${stageOf(thick)}:${dead ? 1 : 0}`;
      const shown = this.shown.get(cell);
      if (shown?.stamp === stamp) {
        for (const { inst } of shown.parts) inst.mixer?.update(dt);
        continue;
      }
      if (shown) for (const { inst, key } of shown.parts) this.give(inst, key);
      this.shown.set(cell, { stamp, parts: this.partsFor(cell, thick, dead) });
    }
    for (const [cell, shown] of this.shown) {
      if (wanted.has(cell)) continue;
      for (const { inst, key } of shown.parts) this.give(inst, key);
      this.shown.delete(cell);
    }
    this.showSpores(here, lit, dt);
    this.showTendril(cells, here, grab, dt);
  }

  showSpores(here, lit, dt) {
    if (!lit) {
      if (this.spores) this.spores.root.visible = false;
      return;
    }
    this.spores ??= this.take('rot-spores');
    if (!this.spores) return;
    this.spores.root.visible = true;
    const yaw = here.yaw ?? 0;
    this.place(this.spores, here.x - Math.sin(yaw) * 2.4, (here.eye ?? 1.4) - 0.2, here.z - Math.cos(yaw) * 2.4);
    play(this.spores, 'Drift');
    this.spores.mixer?.update(dt);
  }

  showTendril(cells, here, grab, dt) {
    let best = null;
    for (const cell of cells.keys()) {
      const d = Math.hypot(cell.x - here.x, cell.z - here.z);
      if (d < 2.2 && (!best || d < best.d)) best = { cell, d };
    }
    if (!best) {
      if (this.tendril) this.tendril.root.visible = false;
      return;
    }
    this.tendril ??= this.take('rot-tendril');
    if (!this.tendril) return;
    this.tendril.root.visible = true;
    const { cell } = best;
    this.place(this.tendril, cell.x, this.level.heightAt(cell.x, cell.z), cell.z, Math.atan2(here.x - cell.x, here.z - cell.z));
    play(this.tendril, grab ? 'Grab' : 'Sway');
    this.tendril.mixer?.update(dt);
  }

  dispose() {
    this.root.removeFromParent();
    this.shown.clear();
    this.pool.clear();
    this.spores = null;
    this.tendril = null;
  }
}

void SHRINK_SECONDS;
void SPORE_RANGE;
void stageKey;
