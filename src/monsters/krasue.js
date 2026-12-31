// Krasue: flying head. The headless body hides on the map; salt the body to remove her.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { pleaseStray, nearestFloor } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';
import { pick } from './common.js';

const DART = 2.8;
const HOVER = 1.1;
const GRAB = 1.2;
const SALT_RANGE = 2.4;
const OPENING = 6;

export class Krasue extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.centreHeight = 1.4;
    this.deaths = {
      latch: ['It latched on', 'Find the headless body and pour salt on it. The head will not stop until you do.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    const listed = this.level.map?.strays?.bodies;
    if (listed?.length) {
      const cell = this.level.at(listed[0].row, listed[0].col);
      if (cell) this.body = cell;
    }
    if (!this.body) {
      const start = this.level.find('S')[0];
      const far = this.level.floor.filter((cell) => between(cell, start) > 10 && between(cell, this) > 6);
      this.body = pick(far.length ? far : this.level.floor);
    }
    this.height = 1.35;
    this.afterStun = 'hover';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  onSalt(spot) {
    if (this.banished) return;
    if (between(this.body, spot) < SALT_RANGE) {
      cry(this, 'krasueSalt');
      this.game?.hud?.say?.('The body stills. The head falls.', 3);
      pleaseStray(this.game, 'krasue');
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
    const prey = this.nearest(party);
    if (prey && this.alive > OPENING) {
      const range = 11 * getSenseMul(prey, 'soul');
      if (this.canGrab(prey, GRAB)) {
        this.catchOne(prey, 'latch');
        return;
      }
      if (this.distanceTo(prey) < range) {
        this.go('dart');
        this.walkTo(prey, DART * mul, dt, 0.9);
        if (Math.random() < dt * 0.25) cry(this, 'krasueDart', 0.4);
        return;
      }
    }
    this.go('hover');
    this.wander(dt, HOVER * mul, party, [2, 4]);
  }

  netState() {
    return { body: { x: this.body.x, z: this.body.z } };
  }

  applyNet({ body }) {
    if (body) this.body = nearestFloor(this.level, body);
  }

  animate(dt) {
    super.animate(dt, { hover: this.height });
    this.model.root.position.y = this.level.heightAt(this.x, this.z) + this.height;
    this.model.setBody?.(this.body);
  }
}
