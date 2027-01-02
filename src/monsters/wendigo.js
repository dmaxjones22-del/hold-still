// The Wendigo. Gaunt giant with a deer-skull mask. Grows with each kill and over the match (stage 1–3).
// Hunts from a perch, then drops. A main: stun freezes it; it cannot be removed.
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const STAGE_HEIGHT = [3, 3.75, 4.5];
const WALK = [1.55, 1.85, 2.2];
const SPRINT = [3.4, 4.1, 4.9];
const GROW_AFTER = 95;
const PERCH_HOLD = 4.5;
const DROP_SPEED = 14;
const GRAB = 1.55;
const SIGHT = 16;
const OPENING = 8;

export class Wendigo extends PartyWalker {
  constructor(options) {
    super(options);
    this.chaseHint = 'It hunts from above. Watch the rafters, and do not linger under it.';
    this.deaths = {
      drop: ['It dropped on you', 'It grows as it feeds. Keep moving, and do not stand under its perch.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.stage = 1;
    this.kills = 0;
    this.growIn = GROW_AFTER;
    this.perchY = 0;
    this.perch = null;
    this.afterStun = 'wander';
  }

  applyStage() {
    this.bodyHeight = STAGE_HEIGHT[this.stage - 1];
    this.model?.setStage?.(this.stage);
  }

  grow() {
    if (this.stage >= 3) return;
    this.stage += 1;
    this.growIn = GROW_AFTER;
    this.applyStage();
    cry(this, 'wendigoGrow', 1);
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.growIn -= dt;
    if (this.growIn <= 0) this.grow();
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const prey = this.nearest(party);
    const stage = this.stage - 1;
    if (this.state === 'drop') {
      this.perchY = Math.max(0, this.perchY - DROP_SPEED * dt);
      this.speed = 0;
      if (prey) this.turnTowards(prey, dt * 10);
      if (this.perchY <= 0.2) {
        this.perchY = 0;
        this.enter('hunt');
        if (prey && this.canGrab(prey, GRAB + 0.4)) this.catchOne(prey, 'drop');
      }
      return;
    }
    if (this.state === 'perch') {
      this.speed = 0;
      if (this.stateTime > PERCH_HOLD && prey) {
        this.x = prey.x;
        this.z = prey.z;
        this.enter('drop');
        cry(this, 'wendigoDrop');
      }
      return;
    }
    if (this.state === 'climb') {
      this.perchY = Math.min(STAGE_HEIGHT[stage] + 2.2, this.perchY + dt * 3.2);
      this.speed = 0.4;
      if (this.perchY >= STAGE_HEIGHT[stage] + 2) this.enter('perch');
      return;
    }
    if (prey && this.alive > OPENING && this.canGrab(prey, GRAB)) {
      this.catchOne(prey, 'drop');
      return;
    }
    const seen = party.find((s) => this.sees(s)
      && this.distanceTo(s) < SIGHT * getSenseMul(s, 'sight'));
    if (seen && this.alive > OPENING) {
      this.prey = seen;
      if (this.perchY < 0.4 && Math.random() < dt * 0.35) {
        this.enter('climb');
        cry(this, 'wendigoClimb', 0.7);
        return;
      }
      this.go('hunt');
      this.walkTo(seen, SPRINT[stage], dt, 1.1);
      return;
    }
    this.go('wander');
    this.perchY += (0 - this.perchY) * Math.min(1, dt * 2);
    this.wander(dt, WALK[stage], party, [1.5, 4]);
  }

  catchOne(s, reason) {
    this.kills += 1;
    if (this.kills >= 1) this.grow();
    super.catchOne(s, reason);
  }

  netState() {
    return { stage: this.stage, height: this.perchY };
  }

  applyNet({ stage, height }) {
    if (stage) {
      this.stage = stage;
      this.applyStage();
    }
    if (height != null) this.perchY = height;
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    const baseY = (this.wildcard || this.extraMain) ? this.level.standHeightAt(this.x, this.z) : 0;
    this.model.root.position.y = baseY + this.perchY;
    this.model.root.rotation.y = this.heading;
    this.model.update?.(dt, { threat: this, speed: this.speed, height: this.perchY });
  }
}
