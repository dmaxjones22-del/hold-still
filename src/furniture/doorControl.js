import { doorAxisBasis } from './doors.js';

/** Runtime state of the doors to dead-end rooms. Every door starts open. */
export class DoorControl {
  constructor(level, entries) {
    this.level = level;
    this.game = null;
    this.doors = entries.map((entry, index) => ({
      ...entry,
      kind: 'roomDoor',
      index,
      x: entry.cell.x,
      z: entry.cell.z,
      reach: 2.8,
      closed: false,
      openness: 1,
    }));
    for (const door of this.doors) {
      door.control = this;
      door.cell.roomDoor = door;
      if (door.localCell) door.localCell.roomDoor = door;
      this.pose(door);
    }
    level.doorControl = this;
  }

  isClosed(door) { return !!this.level.closedDoors?.has(door.cell); }

  pose(door) {
    if (!door.pivot) return;
    const { plan } = door;
    const t = door.openness * door.openness * (3 - 2 * door.openness);
    const angle = t * plan.angle * Math.PI / 180;
    const x = -plan.hingeSide * Math.cos(angle);
    const z = plan.swingSide * Math.sin(angle);
    door.pivot.rotation.y = Math.atan2(-z, x);
    // Fill the doorway when shut, even where a tight room required a shorter open leaf.
    const width = 1.76 + (plan.length - 1.76) * t;
    door.leaf.scale.x = width / plan.length;
  }

  set(door, closed, { silent = false, immediate = false, cause = 'player' } = {}) {
    if (!door) return false;
    closed = !!closed;
    if (door.closed === closed && this.isClosed(door) === closed) return false;
    door.closed = closed;
    door.lastCause = cause;
    const level = this.level;
    level.setDoorClosed(door.cell, closed);
    if (door.localLevel && door.localLevel !== level) door.localLevel.setDoorClosed(door.localCell, closed);

    // An open leaf blocks its thin slab; a closed leaf blocks the doorway instead.
    const toggle = (cell, boxes) => {
      if (!cell) return;
      for (const box of boxes) {
        const list = cell.solidBoxes ?? [];
        const at = list.indexOf(box);
        if (closed && at >= 0) list.splice(at, 1);
        if (!closed && at < 0) { cell.solidBoxes ??= []; cell.solidBoxes.push(box); }
      }
    };
    for (const part of door.colliders ?? []) toggle(part.cell, [part.box]);
    if (immediate) door.openness = closed ? 0 : 1;
    this.pose(door);

    const game = this.game;
    if (game && !silent) {
      const at = this.soundPoint(door);
      game.audio?.roomDoor?.(at, closed, cause === 'monster');
      if (cause === 'monster') {
        // Heard by other players as a positional sound, and by other monsters through the noise system.
        game.makeNoise?.(door.cell.x, door.cell.z, 14);
      }
    }
    return true;
  }

  /** Put the sound on the listener's side of the doorway it belongs to; other closed doors still muffle it. */
  soundPoint(door) {
    const player = this.game?.player;
    const { zDir } = doorAxisBasis(door.plan.door.axis);
    const c = door.cell;
    if (!player) return { x: c.x, z: c.z };
    const side = (player.z - c.z) * zDir[0] + (player.x - c.x) * zDir[1] < 0 ? -1 : 1;
    return { x: c.x + zDir[1] * side * 1.15, z: c.z + zDir[0] * side * 1.15 };
  }

  occupied(door) {
    const game = this.game;
    if (!game) return false;
    const bodies = [];
    const p = game.player;
    if (p && !game.coop?.out) bodies.push(p);
    for (const r of game.coop?.remotes?.values() ?? []) {
      if (r.living !== false && !r.dead && r.at) bodies.push(r.at);
    }
    for (const t of game.threats?.() ?? []) bodies.push(t);
    const c = door.cell;
    return bodies.some((b) => Math.abs(b.x - c.x) < 1.15 && Math.abs(b.z - c.z) < 1.15);
  }

  /** Player or guest request, handled by solo play or the host. */
  use(door, who) {
    if (!door) return false;
    const closing = !door.closed;
    if (closing && this.occupied(door)) {
      if (!who || who === this.game?.player) {
        this.game?.audio?.denied?.();
        this.game?.hud?.say?.('The doorway is occupied.', 1.5);
      }
      return false;
    }
    return this.set(door, closing);
  }

  /** Find the door the player is facing, from either side. */
  target(player) {
    if (!player || player.locker) return null;
    let best = null, bestScore = 0.3;
    for (const door of this.doors) {
      const dx = door.x - player.x, dz = door.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance > door.reach) continue;
      if (Math.abs(this.level.heightAt(door.x, door.z) - this.level.heightAt(player.x, player.z)) > 1.6) continue;
      const facing = distance < 0.5 ? 1 : (-dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / distance;
      if (facing < 0.35) continue;
      // Stop the sight ray just before a closed door, on the player's side.
      const k = distance > 1.7 ? (distance - 1.55) / distance : 0;
      const tx = distance > 1.7 ? door.x - dx * (1 - k) : player.x;
      const tz = distance > 1.7 ? door.z - dz * (1 - k) : player.z;
      if (distance > 1.7 && !this.level.canSee(player.x, player.z, tx, tz)) continue;
      if (distance <= 1.7 && !this.nearSide(door, player)) continue;
      const score = facing - distance * 0.1;
      if (score > bestScore) { best = door; bestScore = score; }
    }
    return best;
  }

  nearSide(door, player) {
    // Don't operate a door through the adjacent wall.
    const here = this.level.cellAt(player.x, player.z);
    if (!here) return false;
    if (here === door.cell) return true;
    return Math.abs(here.row - door.cell.row) + Math.abs(here.col - door.cell.col) === 1
      || this.level.canSee(player.x, player.z, door.closed ? player.x : door.x, door.closed ? player.z : door.z);
  }

  /** Monsters plan through closed doors; opening happens only when one reaches a doorway. */
  beginMonsters() {
    this.level.monsterDoors = true;
    for (const door of this.doors) {
      if (door.localLevel) door.localLevel.monsterDoors = true;
    }
  }

  pushDoors(threat) {
    if (!threat || threat.banished || !this.level.closedDoors?.size) return;
    for (const cell of [...this.level.closedDoors]) {
      const door = cell.roomDoor;
      if (!door) continue;
      const { zDir, xDir } = doorAxisBasis(door.plan.door.axis);
      const dx = threat.x - cell.x, dz = threat.z - cell.z;
      const along = Math.abs(dx * zDir[1] + dz * zDir[0]);
      const across = Math.abs(dx * xDir[1] + dz * xDir[0]);
      if (along <= 1.35 && across < 1.0) {
        this.set(door, false, { cause: 'monster' });
        continue;
      }
      // Approaching this particular doorway: the path, or a direct walk, enters the door cell.
      if (along < 1.55 && across < 1.15) {
        const path = Array.isArray(threat.path) ? threat.path : [];
        const aimed = path.slice(0, 2).some((p) => p === cell || (p && Math.abs(p.x - cell.x) < 0.01 && Math.abs(p.z - cell.z) < 0.01));
        if (aimed) this.set(door, false, { cause: 'monster' });
      }
    }
  }

  endMonsters() {
    this.level.monsterDoors = false;
    for (const door of this.doors) if (door.localLevel) door.localLevel.monsterDoors = false;
  }

  update(dt) {
    for (const door of this.doors) {
      const goal = door.closed ? 0 : 1;
      if (door.openness === goal) continue;
      const step = Math.max(0, dt) / 0.45;
      door.openness = goal > door.openness ? Math.min(goal, door.openness + step) : Math.max(goal, door.openness - step);
      this.pose(door);
    }
  }

  reset() {
    for (const door of this.doors) this.set(door, false, { silent: true, immediate: true });
  }

  closedList() {
    return this.doors.filter((d) => d.closed).map((d) => d.index);
  }

  applyFull(closed) {
    const set = new Set(closed);
    for (const door of this.doors) {
      const want = set.has(door.index);
      if (door.closed !== want) this.set(door, want, { silent: !this.synced });
    }
    this.synced = true;
  }

  applyDelta(changes) {
    for (const change of changes) {
      if (!Array.isArray(change)) continue;
      const door = this.doors[change[0]];
      if (door && [0, 1, 2].includes(change[1])) this.set(door, change[1] === 1, { cause: change[1] === 2 ? 'monster' : 'player' });
    }
  }
}
