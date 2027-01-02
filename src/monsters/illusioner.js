// The Illusioner. It hardly touches anyone. It fills the building with things that aren't there, so that people waste their
// items and their time and walk into something worse.
//
// Fakes: items, fuses, doorways, vents and exits that are only wall, real openings painted over as wall, and in co-op a
// teammate waving. They shimmer at the edges. A Hand Mirror shows which are fake; held on the Illusioner itself, or with Salt
// at its feet, it is found out and gone.
import { SIDES } from '../level.js';
import { ITEMS, isMissionItem } from '../inventory.js';
import { between, pick, rand } from './common.js';
import { PartyWalker } from './party.js';
import { IllusionProps } from './illusionProps.js';
import { cry } from './sounds.js';

const FIRST_FAKES = 6;
const MOST_FAKES = 10;
const PLANT_SECONDS = 25;
const PLANT_FROM_PEOPLE = 8;
const FAKES_APART = 4;
const LOUD_CHANCE = 0.6;
const FAKE_NOISE = 30;
const DRIFT_SPEED = 1.5;
const SHY_RANGE = 7;
const STALK_SPEED = 3.3;
const STALK_SECONDS = 9;
/** It starts reaching from inside its grab, so standing there is fatal and a step back is not. */
const REACH_RANGE = 1.7;
const WINDUP = 0.7;
const ALONE_RANGE = 8;
const GRAB = 1.9;
const REST = 6;
const MIRROR_EXPOSES = 9;
const MIRROR_SECONDS = 1.5;
const SALT_BREAKS = 2.5;
const SALT_EXPOSES = 3.5;
/** Haze drops is ~1.1 s; stay as the exposed body a beat longer before vanishing. */
const HAZE_SECONDS = 1.1;
const EXPOSED_SECONDS = 0.9;
const MISSION_FAKES = ['carkeys', 'keycard', 'medicine', 'fuel', 'camera'];
const FAKE_ITEMS = Object.keys(ITEMS).filter((kind) => !isMissionItem(kind));

export class Illusioner extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.mirrorFromAnyone = true;
    this.props = [];
    this.deaths = {
      fooled: ['You believed it', 'The edges shimmer on things that aren’t there. Look at them in a hand mirror, or salt them.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.props = [];
    this.nextProp = 1;
    this.plantIn = 0;
    this.planted = 0;
    this.fooled = null;
    this.exposedFor = 0;
    this.banishProgress = 0;
    this.showFor = 0;
    this.afterStun = 'wander';
  }

  applyWildcardScale(scale) {
    const reduced = (scale?.speed ?? 1) < 0.99;
    this._stalkSpeed = reduced ? 2.6 : STALK_SPEED;
    this._grab = reduced ? 1.3 : GRAB;
  }

  stalkSpeed() { return this._stalkSpeed ?? STALK_SPEED; }
  grabRange() { return this._grab ?? GRAB; }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    if (this.state === 'haze') {
      this.begin(dt);
      if (this.stateTime >= HAZE_SECONDS + EXPOSED_SECONDS) {
        this.game?.banishWildcard?.('illusioner');
        this.clearDecoys();
      }
      if (!this.banished) this.animate(dt);
      return;
    }
    this.plant(dt, party);
    if (!this.begin(dt)) this.think(dt, party);
    this.exposedFor = Math.max(0, this.exposedFor - dt * 0.25);
    this.banishProgress = Math.min(1, this.exposedFor / MIRROR_SECONDS);
    if (!this.banished) this.animate(dt);
  }

  // ---------------------------------------------------------------- the fakes

  plant(dt, party) {
    this.plantIn -= dt;
    if (this.plantIn > 0 || this.props.length >= MOST_FAKES) return;
    this.plantIn = 0.2;
    const prop = this.inventFake(party);
    if (!prop) return;
    this.planted++;
    if (this.planted >= FIRST_FAKES) this.plantIn = PLANT_SECONDS;
    this.props.push({ id: this.nextProp++, yaw: 0, ...prop });
  }

  inventFake(party) {
    const { level, game } = this;
    const free = level.floor.filter((cell) => cell.char === '.' && !cell.ramp
      && party.every((s) => between(s, cell) > PLANT_FROM_PEOPLE && !level.canSee(s.x, s.z, cell.x, cell.z))
      && this.props.every((prop) => between(prop, cell) > FAKES_APART)
      && !(game?.world?.items ?? []).some((item) => !item.taken && between(item, cell) < 1.5));
    if (!free.length) return null;
    // Half of them are bait beside whatever else is down there.
    const main = game?.monster;
    const beside = main && Math.random() < 0.5 ? free.filter((cell) => between(cell, main) < 10) : [];
    const cell = pick(beside.length ? beside : free);
    const blocked = (dr, dc) => level.blocksMovement(level.at(cell.row + dr, cell.col + dc));
    const across = blocked(0, -1) && blocked(0, 1) && !blocked(-1, 0) && !blocked(1, 0);
    const along = blocked(-1, 0) && blocked(1, 0) && !blocked(0, -1) && !blocked(0, 1);
    const wall = SIDES.find(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#');
    const mates = game?.coop?.active ? 1 : 0;
    const roll = Math.random();
    if ((across || along) && roll < 0.6) return { kind: 'wall', x: cell.x, z: cell.z, yaw: across ? 0 : Math.PI / 2 };
    if (mates && roll > 0.85 && !this.props.some((prop) => prop.kind === 'mate')) {
      return { kind: 'mate', x: cell.x, z: cell.z, yaw: rand(0, 6), item: pick(party.map((s) => s.name ?? game.coop.localName ?? 'Survivor')) };
    }
    if (wall && roll < 0.45) {
      const [dr, dc] = wall;
      return { kind: pick(['door', 'door', 'vent', 'exit']), x: cell.x + dc * 0.97, z: cell.z + dr * 0.97, yaw: Math.atan2(-dc, -dr) };
    }
    const spot = { x: cell.x + rand(-0.4, 0.4), z: cell.z + rand(-0.4, 0.4), yaw: rand(0, 6) };
    const needed = this.neededThings();
    if (needed.length && Math.random() < 0.25) return { kind: 'item', item: pick(needed), ...spot };
    if (!needed.length && !game?.objectives?.hidesFuseThings?.('fuse') && Math.random() < 0.25) return { kind: 'fuse', ...spot };
    // Only what this building really has lying about can be copied.
    const real = [...new Set((game?.world?.items ?? []).map((item) => item.kind))].filter((kind) => FAKE_ITEMS.includes(kind));
    return { kind: 'item', item: pick(real.length ? real : FAKE_ITEMS), ...spot };
  }

  /** What this mission has people looking for, other than fuses. */
  neededThings() {
    return [...new Set((this.game?.objectives?.things ?? []).map((thing) => thing.kind))].filter((kind) => MISSION_FAKES.includes(kind));
  }

  /** What [E] can be pressed on. */
  interactables() {
    return this.props.filter((prop) => prop.kind === 'item' || prop.kind === 'fuse')
      .map((prop) => ({ kind: 'illusion', looksLike: prop.item ?? 'fuse', x: prop.x, z: prop.z, index: prop.id, prop, threat: this }));
  }

  /** Someone tried to pick one up. */
  grabFake(id, who) {
    const prop = this.props.find((other) => other.id === id);
    if (!prop) return;
    this.props.splice(this.props.indexOf(prop), 1);
    const loud = Math.random() < LOUD_CHANCE;
    cry({ x: prop.x, z: prop.z, audio: this.audio, onCry: (kind, strength) => this.game?.coop?.passOnCry?.(kind, strength, prop) }, loud ? 'fakeScream' : 'fakeVanish');
    if (loud) this.game?.makeNoise?.(prop.x, prop.z, FAKE_NOISE);
    this.tell(who, loud ? 'It screams in your hand.' : 'Your hand closes on nothing.', 3);
    this.fooled = who;
    this.fooledFor = STALK_SECONDS;
  }

  // ---------------------------------------------------------------- the thing itself

  think(dt, party) {
    if (this.prey && !party.includes(this.prey)) this.prey = null;
    this.fooledFor = Math.max(0, (this.fooledFor ?? 0) - dt);
    const fooled = this.fooledFor > 0 ? party.find((s) => s === this.fooled || (s.id != null && s.id === this.fooled?.id)) : null;
    if (this.state === 'windup') {
      this.reach(dt);
      return;
    }
    if (this.state === 'rest') {
      if (this.stateTime > REST) this.enter('wander');
      return;
    }
    const inReach = party.find((s) => this.canGrab(s, REACH_RANGE) && (s === fooled || party.every((other) => other === s || between(other, s) > ALONE_RANGE)));
    if (inReach && this.alive > 10) {
      this.prey = inReach;
      this.enter('windup');
      cry(this, 'illusionReach');
      return;
    }
    if (fooled && !fooled.locker) {
      this.go('stalk');
      this.walkTo(fooled, this.stalkSpeed(), dt, 1.2);
      return;
    }
    this.go('wander');
    const close = this.nearest(party.filter((s) => this.distanceTo(s) < SHY_RANGE));
    if (close && (!this.goal || between(this.goal, close) < SHY_RANGE)) this.goal = this.level.floor.filter((cell) => between(cell, close) > 14).sort(() => Math.random() - 0.5)[0] ?? null;
    this.wander(dt, DRIFT_SPEED, party, [2, 5]);
  }

  reach(dt) {
    const { prey } = this;
    if (!prey) {
      this.enter('wander');
      return;
    }
    this.turnTowards(prey, dt * 6);
    if (this.stateTime < WINDUP) return;
    this.prey = null;
    this.fooledFor = 0;
    this.enter('rest');
    if (this.canGrab(prey, this.grabRange())) this.catchOne(prey, 'fooled');
  }

  // ---------------------------------------------------------------- how it is beaten

  onMirror(who, dt) {
    const { game } = this;
    if (who === game?.player) this.showFor = 0.4;
    if (game?.coop?.active && !game.coop.isHost) return;
    if (this.distanceTo(who) > MIRROR_EXPOSES || !this.sees(who)) return;
    this.exposedFor += dt * 1.25; // update() takes a little back every step
    if (this.exposedFor >= MIRROR_SECONDS) this.foundOut();
  }

  onSalt(spot) {
    for (const prop of [...this.props]) {
      if (between(prop, spot) > SALT_BREAKS) continue;
      this.props.splice(this.props.indexOf(prop), 1);
      cry(this, 'fakeVanish', 0.8);
    }
    if (this.distanceTo(spot) < SALT_EXPOSES) this.foundOut();
  }

  foundOut() {
    if (this.state === 'haze' || this.banished) return;
    this.props = [];
    cry(this, 'fakeScream');
    // Max's notes: play Haze drops, then swap to the exposed body, then it is gone.
    this.enter('haze');
    this.banishProgress = 1;
  }

  isComingFor(player) {
    return (this.state === 'windup' && this.prey === player) || (this.state === 'stalk' && this.fooled === player);
  }

  // ---------------------------------------------------------------- every machine

  netState() {
    return { props: this.props.map(({ id, kind, item, x, z, yaw }) => ({ id, kind, item, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round(yaw * 100) / 100 })) };
  }

  applyNet({ props }) {
    if (props) this.props = props;
  }

  animate(dt) {
    super.animate(dt);
    const { game } = this;
    if (typeof document === 'undefined' || !game?.world?.group) return;
    this.showFor = Math.max(0, this.showFor - dt);
    this.fakes ??= new IllusionProps(game);
    this.fakes.show(this.props, this.showFor > 0 ? game.player : null, dt);
  }

  clearDecoys() {
    this.fakes?.dispose();
    this.fakes = null;
  }
}
