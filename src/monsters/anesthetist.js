// The Anesthetist — a masked doctor that floods a few connected rooms with sleeping gas.
// Sleepiness builds while a survivor stays in the haze. Anyone who falls asleep snores, and it goes straight to them.
import * as THREE from 'three';
import { SIDES } from '../level.js';
import { PartyWalker } from './party.js';
import { between, pick, rand } from './common.js';
import { cry } from './sounds.js';

/** Starting values for playtesting. */
export const ANESTHETIST = Object.freeze({
  roomsMin: 2,
  roomsMax: 3,
  opening: 8,
  releaseSeconds: 3,
  holdSeconds: 20,
  clearSeconds: 3,
  cooldownSeconds: 15,
  sealChance: 1 / 3,
  buildPerSecond: 0.09,
  sheetMul: 0.42,
  recoverPerSecond: 0.14,
  drowsySlow: 0.28,
  snoreLoudness: 42,
  snoreEvery: 1.5,
  grabRange: 1.25,
  patrolSpeed: 1.6,
  stalkSpeed: 2.6,
  sleeperHuntSpeed: 4.3,
  sightRange: 8,
  walkHear: 8,
  sprintHear: 20,
  wakeRange: 2.4,
  maxCells: 1400,
  startClear: 10,
});

const SPEED = {
  patrol: ANESTHETIST.patrolSpeed,
  stalk: ANESTHETIST.stalkSpeed,
  sleeper: ANESTHETIST.sleeperHuntSpeed,
};

export function sheetSlows(who) {
  return (who?.sheetFor ?? 0) > 0;
}

export function inGasAt(level, cells, place) {
  if (!level || !cells?.size || !place) return false;
  if (place.locker) return false;
  const cell = level.cellAt(place.x, place.z);
  return !!(cell && cells.has(cell));
}

/** How fast sleepiness changes this frame. Positive fills, negative recovers. */
export function sleepDelta({ inGas = false, sheet = false, asleep = false } = {}) {
  if (asleep) return 0;
  if (!inGas) return -ANESTHETIST.recoverPerSecond;
  return ANESTHETIST.buildPerSecond * (sheet ? ANESTHETIST.sheetMul : 1);
}

export function tickSleepiness(who, dt, { inGas = false } = {}) {
  if (!who || who.downed || who.escaped || who.dead) return who;
  if (who.asleep) {
    who.sleepiness = 1;
    who.snoring = true;
    return who;
  }
  const next = (who.sleepiness ?? 0) + sleepDelta({ inGas, sheet: sheetSlows(who) }) * dt;
  who.sleepiness = Math.max(0, Math.min(1, next));
  if (who.sleepiness >= 1) {
    who.asleep = true;
    who.snoring = true;
    who.sleepiness = 1;
    who.velocity = { x: 0, z: 0 };
  } else {
    who.snoring = false;
  }
  return who;
}

export function wakeFromSalts(who) {
  if (!who) return false;
  const was = !!who.asleep || (who.sleepiness ?? 0) > 0.2;
  who.asleep = false;
  who.snoring = false;
  who.sleepiness = Math.min(who.sleepiness ?? 0, 0.28);
  return was;
}

/** Copy host sleep fields onto a survivor. Missing fields stay asleep-safe for old snapshots. */
export function applySleepNet(who, state = {}) {
  if (!who) return who;
  if (Number.isFinite(state.sleepiness)) who.sleepiness = Math.max(0, Math.min(1, state.sleepiness));
  if ('asleep' in state) who.asleep = state.asleep === true;
  if ('snoring' in state) who.snoring = state.snoring === true;
  else who.snoring = !!who.asleep;
  if (who.asleep) {
    who.sleepiness = 1;
    who.snoring = true;
    who.velocity = { x: 0, z: 0 };
  }
  return who;
}

export function sleepNetFields(who) {
  return {
    sleepiness: Math.round(((who?.sleepiness ?? 0) * 1000)) / 1000,
    asleep: who?.asleep === true,
    snoring: who?.snoring === true,
  };
}

export function drowsySlowMul(who) {
  if (!who || who.asleep) return 0;
  const n = who.sleepiness ?? 0;
  if (n < 0.2) return 1;
  return 1 - ANESTHETIST.drowsySlow * n;
}

function walkable(level, cell) {
  return cell && !cell.phantom && !level.blocksMovement(cell);
}

function isDoor(cell) {
  return cell?.char === '+';
}

/** Rooms are walkable pockets split by doorways. Door cells belong to every room they touch. */
export function roomsOf(level) {
  const seen = new Set();
  const rooms = [];
  for (const cell of level.floor) {
    if (seen.has(cell) || isDoor(cell)) continue;
    const members = [];
    const stack = [cell];
    seen.add(cell);
    while (stack.length) {
      const cur = stack.pop();
      members.push(cur);
      for (const [dr, dc] of SIDES) {
        const next = level.at(cur.row + dr, cur.col + dc);
        if (!walkable(level, next) || isDoor(next) || seen.has(next)) continue;
        if (level.storeyOf(next.x) !== level.storeyOf(cur.x)) continue;
        seen.add(next);
        stack.push(next);
      }
    }
    if (members.length) rooms.push(members);
  }
  return rooms;
}

function roomIndexAt(rooms, cell) {
  return rooms.findIndex((room) => room.includes(cell));
}

function neighboursOf(level, rooms, index) {
  const room = rooms[index] ?? [];
  const out = new Set();
  for (const cell of room) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (!isDoor(next)) continue;
      for (const [er, ec] of SIDES) {
        const beyond = level.at(next.row + er, next.col + ec);
        if (!walkable(level, beyond) || isDoor(beyond)) continue;
        const other = roomIndexAt(rooms, beyond);
        if (other >= 0 && other !== index) out.add(other);
      }
    }
  }
  return [...out];
}

function cellsForRooms(level, rooms, ids) {
  const cells = new Set();
  for (const id of ids) {
    for (const cell of rooms[id] ?? []) cells.add(cell);
    for (const cell of rooms[id] ?? []) {
      for (const [dr, dc] of SIDES) {
        const next = level.at(cell.row + dr, cell.col + dc);
        if (isDoor(next) && walkable(level, next)) cells.add(next);
      }
    }
  }
  return cells;
}

function clusterFallback(level, seed, limit = 28) {
  const cells = new Set();
  const stack = [seed];
  const seen = new Set([seed]);
  while (stack.length && cells.size < limit) {
    const cur = stack.pop();
    cells.add(cur);
    for (const [dr, dc] of SIDES) {
      const next = level.at(cur.row + dr, cur.col + dc);
      if (!walkable(level, next) || seen.has(next)) continue;
      if (level.storeyOf(next.x) !== level.storeyOf(seed.x)) continue;
      if (between(next, seed) > 14) continue;
      seen.add(next);
      stack.push(next);
    }
  }
  return cells;
}

function safeRoomCells(game) {
  const room = game?.objectives?.anchors?.safeRoom ?? game?.objectives?.safeRoom;
  if (!room) return new Set();
  if (room.cells) return new Set(room.cells);
  const cell = room.cell ?? room;
  return cell ? new Set([cell]) : new Set();
}

/** Doorways and the first cells beyond them. A sealed release fills every one of these. */
export function exitsOf(level, gas) {
  const exits = new Set();
  for (const cell of gas) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (!walkable(level, next) || gas.has(next)) continue;
      exits.add(next);
    }
  }
  return exits;
}

function sealExits(level, cells) {
  for (const cell of exitsOf(level, cells)) cells.add(cell);
  return cells;
}

/** Pick 2–3 connected rooms away from the start. Host-only. Door cells stay gassed so no release has a clean route. */
export function pickGasRooms(level, game = null, avoid = null, { seal = false, roomCount = null } = {}) {
  const [start] = level.find('S');
  const rooms = roomsOf(level);
  const blocked = safeRoomCells(game);
  const want = roomCount ?? (Math.random() < 0.5 ? ANESTHETIST.roomsMin : ANESTHETIST.roomsMax);
  const usable = rooms
    .map((members, i) => ({ i, members }))
    .filter(({ members }) => members.some((cell) => between(cell, start) > ANESTHETIST.startClear && !blocked.has(cell)));
  let cells = null;
  if (usable.length >= 2) {
    const far = usable.filter(({ members }) => !avoid || members.every((cell) => between(cell, avoid) > 8));
    const seed = pick((far.length ? far : usable).map((row) => row.i));
    const chosen = [seed];
    const frontier = [...neighboursOf(level, rooms, seed)];
    while (chosen.length < want && frontier.length) {
      const next = frontier.shift();
      if (chosen.includes(next)) continue;
      chosen.push(next);
      for (const n of neighboursOf(level, rooms, next)) if (!chosen.includes(n) && !frontier.includes(n)) frontier.push(n);
    }
    cells = cellsForRooms(level, rooms, chosen);
    // Keep door cells gassed so leaving always walks through the haze. A clean doorway would be an easy way out.
    for (const cell of [...cells]) {
      if (isDoor(cell)) continue;
      if (blocked.has(cell) || between(cell, start) < 6) cells.delete(cell);
    }
    if (!cells.size) cells = null;
  }
  if (!cells) {
    const spots = level.floor.filter((cell) => between(cell, start) > ANESTHETIST.startClear && !blocked.has(cell));
    const seed = pick(spots.length ? spots : level.floor);
    cells = clusterFallback(level, seed);
  }
  if (seal) sealExits(level, cells);
  return cells;
}

class GasHaze {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'anesthetist-gas';
    game.scene?.add(this.group);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0x6dcf7a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
    });
    this.meshes = new Map();
  }

  show(cells, dt, fade = 1) {
    const keep = new Set(cells);
    for (const [cell, mesh] of this.meshes) {
      if (keep.has(cell)) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      this.meshes.delete(cell);
    }
    const t = (this.game.seconds ?? 0);
    for (const cell of cells) {
      let mesh = this.meshes.get(cell);
      if (!mesh) {
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), this.mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(cell.x, (cell.y ?? 0) + 0.08, cell.z);
        this.group.add(mesh);
        this.meshes.set(cell, mesh);
      }
      mesh.position.y = (cell.y ?? this.game.level.heightAt(cell.x, cell.z) ?? 0) + 0.08 + Math.sin(t * 1.4 + cell.col) * 0.03;
    }
    this.mat.opacity = (0.16 + Math.sin(t * 2.1) * 0.05) * Math.max(0, Math.min(1, fade));
    void dt;
  }

  dispose() {
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.clear();
    this.mat.dispose();
    this.group.removeFromParent();
  }
}

export class Anesthetist extends PartyWalker {
  constructor(options) {
    super(options);
    this.deaths = {
      chase: ['The Anesthetist caught you', 'Leave the gas. An Old Sheet slows the sleep, and Smelling Salts wake anyone who went under.'],
      sleep: ['You fell asleep in the gas', 'The snoring drew it straight to you. Get out of the haze, or have someone wake you with Smelling Salts.'],
    };
    this.order = new Map(this.level.floor.map((cell, i) => [cell, i]));
    this.reset();
  }

  reset() {
    super.reset();
    this.haze?.dispose();
    this.haze = null;
    this.gas = new Set();
    this.gasLeft = 0;
    this.clearLeft = 0;
    this.coolLeft = ANESTHETIST.opening;
    this.releaseFor = 0;
    this.sealed = false;
    this.snoreIn = 0;
    this.ventAt = null;
    this.prey = null;
    this.enter('wander');
  }

  hear(x, z, radius, loudness = 0) {
    if (this.banished || this.state === 'stunned' || this.distanceTo({ x, z }) > radius) return;
    const spot = this.level.blocksMovement(this.level.cellAt(x, z)) ? this.level.nearestFloor(x, z) : { x, z };
    if (loudness >= ANESTHETIST.snoreLoudness - 1 || this.state === 'hunt' || this.state === 'stalk') {
      this.goal = spot;
      this.prey = null;
      this.go('stalk');
      this.repathIn = 0;
      return;
    }
    // Walking carries about loudness 15; sprinting about 35. Both pull it off patrol.
    if (loudness >= 12) {
      this.goal = spot;
      this.prey = null;
      this.go('stalk');
      this.repathIn = 0;
      return;
    }
    this.onNoise(spot);
  }

  litMover(party) {
    return party.find((s) => {
      if (!s || s.asleep || s.locker || s.isStill) return false;
      const lit = !!(s.flashlightOn || (s.burst ?? 0) > 0.2);
      return lit && this.distanceTo(s) <= ANESTHETIST.sightRange && this.sees(s);
    }) ?? null;
  }

  gasCells() {
    return this.gas;
  }

  inGas(who) {
    return inGasAt(this.level, this.gas, who);
  }

  flood(game, { seal = Math.random() < ANESTHETIST.sealChance } = {}) {
    this.sealed = !!seal;
    this.gas = pickGasRooms(this.level, game, this.ventAt, { seal: this.sealed });
    if (this.gas.size > ANESTHETIST.maxCells) {
      this.gas = new Set([...this.gas].slice(0, ANESTHETIST.maxCells));
      if (this.sealed) sealExits(this.level, this.gas);
    }
    const first = [...this.gas][0];
    this.ventAt = first ? { x: first.x, z: first.z } : { x: this.x, z: this.z };
    this.gasLeft = ANESTHETIST.holdSeconds;
    this.clearLeft = 0;
    cry(this, 'gasHiss', 0.9);
    this.game?.makeNoise?.(this.ventAt.x, this.ventAt.z, 10);
  }

  clearGas() {
    this.gas = new Set();
    this.gasLeft = 0;
    this.clearLeft = 0;
    this.sealed = false;
    this.coolLeft = ANESTHETIST.cooldownSeconds;
    this.ventAt = null;
  }

  gasFade() {
    if (this.clearLeft > 0) return this.clearLeft / ANESTHETIST.clearSeconds;
    return this.gas.size ? 1 : 0;
  }

  tickSleep(party, dt) {
    for (const s of party) {
      const guestPredict = this.game?.coop?.active && !this.game.coop.isHost;
      if (guestPredict) continue;
      tickSleepiness(s, dt, { inGas: this.inGas(s) });
      const slow = drowsySlowMul(s);
      if (s.asleep) {
        s.slowMul = 0;
        s.velocity = { x: 0, z: 0 };
      } else if ((s.sleepiness ?? 0) > 0.2) {
        s.slowMul = Math.min(s.slowMul ?? 1, slow);
      }
    }
  }

  snore(party, dt) {
    this.snoreIn -= dt;
    const sleeper = party.find((s) => s.asleep && !s.downed && !s.escaped);
    if (!sleeper) return null;
    if (this.snoreIn <= 0) {
      this.snoreIn = ANESTHETIST.snoreEvery;
      this.game?.makeNoise?.(sleeper.x, sleeper.z, ANESTHETIST.snoreLoudness);
      cry({ audio: this.audio, x: sleeper.x, z: sleeper.z, onCry: this.onCry }, 'snore', 0.7);
    }
    return sleeper;
  }

  update(dt, player, survivors) {
    const party = this.living(player, survivors);
    this.tickSleep(party, dt);
    if (this.begin(dt)) {
      this.present(dt);
      return;
    }

    if (this.gasLeft > 0) {
      this.gasLeft -= dt;
      if (this.gasLeft <= 0) {
        this.gasLeft = 0;
        this.clearLeft = ANESTHETIST.clearSeconds;
      }
    } else if (this.clearLeft > 0) {
      this.clearLeft -= dt;
      if (this.clearLeft <= 0) this.clearGas();
    } else {
      this.coolLeft -= dt;
    }

    const sleeper = this.snore(party, dt);
    if (sleeper) {
      this.prey = sleeper;
      this.go('stalk');
      if (this.canGrab(sleeper, ANESTHETIST.grabRange) || this.distanceTo(sleeper) < ANESTHETIST.grabRange) {
        this.catchOne(sleeper, 'sleep');
        this.present(dt);
        return;
      }
      this.walkTo(sleeper, SPEED.sleeper * (1 + this.anger * 0.08), dt);
      this.present(dt);
      return;
    }

    if (this.releaseFor > 0) {
      this.releaseFor -= dt;
      this.speed = 0;
      this.go('release');
      if (this.releaseFor <= 0) this.flood(this.game);
      this.present(dt);
      return;
    }

    if (this.gas.size === 0 && this.clearLeft <= 0 && this.coolLeft <= 0) {
      this.releaseFor = ANESTHETIST.releaseSeconds;
      this.go('release');
      cry(this, 'gasHiss', 0.45);
      this.present(dt);
      return;
    }

    const seen = this.litMover(party);
    if (seen) {
      this.prey = seen;
      this.go('stalk');
      if (this.canGrab(seen, ANESTHETIST.grabRange)) {
        this.catchOne(seen, 'chase');
        this.present(dt);
        return;
      }
      this.walkTo(seen, SPEED.stalk * (1 + this.anger * 0.08), dt);
      this.present(dt);
      return;
    }

    for (const s of party) {
      if (s.asleep) continue;
      if (this.canGrab(s, ANESTHETIST.grabRange) && (this.state === 'stalk' || (this.inGas(s) && (s.sleepiness ?? 0) > 0.7))) {
        this.catchOne(s, 'chase');
        this.present(dt);
        return;
      }
    }

    if (this.state === 'stalk' && this.goal) {
      if (this.walkTo(this.goal, SPEED.stalk, dt, 0.6)) this.go('patrol');
      this.present(dt);
      return;
    }

    this.go(this.gas.size ? 'patrol' : 'wander');
    const pace = SPEED.patrol;
    if (!this.goal || this.walkTo(this.goal, pace, dt, 0.5)) {
      const focus = this.nearest(party) ?? player;
      this.goal = this.gas.size
        ? pick([...this.gas]) ?? this.wanderSpot(focus, true)
        : this.wanderSpot(focus, this.alive < 12);
    }
    this.present(dt);
  }

  present(dt) {
    const { game } = this;
    const player = game?.player;
    if (player && game.look) {
      const n = player.sleepiness ?? 0;
      if (n > 0.05 || player.asleep) {
        game.look.tint.setRGB(0.12, 0.28, 0.14);
        game.look.tintAmount = Math.max(game.look.tintAmount ?? 0, player.asleep ? 0.72 : n * 0.55);
        if (player.asleep) game.look.fade = Math.max(game.look.fade ?? 0, 0.45);
      }
      if (this.inGas(player)) game.hint?.('anesthetist-gas', 'Sleeping gas. Leave the room.');
      if ((player.sleepiness ?? 0) > 0.35) game.hint?.('anesthetist-sleep', 'You are getting drowsy. Get out, or cover up with an Old Sheet.');
      if (player.asleep) game.hud?.say?.('You are asleep. Use Smelling Salts.', 1.2);
    }
    this.animate(dt);
    if (typeof document === 'undefined' || !game?.scene) return;
    this.haze ??= new GasHaze(game);
    this.haze.show(this.gas, dt, this.gasFade());
  }

  animate(dt) {
    super.animate(dt);
    const { game } = this;
    const player = game?.player;
    if (player) {
      const slow = drowsySlowMul(player);
      if (player.asleep) {
        player.slowMul = 0;
        player.velocity = { x: 0, z: 0 };
      } else if ((player.sleepiness ?? 0) > 0.2) {
        player.slowMul = Math.min(player.slowMul ?? 1, slow);
      }
    }
    if (player && game.look) {
      const n = player.sleepiness ?? 0;
      if (n > 0.05 || player.asleep) {
        game.look.tint.setRGB(0.12, 0.28, 0.14);
        game.look.tintAmount = Math.max(game.look.tintAmount ?? 0, player.asleep ? 0.72 : n * 0.55);
        if (player.asleep) game.look.fade = Math.max(game.look.fade ?? 0, 0.45);
      }
    }
    const hazeOn = this.releaseFor > 0 || this.gas.size > 0;
    this.model?.root?.traverse?.((node) => {
      if (/^Haze\d/.test(node.name)) node.visible = hazeOn;
    });
    if (typeof document === 'undefined' || !game?.scene) return;
    this.haze ??= new GasHaze(game);
    this.haze.show(this.gas, dt, this.gasFade());
  }

  clearDecoys() {
    this.haze?.dispose();
    this.haze = null;
    this.gas = new Set();
    const party = this.game?.coop?.livingSurvivors?.() ?? (this.game?.player ? [this.game.player] : []);
    for (const s of party) {
      if (!s) continue;
      s.sleepiness = 0;
      s.asleep = false;
      s.snoring = false;
    }
  }

  netState() {
    return {
      cells: [...this.gas].map((cell) => this.order.get(cell)).filter((i) => Number.isInteger(i)),
      meter: this.gasLeft > 0
        ? Math.min(1, this.gasLeft / ANESTHETIST.holdSeconds)
        : (this.clearLeft > 0 ? Math.min(1, this.clearLeft / ANESTHETIST.clearSeconds) : 0),
      flag: this.releaseFor > 0,
    };
  }

  applyNet({ cells, meter, flag } = {}) {
    if (cells) {
      const now = new Set(cells.map((i) => this.level.floor[i]).filter(Boolean));
      this.gas = now;
    }
    if (Number.isFinite(meter)) this.gasLeft = meter * ANESTHETIST.holdSeconds;
    if (flag) this.releaseFor = Math.max(this.releaseFor, 0.2);
  }

  isComingFor(player) {
    return !!player?.asleep || this.prey === player || this.state === 'stalk';
  }

  isInEarshot() {
    return this.state === 'stalk';
  }
}
