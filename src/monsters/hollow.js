// The Hollow. Blind, like the original, and it hunts by sound, but it hears far better and the flashlight squeal
// doesn't deafen it: the squeal is just the loudest sound in the building, and it comes straight for it.
// So the burst is a trap. Survive by being quiet (crouch), throwing bottles away from where you are going, and lockers.
// A sound grenade is loud enough to deafen even this one, and a music box holds it spellbound until the tune runs out.
import { Monster } from '../monster.js';
import { Sounds } from './sounds.js';

const SPELLBOUND_SPEED = 2.4;

export class Hollow extends Monster {
  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['It caught you', 'It hears better than the other one, and the squeal only calls it. Stay quiet.'],
      moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
    };
  }

  /** Hears about half again as far as the original. */
  hear(x, z, radius) {
    if (this.state === 'entranced') return;
    const before = this.state;
    super.hear(x, z, radius * 1.5);
    if (before === 'patrol' && this.state === 'alert') Sounds.sniff(this.audio, this);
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
    Sounds.hollowCall(this.audio, this, 1.2);
    if (!player) return;
    this.goal = { x: player.x, z: player.z };
    this.repathIn = 0;
    this.reactionTime = 0.15;
    if (this.state !== 'hunt') this.enter('alert');
  }

  deafen(seconds) {
    super.stun(seconds);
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
    Sounds.sniff(this.audio, this);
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
      if (this.distanceTo(player) < 14) Sounds.sniff(this.audio, this);
    }
    super.update(dt, player, party);
  }
}
