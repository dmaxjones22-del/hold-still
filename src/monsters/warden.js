// The Warden. Locks doors, blocks vents and kills lights in random rooms so the map shrinks.
// Unlike the Rot it does not grow from one spot. Crowbar pries, duct tape wedges. Smash its key ring with the crowbar.
import { Walker, pick, rand, between } from './common.js';
import { createWardenKeyringPickup } from '../models/modelFactories.js';
import { cry } from './sounds.js';
import { announceBanish, silenceWildcard } from './banish.js';

const SPEED = { roam: 1.45, hunt: 3.2 };
const CATCH = 1.2;
const STUN = 2.8;
const SEAL_EVERY = [7, 12];

export class Warden extends Walker {
  blind = false;
  ownKill = true;

  constructor(options) {
    super(options);
    this.deaths = {
      boxed: ['It boxed you in', 'Pry doors with the crowbar. Smash its key ring to banish it.'],
    };
    this.reset();
  }

  reset() {
    if (this._keysPickup) {
      this.game?.scene?.remove(this._keysPickup);
      this._keysPickup = null;
    }
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.sealIn = rand(...SEAL_EVERY);
    this.stunFor = STUN;
    this.banished = false;
    this.sealed = [];
    this.sealEvents = 0;
    this.keys = null;
    this._sealClip = null;
    this._sealUntil = 0;
    this.placeKeys();
    this.syncKeys(0);
    this.enter('roam');
  }

  applyWildcardScale(scale) {
    const full = typeof scale === 'number' ? scale >= 0.99 : (scale?.speed ?? 1) >= 0.99 && (scale?.lockRate ?? 1) >= 0.99;
    this._speedMul = full ? 1 : (typeof scale === 'object' ? (scale?.speed ?? 0.68) : 0.68);
    this._lockRate = full ? 1 : (typeof scale === 'object' ? (scale?.lockRate ?? 0.55) : 0.55);
    this.sealIn = rand(...SEAL_EVERY) / (this._lockRate || 1);
  }

  placeKeys() {
    const start = this.level.find('S')[0];
    const floor = this.level.floor.filter((cell) => between(cell, start) > 10);
    const spot = pick(floor.length ? floor : this.level.floor);
    this.keys = spot ? { x: spot.x, z: spot.z, taken: false, smashed: false } : null;
  }

  syncKeys(dt) {
    const scene = this.game?.scene;
    if (!scene || !this.keys || this.keys.smashed) {
      if (this._keysPickup) { scene?.remove(this._keysPickup); this._keysPickup = null; }
      return;
    }
    if (!this._keysPickup) {
      this._keysPickup = createWardenKeyringPickup();
      if (this._keysPickup.children.length) scene.add(this._keysPickup);
      else this._keysPickup = null;
    }
    if (!this._keysPickup) return;
    const y = this.level.heightAt(this.keys.x, this.keys.z) + 0.06;
    this._keysPickup.position.set(this.keys.x, y, this.keys.z);
    if (dt > 0) this._keysPickup.rotation.y += dt * 1.2;
  }

  interactables() {
    if (!this.keys || this.keys.smashed) return [];
    return [{ kind: 'wardenKeys', x: this.keys.x, z: this.keys.z, threat: this, reach: 1.6 }];
  }

  smashKeys(player) {
    if (!this.keys || this.keys.smashed) return false;
    const held = player?.inventory?.slots?.[player.inventory.selected];
    if (held !== 'crowbar') return false;
    if (between(player, this.keys) > 2.2) return false;
    this.keys.smashed = true;
    this.syncKeys(0);
    this.unsealAll();
    silenceWildcard(this);
    if (this.game) announceBanish(this.game, 'warden');
    return true;
  }

  pryDoor(locker) {
    if (!locker?.locked) return false;
    locker.locked = false;
    return true;
  }

  wedgeDoor(locker) {
    if (!locker) return false;
    locker.wardenWedge = true;
    locker.locked = false;
    return true;
  }

  unsealAll() {
    for (const locker of this.level.lockers) locker.locked = false;
    for (const lamp of this.world?.lamps ?? []) {
      if (lamp._wardenDim) { lamp.level = lamp._wardenPrev ?? 1; lamp._wardenDim = false; }
    }
    this.sealed = [];
  }

  sealRoom() {
    const start = this.level.find('S')[0];
    const lockers = this.level.lockers.filter((l) => !l.wardenWedge && between(l, start) > 6);
    const locker = pick(lockers);
    if (locker) {
      locker.locked = true;
      locker.open = false;
      this.sealed.push({ type: 'door', locker });
      this._sealClip = 'Lock Door';
      this._sealUntil = 1.6;
    }
    const lamps = (this.world?.lamps ?? []).filter((l) => !l._wardenDim);
    const lamp = pick(lamps);
    if (lamp) {
      lamp._wardenPrev = lamp.level ?? 1;
      lamp.level = 0;
      lamp._wardenDim = true;
      this.sealed.push({ type: 'lamp', lamp });
      if (!this._sealClip) {
        this._sealClip = 'Snuff Light';
        this._sealUntil = 1.6;
      }
    }
    const vents = this.level.find?.('V') ?? [];
    const vent = pick(vents);
    if (vent) this.sealed.push({ type: 'vent', vent });
    cry(this, 'tenantJingle', 0.8);
  }

  stun(seconds = STUN) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  hitStun(seconds) { this.stun(seconds); }

  /** It boxes rooms; it does not hunt by fidget-in-earshot. */
  isInEarshot() { return false; }

  isComingFor(player) { return this.state === 'hunt' && this.distanceTo(player) < 12; }

  update(dt, player, party = null) {
    if (this.banished) { this.speed = 0; return; }
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.sealIn -= dt;
    if (this._sealUntil > 0) {
      this._sealUntil -= dt;
      if (this._sealUntil <= 0) this._sealClip = null;
    }
    if (this.sealIn <= 0 && this.state !== 'stunned') {
      this.sealRoom();
      this.sealEvents += 1;
      this.sealIn = rand(...SEAL_EVERY) / (this._lockRate || 1);
    }
    this.syncKeys(dt);
    if (this.state !== 'stunned') {
      const victim = survivors.find((s) => !s.locker && this.distanceTo(s) < CATCH);
      if (victim) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'boxed');
        else this.onCatch('boxed');
        return;
      }
    }
    switch (this.state) {
      case 'roam':
        if (this.sealEvents >= 3) this.enter('hunt');
        if (!this.goal || this.walkTo(this.goal, SPEED.roam * (this._speedMul ?? 1), dt)) this.goal = this.wanderSpot(focus, true);
        break;
      case 'hunt':
        this.walkTo(focus, SPEED.hunt * (this._speedMul ?? 1), dt, 0.5);
        break;
      case 'stunned':
        if (this.stateTime > this.stunFor) this.enter(this.sealEvents >= 3 ? 'hunt' : 'roam');
        break;
    }
    this.animate(dt);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, { speed: this.speed, reach: this.state === 'hunt' ? 0.5 : 0, stunned: this.state === 'stunned' ? 1 : 0 });
  }
}
