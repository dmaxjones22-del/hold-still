// Silent co-op pings. They mark a place for teammates and never enter the noise system.
import * as THREE from 'three';

export const SIGNAL_KINDS = Object.freeze(['monster', 'freeze', 'come']);
export const SIGNAL_SECONDS = 4.2;
export const SIGNAL_RANGE = 18;
export const SIGNAL_COOLDOWN_MS = 700;
export const MAX_SIGNALS = 12;

const LABELS = {
  monster: 'Monster',
  freeze: 'Hold',
  come: 'Come',
};

const COLOURS = {
  monster: '#c45a3a',
  freeze: '#d9d2c0',
  come: '#e79a37',
};

export const isSignalKind = (kind) => SIGNAL_KINDS.includes(kind);
export const signalLabel = (kind) => LABELS[kind] ?? 'Ping';

/**
 * Walk the look ray until a wall, the range limit, or a downward glance meets the floor.
 * Hosts recompute this from the sender's pose so a client cannot plant a marker across the map.
 */
/** Keep a plan point on a real floor. A stair point stays on the storey it belongs to. */
export function floorPoint(place, from, level) {
  if (!place || !Number.isFinite(place.x) || !Number.isFinite(place.z)) return null;
  const cell = level.cellAt?.(place.x, place.z);
  if (!cell || level.blocksMovement?.(cell)) return null;
  if (!level.storeys || !from || level.storeyOf(place.x) === level.storeyOf(from.x)) return { x: place.x, z: place.z };
  // Looking through a hole can land on the floor below. A stair hit is kept on the half the sender is standing on
  // only when the other half is the same step; otherwise the marker stays on the floor the ray actually reached.
  if (level.canSee?.(from.x, from.z, place.x, place.z)) return { x: place.x, z: place.z };
  const shared = level.toward?.(place, from);
  if (shared && level.storeyOf(shared.x) === level.storeyOf(from.x) && !level.blocksMovement?.(level.cellAt(shared.x, shared.z))) {
    return { x: shared.x, z: shared.z };
  }
  return null;
}

export function aimPoint({ x, z, yaw = 0, pitch = 0, eye = 1.65 }, level, range = SIGNAL_RANGE) {
  const dirX = -Math.sin(yaw) * Math.cos(pitch);
  const dirZ = -Math.cos(yaw) * Math.cos(pitch);
  const dirY = Math.sin(pitch);
  const step = 0.35;
  const from = { x, z };
  let last = { x, z };
  for (let d = step; d <= range; d += step) {
    const px = x + dirX * d;
    const pz = z + dirZ * d;
    const py = eye + dirY * d;
    const floor = level.heightAt(px, pz);
    const landed = floorPoint({ x: px, z: pz }, from, level);
    if (!landed) return last;
    if (py <= floor + 0.12) return landed;
    if (!level.canSee(x, z, px, pz) || level.blocksMovement?.(level.cellAt(px, pz))) {
      return last;
    }
    last = landed;
  }
  return last;
}

export function clampSignalPlace(place, from, level, maxDist = SIGNAL_RANGE + 2) {
  if (!place || !Number.isFinite(place.x) || !Number.isFinite(place.z)) return null;
  const landed = floorPoint(place, from, level);
  if (!landed) return { x: from.x, z: from.z };
  const dist = level.gap?.(from, landed) ?? Math.hypot(landed.x - from.x, landed.z - from.z);
  if (dist > maxDist) return { x: from.x, z: from.z };
  return landed;
}

function makeMarker(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = COLOURS[kind] ?? COLOURS.come;
  ctx.fillStyle = 'rgba(8,8,6,0.45)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(110, 64);
  ctx.lineTo(64, 110);
  ctx.lineTo(18, 64);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLOURS[kind] ?? COLOURS.come;
  ctx.font = '600 22px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(LABELS[kind] ?? '', 64, 66);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: false, opacity: 0.82,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.55, 0.55, 1);
  sprite.renderOrder = 8;
  return sprite;
}

export class SignalBoard {
  constructor(scene) {
    this.scene = scene;
    this.signals = [];
    this.nextId = 1;
    this.readyAt = new Map();
    this.viewerId = null;
    this.group = new THREE.Group();
    this.group.name = 'coop-signals';
    scene?.add(this.group);
  }

  reset() {
    for (const signal of this.signals) this.#dispose(signal);
    this.signals = [];
    this.readyAt.clear();
  }

  /** Markers stay on the board for sync, and only teammates see them. */
  setViewer(id) {
    this.viewerId = id ?? null;
    for (const signal of this.signals) this.#showForViewer(signal);
  }

  canSend(fromId, now = performance.now()) {
    return now >= (this.readyAt.get(fromId) ?? 0);
  }

  markSent(fromId, now = performance.now()) {
    this.readyAt.set(fromId, now + SIGNAL_COOLDOWN_MS);
  }

  add({ from, kind, x, z, name = '', seconds = SIGNAL_SECONDS }) {
    if (!isSignalKind(kind) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const signal = {
      id: this.nextId++,
      from,
      kind,
      x,
      z,
      name: String(name).slice(0, 18),
      left: seconds,
      mesh: null,
    };
    if (this.scene && typeof document !== 'undefined') {
      signal.mesh = makeMarker(kind);
      this.group.add(signal.mesh);
    }
    this.signals.push(signal);
    while (this.signals.length > MAX_SIGNALS) this.#dispose(this.signals.shift());
    this.#place(signal);
    this.#showForViewer(signal);
    return signal;
  }

  tick(dt, level) {
    for (let i = this.signals.length - 1; i >= 0; i--) {
      const signal = this.signals[i];
      signal.left -= dt;
      if (signal.left <= 0) {
        this.#dispose(signal);
        this.signals.splice(i, 1);
        continue;
      }
      this.#place(signal, level);
      if (signal.mesh) {
        const fade = Math.min(1, signal.left / 0.8);
        signal.mesh.material.opacity = 0.28 + 0.54 * fade;
      }
    }
  }

  snapshot() {
    return this.signals.map(({ id, from, kind, x, z, name, left }) => ({
      id, from, kind, x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000, name, left: Math.round(left * 100) / 100,
    }));
  }

  apply(list, level) {
    const incoming = Array.isArray(list) ? list : [];
    const keep = new Set(incoming.map((row) => row.id));
    for (let i = this.signals.length - 1; i >= 0; i--) {
      if (!keep.has(this.signals[i].id)) {
        this.#dispose(this.signals[i]);
        this.signals.splice(i, 1);
      }
    }
    for (const row of incoming) {
      if (!isSignalKind(row.kind)) continue;
      let signal = this.signals.find((s) => s.id === row.id);
      if (!signal) {
        signal = {
          id: row.id,
          from: row.from,
          kind: row.kind,
          x: row.x,
          z: row.z,
          name: row.name ?? '',
          left: row.left,
          mesh: null,
        };
        if (this.scene && typeof document !== 'undefined') {
          signal.mesh = makeMarker(row.kind);
          this.group.add(signal.mesh);
        }
        this.signals.push(signal);
        this.nextId = Math.max(this.nextId, (row.id ?? 0) + 1);
      } else {
        signal.x = row.x;
        signal.z = row.z;
        signal.left = row.left;
        signal.kind = row.kind;
        signal.name = row.name ?? signal.name;
      }
      this.#place(signal, level);
      this.#showForViewer(signal);
    }
  }

  #showForViewer(signal) {
    if (signal.mesh) signal.mesh.visible = this.viewerId == null || signal.from !== this.viewerId;
  }

  #place(signal, level) {
    if (!signal.mesh) return;
    const y = (level?.heightAt?.(signal.x, signal.z) ?? 0) + 1.35;
    signal.mesh.position.set(signal.x, y, signal.z);
  }

  #dispose(signal) {
    if (!signal?.mesh) return;
    signal.mesh.material.map?.dispose();
    signal.mesh.material.dispose();
    signal.mesh.removeFromParent();
    signal.mesh = null;
  }
}
