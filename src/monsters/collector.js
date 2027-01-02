// The Collector. It does not hunt you so much as your pockets. Hide, or stand still near it too long, and a
// slot item is gone. Flashlight and fuses stay. Then it baits an open room with what it took. Stun it and
// the stash comes back. Mission items in slots are still recoverable through this.reclaimable / onDropItem.
//
//   prowl -> watch (you linger) -> snatch -> bait -> retreat        any -> stunned (drops the stash)
import { Walker, between, pick, rand } from './common.js';
import { Sounds, cry } from './sounds.js';

const SPEED = { prowl: 1.6, watch: 0.8, snatch: 3.2, bait: 2.0, retreat: 2.8 };
const WATCH_RANGE = 4;
const LINGER_SECONDS = 3.5;
const CATCH_DISTANCE = 1.15;
const STUN_SECONDS = 5;
const OPENING_SECONDS = 10;
const PROTECTED = new Set(['fuse', 'flashlight']);
/** Hold E on the nest this long while the Collector is away. */
export const COLLECTOR_SMASH_SECONDS = 3;

export class Collector extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      snatch: ['It took more than your things', 'Do not stand still or hide beside it. Keep moving, or stun it to get the stash back.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.linger = new WeakMap();
    this.stash = [];
    this.bait = null;
    this.reclaimable = [];
    this.stunFor = STUN_SECONDS;
    this.watchTarget = null;
    this.nest = null;
    this.smashFor = 0;
    this.banishProgress = 0;
    this.banished = false;
    this.placeNest();
    this.enter('prowl');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.7;
    this._lingerMul = scale?.linger ?? 1;
  }

  /** Nest of stolen things in a quiet dead-end. */
  placeNest() {
    const start = this.level.find('S')[0];
    const deadEnds = this.level.floor.filter((cell) => {
      if (between(cell, start) < 12) return false;
      const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dr, dc]) => this.level.at(cell.row + dr, cell.col + dc))
        .filter((n) => n && !this.level.blocksMovement(n));
      return neighbors.length <= 1;
    });
    const spot = pick(deadEnds.length ? deadEnds : this.level.floor.filter((c) => between(c, start) > 10));
    this.nest = spot ? { x: spot.x, z: spot.z, smashed: false } : null;
  }

  awayFromNest(range = 7) {
    return !this.nest || this.distanceTo(this.nest) > range;
  }

  /** Smash the nest while it is away — returns items and banishes it. */
  smashNest(dt, player) {
    if (this.banished || !this.nest || this.nest.smashed) return false;
    if (!this.awayFromNest()) {
      this.smashFor = 0;
      return false;
    }
    if (between(player, this.nest) > 1.6) {
      this.smashFor = 0;
      return false;
    }
    this.smashFor += dt;
    this.banishProgress = Math.min(1, this.smashFor / COLLECTOR_SMASH_SECONDS);
    if (this.smashFor < COLLECTOR_SMASH_SECONDS) return false;
    this.nest.smashed = true;
    this.dropStash();
    for (const item of [...this.reclaimable]) {
      this.giveBack(item.kind, this.nest.x, this.nest.z, player);
    }
    this.reclaimable = [];
    this.banishProgress = 1;
    cry(this, 'collectorClick', 1.4);
    this.game?.banishWildcard?.('collector');
    return true;
  }

  hear(x, z, radius) {
    if (this.state === 'stunned' || this.state === 'snatch') return;
    if (this.distanceTo({ x, z }) > radius) return;
    if (this.state === 'prowl') {
      this.goal = this.level.nearestFloor(x, z);
      this.enter('watch');
    }
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.dropStash();
    this.enter('stunned');
    cry(this, 'hurt');
  }

  isInEarshot() {
    return false;
  }

  isComingFor(player) {
    return (this.state === 'watch' || this.state === 'snatch') && this.distanceTo(player) < 10;
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    if ((this.snareHold ?? 0) > 0) {
      this.speed = 0;
      this.animate(dt);
      return;
    }
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    this.checkBait(survivors);

    switch (this.state) {
      case 'prowl': this.prowl(dt, focus, survivors); break;
      case 'watch': this.watch(dt, focus, survivors); break;
      case 'snatch': this.snatch(dt, survivors); break;
      case 'bait': this.placeBait(dt, focus); break;
      case 'retreat': this.retreat(dt, focus); break;
      case 'stunned': if (this.stateTime > this.stunFor) this.enter('prowl'); break;
    }
    this.animate(dt);
  }

  lingering(survivor, dt) {
    const near = this.distanceTo(survivor) < WATCH_RANGE;
    const idle = survivor.locker || survivor.isStill;
    const held = this.linger.get(survivor) ?? 0;
    const next = near && idle ? held + dt : Math.max(0, held - dt * 0.6);
    this.linger.set(survivor, next);
    return next;
  }

  prowl(dt, player, survivors) {
    const prey = this.alive > OPENING_SECONDS
      ? survivors.find((s) => this.lingering(s, dt) > 0.4)
      : null;
    if (prey) {
      this.watchTarget = prey;
      this.enter('watch');
      cry(this, 'collectorClick');
      return;
    }
    for (const s of survivors) this.lingering(s, dt);
    const speedMul = this._speedMul ?? 1;
    if (!this.goal || this.walkTo(this.goal, SPEED.prowl * speedMul, dt)) this.goal = this.wanderSpot(player, this.alive < OPENING_SECONDS);
  }

  watch(dt, player, survivors) {
    const prey = this.watchTarget && survivors.includes(this.watchTarget) ? this.watchTarget : player;
    this.lingering(prey, dt);
    const speedMul = this._speedMul ?? 1;
    this.walkTo(prey, SPEED.watch * speedMul, dt, 1.6);
    this.turnTowards(prey, dt * 4);
    const lingerNeed = LINGER_SECONDS * (this._lingerMul ?? 1);
    if (this.lingering(prey, 0) >= lingerNeed && this.distanceTo(prey) < WATCH_RANGE) {
      this.enter('snatch');
      return;
    }
    if (this.distanceTo(prey) > WATCH_RANGE + 2 || (!prey.isStill && !prey.locker)) {
      this.watchTarget = null;
      this.enter('prowl');
    }
  }

  snatch(dt, survivors) {
    const prey = this.watchTarget ?? survivors[0];
    if (!prey) {
      this.enter('prowl');
      return;
    }
    if (this.distanceTo(prey) > CATCH_DISTANCE) {
      this.walkTo(prey, SPEED.snatch * (this._speedMul ?? 1), dt, 0.5);
      return;
    }
    const stolen = this.stealFrom(prey);
    if (stolen) {
      this.stash.push(stolen);
      cry(this, 'collectorClick', 1.2);
      this.enter('bait');
      return;
    }
    const cornered = Boolean(prey.locker || prey.isStill);
    if (!cornered) {
      this.enter('retreat');
      return;
    }
    // Chapter 5 introduction: empty pockets get a shove, not a kill.
    if ((this.game?.campaignChapter ?? 0) === 5) {
      this.shove(prey);
      this.enter('retreat');
      return;
    }
    if (prey.id != null && this.onCatchRemote) this.onCatchRemote(prey.id, 'snatch');
    else this.onCatch('snatch');
  }

  shove(player) {
    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const len = Math.hypot(dx, dz) || 1;
    const next = { x: player.x + (dx / len) * 1.4, z: player.z + (dz / len) * 1.4 };
    if (!this.level.blocksMovement(this.level.cellAt(next.x, next.z))) {
      player.x = next.x;
      player.z = next.z;
    }
    player.heldFor = Math.max(player.heldFor ?? 0, 0.45);
    this.game?.hud?.say?.('It shoves you and finds nothing worth taking.', 2.4);
    cry(this, 'collectorClick', 1.1);
  }

  stealFrom(player) {
    const slots = player.inventory?.slots;
    if (!slots) return null;
    const index = slots.findIndex((kind) => kind && !PROTECTED.has(kind));
    if (index < 0) return null;
    const kind = slots[index];
    slots[index] = null;
    if (player.inventory.charges) player.inventory.charges[index] = null;
    return kind;
  }

  placeBait(dt, player) {
    if (!this.bait) {
      const kind = this.stash[this.stash.length - 1];
      const room = this.openRoom(player);
      this.bait = { x: room.x, z: room.z, kind };
      this.reclaimable.push({ kind, x: room.x, z: room.z });
    }
    if (this.walkTo(this.bait, SPEED.bait, dt, 0.6)) this.enter('retreat');
  }

  openRoom(player) {
    const world = this.world ?? this.game?.world;
    const floor = this.level.floor;
    const open = floor.filter((cell) => {
      if (between(cell, player) < 8) return false;
      if (world?.isRoom) {
        const at = this.level.cellAt(cell.x, cell.z);
        return world.isRoom(at.row, at.col);
      }
      return true;
    });
    return pick(open.length ? open : floor);
  }

  retreat(dt, player) {
    if (!this.goal || this.walkTo(this.goal, SPEED.retreat, dt)) this.goal = this.wanderSpot(player, true);
    if (this.stateTime > 4) this.enter('prowl');
  }

  /** Player walked onto the bait: hand the item back. Integrator can also inspect this.bait. */
  checkBait(survivors) {
    if (!this.bait) return;
    const finder = survivors.find((s) => between(s, this.bait) < 1.1);
    if (!finder) return;
    this.giveBack(this.bait.kind, this.bait.x, this.bait.z, finder);
    this.stash = this.stash.filter((kind) => kind !== this.bait.kind);
    this.bait = null;
  }

  dropStash() {
    const at = { x: this.x, z: this.z };
    for (const kind of this.stash) this.giveBack(kind, at.x, at.z, null);
    this.stash = [];
    this.bait = null;
  }

  giveBack(kind, x, z, player) {
    this.reclaimable = this.reclaimable.filter((item) => !(item.kind === kind && between(item, { x, z }) < 0.2));
    if (this.onDropItem) this.onDropItem(kind, x, z);
    else if (player?.inventory?.add) player.inventory.add(kind);
    else this.reclaimable.push({ kind, x, z });
  }

  stepSound(weight) {
    Sounds.collectorClick?.(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.attachNest?.(this.game?.scene, this.nest);
    model.update(dt, {
      threat: this,
      speed: this.speed,
      reach: this.state === 'snatch' || this.state === 'watch' ? 0.9 : 0.2,
      jaw: this.state === 'snatch' ? 0.6 : 0.1,
      stunned: this.state === 'stunned' ? 1 : 0,
      crouch: 0.7,
    });
    model.alignFace?.(null, 1);
  }
}
