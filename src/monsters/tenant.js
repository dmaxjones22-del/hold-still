// The Tenant — locks and unlocks lockers to herd you, then ambushes. Keys jingle.
// Always keeps a path from starts/objectives toward the exit. Wildcard-only in normal play.
import { Walker, between, pick, rand } from './common.js';
import { createTenantKeysPickup } from '../models/modelFactories.js';
import { cry } from './sounds.js';

const SPEED = { roam: 1.5, ambush: 3.6 };
const LOCK_EVERY = [9, 14];
const STUN_SECONDS = 5;
const FORCE_SECONDS = 2.5;
const KEY_JINGLE_EVERY = [7, 12];

export class Tenant extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      ambush: ['It was waiting behind the door', 'Listen for the keys. Force a lock if you must — it is loud.'],
    };
    this.reset();
  }

  reset() {
    if (this._keysPickup) {
      this.game?.scene?.remove(this._keysPickup);
      this._keysPickup = null;
    }
    this.placeAtStart();
    this.goal = null;
    this.lockIn = rand(...LOCK_EVERY);
    this.stunFor = STUN_SECONDS;
    this.forcing = null;
    this.forceFor = 0;
    this.notice = null;
    this.banished = false;
    this.banishProgress = 0;
    this.hasKeys = false;
    this.keys = null;
    this.prison = null;
    this.jingleIn = rand(...KEY_JINGLE_EVERY);
    for (const locker of this.level.lockers) {
      locker.locked = false;
      locker.tenantPrison = false;
    }
    this.placeKeysAndDoor();
    this.syncKeysPickup(0);
    this.enter('roam');
  }

  syncKeysPickup(dt) {
    const scene = this.game?.scene;
    if (!scene || !this.keys || this.keys.taken) {
      if (this._keysPickup) {
        scene?.remove(this._keysPickup);
        this._keysPickup = null;
      }
      return;
    }
    if (!this._keysPickup) {
      this._keysPickup = createTenantKeysPickup();
      if (this._keysPickup.children.length) scene.add(this._keysPickup);
      else this._keysPickup = null;
    }
    const y = this.level.heightAt(this.keys.x, this.keys.z) + 0.06;
    this._keysPickup.position.set(this.keys.x, y, this.keys.z);
    if (dt > 0) this._keysPickup.rotation.y += dt * 1.4;
  }

  /** Drops a key ring somewhere audible, and marks one locker as the Tenant's door. */
  placeKeysAndDoor() {
    const start = this.level.find('S')[0];
    const floor = this.level.floor.filter((cell) => between(cell, start) > 10);
    const keySpot = pick(floor.length ? floor : this.level.floor);
    this.keys = keySpot ? { x: keySpot.x, z: keySpot.z, taken: false } : null;
    const lockers = this.level.lockers.filter((l) => between(l, start) > 6);
    this.prison = pick(lockers.length ? lockers : this.level.lockers) ?? null;
    if (this.prison) this.prison.tenantPrison = true;
  }

  takeKeys() {
    if (!this.keys || this.keys.taken || this.hasKeys) return false;
    this.keys.taken = true;
    this.hasKeys = true;
    this.syncKeysPickup(0);
    cry(this, 'tenantJingle', 1.1);
    this.hint = 'The keys fit a marked door somewhere.';
    return true;
  }

  /** Use the keys on the Tenant's door to lock it in and free every latch. */
  useKeysOnPrison() {
    if (this.banished || !this.hasKeys || !this.prison) return false;
    this.hasKeys = false;
    this.prison.locked = true;
    this.prison.open = false;
    for (const locker of this.level.lockers) {
      if (locker === this.prison) continue;
      locker.locked = false;
    }
    this.banishProgress = 1;
    // Park it "inside" the door cell.
    this.x = this.prison.x;
    this.z = this.prison.z;
    cry(this, 'tenantLock', 1.2);
    this.game?.banishWildcard?.('tenant');
    return true;
  }

  applyWildcardScale(scale) {
    this._lockMul = scale?.lockRate ?? 0.55;
  }


  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  isInEarshot() { return false; }
  isComingFor(player) {
    return this.state === 'ambush' && this.distanceTo(player) < 8;
  }

  /** Hold E on a locked locker to force it. */
  forceLock(locker, dt) {
    if (!locker?.locked) return false;
    this.forcing = locker;
    this.forceFor += dt;
    if (this.forceFor >= FORCE_SECONDS) {
      locker.locked = false;
      locker.open = true;
      this.forcing = null;
      this.forceFor = 0;
      this.game?.makeNoise?.(locker.front.x, locker.front.z, 28);
      cry(this, 'tenantLock', 0.8);
      return true;
    }
    return false;
  }

  criticalCells() {
    const cells = [
      ...this.level.find('S'),
      ...this.level.find('X'),
      ...this.level.find('G'),
      ...this.level.find('F'),
    ];
    return cells.filter(Boolean);
  }

  /** True if locking this locker would still leave starts able to reach the exit. */
  safeToLock(locker) {
    const exit = this.level.find('X')[0];
    const starts = this.level.find('S');
    if (!exit || !starts.length) return false;
    locker._block = true;
    const ok = starts.every((start) => this.level.findPath(start.x, start.z, exit.x, exit.z).length > 0);
    locker._block = false;
    return ok;
  }

  herdLocks() {
    const unlocked = this.level.lockers.filter((l) => !l.locked);
    const locked = this.level.lockers.filter((l) => l.locked);
    const rate = this._lockMul ?? 1;
    if (unlocked.length && Math.random() < 0.65 * rate) {
      const candidates = unlocked.filter((l) => this.safeToLock(l));
      const pickL = pick(candidates.length ? candidates : []);
      if (pickL) {
        pickL.locked = true;
        pickL.open = false;
        this._playLock = true;
        cry(this, 'tenantLock', 0.7);
        if (!this.notice) this.notice = 'A latch clicks somewhere in the dark.';
      }
    } else if (locked.length && Math.random() < 0.5) {
      const pickL = pick(locked);
      pickL.locked = false;
      cry(this, 'tenantJingle', 0.5);
    }
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    if ((this.snareHold ?? 0) > 0) {
      this.speed = 0;
      this.animate(dt);
      return;
    }
    const survivors = (party?.length ? party : [player]).filter(Boolean);
    const focus = survivors[0] || player;
    this.stateTime += dt;
    this.speed = 0;

    this.jingleIn -= dt;
    if (this.jingleIn <= 0 && this.keys && !this.keys.taken) {
      this.jingleIn = rand(...KEY_JINGLE_EVERY);
      cry(this, 'tenantJingle', 0.45);
      // Play the jingle at the keys, not the body.
      const at = this.keys;
      try { this.audio?.tone?.({ at, type: 'triangle', from: 1400, to: 900, duration: 0.1, gain: 0.15, echo: 0.5 }); } catch { /* cold audio */ }
    }

    if (this.forcing && this.game?.player && between(this.game.player, this.forcing.front) > 2) {
      this.forcing = null;
      this.forceFor = 0;
    }

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('roam');
      this.animate(dt);
      return;
    }

    this.lockIn -= dt;
    if (this.lockIn <= 0) {
      this.lockIn = rand(...LOCK_EVERY) / (this._lockMul ?? 1);
      this.herdLocks();
    }

    // Ambush near a locked locker the player approaches.
    const nearLock = this.level.lockers.find((l) => l.locked && between(l.front, focus) < 3.2);
    if (nearLock && between(this, nearLock.front) < 6) {
      this.enter('ambush');
      this.goal = nearLock.front;
    }

    for (const s of survivors) {
      if (s.downed || s.escaped) continue;
      if (this.state === 'ambush' && this.distanceTo(s) < 1.25) {
        if (s.id != null && this.onCatchRemote) this.onCatchRemote(s.id, 'ambush');
        else this.onCatch('ambush');
        return;
      }
    }

    if (this.state === 'ambush' && this.goal) {
      this.walkTo(this.goal, SPEED.ambush, dt);
      if (this.distanceTo(focus) < 4) this.walkTo(focus, SPEED.ambush, dt);
    } else {
      if (!this.goal || this.walkTo(this.goal, SPEED.roam, dt)) {
        this.goal = this.wanderSpot(focus, false);
        this.enter('roam');
      }
    }

    this.jingleIn = (this.jingleIn ?? 1.5) - dt;
    if (this.jingleIn <= 0 && this.speed > 0.4) {
      this.jingleIn = 1.2 + rand(0, 0.8);
      cry(this, 'tenantJingle', 0.45);
    }
    this.syncKeysPickup(dt);
    this.animate(dt);
  }

  stepSound(weight) {
    cry(this, 'tenantJingle', weight * 0.4);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: this.state === 'ambush' ? 1 : 0,
      jaw: this.state === 'ambush' ? 0.4 : 0.1,
      stunned: this.state === 'stunned' ? 1 : 0,
      keys: 1,
    });
  }
}
