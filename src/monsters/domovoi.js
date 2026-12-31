// The Domovoi. House spirit by the hearth. An offering of salt pleases it.
// Neglected, it grows angry and smothers.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { hearthCell, pleaseStray } from './folklore.js';
import { cry } from './sounds.js';

const SCURRY = 1.4;
const ANGRY_WALK = 2.4;
const GRAB = 1.15;
const SALT_RANGE = 3.2;
const NEGLECT = 38;
const OPENING = 5;

export class Domovoi extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.deaths = {
      smother: ['No salt for the house', 'Leave salt by the hearth. Ignore the house spirit and it grows.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.hearth = hearthCell(this.level);
    this.x = this.hearth.x;
    this.z = this.hearth.z;
    this.angry = false;
    this.neglect = NEGLECT;
    this.afterStun = 'sit';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  onSalt(spot) {
    if (this.banished) return;
    if (between(this.hearth, spot) < SALT_RANGE || this.distanceTo(spot) < SALT_RANGE) {
      this.enter('accepts');
      cry(this, 'domovoiSalt');
      pleaseStray(this.game, 'domovoi');
    }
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
    this.neglect -= dt;
    const prey = this.nearest(party);
    if (!this.angry && this.neglect <= 0) {
      this.angry = true;
      this.enter('grows');
      cry(this, 'domovoiGrow');
    }
    if (this.state === 'grows') {
      this.speed = 0;
      if (this.stateTime > 1.4) this.enter('angry');
      return;
    }
    if (this.state === 'accepts') return;
    if (this.angry) {
      this.go('angry');
      if (prey && this.canGrab(prey, GRAB)) {
        this.catchOne(prey, 'smother');
        return;
      }
      if (prey) this.walkTo(prey, ANGRY_WALK * mul, dt, 0.9);
      return;
    }
    this.go('sit');
    if (this.distanceTo(this.hearth) > 1.2) this.walkTo(this.hearth, SCURRY * mul, dt, 0.6);
    else this.speed = 0;
    if (Math.random() < dt * 0.12) cry(this, 'domovoiStir', 0.3);
  }

  netState() {
    return { flag: this.angry, at: { x: this.hearth.x, z: this.hearth.z } };
  }

  applyNet(net) {
    this.angry = !!net.flag;
    if (net.at) this.hearth = net.at;
  }
}
