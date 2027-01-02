// The Caller. It waits in its lair and calls one person over in a voice they know, then takes whoever comes alone.
//
//   lurk -> call -> lurk -> rush -> back to the lair
//
// The tell is in the words: it repeats itself, and it always wants you to come alone. Answering with a Walkie-Talkie catches
// it out, and so does turning up with a friend. Caught out twice, it leaves.
import { between, pick, rand } from './common.js';
import { PartyWalker } from './party.js';
import { cry } from './sounds.js';
import { getSenseMul } from '../senses.js';

const FIRST_CALL = [18, 26];
const NEXT_CALL = [14, 22];
const CALL_SECONDS = 3.5;
/** A call can still be checked for this long after it ends. */
const CHECK_SECONDS = 6;
const ALONE_RANGE = 8;
const POUNCE_RANGE = 7;
const RUSH_SPEED = 3.9;
const RUSH_SECONDS = 8;
const LOSE_SECONDS = 2;
const RETURN_SPEED = 1.8;
const GRAB = 1.15;
const STRIKES = 2;
/** After being caught out it holds its tongue for a while. */
const HUSHED = [22, 30];
const IGNORED_BEFORE_MOVING = 3;
const LAIR_FROM_START = 14;
const PAIR_RANGE = 5;

const TEAM_LINES = [
  (where) => `Over here. Over here. I found one, ${where}. Just you.`,
  (where) => `I’m hurt, I’m hurt. ${where}. Come alone, it hears two.`,
  (where) => `Come look, come look. ${where}. Don’t tell the others.`,
  (where) => `It’s safe, it’s safe. ${where}. Leave them, just come.`,
];
const RADIO_LINES = [
  (where) => `Anyone, anyone. I’m ${where}. I have a fuse, I have a fuse.`,
  (where) => `Please, please. ${where}. I can hear you walking.`,
  (where) => `This way out, this way out. ${where}. Come alone.`,
];

export class Caller extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.deaths = {
      lured: ['You answered it', 'The voice says everything twice, and only ever wants one of you. Check it with a walkie-talkie, or bring a friend.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.strikes = 0;
    this.banishProgress = 0;
    this.ignored = 0;
    this.callIn = rand(...FIRST_CALL);
    this.checkFor = 0;
    this.called = null;
    this.settleIn(null);
    Object.assign(this, { x: this.lair.x, z: this.lair.z });
    this.enter('lurk');
    this.afterStun = 'return';
  }

  applyWildcardScale(scale) {
    const reduced = (scale?.speed ?? 1) < 0.99;
    this._rushSpeed = reduced ? 2.95 : RUSH_SPEED;
    this._rushSeconds = reduced ? 6 : RUSH_SECONDS;
  }

  rushSpeed() { return this._rushSpeed ?? RUSH_SPEED; }
  rushSeconds() { return this._rushSeconds ?? RUSH_SECONDS; }

  /** Picks somewhere out of the way, or somewhere nearer to a person who won't come. */
  settleIn(near) {
    const { level } = this;
    const [start] = level.find('S');
    const keepClear = [start, ...level.find('XP')];
    const spots = level.floor.filter((cell) => cell.char === '.' && level.storeyOf(cell.x) === level.storeyOf(start.x)
      && keepClear.every((other) => between(cell, other) > 8)
      && (near ? between(cell, near) > 9 && between(cell, near) < 18 : between(cell, start) > LAIR_FROM_START));
    const openings = (cell) => [[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([dr, dc]) => !level.blocksMovement(level.at(cell.row + dr, cell.col + dc))).length;
    const corners = spots.filter((cell) => openings(cell) <= 2);
    this.lair = pick(corners.length ? corners : spots.length ? spots : level.floor);
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.checkFor = Math.max(0, this.checkFor - dt);
    if (!this.begin(dt)) this.think(dt, party);
    if (!this.banished) this.animate(dt);
  }

  think(dt, party) {
    if (this.prey && !party.includes(this.prey)) this.goHome();
    switch (this.state) {
      case 'call':
        this.turnTowards(this.called, dt * 2);
        if (this.stateTime > CALL_SECONDS) this.enter('lurk');
        break;
      case 'rush': this.rush(dt); break;
      case 'return':
        if (this.walkTo(this.lair, RETURN_SPEED, dt, 0.4) || this.blockedFor(dt)) this.enter('lurk');
        break;
      default: this.lurk(dt, party);
    }
  }

  isAlone(s, party) {
    return party.every((other) => other === s || between(other, s) > ALONE_RANGE);
  }

  lurk(dt, party) {
    if (this.distanceTo(this.lair) > 2) {
      this.goHome();
      return;
    }
    this.go('lurk');
    const visitors = party.filter((s) => !s.locker && this.distanceTo(s) < PAIR_RANGE && this.sees(s));
    if (visitors.length > 1) {
      this.caughtOut(visitors, 'Two of you. That isn’t what it asked for.');
      return;
    }
    const near = this.nearest(party.filter((s) => !s.locker && this.distanceTo(s) < POUNCE_RANGE && this.sees(s) && this.isAlone(s, party)));
    if (near) {
      this.prey = near;
      this.unseenFor = 0;
      this.enter('rush');
      cry(this, 'callerUnhinge');
      return;
    }
    this.callIn -= dt;
    if (this.callIn <= 0 && party.length) this.call(party);
  }

  call(party) {
    this.callIn = rand(...NEXT_CALL);
    if (this.called && party.includes(this.called) && this.distanceTo(this.called) > this.calledFrom - 4) this.ignored++;
    else this.ignored = 0;
    // Whoever is furthest from the rest is the easiest to draw off.
    const target = party.reduce((best, s) => {
      const apart = Math.min(...party.filter((other) => other !== s).map((other) => between(other, s)), 40) + rand(0, 8);
      return !best || apart > best.apart ? { s, apart } : best;
    }, null).s;
    if (this.ignored >= IGNORED_BEFORE_MOVING) {
      this.ignored = 0;
      this.settleIn(target);
      this.called = null;
      this.enter('return');
      return;
    }
    this.called = target;
    this.calledFrom = this.distanceTo(target);
    this.checkFor = CALL_SECONDS + CHECK_SECONDS / getSenseMul(target, 'deception');
    this.enter('call');
    cry(this, 'callerVoice');
    this.tell(target, this.lineFor(target, party), 5);
  }

  lineFor(target, party) {
    const turn = Math.atan2(-(this.x - target.x), -(this.z - target.z)) - (target.yaw ?? 0);
    const side = Math.atan2(Math.sin(turn), Math.cos(turn));
    const where = Math.abs(side) < 0.8 ? 'straight ahead' : Math.abs(side) > 2.35 ? 'back the way you came' : side > 0 ? 'to your left' : 'to your right';
    const friend = pick(party.filter((s) => s !== target));
    if (!friend) return `Radio: “${pick(RADIO_LINES)(where)}”`;
    const name = friend.id != null ? friend.name : this.game?.coop?.localName;
    return `${name ?? 'Survivor'}: “${pick(TEAM_LINES)(where)}”`;
  }

  rush(dt) {
    const { prey } = this;
    const seen = !prey.locker && this.sees(prey);
    this.unseenFor = seen ? 0 : this.unseenFor + dt;
    if (this.stateTime > this.rushSeconds() || this.unseenFor > LOSE_SECONDS) {
      this.goHome();
      return;
    }
    if (this.canGrab(prey, GRAB)) {
      this.catchOne(prey, 'lured');
      this.goHome();
      return;
    }
    this.walkTo(prey.locker?.front ?? prey, this.rushSpeed(), dt, GRAB * 0.7);
  }

  goHome() {
    this.prey = null;
    this.callIn = rand(...NEXT_CALL);
    this.enter('return');
  }

  /** Someone keyed a Walkie-Talkie. True if there was a call to catch out. */
  exposeCall(who) {
    if (this.checkFor <= 0) return false;
    this.caughtOut([who], 'That wasn’t them. The voice stops dead.');
    return true;
  }

  caughtOut(witnesses, line) {
    this.checkFor = 0;
    this.called = null;
    this.prey = null;
    this.strikes++;
    this.banishProgress = this.strikes / STRIKES;
    cry(this, 'callerHangUp');
    if (this.strikes >= STRIKES) {
      this.game?.banishWildcard?.('caller');
      return;
    }
    for (const s of witnesses) this.tell(s, line, 3.5);
    this.callIn = rand(...HUSHED);
    this.settleIn(null);
    this.enter('return');
  }

  /** Hitting it while it is showing itself counts as catching it out. */
  hitStun(seconds) {
    const exposed = this.state === 'call' || this.state === 'rush';
    super.hitStun(seconds);
    if (exposed) {
      this.caughtOut([], '');
      if (!this.banished) this.enter('stunned');
    }
  }

  isComingFor(player) {
    return this.state === 'rush' && this.prey === player;
  }
}
