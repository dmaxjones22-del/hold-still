// The Hungry Ghost. Drifts and drains. A Soul Candle calms it.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { pleaseStray } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const DRIFT = 1.15;
const DRAIN_RANGE = 3.4;
const CANDLE_RANGE = 6;
const GRAB = 1.25;
const FEAST_AFTER = 9;
const OPENING = 6;

export class HungryGhost extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.throughWalls = true;
    this.deaths = {
      feast: ['The feast denied', 'Light a soul candle. If you let it drink you down, it takes the rest.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.drainFor = 0;
    this.afterStun = 'drift';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  candleNear() {
    return (this.game?.worldEffects?.placed('soulcandle') ?? []).some((item) => between(this, item.mesh.position) < CANDLE_RANGE);
  }

  please() {
    if (this.banished) return;
    this.banished = true;
    this.enter('calmed');
    cry(this, 'ghostCalm');
    pleaseStray(this.game, 'hungryghost');
  }

  update(dt, player, survivors) {
    if (this.banished) {
      this.animate(dt);
      return;
    }
    if (this.candleNear()) {
      this.please();
      this.animate(dt);
      return;
    }
    const party = this.living(player, survivors);
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const mul = this._speedMul ?? 1;
    const prey = this.nearest(party);
    if (this.state === 'calmed') return;
    if (prey) {
      const range = DRAIN_RANGE * getSenseMul(prey, 'soul');
      if (this.distanceTo(prey) < range) {
        this.go('drain');
        this.drainFor += dt;
        prey.stamina = Math.max(0, (prey.stamina ?? 1) - dt * 0.18);
        if (this.drainFor > FEAST_AFTER && this.canGrab(prey, GRAB + 0.4)) {
          this.catchOne(prey, 'feast');
          return;
        }
        this.walkTo(prey, DRIFT * 0.5 * mul, dt, 0.8);
        if (Math.random() < dt * 0.4) cry(this, 'ghostDrain', 0.5);
        return;
      }
    }
    this.drainFor = Math.max(0, this.drainFor - dt);
    this.go('drift');
    this.wander(dt, DRIFT * mul, party, [2, 4]);
  }
}
