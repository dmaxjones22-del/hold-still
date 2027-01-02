// What the monsters that hunt a whole party have in common: who is still standing, catching one of them, being stunned by
// items, and telling one player something in co-op. Built on the grid walking in common.js.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

/** After taking someone it stands over them this long, so a second chance is worth having. */
const REST_AFTER_CATCH = 3.5;
const WANDER_NEAR = 16;

export class PartyWalker extends Walker {
  /** What a new run starts from. Subclasses add their own. */
  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.stunFor = 0;
    this.restFor = 0;
    this.goal = null;
    this.prey = null;
    this.idleFor = 0;
    this.enter('wander');
  }

  /** Changes state only if it isn't in it already, so it can be called every frame. */
  go(state) {
    if (this.state !== state) this.enter(state);
  }

  living(player, survivors) {
    return (survivors?.length ? survivors : [player]).filter((s) => !s.downed && !s.escaped);
  }

  nearest(list) {
    return list.reduce((best, s) => (!best || this.distanceTo(s) < this.distanceTo(best) ? s : best), null);
  }

  sees(place) {
    return this.level.canSee(this.x, this.z, place.x, place.z);
  }

  canGrab(s, reach) {
    return !s.locker && this.distanceTo(s) < reach && (this.throughWalls || this.sees(s));
  }

  catchOne(s, reason) {
    this.restFor = REST_AFTER_CATCH;
    if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, reason);
    else this.onCatch(reason);
  }

  /** The flashlight's squeal does nothing to these. Items go through hitStun. */
  stun() {}

  hitStun(seconds) {
    this.stunFor = Math.max(this.stunFor, seconds);
    this.go('stunned');
    cry(this, 'hurt');
  }

  /** Common start of every step. Returns true if there is nothing more to do in it. */
  begin(dt) {
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    if (this.stunFor > 0) {
      this.stunFor -= dt;
      if (this.stunFor <= 0) this.enter(this.afterStun ?? 'wander');
      return true;
    }
    if (this.restFor > 0) {
      this.restFor -= dt;
      return true;
    }
    return false;
  }

  /** Strolls from place to place, more often than not somewhere near one of the party. */
  wander(dt, speed, party, pause = [1, 3]) {
    if (this.idleFor > 0) {
      this.idleFor -= dt;
      return;
    }
    if (!this.goal) {
      const someone = party.length && Math.random() < 0.55 ? pick(party) : null;
      const reach = (cell, place) => (this.level.reach ? this.level.reach(cell, place) : between(cell, place));
      const near = someone ? this.level.floor.filter((cell) => reach(cell, someone) < WANDER_NEAR && reach(cell, someone) > 4) : [];
      this.goal = near.length ? pick(near) : this.wanderSpot(party[0] ?? this);
    }
    const { x, z } = this.goal;
    if (!this.walkTo(this.goal, speed, dt, 0.5) && !this.blockedFor(dt)) return;
    if (this.goal?.x === x && this.goal?.z === z) this.goal = null;
    this.idleFor = rand(...pause);
    this.speed = 0;
  }

  /** True once it has been leaning on something for a while without getting anywhere. */
  blockedFor(dt) {
    if (!this.lastSpot || between(this, this.lastSpot) > 0.4) {
      this.lastSpot = { x: this.x, z: this.z };
      this.leaningFor = 0;
    }
    this.leaningFor += dt;
    if (this.leaningFor < 2.5) return false;
    this.lastSpot = null;
    return true;
  }

  /** A line for one player only. */
  tell(s, text, seconds = 3.5) {
    if (s.id != null) this.game?.coop?.tell?.(s.id, text, seconds);
    else this.game?.hud?.say?.(text, seconds);
  }

  isInEarshot() {
    return false;
  }

  isComingFor(player) {
    return this.prey === player;
  }

  animate(dt, pose = {}) {
    this.pace = this.speed; // what easePace speeds up from next step
    const { root } = this.model;
    root.position.x = this.x;
    root.position.z = this.z;
    if (this.wildcard || this.extraMain) root.position.y = this.level.standHeightAt(this.x, this.z); // the main monster is lifted by the game
    root.rotation.y = this.heading;
    this.model.update(dt, {
      threat: this, speed: this.speed, reach: 0, jaw: 0, stunned: this.state === 'stunned' ? 1 : 0, ...pose,
    });
  }
}
