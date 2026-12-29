// The Weeper — a crying lure that pulls survivors into dead ends. Wildcard-only.
// Banish: find its toy / music box and return it to a marked crib.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { hide: 0.4, ambush: 3.8 };
const CATCH_DISTANCE = 1.2;
const STUN_SECONDS = 3.5;
const OPENING = 5;

export class Weeper extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      cry: ['You followed the crying', 'The voice is a lure. Find its toy and take it to the crib.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.banished = false;
    this.banishProgress = 0;
    this.cryAt = null;
    this.toy = null;
    this.crib = null;
    this.hasToy = false;
    this.notice = null;
    this.placeLure();
    this.enter('hide');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.7;
  }

  placeLure() {
    const start = this.level.find('S')[0];
    const deadEnds = this.level.floor.filter((cell) => {
      if (between(cell, start) < 10) return false;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dr, dc]) => this.level.at(cell.row + dr, cell.col + dc))
        .filter((c) => c && !this.level.blocksMovement(c));
      return n.length <= 1;
    });
    this.cryAt = pick(deadEnds.length ? deadEnds : this.level.floor.filter((c) => between(c, start) > 12));
    if (this.cryAt) {
      this.x = this.cryAt.x;
      this.z = this.cryAt.z;
    }
    this.toy = pick(this.level.floor.filter((c) => between(c, start) > 6 && between(c, this.cryAt || start) > 5));
    if (this.toy) this.toy = { x: this.toy.x, z: this.toy.z, taken: false };
    this.crib = pick(this.level.floor.filter((c) => between(c, start) > 8)) || this.level.find('S')[0];
  }

  hear() {}
  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }
  isInEarshot() { return false; }
  isComingFor(player) {
    return this.state === 'ambush' && this.distanceTo(player) < 8;
  }

  takeToy() {
    if (!this.toy || this.toy.taken) return false;
    this.toy.taken = true;
    this.hasToy = true;
    this.hint = 'Return the toy to the crib.';
    cry(this, 'weeperSob', 0.5);
    return true;
  }

  returnToy(player) {
    if (this.banished || !this.hasToy || !this.crib) return false;
    if (between(player, this.crib) > 1.8) return false;
    this.hasToy = false;
    this.banishProgress = 1;
    cry(this, 'weeperQuiet', 1);
    this.game?.banishWildcard?.('weeper');
    return true;
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('hide');
      this.animate(dt);
      return;
    }

    // Crying lure — soft noise that draws the curious.
    if (this.cryAt && Math.random() < dt * 0.45) {
      cry(this, 'weeperSob', 0.55);
      this.game?.makeNoise?.(this.cryAt.x, this.cryAt.z, 18);
      if (!this.notice) this.notice = 'A child is crying somewhere.';
    }

    const curious = survivors.find((s) => this.cryAt && between(s, this.cryAt) < 3.5);
    if (this.alive > OPENING && curious) {
      this.enter('ambush');
      this.goal = curious;
    }

    for (const s of survivors) {
      if (s.locker) continue;
      if (this.state === 'ambush' && this.distanceTo(s) < CATCH_DISTANCE) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'cry');
        else this.onCatch('cry');
        return;
      }
    }

    const mul = this._speedMul ?? 1;
    if (this.state === 'ambush') {
      this.walkTo(this.goal || focus, SPEED.ambush * mul, dt);
      if (this.stateTime > 4 || (this.cryAt && between(focus, this.cryAt) > 8)) {
        this.enter('hide');
        if (this.cryAt) {
          this.x = this.cryAt.x;
          this.z = this.cryAt.z;
        }
      }
    } else {
      this.speed = SPEED.hide;
      if (this.cryAt) {
        this.x += (this.cryAt.x - this.x) * (1 - Math.exp(-2 * dt));
        this.z += (this.cryAt.z - this.z) * (1 - Math.exp(-2 * dt));
      }
    }
    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.update?.(dt, {
      speed: this.speed,
      reach: this.state === 'ambush' ? 1 : 0,
      jaw: this.state === 'ambush' ? 0.5 : 0.1,
      stunned: this.state === 'stunned' ? 1 : 0,
      crouch: 0.85,
    });
  }
}
