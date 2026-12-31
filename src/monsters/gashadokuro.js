// The Gashadokuro. ~15 m skeleton, too big for indoors. Roams outside and reaches in
// through windows, doorways and roofs. Jaw chatters in every clip. A main: cannot be removed.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { outdoorFloor, isOutdoorCell, nearestFloor } from './folklore.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const WALK = 1.35;
const REACH_TIME = 1.8;
const GRAB = 2.2;
const OPENING = 10;
const LOOM = 12;

export class Gashadokuro extends PartyWalker {
  constructor(options) {
    super(options);
    this.centreHeight = 7;
    this.chaseHint = 'It cannot come inside. Stay off the windows and the roof line.';
    this.deaths = {
      grab: ['It pulled you out', 'It is too big for the rooms. Keep away from openings — it reaches in.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.outside = outdoorFloor(this.level);
    const start = nearestFloor(this.level, this, this.outside);
    if (start) {
      this.x = start.x;
      this.z = start.z;
    }
    this.height = 0;
    this.afterStun = 'roam';
  }

  hear() {}
  isInEarshot() { return false; }

  openingToward(s) {
    const { level } = this;
    const holes = level.map?.reachIn;
    if (holes) {
      const marks = [...(holes.windows ?? []), ...(holes.roofs ?? [])];
      for (const mark of marks) {
        const cell = level.at(mark.row, mark.col);
        if (!cell || level.blocksMovement(cell)) continue;
        if (between(cell, s) < 2.4) return cell;
      }
    }
    for (const cell of level.floor) {
      if (level.blocksMovement(cell)) continue;
      const nearOutside = this.outside.some((out) => between(out, cell) < 3.2);
      if (!nearOutside) continue;
      if (between(cell, s) < 2.4 && (level.canSee(cell.x, cell.z, s.x, s.z) || level.canSee(this.x, this.z, s.x, s.z))) {
        return cell;
      }
    }
    return null;
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const prey = this.nearest(party);
    if (this.state === 'grab' || this.state === 'reach') {
      this.speed = 0;
      if (this.prey && this.stateTime > REACH_TIME) {
        const hole = this.openingToward(this.prey);
        if (hole && between(hole, this.prey) < GRAB + 0.6) this.catchOne(this.prey, 'grab');
        this.enter('roam');
      }
      return;
    }
    if (this.state === 'peer' || this.state === 'loom') {
      this.speed = 0;
      if (this.prey && this.stateTime > 1.1) {
        this.enter('reach');
        cry(this, 'gashaReach');
      }
      return;
    }
    if (prey && this.alive > OPENING) {
      const hole = this.openingToward(prey);
      const range = LOOM * getSenseMul(prey, 'physical');
      if (hole && between(this, hole) < range) {
        this.prey = prey;
        this.walkTo(nearestFloor(this.level, hole, this.outside), WALK, dt, 1.4);
        if (this.distanceTo(hole) < 3.5) {
          this.enter(this.distanceTo(prey) < 6 ? 'peer' : 'loom');
          cry(this, 'gashaChatter', 0.8);
        }
        return;
      }
      if (isOutdoorCell(this.level, prey.x, prey.z) && this.canGrab(prey, GRAB + 0.5)) {
        this.catchOne(prey, 'grab');
        return;
      }
    }
    this.go('roam');
    if (!this.goal || this.walkTo(this.goal, WALK, dt, 1.2)) {
      this.goal = this.outside[Math.floor(Math.random() * this.outside.length)] ?? this.wanderSpot(prey ?? this, true);
    }
    if (Math.random() < dt * 0.4) cry(this, 'gashaChatter', 0.35);
  }

  walkTo(target, speed, dt, arrive = 0.3) {
    const dest = nearestFloor(this.level, target, this.outside) ?? target;
    return super.walkTo(dest, speed, dt, arrive);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.update?.(dt, { threat: this, speed: this.speed });
  }
}
