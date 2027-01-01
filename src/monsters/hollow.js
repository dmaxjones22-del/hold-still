// The Hollow. Merges The Listener into one blind sound-hunter that hears further than anything.
// Hold still to stay hidden. The flashlight squeal only calls it; sound grenades deafen it; a music box holds it.
import { Monster, FIDGET_LIMIT } from '../monster.js';
import { Sounds, cry } from './sounds.js';
import { slideImmune } from '../slide.js';

const SPELLBOUND_SPEED = 2.4;
const CATCH_DISTANCE = 1.25;
/** Campaign chapters 1–3 only. Free Play and Gauntlet keep full strength. */
export const HOLLOW_EARLY_HEARING = 0.72;
export const HOLLOW_EARLY_FIDGET = 100;
export const HOLLOW_EARLY_HUNT = 4.0;
const FULL_HUNT = 4.6;

export class Hollow extends Monster {
  constructor(options) {
    super(options);
    this.hearingMul = 1;
    this.fidgetLimit = FIDGET_LIMIT;
    this.huntSpeed = FULL_HUNT;
    this.deaths = {
      chase: ['It caught you', 'It hears further than anything, and the squeal only calls it. Stay quiet.'],
      moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
    };
  }

  /** Early campaign chapters: shorter ears, less fidget-sensitive, slightly slower chase. */
  applyCampaignSoftening(chapterId) {
    const n = Math.floor(Number(chapterId));
    const early = Number.isFinite(n) && n >= 1 && n <= 3;
    this.hearingMul = early ? HOLLOW_EARLY_HEARING : 1;
    this.fidgetLimit = early ? HOLLOW_EARLY_FIDGET : FIDGET_LIMIT;
    this.huntSpeed = early ? HOLLOW_EARLY_HUNT : FULL_HUNT;
  }

  /** Farther ears come from HEARING.hollow — do not stack another multiplier here. */
  hear(x, z, radius, loudness) {
    if (this.state === 'entranced') return;
    const before = this.state;
    super.hear(x, z, radius * (this.hearingMul ?? 1), loudness);
    if (before === 'patrol' && this.state === 'alert') cry(this, 'sniff');
  }

  catches(dt, player) {
    if (!player || player.downed || player.escaped) return false;
    if (!this.isInEarshot(player)) {
      if (!this._closeBy) this._closeBy = new WeakMap();
      this._closeBy.set(player, 0);
      return false;
    }
    if (!this._closeBy) this._closeBy = new WeakMap();
    const closeFor = (this._closeBy.get(player) || 0) + dt;
    this._closeBy.set(player, closeFor);
    if (closeFor < 0.8) player.fidget = 0;
    if (slideImmune(player)) {
      player.fidget = 0;
      return false;
    }
    const ranIntoIt = !player.locker && !player.isStill && this.distanceTo(player) < CATCH_DISTANCE;
    if (!ranIntoIt && (player.fidget || 0) <= (this.fidgetLimit ?? FIDGET_LIMIT)) return false;
    if (player.id != null && this.onCatchRemote) {
      this.onCatchRemote(player.id, ranIntoIt && this.state === 'hunt' ? 'chase' : 'moved');
      return true;
    }
    this.onCatch(ranIntoIt && this.state === 'hunt' ? 'chase' : 'moved');
    return true;
  }

  hunt(dt, player) {
    const wentQuiet = this.obstacle && this.distanceTo(player) < 1.3 && Math.hypot(this.goal.x - player.x, this.goal.z - player.z) < 3;
    if (wentQuiet || this.walkTo(this.goal, this.huntSpeed ?? FULL_HUNT, dt)) this.startSearch(this.goal, player);
  }

  /** Close enough that the player has to hold completely still: a wider circle than the original's. */
  isInEarshot(player) {
    if (this.state === 'stunned' || this.state === 'entranced') return false;
    if (player.locker) return this.state === 'peek' && this.inspecting === player.locker;
    return this.distanceTo(player) < 4 && this.level.canSee(this.x, this.z, player.x, player.z);
  }

  /** The squeal doesn't hurt it. It hears it, and comes. */
  stun() {
    if (this.state === 'stunned' || this.state === 'entranced') return;
    const player = this.lastPlayer;
    cry(this, 'hollowCall', 1.2);
    if (!player) return;
    this.goal = { x: player.x, z: player.z };
    this.repathIn = 0;
    this.reactionTime = 0.15;
    if (this.state !== 'hunt') this.enter('alert');
  }

  hitStun(seconds) {
    super.stun(seconds);
  }

  deafen(seconds) {
    this.hitStun(seconds);
  }

  /** Drawn to a music box, deaf to everything else while it plays. */
  entrance({ x, z }, seconds) {
    if (this.state === 'stunned') return;
    const reachable = !this.level.blocksMovement(this.level.cellAt(x, z));
    this.tune = reachable ? { x, z } : this.level.nearestFloor(x, z);
    this.tuneLeft = seconds;
    if (this.state === 'entranced') return;
    this.plan = [];
    this.inspecting = null;
    this.enter('entranced');
    cry(this, 'sniff');
  }

  followTune(dt, player, party) {
    this.stateTime += dt;
    this.tuneLeft -= dt;
    this.speed = 0;
    this.faceHeight = null;
    this.obstacle = (party ?? [player]).find((s) => s.isStill && !s.locker) ?? null;
    if (this.walkTo(this.tune, SPELLBOUND_SPEED, dt)) this.heading += Math.sin(this.stateTime * 1.4) * dt * 0.8;
    if (this.tuneLeft <= 0) this.startSearch(this.tune, player);
    this.animate(dt);
  }

  stepSound(weight) {
    Sounds.hollowStep(this.audio, this, weight);
  }

  update(dt, player, party = null) {
    this.lastPlayer = player;
    if (this.state === 'entranced') {
      this.followTune(dt, player, party);
      return;
    }
    this.sniffIn = (this.sniffIn ?? Math.random() * 3) - dt;
    if (this.sniffIn <= 0) {
      this.sniffIn = 3 + Math.random() * 4;
      if (this.distanceTo(player) < 14) cry(this, 'sniff');
    }
    super.update(dt, player, party);
  }
}
