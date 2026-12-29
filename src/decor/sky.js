// The night sky over the outdoor maps, and the ground that carries on past their edges.
import * as THREE from 'three';
import { CELL } from '../level.js';
import { scatter, surface } from './kit.js';

const RADIUS = 80; // inside the camera's far plane
const TINTS = {
  cool: { zenith: '#040914', middle: '#0b1626', horizon: '#1a3040', haze: 0x101d28, sky: 0x6a88a8, ground: 0x142018, moon: 0xc8dcf0 },
  warm: { zenith: '#070612', middle: '#141226', horizon: '#33242c', haze: 0x191520, sky: 0x7a6a88, ground: 0x1a1810, moon: 0xe0d0b8 },
  snow: { zenith: '#060a14', middle: '#101a2a', horizon: '#2c3c4e', haze: 0x18222f, sky: 0x8096b4, ground: 0x2a3038, moon: 0xd0dcf0 },
};

function paintSky(ctx, w, h, tint) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h / 2);
  gradient.addColorStop(0, tint.zenith);
  gradient.addColorStop(0.6, tint.middle);
  gradient.addColorStop(1, tint.horizon);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  const rand = scatter(4711);
  // The milky way: soft blobs along a slanting line, with its own dust of faint stars.
  const wayAt = (x) => h * (0.26 + 0.12 * Math.sin((x / w) * Math.PI * 2));
  for (let i = 0; i < 90; i++) {
    const x = rand(0, w), y = wayAt(x) + rand(-14, 14), r = rand(20, 60);
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(0, 'rgba(140,150,190,.07)');
    cloud.addColorStop(1, 'rgba(140,150,190,0)');
    ctx.fillStyle = cloud;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    const x = rand(0, w);
    const y = i % 3 ? rand(0, h * 0.49) : wayAt(x) + rand(-30, 30);
    const bright = rand(0.15, 0.7) * (1 - (y / h) ** 2);
    ctx.fillStyle = `rgba(${200 + (i % 40)},${210 + (i % 20)},255,${bright})`;
    ctx.fillRect(x, y, 1, 1);
  }
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = `rgba(235,240,255,${rand(0.7, 1)})`;
    const size = i % 9 ? 2 : 3;
    ctx.fillRect(rand(0, w), rand(0, h * 0.46), size, size);
  }
}

/** Stars and a moon that stay put as the player walks, plus moonlight. `skyFill` keeps the ground readable. */
export function nightSky(world, scene, name, { fog, moonAt = [30, 34, -40], strength = 1 } = {}) {
  const tint = TINTS[name];
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  paintSky(canvas.getContext('2d'), 2048, 1024, tint);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS, 24, 16),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }),
  );
  const moon = new THREE.Mesh(new THREE.CircleGeometry(2.6, 14), new THREE.MeshBasicMaterial({ color: 0xe8ecdf, fog: false, depthWrite: false, depthTest: false }));
  moon.position.set(...moonAt).setLength(RADIUS - 4);
  moon.lookAt(0, 0, 0);
  const sky = new THREE.Group().add(dome, moon);
  // Drawn first and centred on whoever is looking, so it is always infinitely far away.
  for (const [i, mesh] of [dome, moon].entries()) {
    mesh.frustumCulled = false;
    mesh.renderOrder = -2 + i;
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      mesh.matrixWorld.compose(mesh.position, mesh.quaternion, mesh.scale);
      const { elements } = mesh.matrixWorld;
      elements[12] += camera.matrixWorld.elements[12];
      elements[13] += camera.matrixWorld.elements[13];
      elements[14] += camera.matrixWorld.elements[14];
      mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    };
  }
  world.group.add(sky);

  scene.fog.color.setHex(tint.haze);
  scene.background.setHex(tint.haze);
  scene.fog.density = fog;
  const moonlight = new THREE.DirectionalLight(tint.moon, 0.5 * strength);
  moonlight.position.set(...moonAt);
  world.group.add(moonlight, new THREE.HemisphereLight(tint.sky, tint.ground, 0.55 * strength));
  world.outdoorSkyFill = 0.12;
}

/** Ground reaching `margin` metres past the edges of the map. */
export function farGround(kit, name, y = 0, margin = 50, fromRow = 0) {
  const { rows, cols } = kit.level;
  const width = cols * CELL, depth = rows * CELL, start = fromRow * CELL;
  const material = surface(name);
  kit.sheet(width + margin * 2, margin, material, width / 2, y, depth + margin / 2);
  if (!fromRow) kit.sheet(width + margin * 2, margin, material, width / 2, y, -margin / 2);
  for (const x of [-margin / 2, width + margin / 2]) kit.sheet(margin, depth - start, material, x, y, (depth + start) / 2);
}
