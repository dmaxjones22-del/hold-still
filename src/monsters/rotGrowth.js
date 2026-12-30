// Draws the Rot: one instanced patch per grown cell on the floor, on each wall beside it and on the ceiling above.
// A patch's matrix is only touched while it is growing or shrinking, so a building full of it is still three draw calls.
import * as THREE from 'three';
import { CELL, SIDES } from '../level.js';

const SIZE = 64;
const SHRINK_SECONDS = 0.8;

/** Blotchy threads that thin out towards the edge, so neighbouring patches run into each other. */
function growthTexture() {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const spots = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: 0.05 + Math.random() * 0.14 }));
  const veins = Array.from({ length: 9 }, () => ({ angle: Math.random() * Math.PI * 2, bend: 2 + Math.random() * 4, phase: Math.random() * 6 }));
  for (let i = 0; i < SIZE * SIZE; i++) {
    const x = (i % SIZE) / SIZE;
    const y = Math.floor(i / SIZE) / SIZE;
    const dx = x - 0.5;
    const dy = y - 0.5;
    const out = Math.hypot(dx, dy) * 2;
    const blot = spots.reduce((most, spot) => Math.max(most, 1 - Math.hypot(x - spot.x, y - spot.y) / spot.r), 0);
    const angle = Math.atan2(dy, dx);
    const vein = veins.reduce((most, v) => {
      const off = Math.abs(Math.atan2(Math.sin(angle - v.angle - Math.sin(out * v.bend + v.phase) * 0.35), Math.cos(angle - v.angle - Math.sin(out * v.bend + v.phase) * 0.35)));
      return Math.max(most, 1 - (off * (0.15 + out)) / 0.09);
    }, 0);
    const cover = Math.max(0, 1.15 - out * 0.95) + blot * 0.5 + vein * 0.55 - 0.25;
    const pale = Math.max(vein, blot * 0.4);
    const grain = Math.random() * 14;
    data.set([24 + pale * 74 + grain, 30 + pale * 62 + grain, 20 + pale * 34 + grain * 0.6, Math.max(0, Math.min(1, cover)) * 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class RotGrowth {
  constructor(scene, level) {
    this.level = level;
    this.scene = scene;
    this.texture = growthTexture();
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture, transparent: true, alphaTest: 0.12, depthWrite: false, roughness: 0.28, metalness: 0.05,
      polygonOffset: true, polygonOffsetFactor: -2,
    });
    const height = Math.min(level.wallHeight, 4);
    this.sheets = [
      this.sheet(new THREE.PlaneGeometry(CELL * 1.35, CELL * 1.35), level.floor.length),
      this.sheet(new THREE.PlaneGeometry(CELL * 1.15, height), level.floor.length * 2),
      this.sheet(new THREE.PlaneGeometry(CELL * 1.25, CELL * 1.25), level.floor.length),
    ];
    this.height = height;
    this.used = [0, 0, 0];
    this.patches = new Map(); // cell -> { size, parts: [{ sheet, index, position, rotation }] }
    this.placer = new THREE.Object3D();
    this.placer.rotation.order = 'YXZ';
  }

  sheet(geometry, count) {
    const mesh = new THREE.InstancedMesh(geometry, this.material, count);
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  /** The places one cell's growth covers. Each keeps its slot for good, in case it grows back. */
  patchFor(cell) {
    const { level } = this;
    const parts = [];
    const add = (sheet, position, x, y, z) => {
      const index = this.used[sheet];
      if (index >= this.sheets[sheet].instanceMatrix.count) return;
      this.used[sheet]++;
      this.sheets[sheet].count = this.used[sheet];
      parts.push({ sheet, index, position, rotation: [x, y, z] });
    };
    const ground = level.heightAt(cell.x, cell.z);
    const turn = Math.random() * Math.PI * 2;
    const layer = Math.random() * 0.012;
    if (!cell.ramp) add(0, [cell.x, ground + 0.02 + layer, cell.z], -Math.PI / 2, 0, turn);
    for (const [dr, dc] of SIDES) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue;
      const reach = CELL / 2 - 0.02 - layer;
      add(1, [cell.x + dc * reach, ground + this.height / 2, cell.z + dr * reach], 0, Math.atan2(-dc, -dr), Math.random() < 0.5 ? Math.PI : 0);
    }
    const top = level.map?.zones ? cell.top : ground + level.wallHeight;
    if (!level.outdoor && Number.isFinite(top)) add(2, [cell.x, top - 0.02 - layer, cell.z], Math.PI / 2, 0, turn);
    return { size: 0, parts };
  }

  /** `cells` maps each grown cell to its thickness, 0..1. */
  show(cells, dt) {
    for (const cell of cells.keys()) if (!this.patches.has(cell)) this.patches.set(cell, this.patchFor(cell));
    const touched = new Set();
    for (const [cell, patch] of this.patches) {
      const target = cells.get(cell) ?? 0;
      if (patch.size === target) continue;
      patch.size = target > patch.size ? target : Math.max(0, patch.size - dt / SHRINK_SECONDS);
      for (const { sheet, index, position, rotation } of patch.parts) {
        const { placer } = this;
        placer.position.set(...position);
        placer.rotation.set(...rotation);
        placer.scale.setScalar(patch.size > 0 ? 0.25 + patch.size * 0.75 : 0);
        placer.updateMatrix();
        this.sheets[sheet].setMatrixAt(index, placer.matrix);
        touched.add(sheet);
      }
    }
    for (const sheet of touched) this.sheets[sheet].instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const sheet of this.sheets) {
      this.scene.remove(sheet);
      sheet.geometry.dispose();
      sheet.dispose();
    }
    this.material.dispose();
    this.texture.dispose();
  }
}
