// The Patient — sits in a chair; advances one room when unwatched. Wildcard-only.
// Banish: find its wristband, then hold E at the chair while looking at it.
import { Walker, between, isWatched, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { sit: 0, step: 2.8 };
const CATCH_DISTANCE = 1.2;
const UNWATCHED = 7;
const READ_SECONDS = 2.8;
const STUN_SECONDS = 4;

export class Patient extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      visit: ['It was in the next chair', 'Keep it in sight. Find its wristband and read it at the chair.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.unwatched = 0;
    this.stunFor = STUN_SECONDS;
    this.banished = false;
    this.banishProgress = 0;
    this.hasBand = false;
    this.readFor = 0;
    this.band = null;
    this.chair = null;
    this.notice = null;
    this.placeChairAndBand();
    this.enter('sit');
  }

  applyWildcardScale(scale) {
    this._stepMul = scale?.speed ?? 0.7;
  }

  placeChairAndBand() {
    const start = this.level.find('S')[0];
    const far = this.level.floor.filter((c) => between(c, start) > 12);
    this.chair = pick(far.length ? far : this.level.floor);
    if (this.chair) {
      this.x = this.chair.x;
      this.z = this.chair.z;
    }
    const bandSpot = pick(this.level.floor.filter((c) => between(c, this.chair || start) > 8 && between(c, start) > 6));
    this.band = bandSpot ? { x: bandSpot.x, z: bandSpot.z, taken: false } : null;
  }

  hear() {}
  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }
  isInEarshot() { return false; }
  isComingFor(player) {
    return this.state === 'step' && this.distanceTo(player) < 8;
  }

  takeBand() {
    if (!this.band || this.band.taken) return false;
    this.band.taken = true;
    this.hasBand = true;
    this.hint = 'Read the wristband at its chair.';
    cry(this, 'patientScratch', 0.6);
    return true;
  }

  /** Hold E while looking at the seated Patient with the wristband. */
  readAtChair(dt, player) {
    if (this.banished || !this.hasBand || !this.chair) return false;
    if (between(player, this.chair) > 2.2) {
      this.readFor = 0;
      return false;
    }
    if (!player.camera || !isWatched(player.camera, this.level, this, { slack: 0.1, range: 8 })) {
      this.readFor = 0;
      return false;
    }
    this.readFor += dt;
    this.banishProgress = Math.min(1, this.readFor / READ_SECONDS);
    if (this.readFor < READ_SECONDS) return false;
    this.hasBand = false;
    this.game?.banishWildcard?.('patient');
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
      if (this.stateTime > this.stunFor) this.enter('sit');
      this.animate(dt);
      return;
    }

    const seen = survivors.some((s) => s.camera && isWatched(s.camera, this.level, this, { slack: 0.08, range: 18 }));
    if (seen) this.unwatched = 0;
    else this.unwatched += dt;

    if (this.state === 'sit' && this.unwatched >= UNWATCHED) {
      this.enter('step');
      this.goal = this.level.nearestFloor(focus.x, focus.z);
      cry(this, 'patientScratch', 0.8);
      if (!this.notice) this.notice = 'A chair scraped somewhere.';
    }

    if (this.state === 'step') {
      const mul = this._stepMul ?? 1;
      if (this.walkTo(this.goal || focus, SPEED.step * mul, dt) || this.stateTime > 2.5) {
        this.chair = this.level.nearestFloor(this.x, this.z);
        this.enter('sit');
        this.unwatched = 0;
      }
    }

    for (const s of survivors) {
      if (s.locker) continue;
      if (this.state === 'sit' && this.distanceTo(s) < CATCH_DISTANCE && this.unwatched < 0.5) continue;
      if (this.distanceTo(s) < CATCH_DISTANCE && this.state === 'step') {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'visit');
        else this.onCatch('visit');
        return;
      }
      // Sitting on top of you after a jump still takes you.
      if (this.state === 'sit' && this.distanceTo(s) < 0.9 && this.alive > 20) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'visit');
        else this.onCatch('visit');
        return;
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
      reach: 0,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      sit: this.state === 'sit' ? 1 : 0,
    });
  }
}

export const PATIENT_READ_SECONDS = READ_SECONDS;
