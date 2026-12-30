// The Hollow. Merges The Listener into one blind sound-hunter that hears further than anything.
// Hold still to stay hidden. The flashlight squeal only calls it; sound grenades deafen it; a music box holds it.
import { Monster } from '../monster.js';
import { Sounds, cry } from './sounds.js';

const SPELLBOUND_SPEED = 2.4;

export class Hollow extends Monster {
  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['It caught you', 'It hears further than anything, and the squeal only calls it. Stay quiet.'],
      moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
    };
  }

  /** Farther ears come from HEARING.hollow — do not stack another multiplier here. */
  hear(x, z, radius, loudness) {
    if (this.state === 'entranced') return;
    const before = this.state;
    super.hear(x, z, radius, loudness);
    if (before === 'patrol' && this.state === 'alert') cry(this, 'sniff');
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
