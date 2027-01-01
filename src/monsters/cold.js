// The Cold One. It walks, and never stops walking, towards whoever is nearest. Rooms freeze as it comes and it is quicker in
// the cold it has made. Warmth holds it off: flares, candles, fires, a running generator, or a Hand Warmer.
import { between } from './common.js';
import { CELL } from '../level.js';
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const SLOWEST = 1.15;
const COLD_ADDS = 1.75;
const CALM_SECONDS = 20;
const CALM_SPEED = 0.7;
const CHILL_RANGE = 3.5;
const CHILL_RATE = 0.22;
const THAW_RATE = 0.006;
/** Warmth from which it won't come any closer. */
const TOO_WARM = 0.45;
/** A warm survivor is treated as this many metres further away. */
const WARMTH_PUTS_OFF = 12;
const GRAB = 1.15;
const LOCKER_STANDOFF = 2;
const LOCKER_WARNING = 3;
const LOCKER_FREEZES = 9;

export class ColdOne extends PartyWalker {
  constructor(options) {
    super(options);
    this.chaseHint = 'It always knows where you are. Keep moving, and find something warm.';
    this.deaths = {
      freeze: ['You froze', 'It never stops, and the cold it leaves makes it faster. Keep to warm places, or carry warmth with you.'],
      locker: ['You froze in the locker', 'It will wait outside for as long as it takes. Lockers don’t keep out the cold.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.chill = new Map(); // cell -> 0..1
    this.frost = 0;
    this.lockerFor = 0;
  }

  chillAt(place) {
    return this.chill.get(this.level.cellAt(place.x, place.z)) ?? 0;
  }

  freezeRooms(dt) {
    const { chill, level } = this;
    for (const [cell, cold] of chill) {
      const left = cold - THAW_RATE * dt;
      if (left > 0) chill.set(cell, left);
      else chill.delete(cell);
    }
    const reach = Math.ceil(CHILL_RANGE / CELL);
    const here = level.cellAt(this.x, this.z);
    if (!here) return;
    for (let dr = -reach; dr <= reach; dr++) {
      for (let dc = -reach; dc <= reach; dc++) {
        const cell = level.at(here.row + dr, here.col + dc);
        if (!cell || cell.phantom || level.blocksMovement(cell) || between(cell, this) > CHILL_RANGE) continue;
        const warm = this.game?.worldEffects?.heatAt(cell) ?? 0;
        chill.set(cell, Math.min(1 - warm, (chill.get(cell) ?? 0) + CHILL_RATE * dt));
      }
    }
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    if (!this.begin(dt)) this.think(dt, party);
    this.freezeRooms(dt);
    this.frost = Math.min(1, 0.25 + this.chillAt(this) * 0.75);
    this.animate(dt);
  }

  think(dt, party) {
    const effects = this.game?.worldEffects;
    const warmth = new Map(party.map((s) => [s, effects?.heatOf(s) ?? 0]));
    const prey = party.reduce((best, s) => {
      const far = this.distanceTo(s) + warmth.get(s) * WARMTH_PUTS_OFF;
      return !best || far < best.far ? { s, far } : best;
    }, null)?.s;
    this.prey = prey ?? null;
    if (!prey) return;
    if (this.alive < CALM_SECONDS) {
      this.go('wander');
      this.wander(dt, CALM_SPEED, party);
      return;
    }

    const distance = this.distanceTo(prey);
    if (this.canGrab(prey, GRAB) && warmth.get(prey) < TOO_WARM) {
      this.catchOne(prey, 'freeze');
      return;
    }
    if (prey.locker && distance < LOCKER_STANDOFF && this.sees(prey.locker.front)) {
      this.freezeLocker(dt, prey);
      return;
    }
    this.lockerFor = 0;

    // Warmth between them counts as much as warmth on them.
    const ahead = { x: this.x + Math.sin(this.heading), z: this.z + Math.cos(this.heading) };
    const heat = Math.max(effects?.heatAt(ahead) ?? 0, distance < 4 ? warmth.get(prey) : 0);
    if (heat > TOO_WARM && distance < 9) {
      this.go('wait');
      this.turnTowards(prey, dt * 3);
      if (distance < 2.2) this.backAway(prey, dt);
      return;
    }
    this.go('chase');
    this.walkTo(prey.locker?.front ?? prey, (SLOWEST + COLD_ADDS * this.chillAt(this) * getSenseMul(prey, 'cold')) * (1 - heat), dt, GRAB * 0.7);
  }

  backAway({ x, z }, dt) {
    const distance = this.distanceTo({ x, z }) || 1;
    this.x += ((this.x - x) / distance) * 0.8 * dt;
    this.z += ((this.z - z) / distance) * 0.8 * dt;
    this.level.collide(this, 0.25);
  }

  freezeLocker(dt, prey) {
    this.go('wait');
    this.turnTowards(prey.locker, dt * 3);
    const before = this.lockerFor;
    this.lockerFor += dt * (1 - (this.game?.worldEffects?.heatOf(prey) ?? 0)) * getSenseMul(prey, 'cold');
    if (before < LOCKER_WARNING && this.lockerFor >= LOCKER_WARNING) {
      this.tell(prey, 'Ice is creeping through the vents of the locker. It isn’t leaving.', 3.5);
      cry(this, 'iceCreak', 1);
    }
    if (this.lockerFor < LOCKER_FREEZES) return;
    this.lockerFor = 0;
    this.catchOne(prey, 'locker');
  }

  isComingFor(player) {
    return this.prey === player && this.state === 'chase' && this.distanceTo(player) < 14;
  }

  netState() {
    return { frost: Math.round(this.frost * 100) / 100 };
  }

  applyNet({ frost }) {
    if (frost != null) this.frost = frost;
  }

  animate(dt) {
    super.animate(dt, { frost: this.frost });
  }
}
