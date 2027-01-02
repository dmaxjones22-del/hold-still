// Jorogumo. Disguised, then rises. Webs and a squirming nest. Burning the nest with a Flare kills her.
import { PartyWalker } from './party.js';
import { between } from './common.js';
import { nearestFloor } from './folklore.js';
import { cry } from './sounds.js';
import { pick } from './common.js';
import { JorogumoWebs } from './jorogumoWebs.js';

const SCUTTLE = 3.6;
const GRAB = 1.35;
const NEST_FLARE = 3.6;
const WEB_DRAIN = 0.25;
const WEB_MOVE = 0.65;
const OPENING = 5;

export class Jorogumo extends PartyWalker {
  constructor(options) {
    super(options);
    this.ownKill = true;
    this.deaths = {
      shroud: ['Out of the shroud', 'Burn the nest with a flare. The webs are only a delay.'],
    };
    this.reset();
  }

  reset() {
    super.reset();
    this.revealed = false;
    this.nest = this.pickNest();
    this.webs = this.pickWebs();
    this.afterStun = 'disguise';
    this.clearDecoys();
  }

  applyWildcardScale(scale) {
    const full = typeof scale === 'number' ? scale >= 0.99 : (scale?.speed ?? 1) >= 0.99;
    this._speedMul = full ? 1 : (typeof scale === 'object' ? (scale?.speed ?? 0.78) : 0.78);
  }

  pickNest() {
    const start = this.level.find('S')[0];
    const far = this.level.floor.filter((cell) => between(cell, start) > 8);
    return pick(far.length ? far : this.level.floor);
  }

  pickWebs() {
    const halls = this.level.floor.filter((cell) => {
      const blocked = (dr, dc) => this.level.blocksMovement(this.level.at(cell.row + dr, cell.col + dc));
      return (blocked(0, -1) && blocked(0, 1)) || (blocked(-1, 0) && blocked(1, 0));
    });
    const list = [];
    const used = new Set();
    for (const kind of ['hallway', 'hallway', 'torn', 'corner', 'strands']) {
      const pool = halls.filter((c) => ![...used].every((u) => between(c, u) > 4) || used.size === 0);
      const cell = pick(pool.length ? pool : this.level.floor);
      used.add(cell);
      list.push({ kind, x: cell.x, z: cell.z, yaw: Math.random() * Math.PI });
    }
    return list;
  }

  inWeb(s) {
    return this.webs.some((web) => between(web, s) < 1.6);
  }

  flareOnNest() {
    return (this.game?.activeItems?.active ?? []).some((item) => item.kind === 'flare' && item.landed
      && between(item.mesh?.position ?? item, this.nest) < NEST_FLARE);
  }

  burnNest() {
    this.enter('dying');
    cry(this, 'jorogumoBurn');
    this.game?.banishWildcard?.('jorogumo');
  }

  update(dt, player, survivors) {
    if (this.state === 'dying' || this.banished) {
      this.animate(dt);
      return;
    }
    if (this.flareOnNest()) {
      this.burnNest();
      this.animate(dt);
      return;
    }
    const party = this.living(player, survivors);
    for (const s of party) {
      if (this.inWeb(s)) {
        s.stamina = Math.max(0, (s.stamina ?? 1) - dt * WEB_DRAIN);
        s.webSlow = Math.min(s.webSlow ?? 1, WEB_MOVE);
      } else if (s.webSlow === WEB_MOVE) s.webSlow = 1;
    }
    if (!this.begin(dt)) this.think(dt, party);
    this.animate(dt);
  }

  think(dt, party) {
    const mul = this._speedMul ?? 1;
    const prey = this.nearest(party);
    if (!this.revealed) {
      this.go('disguise');
      this.speed = 0;
      if (prey && this.alive > OPENING && this.distanceTo(prey) < 5) {
        this.revealed = true;
        this.enter('rise');
        cry(this, 'jorogumoRise');
      }
      return;
    }
    if (this.state === 'rise') {
      this.speed = 0;
      if (this.stateTime > 1.3) this.enter('scuttle');
      return;
    }
    if (prey && this.canGrab(prey, GRAB)) {
      this.catchOne(prey, 'shroud');
      return;
    }
    this.go('scuttle');
    if (prey) this.walkTo(prey, SCUTTLE * mul, dt, 1);
    else this.wander(dt, SCUTTLE * 0.6 * mul, party, [1, 3]);
  }

  netState() {
    return {
      flag: this.revealed,
      nest: { x: this.nest.x, z: this.nest.z },
      webs: this.webs.map((w, id) => ({ id, kind: w.kind, x: w.x, z: w.z, yaw: w.yaw })),
    };
  }

  applyNet(net) {
    if (net.flag != null) this.revealed = !!net.flag;
    if (net.nest) this.nest = nearestFloor(this.level, net.nest);
    if (net.webs) this.webs = net.webs;
  }

  animate(dt) {
    super.animate(dt);
    const { game } = this;
    const local = game?.player;
    if (local) {
      if (!this.banished && this.state !== 'dying' && this.inWeb(local)) {
        local.webSlow = Math.min(local.webSlow ?? 1, WEB_MOVE);
        const guest = game.coop?.active && !game.coop.isHost;
        if (guest) local.stamina = Math.max(0, (local.stamina ?? 1) - dt * WEB_DRAIN);
      } else if (local.webSlow === WEB_MOVE) local.webSlow = 1;
    }
    if (typeof document === 'undefined' || !game?.scene) return;
    this.props ??= new JorogumoWebs(game);
    this.props.show(this.webs, this.nest, this.state === 'dying' || this.banished);
  }

  clearDecoys() {
    this.props?.dispose();
    this.props = null;
  }
}
