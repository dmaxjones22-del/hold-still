// How the Illusioner's fakes look: copies of the real thing, with a faint shimmer round the edges that a Hand Mirror makes
// unmistakable.
import * as THREE from 'three';
import { CELL } from '../level.js';
import { createSurvivorDecoy } from '../models/modelFactories.js';
import { between } from './common.js';
import { getSenseMul } from '../senses.js';

const MIRROR_SHOWS = 12;
const DARK = 0x050505;

const box = (w, h, d, color, x, y, z, emissive = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.75 }));
  mesh.position.set(x, y, z);
  return mesh;
};

function doorway() {
  const group = new THREE.Group();
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.15), new THREE.MeshBasicMaterial({ color: DARK }));
  dark.position.set(0, 1.08, 0.01);
  group.add(dark, box(0.1, 2.25, 0.08, 0x4b453b, -0.65, 1.12, 0.03), box(0.1, 2.25, 0.08, 0x4b453b, 0.65, 1.12, 0.03), box(1.4, 0.1, 0.08, 0x4b453b, 0, 2.22, 0.03));
  return group;
}

function vent() {
  const group = new THREE.Group();
  group.add(box(0.9, 0.6, 0.03, 0x33383a, 0, 0.45, 0.01));
  for (let i = 0; i < 6; i++) group.add(box(0.78, 0.035, 0.03, 0x6a7276, 0, 0.24 + i * 0.085, 0.035));
  return group;
}

function exitDoor() {
  const group = new THREE.Group();
  group.add(box(1.3, 2.2, 0.08, 0x4a4f4c, 0, 1.1, 0.02), box(0.9, 0.08, 0.06, 0x9a9a92, 0, 1.05, 0.08), box(0.7, 0.22, 0.06, 0x0e3a1c, 0, 2.42, 0.04, 0x1c9c46));
  return group;
}

/** The building's own wall, so a painted-over opening matches what is round it. */
function wallPanel({ world, level }) {
  let material = null;
  world.group.traverse((node) => {
    if (material || !node.isInstancedMesh || !node.material.map) return;
    const { height = 0, width = 0 } = node.geometry.parameters ?? {};
    if (height > width) material = node.material;
  });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(CELL, level.wallHeight, 0.3), material ?? new THREE.MeshStandardMaterial({ color: 0x4d493f, roughness: 0.9 }));
  panel.position.y = level.wallHeight / 2;
  const group = new THREE.Group();
  group.add(panel);
  return group;
}

/** A copy of a real one from this very building. Its geometry and materials are shared, so they are never disposed of here. */
function copyOf(game, kind) {
  const real = [...game.world.items, ...(game.objectives?.things ?? [])].find((item) => item.kind === kind)?.object;
  if (!real) return null;
  const copy = real.clone(true);
  copy.visible = true;
  copy.traverse((node) => { node.visible = true; });
  copy.position.set(0, kind === 'fuse' ? 0.08 : 0, 0);
  copy.rotation.set(0, 0, kind === 'fuse' ? Math.PI / 2 : 0);
  const group = new THREE.Group();
  group.add(copy);
  return group;
}

export class IllusionProps {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.scene.add(this.root);
    this.shown = new Map();
    this.time = 0;
  }

  build(prop) {
    const { game } = this;
    const makers = { door: doorway, vent, exit: exitDoor, wall: () => wallPanel(game), item: () => copyOf(game, prop.item), fuse: () => copyOf(game, 'fuse') };
    let decoy = null;
    let body = makers[prop.kind]?.() ?? null;
    if (prop.kind === 'mate') {
      decoy = createSurvivorDecoy(prop.item);
      body = decoy?.root ?? null;
    }
    body ??= new THREE.Group();
    const group = new THREE.Group();
    group.add(body);
    const shimmer = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
    const outlines = [];
    if (prop.kind !== 'mate') {
      const parts = [];
      body.updateMatrixWorld(true);
      body.traverse((node) => { if (node.isMesh && !node.isInstancedMesh) parts.push(node); });
      for (const part of parts) {
        const outline = new THREE.Mesh(part.geometry, shimmer);
        part.matrixWorld.decompose(outline.position, outline.quaternion, outline.scale);
        outline.scale.multiplyScalar(prop.kind === 'item' || prop.kind === 'fuse' ? 1.14 : 1.03);
        outlines.push(outline);
      }
    } else {
      const outline = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.15, 4, 12), shimmer);
      outline.position.y = 0.95;
      outlines.push(outline);
    }
    group.add(...outlines);
    group.position.set(prop.x, this.game.level.heightAt(prop.x, prop.z), prop.z);
    group.rotation.y = prop.yaw;
    this.root.add(group);
    return { group, shimmer, body, decoy, outlines };
  }

  /** `mirrorOf` is whoever on this machine is looking in a Hand Mirror. */
  show(props, mirrorOf, dt) {
    this.time += dt;
    const tell = 1 / getSenseMul(this.game.player, 'deception');
    for (const [id, entry] of this.shown) {
      if (props.some((prop) => prop.id === id)) continue;
      entry.group.removeFromParent();
      entry.shimmer.dispose();
      this.shown.delete(id);
    }
    for (const prop of props) {
      if (!this.shown.has(prop.id)) this.shown.set(prop.id, this.build(prop));
      const { shimmer, body, decoy, outlines } = this.shown.get(prop.id);
      const found = mirrorOf && between(prop, mirrorOf) < MIRROR_SHOWS;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.3 + prop.id * 1.7);
      // The outline of a person is one big shape, so it takes less to notice.
      shimmer.opacity = found ? 0.55 + pulse * 0.3 : (0.03 + pulse * 0.07) * (decoy ? 0.3 : 1) * tell;
      for (const outline of outlines) outline.position.x += Math.sin(this.time * 9 + prop.id) * 0.0006;
      // Under the mirror the thing itself isn't there, only its outline.
      body.visible = !found;
      decoy?.update(dt);
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const { shimmer } of this.shown.values()) shimmer.dispose();
    this.shown.clear();
  }
}
