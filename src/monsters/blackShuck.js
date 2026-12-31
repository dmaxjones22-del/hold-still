// Black Shuck. Huge black dog seen only at the edge of vision. Each sighting marks you;
// enough marks and it hunts you down. A main: cannot be removed.
import * as THREE from 'three';
import { PartyWalker } from './party.js';
import { isWatched } from './common.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const MARKS_TO_HUNT = 3;
const MARK_COOLDOWN = 7;
const PROWL = 1.7;
const RUN = 4.6;
const GRAB = 1.4;
const OPENING = 6;
const PERIPH = THREE.MathUtils.degToRad(38);

export class BlackShuck extends PartyWalker {
  constructor(options) {
    super(options);
    this.chaseHint = 'Do not keep it in the corner of your eye. Each look that isn’t straight on marks you.';
    this.deaths = {
      maul: ['It ran you down', 'It only fully appears when it already has you. Enough edge-of-sight glimpses bring it in.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.marks = new Map();
    this.markIn = 0;
    this.faint = true;
    this.glow = 0.2;
    this.afterStun = 'prowl';
  }

  markOf(s) {
    const id = s.id ?? 'local';
    return this.marks.get(id) ?? 0;
  }

  addMark(s) {
    const id = s.id ?? 'local';
    const next = this.markOf(s) + 1;
    this.marks.set(id, next);
    this.markIn = MARK_COOLDOWN;
    this.tell(s, next >= MARKS_TO_HUNT ? 'It has your scent now.' : 'Something at the edge of your eye marked you.', 3);
    cry(this, 'shuckMark', 0.6 + next * 0.2);
  }

  viewed(player) {
    const cam = player.camera;
    if (!cam) return { direct: false, edge: false };
    const direct = isWatched(cam, this.level, this, { slack: 0.02, range: 22 });
    const dx = this.x - cam.position.x;
    const dz = this.z - cam.position.z;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const to = new THREE.Vector3(dx, 0, dz).normalize();
    const ang = Math.acos(THREE.MathUtils.clamp(forward.dot(to), -1, 1));
    const edge = !direct && ang > PERIPH && ang < Math.PI * 0.72 && this.level.canSee(player.x, player.z, this.x, this.z);
    return { direct, edge };
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.markIn = Math.max(0, this.markIn - dt);
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const prey = this.nearest(party);
    const local = party.find((s) => s.camera) ?? prey;
    const view = local ? this.viewed(local) : { direct: false, edge: false };
    this.faint = !view.direct && this.state !== 'hunt';
    const dist = prey ? this.distanceTo(prey) : 20;
    this.glow = THREE.MathUtils.clamp(0.15 + dist / 18, 0.15, 1.4);

    if (view.edge && this.markIn <= 0 && local && this.alive > OPENING) this.addMark(local);

    const doomed = party.find((s) => this.markOf(s) >= MARKS_TO_HUNT);
    if (this.state === 'hunt' || doomed) {
      this.prey = doomed ?? prey;
      this.go('hunt');
      this.faint = false;
      if (this.prey && this.canGrab(this.prey, GRAB)) {
        this.catchOne(this.prey, 'maul');
        return;
      }
      if (this.prey) this.walkTo(this.prey, RUN, dt, 0.9);
      return;
    }
    if (prey && this.canGrab(prey, GRAB) && this.alive > OPENING + 8) {
      this.catchOne(prey, 'maul');
      return;
    }
    this.go('prowl');
    const range = 14 * (prey ? getSenseMul(prey, 'sight') : 1);
    if (prey && this.distanceTo(prey) < range) this.walkTo(prey, PROWL, dt, 2.5);
    else this.wander(dt, PROWL * 0.7, party, [2, 5]);
  }

  netState() {
    return {
      faint: this.faint,
      glow: this.glow,
      marks: [...this.marks.entries()].map(([id, n]) => ({ id: String(id), n })),
    };
  }

  applyNet({ faint, glow, marks }) {
    if (faint != null) this.faint = !!faint;
    if (glow != null) this.glow = glow;
    if (marks) this.marks = new Map(marks.map((row) => [row.id === 'local' ? 'local' : Number(row.id) || row.id, row.n]));
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.setFaint?.(this.faint);
    this.model.setGlow?.(this.glow);
    this.model.update?.(dt, { threat: this, speed: this.speed, faint: this.faint, glow: this.glow });
  }
}
