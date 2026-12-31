// Kuchisake-onna. Asks her question. Show a Hand Mirror and she admires herself and leaves.
// The wrong answer — or none — and she reveals and attacks.
import { PartyWalker } from './party.js';
import { pleaseStray } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const STALK = 1.35;
const RUSH = 3.5;
const ASK_RANGE = 4.2;
const WAIT = 5.5;
const GRAB = 1.3;
const MIRROR_RANGE = 5.5;
const OPENING = 8;

export class KuchisakeOnna extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.mirrorFromAnyone = true;
    this.deaths = {
      smile: ['The wrong answer', 'When she asks, show her a hand mirror. She will look, and leave.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.asked = false;
    this.revealed = false;
    this.afterStun = 'idle';
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.62;
  }

  onMirror(who) {
    if (this.banished || (this.game?.coop?.active && !this.game.coop.isHost)) return;
    if (!who || this.distanceTo(who) > MIRROR_RANGE) return;
    this.banished = true;
    this.enter('admire');
    cry(this, 'kuchisakeAdmire');
    this.tell(who, 'She looks into the glass and forgets you.', 3);
    pleaseStray(this.game, 'kuchisake');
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
    if (this.state === 'admire') return;
    if (this.state === 'ask') {
      this.speed = 0;
      if (this.stateTime > WAIT) {
        this.revealed = true;
        this.enter('reveal');
        cry(this, 'kuchisakeReveal');
      }
      return;
    }
    if (this.state === 'reveal') {
      if (this.stateTime > 1.1) this.enter('stalk');
      return;
    }
    if (this.revealed) {
      this.go('stalk');
      if (prey && this.canGrab(prey, GRAB)) {
        this.catchOne(prey, 'smile');
        return;
      }
      if (prey) this.walkTo(prey, RUSH * mul, dt, 1);
      return;
    }
    if (prey && this.alive > OPENING && this.distanceTo(prey) < ASK_RANGE * getSenseMul(prey, 'sight') && this.sees(prey)) {
      this.prey = prey;
      this.asked = true;
      this.enter('ask');
      this.tell(prey, 'Am I pretty?', 4);
      cry(this, 'kuchisakeAsk');
      return;
    }
    this.go('idle');
    this.wander(dt, STALK * mul, party, [1.5, 4]);
  }

  netState() {
    return { flag: this.revealed };
  }

  applyNet({ flag }) {
    this.revealed = !!flag;
  }
}
