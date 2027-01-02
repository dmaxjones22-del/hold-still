// The Reflection. It lives in the mirrors and dark windows of the building. Stay near one without looking at it and it comes
// out, wearing your face and a jacket that isn't yours.
//
//   lurk (behind the glass) -> step-out -> chase -> return
//
// Cover the glass with an Old Sheet, smash it with a Crowbar, or turn a Hand Mirror on it while it is out. Three of those,
// or too few places left to stand, and it is gone.
import { SIDES } from '../level.js';
import { between, rand } from './common.js';
import { PartyWalker } from './party.js';
import { SurfaceMeshes } from './reflectionSurfaces.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const SURFACES = 8;
const APART = 8;
const FEWEST = 3;
const NOTICE_RANGE = 5;
const FILL_SECONDS = 6;
const DRAIN_SECONDS = 4;
/** Cosine of how far off centre still counts as looking at it. */
const LOOKING = 0.55;
const STEP_OUT = 0.9;
const CHASE_SPEED = 4;
const CHASE_SECONDS = [10, 14];
const GRINS_FOR = 4;
const RETURN_SPEED = 3;
const GRAB = 1.1;
const MIRROR_RANGE = 9;
const MIRROR_SECONDS = 0.8;
const STRIKES = 3;
const REST_SECONDS = 8;
const JACKETS = 4;

/** Where the glass hangs: the same on every machine, since it follows from the map alone. */
export function findSurfaces(level) {
  const listed = level.map?.strays?.mirrors;
  if (listed?.length) {
    return listed.slice(0, 5).map((m, id) => {
      const cell = level.at(m.row, m.col) ?? { x: 0, z: 0, y: 0 };
      const [dr, dc] = m.side ?? [0, 1];
      return {
        id, x: cell.x + dc * 0.95, z: cell.z + dr * 0.95, y: cell.y, dx: dc, dz: dr,
        front: { x: cell.x, z: cell.z }, look: 'mirror', closed: false,
      };
    });
  }
  const walls = level.floor.flatMap((cell) => {
    if (cell.char !== '.') return [];
    const side = SIDES.find(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#'
      && !level.blocksMovement(level.at(cell.row - dr, cell.col - dc)));
    return side ? [{ cell, side }] : [];
  });
  const mixed = walls.map((wall) => ({ ...wall, order: (wall.cell.row * 7919 + wall.cell.col * 104729) % 9973 })).sort((a, b) => a.order - b.order);
  const chosen = [];
  for (const { cell, side: [dr, dc] } of mixed) {
    if (chosen.length >= SURFACES) break;
    if (chosen.some((other) => between(other, cell) < APART)) continue;
    chosen.push({
      id: chosen.length, x: cell.x + dc * 0.95, z: cell.z + dr * 0.95, y: cell.y, dx: dc, dz: dr,
      front: { x: cell.x, z: cell.z }, look: ['mirror', 'window', 'puddle'][chosen.length % 3], closed: false,
    });
  }
  // A puddle lies in front of the wall instead of hanging on it.
  for (const surface of chosen) if (surface.look === 'puddle') Object.assign(surface, surface.front);
  return chosen;
}

export class Reflection extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.mirrorFromAnyone = true;
    this.surfaces = findSurfaces(this.level);
    this.deaths = {
      mirror: ['It took your place', 'It comes out of glass you aren’t watching. Cover the mirrors, smash them, or show it its own face.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.variant = Math.floor(Math.random() * JACKETS);
    for (const surface of this.surfaces) surface.closed = false;
    this.strikes = 0;
    this.banishProgress = 0;
    this.meter = 0;
    this.behind = this.surfaces[0];
    this.shownFor = 0;
    this.restIn = 15;
    this.grinning = false;
    this.goInside(this.behind);
    this.afterStun = 'return';
  }

  applyWildcardScale(scale) {
    const reduced = (scale?.speed ?? 1) < 0.99;
    this._chaseSpeed = reduced ? 3.1 : CHASE_SPEED;
    this._chaseSeconds = reduced ? [7, 10] : CHASE_SECONDS;
  }

  chaseSpeed() { return this._chaseSpeed ?? CHASE_SPEED; }
  chaseSeconds() { return this._chaseSeconds ?? CHASE_SECONDS; }

  /** Behind the glass there is nothing to hit or trap. */
  get bodiless() {
    return this.state === 'lurk';
  }

  get snareImmune() {
    return this.bodiless;
  }

  get open() {
    return this.surfaces.filter((surface) => !surface.closed);
  }

  goInside(surface) {
    this.behind = surface;
    this.meter = 0;
    this.prey = null;
    this.grinning = false;
    this.visible = false;
    Object.assign(this, { x: surface.front.x, z: surface.front.z });
    this.enter('lurk');
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    if (!this.begin(dt)) this.think(dt, party);
    if (!this.banished) this.animate(dt);
  }

  think(dt, party) {
    if (this.prey && !party.includes(this.prey)) this.goBack();
    switch (this.state) {
      case 'step-out':
        this.turnTowards(this.prey, dt * 6);
        if (this.stateTime > STEP_OUT) {
          this.chaseFor = rand(...this.chaseSeconds());
          this.enter('chase');
        }
        break;
      case 'chase': this.chase(dt); break;
      case 'return': this.returnHome(dt); break;
      case 'lurk': this.lurk(dt, party); break;
      default: this.goBack();
    }
  }

  isLookingAt(s, { x, z }) {
    const distance = between(s, { x, z }) || 1;
    return ((x - s.x) * -Math.sin(s.yaw) + (z - s.z) * -Math.cos(s.yaw)) / distance > LOOKING;
  }

  lurk(dt, party) {
    this.restIn -= dt;
    if (this.restIn > 0) return;
    let best = null;
    for (const surface of this.open) {
      for (const s of party) {
        const distance = between(s, surface.front);
        if (s.locker || distance > NOTICE_RANGE || (best && distance >= best.distance)) continue;
        if (!this.level.canSee(s.x, s.z, surface.front.x, surface.front.z)) continue;
        best = { surface, s, distance };
      }
    }
    if (best && best.surface !== this.behind) this.goInside(best.surface);
    const watched = best && party.some((s) => between(s, best.surface.front) < NOTICE_RANGE * 2 && this.isLookingAt(s, best.surface));
    this.meter = Math.max(0, this.meter + (best && !watched ? dt / FILL_SECONDS : -dt / DRAIN_SECONDS));
    if (this.meter < 1) return;
    this.meter = 0;
    this.prey = best.s;
    this.shownFor = 0;
    this.visible = true;
    this.heading = Math.atan2(-this.behind.dx, -this.behind.dz);
    this.enter('step-out');
    cry(this, 'glassStep');
  }

  chase(dt) {
    const { prey } = this;
    this.grinning = this.chaseFor - this.stateTime < GRINS_FOR / getSenseMul(prey, 'deception');
    if (this.stateTime > this.chaseFor || prey.locker) {
      this.goBack();
      return;
    }
    if (this.canGrab(prey, GRAB)) {
      this.catchOne(prey, 'mirror');
      this.goBack();
      return;
    }
    this.walkTo(prey, this.chaseSpeed(), dt, GRAB * 0.7);
  }

  goBack() {
    this.prey = null;
    this.grinning = false;
    this.enter('return');
  }

  returnHome(dt) {
    const home = this.open.reduce((best, surface) => (!best || this.distanceTo(surface.front) < this.distanceTo(best.front) ? surface : best), null);
    if (!home) return;
    if (!this.walkTo(home.front, RETURN_SPEED, dt, 0.5) && !this.blockedFor(dt)) return;
    this.restIn = REST_SECONDS;
    this.goInside(home);
  }

  // ---------------------------------------------------------------- how it is beaten

  /** The open surface someone is standing at and facing, for the Old Sheet and the Crowbar. */
  surfaceNear(who, reach) {
    const near = this.open.filter((surface) => between(surface, who) < reach
      && (between(surface, who) < 0.8 || this.isLookingAt(who, surface)) && this.level.canSee(who.x, who.z, surface.front.x, surface.front.z));
    return near.sort((a, b) => between(a, who) - between(b, who))[0] ?? null;
  }

  closeSurface(surface, how) {
    const own = this.surfaces.find((other) => other.id === surface.id);
    if (!own || own.closed) return;
    own.closed = how;
    this.strike();
    if (this.banished || this.state !== 'lurk' || this.behind !== own || !this.open.length) return;
    this.goInside(this.open.reduce((far, other) => (between(other, own) > between(far, own) ? other : far)));
    this.restIn = REST_SECONDS;
  }

  strike() {
    this.strikes++;
    this.banishProgress = Math.min(1, this.strikes / STRIKES);
    cry(this, 'glassCrack');
    if (this.strikes >= STRIKES || this.open.length < FEWEST) this.game?.banishWildcard?.('reflection');
  }

  /** A Hand Mirror near it while it is out sends it back, once each time it comes. */
  onMirror(who, dt) {
    const { game } = this;
    if ((game?.coop?.active && !game.coop.isHost) || !['step-out', 'chase'].includes(this.state)) return;
    if (this.distanceTo(who) > MIRROR_RANGE || !this.sees(who)) return;
    this.shownFor += dt;
    if (this.shownFor < MIRROR_SECONDS) return;
    this.shownFor = 0;
    this.strike();
    if (!this.banished) this.goBack();
  }

  isComingFor(player) {
    return this.state === 'chase' && this.prey === player;
  }

  // ---------------------------------------------------------------- every machine

  netState() {
    return {
      variant: this.variant, meter: Math.round(this.meter * 100) / 100, at: this.behind?.id ?? 0, flag: this.grinning,
      off: this.surfaces.filter((surface) => surface.closed).map((surface) => surface.id),
      smashed: this.surfaces.filter((surface) => surface.closed === 'smashed').map((surface) => surface.id),
    };
  }

  applyNet({ variant, meter, at, flag, off, smashed }) {
    if (variant != null) this.variant = variant;
    this.meter = meter ?? 0;
    this.behind = this.surfaces[at] ?? this.surfaces[0];
    this.grinning = !!flag;
    for (const surface of this.surfaces) surface.closed = smashed?.includes(surface.id) ? 'smashed' : off?.includes(surface.id) ? 'covered' : false;
  }

  animate(dt) {
    super.animate(dt);
    this.model.setVariant?.(this.variant);
    this.model.root.visible = this.visible !== false;
    if (typeof document === 'undefined' || !this.game?.scene?.add || !this.surfaces.length) return;
    this.glass ??= new SurfaceMeshes(this.game.scene, this.level, this.surfaces);
    this.glass.show(this.surfaces, this.state === 'lurk' ? this.behind : null, this.meter, dt);
  }

  clearDecoys() {
    this.glass?.dispose();
    this.glass = null;
  }
}
