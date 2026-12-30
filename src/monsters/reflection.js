// The Reflection — Stray. Lives in mirrors, windows, and puddles. Stares back until it swaps with you.
// Wildcard-only. Banish: cover or break enough reflective surfaces (Old Sheet, crowbar, …).
import { Walker, between, isWatched, pick, rand } from './common.js';
import { SIDES } from '../level.js';
import { cry } from './sounds.js';

const STUN_SECONDS = 3;
const OPENING = 4;
const NEAR_SURFACE = 3.2;
const SURFACE_ACTION_RANGE = 2.4;
const STARE_FACE_SLACK = 0.6;
export const REFLECTION_STARE_SECONDS = 4;
export const REFLECTION_BANISH_SURFACES = 2;

export class Reflection extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      mirror: ['Something stepped out of the glass', 'Do not stare at your reflection. Cover or break the surfaces it hides in.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.stunFor = STUN_SECONDS;
    this.banished = false;
    this.banishProgress = 0;
    this.surfaces = this.buildSurfaces();
    this.activeSurface = null;
    this.stareFor = 0;
    this.stareTarget = null;
    this.notice = null;
    this.rippleIn = rand(1.2, 2.4);
    this.enter('watch');
  }

  applyWildcardScale(scale) {
    this._stareMul = scale?.stareRate ?? 1;
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    this.stareFor = 0;
  }

  hear() {}

  isInEarshot() { return false; }

  isComingFor(player) {
    return Boolean(player && this.stareTarget === player && this.stareFor > REFLECTION_STARE_SECONDS * 0.45);
  }

  buildSurfaces() {
    const seen = new Set();
    const surfaces = [];
    const key = (x, z) => `${Math.round(x * 10)}|${Math.round(z * 10)}`;
    const add = (x, z, nx, nz, kind = 'mirror') => {
      const k = key(x, z);
      if (seen.has(k)) return;
      seen.add(k);
      surfaces.push({ x, z, nx, nz, kind, covered: false, broken: false });
    };

    for (const marker of this.game?.world?.mirrors ?? []) {
      add(marker.x, marker.z, marker.nx ?? 0, marker.nz ?? 1, 'mirror');
    }
    for (const marker of this.game?.world?.reflective ?? []) {
      add(marker.x, marker.z, marker.nx ?? 0, marker.nz ?? 1, marker.kind ?? 'glass');
    }

    for (const cell of this.level.floor) {
      let nx = 0;
      let nz = 0;
      let againstWall = false;
      for (const [dr, dc] of SIDES) {
        const neighbor = this.level.at(cell.row + dr, cell.col + dc);
        if (neighbor && this.level.blocksMovement(neighbor)) {
          nx = -dc;
          nz = -dr;
          againstWall = true;
          break;
        }
      }
      if (againstWall) {
        add(cell.x + nx * 0.48, cell.z + nz * 0.48, nx, nz, 'mirror');
      }
      const floorY = this.level.heightAt(cell.x, cell.z);
      const puddle = cell.char === ',' || floorY < -0.08;
      if (puddle) add(cell.x, cell.z, 0, 1, 'puddle');
    }

    if (!surfaces.length) {
      const start = this.level.find('S')[0];
      const fallback = this.level.floor.filter((c) => between(c, start) > 6);
      const cell = pick(fallback.length ? fallback : this.level.floor);
      add(cell.x, cell.z, 0, 1, 'mirror');
    }
    return surfaces.slice(0, 14);
  }

  activeSurfaces() {
    return this.surfaces.filter((s) => !s.covered && !s.broken);
  }

  surfaceNear(at, range = SURFACE_ACTION_RANGE) {
    if (!at) return null;
    let best = null;
    let dist = range;
    for (const surface of this.surfaces) {
      if (surface.covered || surface.broken) continue;
      const d = between(at, surface);
      if (d < dist) {
        dist = d;
        best = surface;
      }
    }
    return best;
  }

  refreshBanishProgress() {
    const handled = this.surfaces.filter((s) => s.covered || s.broken).length;
    const need = Math.min(REFLECTION_BANISH_SURFACES, this.surfaces.length || REFLECTION_BANISH_SURFACES);
    this.banishProgress = Math.min(1, handled / need);
    if (handled >= need || this.activeSurfaces().length === 0) {
      cry(this, 'reflectionRipple', 1.1);
      this.game?.banishWildcard?.('reflection');
      return true;
    }
    return false;
  }

  coverSurface(at) {
    if (this.banished || !at) return false;
    const surface = this.surfaceNear(at);
    if (!surface) return false;
    surface.covered = true;
    cry(this, 'reflectionRipple', 0.7);
    return this.refreshBanishProgress();
  }

  breakSurface(at) {
    if (this.banished || !at) return false;
    const surface = this.surfaceNear(at);
    if (!surface) return false;
    surface.broken = true;
    cry(this, 'reflectionRipple', 0.95);
    return this.refreshBanishProgress();
  }

  nearestSurfaceTo(player) {
    if (!player) return null;
    let best = null;
    let dist = NEAR_SURFACE;
    for (const surface of this.activeSurfaces()) {
      const d = between(player, surface);
      if (d < dist) {
        dist = d;
        best = surface;
      }
    }
    return best;
  }

  isFacingReflection(player, surface) {
    if (!player || !surface) return false;
    if (between(player, surface) > NEAR_SURFACE) return false;
    const dx = surface.x - player.x;
    const dz = surface.z - player.z;
    const yaw = player.yaw ?? player.rotation?.y ?? 0;
    const toSurface = Math.atan2(dx, dz);
    let diff = Math.abs(Math.atan2(Math.sin(toSurface - yaw), Math.cos(toSurface - yaw)));
    if (diff > Math.PI) diff = (Math.PI * 2) - diff;
    if (diff > STARE_FACE_SLACK) return false;
    if (surface.kind === 'puddle') return diff < STARE_FACE_SLACK * 0.85;
    const dot = (dx / (Math.hypot(dx, dz) || 1)) * surface.nx + (dz / (Math.hypot(dx, dz) || 1)) * surface.nz;
    return dot > 0.15;
  }

  canShowReflection(player, surface) {
    if (!player?.camera || !surface) return false;
    if (!this.isFacingReflection(player, surface)) return false;
    const ghost = { x: surface.x, z: surface.z, centreHeight: 1.3 };
    return isWatched(player.camera, this.level, ghost, { slack: 0.14, range: NEAR_SURFACE + 1 });
  }

  update(dt, player, party = null) {
    if (this.banished) {
      if (this.model?.root) this.model.root.visible = false;
      return;
    }
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('watch');
      this.animate(dt, focus);
      return;
    }

    const surface = this.nearestSurfaceTo(focus);
    this.activeSurface = surface;
    if (surface) {
      this.x = surface.x + surface.nx * 0.08;
      this.z = surface.z + surface.nz * 0.08;
      this.heading = Math.atan2(-surface.nx, -surface.nz);
    }

    const staring = surface && this.isFacingReflection(focus, surface);
    const stareMul = this._stareMul ?? 1;
    if (this.alive > OPENING && staring && !focus.locker) {
      this.stareTarget = focus;
      this.stareFor += dt * stareMul;
      this.rippleIn -= dt;
      if (this.rippleIn <= 0) {
        this.rippleIn = rand(1.1, 2.2);
        cry(this, 'reflectionRipple', 0.35 + Math.min(1, this.stareFor / REFLECTION_STARE_SECONDS) * 0.5);
      }
      if (!this.notice && this.stareFor > 1.2) this.notice = 'Your reflection is holding too long.';
      if (this.stareFor >= REFLECTION_STARE_SECONDS) {
        if (focus.id != null && this.onCatchRemote) this.onCatchRemote(focus.id, 'mirror');
        else this.onCatch('mirror');
        return;
      }
    } else {
      this.stareFor = Math.max(0, this.stareFor - dt * 2.2);
      if (this.stareFor <= 0) this.stareTarget = null;
    }

    if (this.game?.look) {
      this.game.look.reflectionStare = Math.min(1, this.stareFor / REFLECTION_STARE_SECONDS);
    }

    this.animate(dt, focus);
  }

  animate(dt, player) {
    const surface = this.activeSurface;
    const visible = Boolean(surface && player && this.canShowReflection(player, surface));
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.root.visible = visible;
    this.model.opacity = visible ? 0.55 + Math.min(0.4, this.stareFor / REFLECTION_STARE_SECONDS) : 0;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: visible ? 0.7 : 0,
      jaw: Math.min(0.6, this.stareFor / REFLECTION_STARE_SECONDS),
      stunned: this.state === 'stunned' ? 1 : 0,
      reflection: visible ? 1 : 0,
    });
  }
}