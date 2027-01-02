// What the placed items do to the building: salt lines, warmth, wiped scent, smoke, and doorways that are taped or wedged.
//
// The items themselves live in ActiveItems, which already keeps co-op players in step. This module answers questions about
// them for the monsters, and draws them. Only the host or a solo game lets them act on anything.
import * as THREE from 'three';
import {
  CANDLE_SECONDS, FRESHENER_RANGE, FRESHENER_SECONDS, SALT_LINE_RANGE, SALT_LINE_SECONDS,
  SMOKE_RANGE, SMOKE_SECONDS, TAPE_SECONDS, WEDGE_SECONDS,
} from './inventory.js';
import { CELL } from './level.js';
import { applyThrownHit, cooldownStunScale } from './monsters/hits.js';

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Seconds a taped vent stays shut. Doorways are under more strain. */
const VENT_SECONDS = 120;

/** How long each placed item stays, in seconds. */
export const PLACED_SECONDS = {
  salt: SALT_LINE_SECONDS, soulcandle: CANDLE_SECONDS, airfreshener: FRESHENER_SECONDS, smokebomb: SMOKE_SECONDS,
  ducttape: TAPE_SECONDS, crowbar: WEDGE_SECONDS,
};
/** Seconds of a monster leaning on it before it gives. */
const BARRIER_STRENGTH = { ducttape: 6, crowbar: 9 };
const CLOUD_RANGE = { airfreshener: FRESHENER_RANGE, smokebomb: SMOKE_RANGE };
/** Warmth at the source, and how far it reaches. */
const HEAT = { flare: [1, 5], soulcandle: [0.9, 4.5], worklamp: [0.55, 4] };
const CONFUSED_SECONDS = { main: 3.5, stray: 5 };
/** Things that don't breathe, see or follow, so a cloud means nothing to them. */
const UNCONFUSED = new Set(['rot', 'still', 'taxidermist', 'hunger']);

const fade = (item, seconds, over = 2) => Math.max(0, Math.min(1, (seconds - item.elapsed) / over));

export class WorldEffects {
  constructor(game) {
    this.game = game;
  }

  placed(kind) {
    return (this.game.activeItems?.active ?? []).filter((item) => item.kind === kind && item.landed && !item.spent);
  }

  // ---------------------------------------------------------------- questions monsters ask

  /** Warmth from things in the building, 0 for none and about 1 beside a flame. */
  heatAt(place) {
    const { world, activeItems } = this.game;
    let heat = 0;
    const add = (at, strength, range) => { heat = Math.max(heat, strength * (1 - between(at, place) / range)); };
    for (const item of activeItems?.active ?? []) {
      const entry = HEAT[item.kind];
      if (entry && item.landed) add(item.mesh.position, ...entry);
    }
    if (world?.powered && world.generator) add(world.generator, 0.7, 3);
    for (const { light, kind } of world?.atmosphereLights ?? []) if (kind === 'fire') add(light.position, 0.9, 5);
    return heat;
  }

  /** The same, counting what this survivor carries. */
  heatOf(survivor) {
    return Math.max(this.heatAt(survivor), (survivor.handWarmFor ?? 0) > 0 ? 1 : 0) * (survivor.perkMods?.heatHelpMul ?? 1);
  }

  saltNear(place, range = SALT_LINE_RANGE) {
    return this.placed('salt').some((item) => between(item.mesh.position, place) < range);
  }

  /** True if a salt line lies anywhere on the way. */
  spiritBlockedBySalt(from, to) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = dx * dx + dz * dz || 1;
    return this.placed('salt').some(({ mesh: { position } }) => {
      const t = Math.max(0, Math.min(1, ((position.x - from.x) * dx + (position.z - from.z) * dz) / length));
      return Math.hypot(from.x + dx * t - position.x, from.z + dz * t - position.z) < SALT_LINE_RANGE;
    });
  }

  scentWipedAt(place) {
    return Object.entries(CLOUD_RANGE).some(([kind, range]) => this.placed(kind).some((item) => between(item.mesh.position, place) < range));
  }

  ventSealedAt(place, range = 5) {
    return this.placed('ducttape').some((item) => item.vent && between(item.mesh.position, place) < range);
  }

  // ---------------------------------------------------------------- the monsters' step

  /** Shuts taped doorways and thickens the smoke, for monsters only. Survivors duck under the tape. */
  beginThreatStep(survivors) {
    const { level } = this.game;
    const barriers = (this.game.activeItems?.active ?? []).filter((item) => BARRIER_STRENGTH[item.kind] && !item.vent && item.landed);
    level.barred = barriers.length ? new Set(barriers.map((item) => level.cellAt(item.mesh.position.x, item.mesh.position.z))) : null;
    level.smoke = [
      ...this.placed('smokebomb').map(({ mesh: { position } }) => ({ x: position.x, z: position.z, r: SMOKE_RANGE * 0.85 })),
      ...survivors.filter((s) => s.sheetFor > 0 && s.isStill).map((s) => ({ x: s.x, z: s.z, r: 0.9 })),
    ];
  }

  endThreatStep() {
    this.game.level.barred = null;
    this.game.level.smoke = null;
  }

  // ---------------------------------------------------------------- per frame

  /** Host or solo: wears barriers down, confuses what is in a cloud, and runs what teammates are wearing. */
  update(dt) {
    const { game } = this;
    if (game.coop?.active && !game.coop.isHost) return;
    const threats = game.threats?.() ?? [];
    for (const item of game.activeItems.active) {
      if (!item.landed) continue;
      if (BARRIER_STRENGTH[item.kind] && !item.vent) this.wear(item, threats, dt);
      const range = CLOUD_RANGE[item.kind];
      if (range) for (const threat of threats) this.confuse(item, threat, range);
    }
    for (const threat of threats) {
      if (!((threat.confusedFor ?? 0) > 0)) continue;
      threat.confusedFor -= dt;
      threat.heading += Math.sin(threat.confusedFor * 5) * dt * 2.5;
    }
    for (const remote of game.coop?.remotes?.values() ?? []) {
      remote.handWarmFor = Math.max(0, remote.handWarmFor - dt);
      remote.sheetFor = Math.max(0, remote.sheetFor - dt * (remote.isStill ? 1 : 3));
      remote.medicRegenFor = Math.max(0, (remote.medicRegenFor ?? 0) - dt);
      if (!(remote.mirrorFor > 0)) continue;
      remote.mirrorFor = Math.max(0, remote.mirrorFor - dt);
      for (const threat of threats) if (threat.mirrorFromAnyone) threat.onMirror(remote, dt);
    }
  }

  wear(item, threats, dt) {
    const pushing = threats.some((threat) => !threat.throughWalls && !threat.bodiless && threat.state !== 'stunned'
      && between(threat, item.mesh.position) < CELL * 0.5 + 0.9);
    if (!pushing) return;
    item.worn = (item.worn ?? 0) + dt;
    if (item.worn < BARRIER_STRENGTH[item.kind]) {
      if (Math.floor(item.worn) !== Math.floor(item.worn - dt)) {
        this.game.audio.burst({ at: item.mesh.position, duration: 0.25, freq: 500, sweepTo: 250, type: 'bandpass', gain: 2.2, echo: 0.5 });
      }
      return;
    }
    item.elapsed = Infinity;
    this.game.audio.burst({ at: item.mesh.position, duration: 0.35, freq: 900, sweepTo: 160, gain: 4, echo: 0.8 });
  }

  /** Once per cloud: it stands choking, and has lost whoever it was after. */
  confuse(item, threat, range) {
    item.confused ??= new Set();
    if (item.confused.has(threat) || threat.banished || threat.bodiless || UNCONFUSED.has(threat.kind)) return;
    if (threat.surface && threat.surface !== 'floor') return;
    if (between(threat, item.mesh.position) > range) return;
    item.confused.add(threat);
    if (threat.kind === 'sleeper' && threat.state === 'asleep') return;
    const seconds = CONFUSED_SECONDS[threat.wildcard ? 'stray' : 'main'] * cooldownStunScale(threat, this.game);
    applyThrownHit(threat, item.kind, seconds, { at: item.mesh.position, game: this.game });
    if ('goal' in threat) threat.goal = null;
    threat.confusedFor = seconds;
  }
}

// ---------------------------------------------------------------- how placed items look

const flat = (color, opacity) => new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 });
const vapour = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

function saltPatch() {
  const patch = new THREE.Group();
  const grains = new THREE.InstancedMesh(new THREE.CircleGeometry(0.16, 7), flat(0xe6e2d6, 0.9), 46);
  const placer = new THREE.Object3D();
  placer.rotation.x = -Math.PI / 2;
  for (let i = 0; i < grains.count; i++) {
    // A thick ring with a scatter inside, so the edge that can't be crossed is easy to read.
    const angle = (i / grains.count) * Math.PI * 2 * 3;
    const radius = i % 3 ? SALT_LINE_RANGE - 0.12 + Math.random() * 0.2 : Math.random() * SALT_LINE_RANGE;
    placer.position.set(Math.cos(angle) * radius, 0.02 + i * 0.0003, Math.sin(angle) * radius);
    placer.scale.setScalar(0.45 + Math.random() * 0.8);
    placer.updateMatrix();
    grains.setMatrixAt(i, placer.matrix);
  }
  patch.add(grains);
  return patch;
}

function cloud(color, range, opacity) {
  const group = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(range * (0.22 + Math.random() * 0.16), 1), vapour(color, opacity));
    const angle = i * 2.4;
    const out = range * 0.75 * Math.sqrt((i + 0.5) / 16);
    puff.position.set(Math.cos(angle) * out, 0.5 + Math.random() * 1.5, Math.sin(angle) * out);
    group.add(puff);
  }
  return group;
}

function tapeStrips() {
  const group = new THREE.Group();
  const tape = new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide });
  for (const [y, tilt] of [[0.5, 0.12], [0.95, -0.1], [1.4, 0.2], [1.1, -0.42], [0.8, 0.45], [1.85, -0.05]]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.09), tape);
    strip.position.y = y;
    strip.rotation.z = tilt;
    group.add(strip);
  }
  return group;
}

function wedge() {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x7a1f18, roughness: 0.5, metalness: 0.5 }));
  bar.position.y = 1;
  bar.rotation.z = 0.3;
  return bar;
}

function drapedSheet() {
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 2.1, 6, 6), new THREE.MeshStandardMaterial({ color: 0xaaa496, roughness: 1, side: THREE.DoubleSide }));
  const { position } = sheet.geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(position.getX(i) * 9) * 0.05);
  sheet.geometry.computeVertexNormals();
  sheet.position.y = 1.25;
  return sheet;
}

const DRESS = {
  salt: saltPatch,
  airfreshener: () => cloud(0xa8d8c4, FRESHENER_RANGE, 0.05),
  smokebomb: () => cloud(0x8a8c8a, SMOKE_RANGE, 0.3),
  ducttape: tapeStrips,
  crowbar: wedge,
  sheet: drapedSheet,
};
/** Kinds whose pickup is still there once they are placed. */
const KEEPS_PICKUP = new Set(['soulcandle', 'airfreshener', 'smokebomb']);

/** Swaps a placed item's pickup for what it looks like in use. */
export function dressPlaced(item) {
  if (item.dressed || !item.landed || !DRESS[item.kind]) return;
  const pickup = [...item.mesh.children];
  item.dressed = DRESS[item.kind]();
  if (!KEEPS_PICKUP.has(item.kind)) for (const child of pickup) child.visible = false;
  if (item.yaw != null) item.mesh.rotation.y = item.yaw;
  item.mesh.add(item.dressed);
}

/** Runs one placed item. Returns true once it is used up, or undefined if it isn't one of these. */
export function runPlaced(item, game, light) {
  if (item.kind === 'sheet') return false; // stays for good
  if (PLACED_SECONDS[item.kind] === undefined) return undefined;
  const burns = item.kind === 'soulcandle' ? game.perkMods?.soulCandleDurationMul ?? 1 : 1;
  const seconds = item.vent ? VENT_SECONDS : PLACED_SECONDS[item.kind] * burns;
  dressPlaced(item);
  const left = fade(item, seconds);
  if (item.kind === 'soulcandle') {
    if (light) light.intensity = (7 + Math.sin(item.elapsed * 13) * 0.6 + Math.random() * 0.5) * left;
  } else if (CLOUD_RANGE[item.kind]) {
    const thick = Math.min(1, item.elapsed / 0.8) * left;
    const opacity = item.kind === 'smokebomb' ? 0.3 : 0.05;
    item.dressed.children.forEach((puff, i) => {
      puff.material.opacity = opacity * thick;
      puff.scale.setScalar(0.4 + thick * 0.6 + Math.sin(item.elapsed * 0.7 + i) * 0.08);
    });
  }
  return item.elapsed >= seconds;
}
