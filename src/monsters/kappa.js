// Kappa. Lurks near water, lunges and drags you under.
// A thrown Glass Bottle spills its head-dish and it retreats.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { waterCell, pleaseStray } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const WALK = 1.45;
const LUNGE = 4.2;
const GRAB = 1.35;
const OPENING = 7;

export class Kappa extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.deaths = {
      drown: ['Dragged under', 'Lure it, then throw a glass bottle. Spill the dish on its head and it has to leave.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.water = waterCell(this.level);
    this.x = this.water.x;
    this.z = this.water.z;
    this.spilled = false;
    this.afterStun = 'lurk';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  spill() {
    if (this.banished || this.spilled) return;
    this.spilled = true;
    this.enter('spill');
    cry(this, 'kappaSpill');
    pleaseStray(this.game, 'kappa');
  }

  onBottleHit() {
    this.spill();
  }

  update(dt, player, survivors) {
    if (this.banished) {
      this.animate(dt);
      return;
    }
    const party = this.living(player, survivors);
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const mul = this._speedMul ?? 1;
    if (this.state === 'spill' || this.state === 'retreat') {
      this.speed = 0;
      return;
    }
    const prey = this.nearest(party);
    if (this.state === 'lunge') {
      if (this.prey) this.walkTo(this.prey, LUNGE * mul, dt, 0.5);
      if (this.prey && this.canGrab(this.prey, GRAB)) {
        this.catchOne(this.prey, 'drown');
        return;
      }
      if (this.stateTime > 1.2) this.enter('lurk');
      return;
    }
    if (prey && this.alive > OPENING && this.distanceTo(prey) < 7 * getSenseMul(prey, 'physical') && this.sees(prey)) {
      this.prey = prey;
      this.enter('lunge');
      cry(this, 'kappaLunge');
      return;
    }
    this.go('lurk');
    if (this.distanceTo(this.water) > 4) this.walkTo(this.water, WALK * mul, dt, 0.8);
    else this.wander(dt, WALK * 0.7 * mul, party.filter((s) => between(s, this.water) < 12), [2, 4]);
  }

  netState() {
    return { flag: this.spilled, at: this.water };
  }

  applyNet({ flag, at }) {
    this.spilled = !!flag;
    if (at && typeof at === 'object' && at.x != null) this.water = at;
  }
}
