// The Rot. It doesn't chase anyone. It spreads over the floor, walls and ceiling in slow waves, leaning towards warmth and
// noise, swallows what is lying about, and drags under whoever stands in it too long.
//
// It lives on the map's own grid: a cell is either growing or it isn't, so it costs next to nothing to think about, and
// guests in co-op only need the list of cells.
import { SIDES } from '../level.js';
import { isInventoryItem, isMissionItem } from '../inventory.js';
import { between, pick } from './common.js';
import { PartyWalker } from './party.js';
import { RotGrowth } from './rotGrowth.js';
import { cry } from './sounds.js';

const SEEDS = 2;
const SEED_FROM_START = 14;
const WAVE_SECONDS = 5;
const MOST_PER_WAVE = 4;
/** It never takes more of the building than this. */
const MOST_OF_FLOOR = 0.45;
/** However big the building, no more than this, or the list of cells would not fit in one co-op message. */
export const MOST_CELLS = 900;
const CLEAR_OF_START = 5;
const GROW_SECONDS = 8;
const NOISE_SECONDS = 12;
/** How far warmth reaches it, in metres. */
const WARMTH_RANGE = 16;
const FLARE_BURNS = 3.2;
const REGROW_SECONDS = 14;
const SALT_HOLDS = 1.6;
const STICKY = 0.4; // share of your speed lost in the thick of it
const INFECT = 0.08;
const INFECT_THICK = 0.08;
const RECOVER = 0.1;

export class Rot extends PartyWalker {
  constructor(options) {
    super(options);
    this.bodiless = true;
    this.chaseHint = 'It is getting into you. Get out of it, salt it, or burn it off with a flare.';
    this.snareImmune = true;
    this.deaths = {
      sink: ['The Rot took you', 'It slows you, gets into you, and pulls you under. Salt holds it back and a flare burns it off for a while.'],
    };
    this.order = new Map(this.level.floor.map((cell, i) => [cell, i]));
    this.reset();
  }

  reset() {
    this.giveBack();
    super.reset();
    this.growth?.dispose();
    this.growth = null;
    this.cells = new Map(); // cell -> how thick it is, 0..1
    this.burnt = new Map(); // cell -> when it may grow back
    this.noises = [];
    this.waveIn = WAVE_SECONDS;
    this.enter('spread');
    const [start] = this.level.find('S');
    const spots = this.level.floor.filter((cell) => cell.char === '.' && this.level.storeyOf(cell.x) === this.level.storeyOf(start.x) && between(cell, start) > SEED_FROM_START);
    for (let i = 0; i < SEEDS && spots.length; i++) {
      const seed = pick(spots.filter((cell) => ![...this.cells.keys()].some((other) => between(cell, other) < 14))) ?? pick(spots);
      this.cells.set(seed, 0.6);
    }
    this.seeds = new Set(this.cells.keys());
    this.follow(start);
  }

  /** `monster.x, z` is the growth nearest the player on this machine, which is what the sounds and the fear go by. */
  follow(place) {
    let best = null;
    for (const cell of this.cells.keys()) if (!best || between(cell, place) < between(best, place)) best = cell;
    if (best) Object.assign(this, { x: best.x, z: best.z });
  }

  thicknessAt(place) {
    return this.cells.get(this.level.cellAt(place.x, place.z)) ?? 0;
  }

  /** Nothing to hit, stun or trap. */
  hitStun() {}

  hear(x, z, radius) {
    if ([...this.cells.keys()].some((cell) => between(cell, { x, z }) < radius)) this.noises.push({ x, z, until: this.alive + NOISE_SECONDS });
    if (this.noises.length > 8) this.noises.shift();
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.alive += dt;
    this.stateTime += dt;
    this.recede();
    this.waveIn -= dt * (1 + this.anger * 0.5);
    if (this.waveIn <= 0) {
      this.waveIn = WAVE_SECONDS;
      this.spread(party);
      this.swallow();
    }
    for (const s of party) {
      this.infect(s, dt);
      if (s.infection < 1) continue;
      s.infection = 0.4; // what is left in them if they are pulled out
      this.catchOne(s, 'sink');
    }
    this.animate(dt);
  }

  infect(s, dt) {
    const thick = s.locker ? 0 : this.thicknessAt(s);
    const change = thick > 0.3 ? INFECT + INFECT_THICK * thick : -RECOVER;
    s.infection = Math.max(0, Math.min(1, (s.infection ?? 0) + change * dt));
    return thick;
  }

  // ---------------------------------------------------------------- growing

  held(cell) {
    return !!this.game?.worldEffects?.saltNear(cell, SALT_HOLDS);
  }

  recede() {
    const flares = (this.game?.activeItems?.active ?? []).filter((item) => item.kind === 'flare' && item.landed);
    const effects = this.game?.worldEffects;
    if (!flares.length && !effects?.placed('salt').length) return;
    for (const cell of [...this.cells.keys()]) {
      const burning = flares.some((item) => between(item.mesh.position, cell) < FLARE_BURNS);
      if (!burning && !this.held(cell)) continue;
      if (this.cells.size <= 1) return; // it always comes back from somewhere
      this.cells.delete(cell);
      if (burning) {
        this.burnt.set(cell, this.alive + REGROW_SECONDS);
        cry(this, 'rotSizzle', 0.6);
      }
      this.giveBack(cell);
    }
  }

  spread(party) {
    const { level } = this;
    this.noises = this.noises.filter((noise) => noise.until > this.alive);
    const room = Math.min(MOST_CELLS, Math.floor(level.floor.length * MOST_OF_FLOOR)) - this.cells.size;
    const spreadMul = this.handicapSpreadMul ?? 1;
    const count = Math.min(room, MOST_PER_WAVE, Math.max(1, Math.round((1 + Math.floor(this.alive / 80) + Math.round(this.anger)) * spreadMul)));
    const [start] = level.find('S');
    const pull = [
      ...party.map((s) => ({ x: s.x, z: s.z, weight: 1 + (this.game?.worldEffects?.heatOf(s) ?? 0) * 2 })),
      ...this.noises.map((noise) => ({ ...noise, weight: 1.5 })),
    ];
    for (let i = 0; i < count; i++) {
      const edge = new Map();
      for (const cell of this.cells.keys()) {
        for (const [dr, dc] of SIDES) {
          const next = level.step(cell, dr, dc);
          if (!next || this.cells.has(next) || level.blocksMovement(next) || next.char === 'X') continue;
          if (between(next, start) < CLEAR_OF_START || (this.burnt.get(next) ?? 0) > this.alive || this.held(next)) continue;
          const drawn = pull.reduce((sum, { x, z, weight }) => sum + weight * Math.max(0, 1 - between(next, { x, z }) / WARMTH_RANGE) ** 2, 0);
          edge.set(next, 0.12 + drawn);
        }
      }
      if (!edge.size) return;
      let roll = Math.random() * [...edge.values()].reduce((sum, weight) => sum + weight, 0);
      const [cell] = [...edge].find(([, weight]) => (roll -= weight) <= 0) ?? [...edge][0];
      this.cells.set(cell, 0.05);
    }
    if (count > 0) cry(this, 'rotCreak', 0.7);
  }

  // ---------------------------------------------------------------- what it has swallowed

  swallow() {
    const { world } = this.game ?? {};
    this.swallowed ??= new Set();
    for (const item of world?.items ?? []) {
      if (item.taken || !isInventoryItem(item.kind) || isMissionItem(item.kind) || this.thicknessAt(item) < 0.8) continue;
      world.setTaken(item, true);
      this.swallowed.add(item);
    }
  }

  /** Burning or salting it off uncovers what was under it. With no cell, everything comes back. */
  giveBack(cell = null) {
    for (const item of this.swallowed ?? []) {
      if (cell && this.level.cellAt(item.x, item.z) !== cell) continue;
      this.swallowed.delete(item);
      if (cell) this.game?.world?.setTaken(item, false);
    }
  }

  // ---------------------------------------------------------------- every machine

  /** Runs for guests as well: it thickens, weighs on the local player, and is drawn. */
  animate(dt) {
    for (const [cell, thick] of this.cells) if (thick < 1) this.cells.set(cell, Math.min(1, thick + dt / GROW_SECONDS));
    const { game } = this;
    if (!game?.player) return;
    const { player } = game;
    this.follow(player);
    const guest = game.coop?.active && !game.coop.isHost;
    const thick = guest ? this.infect(player, dt) : this.thicknessAt(player);
    player.slowMul = 1 - STICKY * thick;
    if (thick > 0.3) game.hint?.('rot', this.chaseHint);
    if (player.infection > 0.02 && game.look) {
      game.look.tint.setRGB(0.05, 0.1, 0.03);
      game.look.tintAmount = Math.max(game.look.tintAmount, player.infection * 0.55);
    }
    if (typeof document === 'undefined' || !game.scene) return;
    this.growth ??= new RotGrowth(game);
    this.growth.markSeeds(this.seeds ?? []);
    const burnt = new Set([...this.burnt.keys()].filter((cell) => (this.burnt.get(cell) ?? 0) > this.alive));
    this.growth.show(this.cells, dt, {
      burnt, grab: player.infection > 0.85, at: player, lit: !!player.flashlightOn,
    });
  }

  clearDecoys() {
    this.growth?.dispose();
    this.growth = null;
    if (this.game?.player) Object.assign(this.game.player, { slowMul: 1, infection: 0 });
  }

  netState() {
    return { cells: [...this.cells.keys()].map((cell) => this.order.get(cell)) };
  }

  applyNet({ cells }) {
    if (!cells) return;
    const now = new Set(cells.map((i) => this.level.floor[i]).filter(Boolean));
    for (const cell of this.cells.keys()) if (!now.has(cell)) this.cells.delete(cell);
    for (const cell of now) if (!this.cells.has(cell)) this.cells.set(cell, 0.05);
  }

  isComingFor(player) {
    return player.infection > 0.5;
  }
}

