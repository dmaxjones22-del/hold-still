// The Hunger — creeping wet growth from seed points. Feed it thrown items to make it dormant;
// starve it and it spreads faster and reaches for you. Wildcard-only in normal play.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';
import { isMissionItem } from '../inventory.js';

const TICK = 0.45;
export const FEEDABLE = new Set([
  'bottle', 'battery', 'adrenaline', 'soundgrenade', 'musicbox', 'flare', 'snare', 'salts', 'mirror', 'worklamp',
  'salt', 'soulcandle', 'airfreshener', 'smokebomb',
]);
export const feedValue = (kind) => ({
  bottle: 8, battery: 10, adrenaline: 11,
  soundgrenade: 16, musicbox: 16, flare: 12, snare: 14, salts: 10, mirror: 11, worklamp: 14,
  // These have several uses, and each one feeds it.
  salt: 4, soulcandle: 6, airfreshener: 4, smokebomb: 6,
}[kind] ?? 0);

/** Total feed value needed to wither it away (~4–6 items). */
export const HUNGER_BANISH_FEED = 30;
const LETHAL_EXPOSURE = 3.5;
const PROTECTED_SPOIL = new Set(['fuse', 'keycard', 'radio', 'note']);

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const keyOf = (cell) => `${cell.row},${cell.col}`;

export class Hunger extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      rot: ['The Hunger took you', 'It seeps. Feed it scrap to buy time, and never stand in it while it starves.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.seed = (Math.random() * 1e9) | 0;
    this.ticks = 0;
    this.accum = 0;
    this.sated = 0;
    this.hunger = 1;
    this.infected = new Set();
    this.spoiled = new Set();
    this.exposure = new WeakMap();
    this.promptNear = false;
    this.notice = null;
    this.hint = null;
    this.goal = null;
    this.feedTotal = 0;
    this.banishProgress = 0;
    this.banished = false;
    this.enter('seep');
    this.plantSeeds();
  }

  applyWildcardScale(scale = this.scale) {
    this._tickChance = scale?.tickChance ?? 0.35;
    this._seedCount = scale?.seeds ?? 2;
    this.plantSeeds();
  }

  plantSeeds() {
    this.infected.clear();
    const rng = mulberry32(this.seed);
    const floor = this.level.floor;
    const count = this._seedCount ?? (this.wildcard ? 2 : 3);
    const picks = [];
    for (let i = 0; i < count && picks.length < count; i++) {
      const cell = floor[Math.floor(rng() * floor.length)];
      if (cell && !this.infected.has(keyOf(cell))) {
        this.infected.add(keyOf(cell));
        picks.push(cell);
      }
    }
    if (picks[0]) Object.assign(this, { x: picks[0].x, z: picks[0].z });
  }

  rebuild(ticks) {
    this.infected.clear();
    this.plantSeeds();
    this.ticks = 0;
    const target = Math.max(0, ticks | 0);
    while (this.ticks < target) this.spreadOnce();
  }

  stun() {}
  deafen() {}
  isInEarshot() { return false; }
  isComingFor(player) {
    return this.sated <= 0 && this.distanceTo(player) < 6 && this.touches(player);
  }

  cellInfected(x, z) {
    const cell = this.level.cellAt(x, z);
    return cell ? this.infected.has(keyOf(cell)) : false;
  }

  touches(body) {
    return this.cellInfected(body.x, body.z);
  }

  feed(kind, x, z) {
    if (this.banished) return false;
    if (!FEEDABLE.has(kind) || !this.cellInfected(x, z)) return false;
    const value = feedValue(kind) * (this.wildcard ? 0.85 : 1);
    if (!value) return false;
    this.sated = Math.max(this.sated, value);
    this.hunger = Math.max(0, this.hunger - value / 20);
    this.feedTotal += value;
    const need = (this._banishFeed ?? HUNGER_BANISH_FEED) * (this.wildcard ? 0.9 : 1);
    this.banishProgress = Math.min(1, this.feedTotal / need);
    this.enter('dormant');
    cry(this, 'hungerPulse', 0.6);
    if (this.feedTotal >= need) this.game?.banishWildcard?.('hunger');
    return true;
  }

  neighbors(cell) {
    const out = [];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = this.level.at(cell.row + dr, cell.col + dc);
      if (!next) continue;
      if (!this.level.blocksMovement(next) || next.char === 'H') out.push(next);
    }
    return out;
  }

  spreadCap() {
    return Math.min(350, Math.floor((this.level.floor?.length ?? 0) * 0.25));
  }

  spreadOnce() {
    this.ticks++;
    if (this.sated > 0) return; // dormant: no spread
    const cap = this.spreadCap();
    if (this.infected.size >= cap) return;
    const rng = mulberry32(this.seed + this.ticks * 9973);
    const chance = (this._tickChance ?? (0.55 + this.hunger * 0.35)) * (this.wildcard ? 0.7 : 1);
    const frontier = [];
    for (const key of this.infected) {
      const [row, col] = key.split(',').map(Number);
      const cell = this.level.at(row, col);
      if (cell) frontier.push(...this.neighbors(cell));
    }
    for (const cell of frontier) {
      if (this.infected.size >= cap) break;
      if (this.infected.has(keyOf(cell))) continue;
      if (rng() > chance) continue;
      this.infected.add(keyOf(cell));
    }
  }

  spoilItems() {
    const world = this.world ?? this.game?.world;
    if (!world?.items) return;
    for (const item of world.items) {
      if (item.taken || item.kind === 'fuse' || isMissionItem(item.kind) || PROTECTED_SPOIL.has(item.kind)) continue;
      if (this.cellInfected(item.x, item.z)) {
        item.spoiled = true;
        this.spoiled.add(item);
        world.setTaken?.(item, true);
      }
    }
  }

  harm(dt, survivors) {
    if (this.sated > 0) {
      for (const s of survivors) {
        s.rotSlow = 1;
        this.exposure.set(s, 0);
      }
      return;
    }
    for (const s of survivors) {
      if (!s || s.downed || s.escaped) continue;
      if (!this.touches(s)) {
        s.rotSlow = 1;
        this.exposure.set(s, Math.max(0, (this.exposure.get(s) || 0) - dt * 0.5));
        continue;
      }
      const exposed = (this.exposure.get(s) || 0) + dt;
      this.exposure.set(s, exposed);
        s.rotSlow = (s.saltsFor > 0) ? 1 : (exposed > 0.6 ? 0.55 : 0.8);
      if (this.game?.look) {
        this.game.look.tint.setRGB(0.2, 0.45, 0.15);
        this.game.look.tintAmount = Math.max(this.game.look.tintAmount, Math.min(0.5, exposed * 0.2));
      }
      if (exposed >= LETHAL_EXPOSURE) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'rot');
        else this.onCatch('rot');
        return;
      }
    }
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    const survivors = (party?.length ? party : [player]).filter(Boolean);
    this.lastFocus = survivors[0] || player;
    this.sated = Math.max(0, this.sated - dt);
    this.hunger = this.sated > 0
      ? Math.max(0, this.hunger - dt * 0.08)
      : Math.min(1, this.hunger + dt * 0.04);
    this.state = this.sated > 0 ? 'dormant' : this.hunger > 0.75 ? 'reach' : 'seep';

    this.accum += dt;
    while (this.accum >= TICK) {
      this.accum -= TICK;
      this.spreadOnce();
      this.spoilItems();
    }

    // Body sits on densest cluster near the player.
    let best = null;
    let bestScore = -Infinity;
    for (const key of this.infected) {
      const [row, col] = key.split(',').map(Number);
      const cell = this.level.at(row, col);
      if (!cell) continue;
      const score = -between(cell, this.lastFocus);
      if (score > bestScore) {
        bestScore = score;
        best = cell;
      }
    }
    if (best) {
      this.x += (best.x - this.x) * (1 - Math.exp(-2 * dt));
      this.z += (best.z - this.z) * (1 - Math.exp(-2 * dt));
    }

    this.promptNear = this.touches(player) || this.distanceTo(player) < 2.2;
    if (this.promptNear && this.sated <= 0) this.hint = 'Drop an item onto the growth to feed it.';
    else if (this.hint?.startsWith('Drop')) this.hint = null;

    if (!this.notice && this.infected.size > (this.wildcard ? 4 : 6)) {
      this.notice = 'Something wet is spreading in the dark.';
    }

    this.harm(dt, survivors);
    this.audioIn = (this.audioIn ?? 2) - dt;
    if (this.audioIn <= 0) {
      this.audioIn = 2.5 + rand(0, 2);
      cry(this, Math.random() < 0.5 ? 'rotDrip' : 'rotCreak', 0.4 + this.hunger * 0.5);
    }
    this.animate(dt);
  }

  hear(x, z, radius, loudness = 0) {
    if (this.banished || this.sated > 0 || this.distanceTo({ x, z }) > radius) return;
    if (loudness >= 20) this.hunger = Math.min(1, this.hunger + 0.06);
  }

  animate(dt) {
    const infectedN = this._infectedN ?? this.infected.size;
    const coverage = infectedN / Math.max(1, this.level.floor.length);
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.setDormant?.(this.sated > 0);
    this.model.syncPatches?.(this.game?.scene, this.level, this.infected, this._swallowed ?? new Set());
    this.model.update?.(dt, {
      speed: 0,
      coverage,
      hunger: this.hunger,
      dormant: this.sated > 0 ? 1 : 0,
      pulse: this.sated > 0 ? 0.2 : 0.5 + this.hunger * 0.5,
      threat: this,
    });
  }
}
