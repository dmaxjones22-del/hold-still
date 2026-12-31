import * as THREE from 'three';
import {
  cleanCharmId, pickCharmForSpot, spawnCharmPickup as registerPickup, disposeCharmPickups,
} from './charms.js';
import { listCharmSpots, spawnCharm as placeCharmSpot } from './charmSpots.js';

/** Placeholder pickup: small token + subtle glint. Max will replace the mesh. */
export function buildCharmPickupMesh(id) {
  const g = new THREE.Group();
  g.name = `charm:${id}`;
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({
      color: 0xc9b48a,
      metalness: 0.45,
      roughness: 0.35,
      emissive: 0x3a2a10,
      emissiveIntensity: 0.35,
    }),
  );
  const glint = new THREE.PointLight(0xffe6a8, 0.45, 1.6, 2);
  glint.position.set(0, 0.08, 0);
  g.add(body, glint);
  g.userData.charmId = id;
  g.userData.glint = glint;
  return g;
}

/**
 * Dusk Cloak: a cape draped over the back, hung from the shoulder line.
 * Survivor rig (metres): shoulders (ArmL/ArmR) at y 1.405, neck at 1.48,
 * back surface near z -0.12. The cape top sits just below the shoulders.
 */
export const DUSK_CLOAK_SHOULDER_Y = 1.37;
export function attachDuskCloak(root) {
  if (!root || root.userData.duskCloak) return;
  const height = 0.84;
  // Half cylinder over the back only (theta PI is -Z), slightly flattened front-to-back.
  const geometry = new THREE.CylinderGeometry(
    0.2, 0.32, height, 16, 1, true,
    Math.PI * 0.5, Math.PI,
  );
  geometry.scale(1, 1, 0.8);
  const cloak = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x2c2438,
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  cloak.name = 'duskCloak';
  cloak.position.set(0, DUSK_CLOAK_SHOULDER_Y - height / 2, -0.02);
  root.add(cloak);
  root.userData.duskCloak = cloak;
}

export function tickCharmGlint(pickups, seconds) {
  for (const p of pickups ?? []) {
    const light = p.mesh?.userData?.glint;
    if (!light) continue;
    light.intensity = 0.28 + Math.sin(seconds * 3.2 + (p.phase ?? 0)) * 0.18;
    if (p.mesh) p.mesh.rotation.y = seconds * 0.7;
  }
}

export function spawnCharmPickup(game, opts) {
  const id = cleanCharmId(opts?.charmId);
  if (!id) return null;
  const mesh = opts.mesh ?? buildCharmPickupMesh(id);
  if (Number.isFinite((opts.x ?? 0) + (opts.z ?? 0))) mesh.position?.set?.(opts.x, opts.y ?? 0.12, opts.z);
  game?.scene?.add?.(mesh);
  return registerPickup(game, { ...opts, charmId: id, mesh });
}

function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function runRisk(game) {
  const settings = game.coop?.settings ?? {};
  const chance = settings.wildcardChance ?? (game.wildcardChance <= 1 ? (game.wildcardChance ?? 0.35) * 100 : game.wildcardChance) ?? 35;
  return Math.min(1, ((settings.wildcardMax ?? game.wildcardMax ?? 1) / 3) * 0.5 + (chance / 100) * 0.5);
}

function forceCharmFromUrl() {
  try {
    if (typeof location === 'undefined') return null;
    return cleanCharmId(new URLSearchParams(location.search).get('forceCharm'));
  } catch {
    return null;
  }
}

export function spawnCharmPickups(game, { seed = null } = {}) {
  disposeCharmPickups(game);
  const level = game?.level;
  if (!level) return [];
  const rng = seed == null ? Math.random : seededRng(seed ^ 0x9e3779b9);
  const risk = runRisk(game);
  const spots = [...(listCharmSpots(level) ?? [])].sort((a, b) => (b.difficulty ?? 0) - (a.difficulty ?? 0));
  if (!spots.length) return game.charmPickups ?? [];

  const count = rng() < 0.4 + risk * 0.4 ? 2 : 1;
  const forced = forceCharmFromUrl();
  const used = new Set();
  for (let i = 0; i < count; i++) {
    const pool = spots.filter((s) => !used.has(`${s.x.toFixed(1)},${s.z.toFixed(1)}`));
    const hard = pool.filter((s) => (s.difficulty ?? 0) >= 0.45);
    const pickFrom = (i === 0 && hard.length ? hard : pool);
    if (!pickFrom.length) break;
    const spot = pickFrom[Math.floor(rng() * Math.min(8, pickFrom.length))];
    used.add(`${spot.x.toFixed(1)},${spot.z.toFixed(1)}`);
    const placed = placeCharmSpot(spot);
    if (!placed) continue;
    const charmId = pickCharmForSpot({
      difficulty: placed.difficulty ?? spot.difficulty ?? 0.4,
      risk,
      rng,
      forceId: i === 0 ? forced : null,
    });
    const pickup = spawnCharmPickup(game, {
      ...placed,
      charmId,
      kind: placed.kind ?? spot.kind,
      containerIndex: spot.container?.index ?? placed.container?.index,
    });
    const inBox = (placed.kind ?? spot.kind) === 'container' || spot.container || placed.container;
    if (pickup && inBox) {
      pickup.pendingSearch = true;
      pickup.containerIndex = spot.container?.index ?? placed.container?.index;
      if (pickup.mesh) pickup.mesh.visible = false;
    }
  }
  return game.charmPickups ?? [];
}

export { disposeCharmPickups };
