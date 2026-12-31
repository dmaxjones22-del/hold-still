// The Banshee. Wails and points at someone (marks them). Wrapping them in an Old Sheet pleases it.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { pleaseStray } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const DRIFT = 1.1;
const GRAB = 1.3;
const POINT_RANGE = 14;
const SHEET_RANGE = 3.5;
const OPENING = 7;

export class Banshee extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.deaths = {
      wail: ['The sheet found you', 'Give it the old sheet, or wrap the one it pointed at. A marked soul does not last.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.marked = null;
    this.afterStun = 'drift';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  please(who) {
    if (this.banished) return;
    this.banished = true;
    this.enter('wrap');
    cry(this, 'bansheeWrap');
    if (who) this.tell(who, 'The wail stops. The sheet takes it.', 3);
    pleaseStray(this.game, 'banshee');
  }

  /** Held or placed Old Sheet near the Banshee or the marked person. */
  sheetOffering(party) {
    const placed = (this.game?.activeItems?.active ?? []).filter((item) => item.kind === 'sheet');
    const near = (spot) => placed.some((item) => between(item.mesh?.position ?? item, spot) < SHEET_RANGE);
    if (near(this)) return true;
    if (this.marked && near(this.marked)) return true;
    return party.some((s) => (s.sheetFor ?? 0) > 0 && (this.distanceTo(s) < SHEET_RANGE || s === this.marked));
  }

  update(dt, player, survivors) {
    if (this.banished) {
      this.animate(dt);
      return;
    }
    const party = this.living(player, survivors);
    if (this.marked && !party.includes(this.marked)) this.marked = party.find((s) => s.id === this.marked.id) ?? null;
    if (this.sheetOffering(party)) {
      this.please(this.marked ?? party[0]);
      this.animate(dt);
      return;
    }
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const mul = this._speedMul ?? 1;
    const prey = this.marked && party.includes(this.marked) ? this.marked : this.nearest(party);
    if (this.state === 'wrap') return;
    if (this.state === 'wail') {
      this.speed = 0;
      if (this.stateTime > 1.6 && prey) {
        this.marked = prey;
        this.enter('point');
        this.tell(prey, 'It pointed at you.', 4);
        cry(this, 'bansheePoint');
      }
      return;
    }
    if (this.state === 'point') {
      this.speed = 0;
      if (this.stateTime > 1.2) this.enter('hunt');
      return;
    }
    if (this.marked) {
      this.go('hunt');
      if (this.canGrab(this.marked, GRAB)) {
        this.catchOne(this.marked, 'wail');
        return;
      }
      this.walkTo(this.marked, 2.6 * mul, dt, 1);
      return;
    }
    if (prey && this.alive > OPENING && this.distanceTo(prey) < POINT_RANGE * getSenseMul(prey, 'hearing') && this.sees(prey)) {
      this.prey = prey;
      this.enter('wail');
      cry(this, 'bansheeWail');
      return;
    }
    this.go('drift');
    this.wander(dt, DRIFT * mul, party, [2, 5]);
  }

  netState() {
    return { marked: this.marked?.id ?? (this.marked ? 'local' : '') };
  }

  applyNet() {}
}
