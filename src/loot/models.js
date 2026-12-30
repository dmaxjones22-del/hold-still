// Searchable container meshes. Lid/door is a child named `lid` for the open swing.
import * as THREE from 'three';
import { bake } from '../bake.js';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

function part(group, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

const wood = () => mat(0x6a4a2a);
const metal = () => mat(0x6a706c, { metalness: 0.35, roughness: 0.45 });
const white = () => mat(0xc8c4b8);
const red = () => mat(0x8a2a22);
const dark = () => mat(0x2a241c);

function withLid(group, lid, hinge) {
  hinge.name = 'lid';
  hinge.add(lid);
  group.add(hinge);
  return { group, lid: hinge };
}

function drawer() {
  const g = new THREE.Group();
  const w = wood();
  part(g, new THREE.BoxGeometry(0.72, 0.55, 0.42), w, 0, 0.28, 0);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.12, 0.21);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.66, 0.16, 0.38), w, 0, 0.08, 0.16);
  part(lid, new THREE.BoxGeometry(0.08, 0.03, 0.04), metal(), 0, 0.08, 0.36);
  return withLid(g, lid, hinge);
}

function locker() {
  const g = new THREE.Group();
  const m = metal();
  part(g, new THREE.BoxGeometry(0.55, 1.55, 0.38), m, 0, 0.78, 0);
  const hinge = new THREE.Group();
  hinge.position.set(-0.26, 0.78, 0.19);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.5, 1.48, 0.04), m, 0.25, 0, 0);
  part(lid, new THREE.BoxGeometry(0.04, 0.12, 0.05), metal(), 0.44, 0, 0.03);
  return withLid(g, lid, hinge);
}

function cabinet() {
  const g = new THREE.Group();
  const w = wood();
  part(g, new THREE.BoxGeometry(0.7, 1.1, 0.36), w, 0, 0.55, 0);
  const hinge = new THREE.Group();
  hinge.position.set(-0.34, 0.55, 0.18);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.66, 1.02, 0.04), w, 0.33, 0, 0);
  return withLid(g, lid, hinge);
}

function medicineCabinet() {
  const g = new THREE.Group();
  const w = white();
  part(g, new THREE.BoxGeometry(0.48, 0.58, 0.18), w, 0, 1.35, 0);
  const hinge = new THREE.Group();
  hinge.position.set(-0.23, 1.35, 0.09);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.44, 0.54, 0.03), mat(0xb8d0d8, { roughness: 0.25 }), 0.22, 0, 0);
  return withLid(g, lid, hinge);
}

function firstAid() {
  const g = new THREE.Group();
  const r = red();
  part(g, new THREE.BoxGeometry(0.42, 0.28, 0.16), r, 0, 1.15, 0);
  part(g, new THREE.BoxGeometry(0.16, 0.05, 0.02), white(), 0, 1.15, 0.09);
  part(g, new THREE.BoxGeometry(0.05, 0.16, 0.02), white(), 0, 1.15, 0.09);
  const hinge = new THREE.Group();
  hinge.position.set(0, 1.29, 0);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.42, 0.03, 0.16), r, 0, 0, 0);
  return withLid(g, lid, hinge);
}

function toolbox() {
  const g = new THREE.Group();
  const m = mat(0xc45a18, { metalness: 0.2 });
  part(g, new THREE.BoxGeometry(0.7, 0.32, 0.38), m, 0, 0.2, 0);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.36, -0.16);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.7, 0.06, 0.38), m, 0, 0, 0.16);
  part(lid, new THREE.TorusGeometry(0.08, 0.015, 6, 10), metal(), 0, 0.05, 0.16);
  return withLid(g, lid, hinge);
}

function crate() {
  const g = new THREE.Group();
  const w = wood();
  part(g, new THREE.BoxGeometry(0.7, 0.45, 0.55), w, 0, 0.23, 0);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.46, -0.24);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.7, 0.05, 0.55), w, 0, 0, 0.24);
  return withLid(g, lid, hinge);
}

function fridge() {
  const g = new THREE.Group();
  const w = white();
  part(g, new THREE.BoxGeometry(0.62, 1.35, 0.5), w, 0, 0.68, 0);
  const hinge = new THREE.Group();
  hinge.position.set(-0.3, 0.68, 0.25);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.58, 1.28, 0.05), w, 0.29, 0, 0);
  part(lid, new THREE.BoxGeometry(0.04, 0.18, 0.06), metal(), 0.52, 0.1, 0.03);
  return withLid(g, lid, hinge);
}

function pantry() {
  const g = new THREE.Group();
  const w = wood();
  part(g, new THREE.BoxGeometry(0.8, 1.5, 0.4), w, 0, 0.75, 0);
  const hinge = new THREE.Group();
  hinge.position.set(-0.38, 0.75, 0.2);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.36, 1.42, 0.04), w, 0.18, 0, 0);
  part(lid, new THREE.BoxGeometry(0.36, 1.42, 0.04), w, 0.56, 0, 0);
  return withLid(g, lid, hinge);
}

function linenCloset() {
  return pantry();
}

function shrine() {
  const g = new THREE.Group();
  const w = wood();
  part(g, new THREE.BoxGeometry(0.55, 0.7, 0.32), w, 0, 0.9, 0);
  part(g, new THREE.BoxGeometry(0.62, 0.08, 0.38), dark(), 0, 1.28, 0);
  const hinge = new THREE.Group();
  hinge.position.set(-0.24, 0.9, 0.16);
  const lid = new THREE.Group();
  part(lid, new THREE.BoxGeometry(0.48, 0.55, 0.03), mat(0x3a2a18), 0.24, 0, 0);
  return withLid(g, lid, hinge);
}

function chapel() {
  return shrine();
}

function kitchen() {
  return cabinet();
}

function garage() {
  return locker();
}

function workshop() {
  return toolbox();
}

function bedroom() {
  return drawer();
}

const BUILD = {
  drawer, locker, cabinet, medicineCabinet, firstAid, toolbox, crate, fridge,
  pantry, linenCloset, shrine, chapel, kitchen, garage, workshop, bedroom,
};

const templates = {};

export function buildContainer(type) {
  const key = type in BUILD ? type : 'cabinet';
  if (!templates[key]) {
    const { group, lid } = BUILD[key]();
    templates[key] = { group: bake(group, [lid]), lid };
  }
  const clone = templates[key].group.clone();
  let lid = clone;
  clone.traverse((o) => { if (o.name === 'lid') lid = o; });
  return { group: clone, lid };
}

export function buildTable() {
  const g = new THREE.Group();
  const w = wood();
  part(g, new THREE.BoxGeometry(0.9, 0.06, 0.5), w, 0, 0.78, 0);
  for (const x of [-0.38, 0.38]) {
    for (const z of [-0.18, 0.18]) part(g, new THREE.BoxGeometry(0.06, 0.78, 0.06), w, x, 0.39, z);
  }
  return bake(g, []);
}

export function buildWorkbench() {
  const g = new THREE.Group();
  const m = metal();
  part(g, new THREE.BoxGeometry(1.1, 0.08, 0.55), m, 0, 0.82, 0);
  part(g, new THREE.BoxGeometry(1.05, 0.7, 0.5), wood(), 0, 0.38, 0);
  return bake(g, []);
}
