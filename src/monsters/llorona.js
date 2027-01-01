// La Llorona. Weeps and wanders. A Music Box or Salt pleases her. If unanswered she turns angry and kills.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { pleaseStray } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const DRIFT = 1.05;
const RUSH = 3.8;
const GRAB = 1.35;
const BOX_RANGE = 7;
const SALT_RANGE = 3.2;
const PATIENCE = 42;

export class LaLlorona extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.deaths = {
      drown: ['She asked why you did not answer', 'Wind a music box or leave salt for her. If she goes quiet and angry, run.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.angry = false;
    this.patience = PATIENCE;
    this.afterStun = 'weep';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  musicBoxNear() {
    return (this.game?.activeItems?.active ?? []).some((item) => item.kind === 'musicbox' && item.landed
      && between(this, item.mesh?.position ?? item) < BOX_RANGE);
  }

  please() {
    if (this.banished) return;
    this.banished = true;
    this.enter('pleased');
    cry(this, 'lloronaWeep', 0.4);
    pleaseStray(this.game, 'llorona');
  }

  onSalt(spot) {
    if (this.banished || !spot) return;
    if (this.distanceTo(spot) < SALT_RANGE) this.please();
  }

  update(dt, player, survivors) {
    if (this.banished) {
      this.animate(dt);
      return;
    }
    const party = this.living(player, survivors);
    if (this.musicBoxNear()) {
      this.please();
      this.animate(dt);
      return;
    }
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const mul = this._speedMul ?? 1;
    this.patience -= dt;
    const prey = this.nearest(party);
    if (!this.angry && this.patience <= 0) {
      this.angry = true;
      this.enter('angry');
      cry(this, 'lloronaWail');
    }
    if (this.angry) {
      this.go('rush');
      if (prey && this.canGrab(prey, GRAB)) {
        this.catchOne(prey, 'drown');
        return;
      }
      if (prey) this.walkTo(prey, RUSH * mul, dt, 1);
      return;
    }
    this.go('weep');
    if (prey && this.distanceTo(prey) < 5 * getSenseMul(prey, 'hearing')) {
      this.patience -= dt * 0.6;
    }
    this.wander(dt, DRIFT * mul, party, [2, 5]);
    if (Math.random() < dt * 0.35) cry(this, 'lloronaWeep', 0.45);
  }

  netState() {
    return { flag: this.angry };
  }

  applyNet({ flag }) {
    this.angry = !!flag;
  }
}
