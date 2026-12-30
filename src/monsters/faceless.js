// The Faceless — looks like a survivor until a flashlight hits its face, then it shrieks and charges.
// Wildcard-only in normal play. Tells: never speaks, stands too still, no blink.
import { Walker, between, pick, rand, isWatched } from './common.js';
import { survivorVariantIndex } from '../models/glbCache.js';
import { cry } from './sounds.js';

const SPEED = { calm: 0.55, charge: 5.0 };
const NAMES = ['Ash', 'Ren', 'Jules', 'Sam', 'Chris', 'Morgan', 'Drew', 'Casey'];
const STUN_SECONDS = 3.5;
const STILL_BEFORE_MOVE = 4.5;

export class Faceless extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      charge: ['It saw the light on its face', 'Aim low near strangers. Darkness keeps it calm.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.revealed = false;
    this.blank = 0;
    this.stillFor = 0;
    this.stunFor = STUN_SECONDS;
    this.disguiseName = pick(NAMES);
    this.notice = null;
    this.goal = null;
    this.banished = false;
    this.banishProgress = 0;
    const roster = this.game?.coop?.roster;
    let variant = (Math.random() * 4) | 0;
    if (roster?.length) {
      const who = pick(roster);
      variant = survivorVariantIndex(roster, who.id);
    }
    this.disguiseVariant = variant;
    this.model?.setDisguise?.({ name: this.disguiseName, variant });
    if (this.model) {
      this.model.blank = 0;
      this.model.revealed = false;
    }
    this.enter('calm');
  }

  /** A thrown bottle that lands close while calm or mid-charge shatters it. */
  hitByBottle(at) {
    if (this.banished || !at) return false;
    if (this.distanceTo(at) > 1.6) return false;
    if (this.state === 'stunned' && this.lastHitKind !== 'bottle') return false;
    this.banishProgress = 1;
    this.game?.banishWildcard?.('faceless');
    return true;
  }

  applyWildcardScale(scale) {
    this._chargeMul = scale?.charge ?? 0.75;
  }


  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  isInEarshot() { return false; }
  isComingFor(player) {
    return this.revealed && this.distanceTo(player) < 12;
  }

  /** Flashlight beam on its face. */
  isLitBy(player) {
    if (!player?.flashlightOn || !player.camera) return false;
    if (this.distanceTo(player) > 14) return false;
    return isWatched(player.camera, this.level, this, { slack: 0.08, range: 14 });
  }

  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    this.blank = 1;
    this._playReveal = true;
    if (this.model) {
      this.model.blank = 1;
      this.model.revealed = true;
    }
    this.enter('charge');
    cry(this, 'facelessShriek', 1.2);
    if (!this.notice) this.notice = 'Something that looked human is not.';
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    const survivors = (party?.length ? party : [player]).filter(Boolean);
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter(this.revealed ? 'charge' : 'calm');
      this.animate(dt);
      return;
    }

    for (const s of survivors) {
      if (s.downed || s.escaped) continue;
      if (!this.revealed && this.isLitBy(s)) this.reveal();
      if (this.revealed && this.distanceTo(s) < 1.2) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'charge');
        else this.onCatch('charge');
        return;
      }
    }

    const focus = survivors.find((s) => !s.downed && !s.escaped) || player;

    if (!this.revealed) {
      this.stillFor += dt;
      // Stands too still, then drifts slowly.
      if (this.stillFor < STILL_BEFORE_MOVE) {
        this.enter('idle');
      } else {
        this.enter('calm');
        if (!this.goal || this.walkTo(this.goal, SPEED.calm, dt)) {
          this.goal = this.wanderSpot(focus, true);
          this.stillFor = 0;
        }
      }
    } else {
      this.enter('charge');
      const mul = this._chargeMul ?? 1;
      this.walkTo(focus, SPEED.charge * mul, dt);
    }
    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.blank = this.blank;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: this.revealed ? 1 : 0,
      jaw: this.revealed ? 0.8 : 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      blank: this.blank,
      still: this.state === 'idle' ? 1 : 0,
    });
  }
}
