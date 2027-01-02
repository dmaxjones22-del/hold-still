// Floor-gate mini games. Separate from the mission list. The host owns progress; guests copy the snapshot.
import { fromFloor } from '../maps/gen/floors.js';
import { GAMES } from './games.js';
import { chimePrompt, presentChimes } from './chimes.js';
import { buildCrankGate, buildDigitDecal, poseObjectives, setBrazierLit, setObjectiveLevel } from './objectiveProps.js';
import { snapObjectiveProps } from './placement.js';

export { GAMES };

const IDS = Object.keys(GAMES);

function dice(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function gridOf(map, floor, cell) {
  const [row, col] = fromFloor(map, { floor, cell });
  return { floor, cell, grid: [row, col] };
}

/** World position of a station spot, for checks that measure from the lane itself. */
function lanePoint(level, spot) {
  if (!spot?.grid || Number.isFinite(spot.x)) return spot;
  const cell = level.at(spot.grid[0], spot.grid[1]);
  return cell ? { ...spot, x: cell.x, z: cell.z, y: cell.y } : spot;
}

function fits(id, map, floor) {
  return GAMES[id].fits(map, floor);
}

/** Seeded pick, one game per unlock station, avoiding repeats on the same map when another fit remains. */
export function assignMiniGames(map, seed = map.seed ?? 1) {
  const rand = dice((seed >>> 0) + 17);
  const used = new Set();
  for (const station of map.miniGameStations ?? []) {
    if (station.serves?.purpose !== 'unlock') {
      station.miniGames = [];
      continue;
    }
    const choices = IDS.filter((id) => fits(id, map, station.floor) && !used.has(id));
    const pool = choices.length ? choices : IDS.filter((id) => fits(id, map, station.floor));
    const id = pool[Math.floor(rand() * pool.length)] ?? 'barricade';
    station.miniGames = [id];
    used.add(id);
  }
  return map.miniGameStations;
}

function anchorsOf(station, type) {
  return (station.anchors ?? []).filter((a) => a.type === type && a.cell);
}

/** Fill the places each chosen game needs from the station anchors already on the map. */
function prepareStation(map, station) {
  const areas = anchorsOf(station, 'area');
  const pickups = anchorsOf(station, 'pickup');
  const spots = anchorsOf(station, 'station');
  const here = gridOf(map, station.floor, station.cell);
  station.grid = here.grid;
  station.lane = {
    start: here,
    end: gridOf(map, station.floor, (spots[0] ?? areas[0] ?? station).cell ?? station.cell),
  };
  // A lane needs length. If the spare station is close, walk the end out along the floor anchors.
  const endCell = (areas[0] ?? pickups[0] ?? spots[0])?.cell ?? station.cell;
  station.lane.end = gridOf(map, station.floor, endCell);
  station.marks = pickups.slice(0, 3).map((a) => gridOf(map, a.floor, a.cell));
  while (station.marks.length < 3) station.marks.push(here);
  station.bells = [...pickups, ...spots].slice(0, 5).map((a) => gridOf(map, a.floor, a.cell));
  while (station.bells.length < 4) station.bells.push(here);
  station.braziers = areas.slice(0, 3).map((a) => gridOf(map, a.floor, a.cell));
  while (station.braziers.length < 3) station.braziers.push(gridOf(map, station.floor, (pickups[station.braziers.length] ?? station).cell ?? station.cell));
  station.vents = areas.slice(0, 3).map((a) => gridOf(map, a.floor, a.cell));
  while (station.vents.length < 2) station.vents.push(here);
  station.plates = [areas[0], areas[1] ?? spots[0] ?? station].map((a) => gridOf(map, a.floor ?? station.floor, a.cell ?? station.cell));
  station.crate = gridOf(map, station.floor, (pickups[0] ?? station).cell ?? station.cell);
  return station;
}

export class FloorGates {
  constructor(game) {
    this.game = game;
    this.level = game.level;
    this.map = game.level.map;
    this.seed = this.map.seed ?? 1;
    this.runs = [];
    this.openFloors = new Set([this.map.progression?.startFloor ?? 0]);
    this.opened = [];
  }

  place(object) {
    this.game.world?.place(object, object.position.x, object.position.y, object.position.z, 0, this.game.world.group);
  }

  /**
   * A Red Light lane saved before lanes carried world positions (or copied from a snapshot) gets them here,
   * otherwise the crossing can never be measured.
   */
  laneOf(state) {
    state.start = lanePoint(this.level, state.start);
    state.end = lanePoint(this.level, state.end);
    return state;
  }

  movers() {
    const game = this.game;
    if (!game) return [];
    const list = [game.player];
    if (game.coop?.active) {
      for (const remote of game.coop.remotes?.values() ?? []) if (!remote.escaped && !remote.dead) list.push(remote);
    }
    // A teammate on another storey is drawn folded onto the viewer's storey, so read where they really stand.
    return list.filter(Boolean).map((body) => (body !== this.game?.player && body.at ? teammateBody(body) : body));
  }

  caught(body, start) {
    const cell = this.level.at(start.grid[0], start.grid[1]);
    body.x = cell.x;
    body.z = cell.z;
  }

  inGas(body, station) {
    const floor = this.level.storeys ? null : null;
    void floor;
    const here = this.level.cellAt(body.x, body.z);
    if (!here) return false;
    return station.vents.some((v) => Math.abs(v.grid[0] - here.row) + Math.abs(v.grid[1] - here.col) < 8) || this.nearShut(here, station);
  }

  pastGas(body, station) {
    const end = station.lane.end;
    return Math.hypot(body.x - this.level.at(end.grid[0], end.grid[1]).x, body.z - this.level.at(end.grid[0], end.grid[1]).z) < 2.2;
  }

  nearShut(cell, station) {
    return this.shutFor(station).some((c) => c.row === cell.row && c.col === cell.col);
  }

  shutFor(station) {
    const floor = station.serves.floor;
    const cells = [];
    for (const connector of this.map.connectors ?? []) {
      if (connector.gate?.miniGameStation !== station.id) continue;
      if (connector.a.floor !== floor && connector.b.floor !== floor) continue;
      for (const shut of connector.shut ?? []) {
        const [row, col] = fromFloor(this.map, shut);
        const cell = this.level.at(row, col);
        if (cell) cells.push(cell);
      }
    }
    return cells;
  }

  applyShut() {
    const cells = new Set();
    for (const run of this.runs) {
      if (run.solved) continue;
      for (const cell of this.shutFor(run.station)) cells.add(cell);
    }
    this.level.gated = cells.size ? cells : null;
  }

  start(seed = this.seed) {
    this.seed = seed ?? 1;
    setObjectiveLevel(this.level);
    assignMiniGames(this.map, this.seed);
    this.runs = [];
    this.openFloors = new Set([0]);
    for (const station of this.map.miniGameStations ?? []) {
      if (station.serves?.purpose !== 'unlock') continue;
      prepareStation(this.map, station);
      const id = station.miniGames[0];
      const spec = GAMES[id];
      const state = spec.setup({ gates: this, station, level: this.level, map: this.map, game: this.game });
      const run = { station, id, spec, state, solved: false };
      this.runs.push(run);
      if (id === 'wallCode') {
        state.marks.forEach((mark) => {
          const decal = buildDigitDecal(mark);
          this.place(decal);
          (state.props ??= []).push(decal);
        });
      }
      if (id === 'crankLift') buildCrankGate(this, run);
    }
    this.applyShut();
    snapObjectiveProps(this);
    this.bind();
  }

  bind() {
    if (!this.game) return;
    this.game.bindInteractables();
  }

  interactables() {
    const out = [];
    // Every piece gets an index that stays the same for the whole match, solved stations included, so a guest's
    // "I pressed E on piece 7" names the same piece on the host.
    let index = 0;
    const add = (run, thing) => {
      thing.index = index++;
      if (!run.solved) out.push(thing);
    };
    for (const run of this.runs) {
      const at = run.station;
      const cell = this.level.at(...fromFloor(this.map, { floor: at.floor, cell: at.cell }));
      if (run.id === 'carryFlame') {
        add(run, { kind: 'minigame', role: 'source', run, x: run.state.source.x, z: run.state.source.z, reach: 2.2 });
        run.state.braziers.forEach((b, slot) => add(run, { kind: 'minigame', role: 'brazier', slot, run, x: b.x, z: b.z, reach: 2 }));
      } else {
        // Station props that were snapped elsewhere (a barricade moved into its doorway) are used from where they stand.
        const at = ['barricade', 'crankLift', 'wallCode'].includes(run.id) && run.state.at ? run.state.at : cell;
        add(run, { kind: 'minigame', role: 'station', run, x: at.x, z: at.z, reach: 2.2 });
      }
      if (run.id === 'chimes') {
        run.state.bells.forEach((bell, slot) => add(run, { kind: 'minigame', role: 'bell', slot, run, x: bell.x, z: bell.z, reach: 2 }));
      }
      if (run.id === 'twoPlates') add(run, { kind: 'minigame', role: 'crate', run, x: run.state.crate.x, z: run.state.crate.z, reach: 2 });
      if (run.id === 'wallCode') {
        run.state.marks.forEach((mark, slot) => add(run, { kind: 'minigame', role: 'digit', slot, run, x: mark.x, z: mark.z, reach: 2.2 }));
      }
    }
    return out;
  }

  /** Host: the piece a guest says they pressed [E] on, or null. */
  findPiece(index) {
    if (!Number.isInteger(index)) return null;
    return this.interactables().find((thing) => thing.index === index) ?? null;
  }

  /** The same piece, compared by its stable index (the lists are rebuilt on every lookup). */
  samePiece(a, b) {
    return !!a && !!b && a.kind === 'minigame' && b.kind === 'minigame' && Number.isInteger(a.index) && a.index === b.index;
  }

  prompt(target) {
    if (target?.kind !== 'minigame') return undefined;
    const run = target.run;
    if (run.solved) return '';
    if (target.role === 'bell') return chimePrompt(run, target.slot ?? target.index);
    if (target.role === 'digit') {
      const mark = run.state.marks[target.slot ?? target.index];
      return mark?.seen ? `Digit ${mark.digit}` : 'Something is written here';
    }
    return run.spec.prompt(run.state, run);
  }

  holding(target) {
    return target?.kind === 'minigame' && target.run?.spec.hold && !target.run.solved;
  }

  hold(target, dt, holder) {
    const run = target.run;
    if (!run || run.solved || !run.spec.hold) return;
    if (run.spec.hold(run.state, dt, { gates: this, station: run.station, game: this.game }, holder)) this.solve(run);
  }

  interact(target, holder = this.game?.player) {
    const run = target.run;
    if (!run || run.solved) return;
    let done = false;
    if (run.id === 'chimes' && target.role === 'bell') done = run.spec.ring(run.state, target.slot ?? target.index, { gates: this, game: this.game });
    else if (run.spec.interact) done = run.spec.interact(run.state, { gates: this, station: run.station, game: this.game }, target, holder);
    else if (run.id === 'redLight') done = run.state.crossed;
    if (done) this.solve(run);
  }

  update(dt) {
    const authority = !this.game?.coop?.active || this.game.coop.isHost;
    if (!authority) return;
    for (const run of this.runs) {
      if (run.solved || !run.spec.update) continue;
      // Do not tick a station on a floor that is still locked.
      if (!this.openFloors.has(run.station.floor)) continue;
      if (run.id === 'redLight') this.laneOf(run.state);
      if (run.spec.update(run.state, dt, { gates: this, station: run.station, game: this.game })) this.solve(run);
    }
  }

  solve(run) {
    if (run.solved) return;
    run.solved = true;
    this.openFloors.add(run.station.serves.floor);
    this.applyShut();
    this.opened.push(run.station.serves.floor);
    const line = 'Floor opened';
    this.game?.hud?.say(line, 3);
    if (typeof window !== 'undefined') window.holdStillUI?.toast?.(line, 'info');
    this.game?.coop?.noteFloorOpened?.(line);
  }

  async showFigures() {
    for (const run of this.runs) {
      if (run.id !== 'redLight' || run.figure) continue;
      try {
        const { createFacelessModel } = await import('../models/modelFactories.js');
        const body = createFacelessModel();
        const end = run.station.lane.end;
        const cell = this.level.at(end.grid[0], end.grid[1]);
        body.root.position.set(cell.x, cell.y, cell.z);
        this.game.scene.add(body.root);
        run.figure = body;
      } catch {
        // The figure is visual. The gate still works if the model is not loaded.
      }
    }
  }

  poseFigures(dt) {
    poseObjectives(this, dt);
    presentChimes(this, dt);
    for (const run of this.runs) {
      if (!run.figure) continue;
      const end = run.station.lane.end, start = run.station.lane.start;
      const a = this.level.at(end.grid[0], end.grid[1]), b = this.level.at(start.grid[0], start.grid[1]);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z) + (run.state.facing ? 0 : Math.PI);
      run.figure.root.rotation.y = yaw;
      run.figure.update?.(dt, { yaw, stillFor: run.state.facing ? 0 : 5 });
    }
  }

  snapshot() {
    return {
      open: [...this.openFloors],
      runs: this.runs.map((run) => ({
        id: run.station.id,
        game: run.id,
        solved: run.solved,
        state: slim(run.state),
      })),
    };
  }

  /** Tests that are only checking stairs can lift every gate. */
  openAll() {
    for (const run of this.runs) run.solved = true;
    for (let i = 0; i < (this.map.floors?.length ?? 1); i++) this.openFloors.add(i);
    this.applyShut();
  }

  applySnapshot(snap) {
    if (!snap) return;
    this.openFloors = new Set(snap.open ?? [0]);
    for (const row of snap.runs ?? []) {
      const run = this.runs.find((r) => r.station.id === row.id);
      if (!run) continue;
      run.solved = row.solved === true;
      if (row.state) mergeState(run.state, row.state);
      syncVisuals(run);
    }
    this.applyShut();
  }
}

function slim(state, seen = new WeakSet()) {
  if (!state || typeof state !== 'object') return state;
  if (seen.has(state)) return undefined;
  seen.add(state);
  const out = {};
  for (const [key, value] of Object.entries(state)) {
    if (key === 'props' || key === 'mesh' || value?.isObject3D) continue;
    // Bell animation is derived locally on each peer from the shared ring counter.
    if (key === 'rungAt' || key === 'ringing') continue;
    if (Array.isArray(value)) out[key] = value.map((item) => (item && typeof item === 'object' ? slim(item, seen) : item));
    else if (value && typeof value === 'object') out[key] = slim(value, seen);
    else out[key] = value;
  }
  return out;
}

export function needsFaceless(map) {
  return (map.miniGameStations ?? []).some((s) => s.miniGames?.includes('redLight'));
}

/** A teammate as the mini games see them: real position, and writes (Red Light sending them back) move the real one. */
function teammateBody(remote) {
  const view = {
    get x() { return remote.at.x; },
    set x(v) { remote.moveTo(v, remote.at.z); },
    get z() { return remote.at.z; },
    set z(v) { remote.moveTo(remote.at.x, v); },
  };
  for (const key of ['id', 'isStill', 'sprinting', 'locker', 'lungs', 'health', 'holdingBreath', 'flashlightOn', 'downed', 'velocity']) {
    Object.defineProperty(view, key, { get: () => remote[key], set: (v) => { remote[key] = v; }, enumerable: true });
  }
  return view;
}

/** Copies snapshot fields into live mini-game state without clobbering Three.js meshes. */
function mergeState(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (key === 'props' || key === 'mesh' || value?.isObject3D) continue;
    if (Array.isArray(value) && Array.isArray(target[key])) {
      value.forEach((item, i) => {
        if (item && typeof item === 'object' && target[key][i] && typeof target[key][i] === 'object') {
          mergeState(target[key][i], item);
        } else {
          target[key][i] = item;
        }
      });
      target[key].length = value.length;
    } else if (value && typeof value === 'object' && !Array.isArray(value) && target[key] && typeof target[key] === 'object') {
      mergeState(target[key], value);
    } else {
      target[key] = value;
    }
  }
}

function syncVisuals(run) {
  const { id, state } = run;
  if (id === 'twoPlates' && state.crate?.mesh) {
    state.crate.mesh.position.set(state.crate.x, state.crate.y, state.crate.z);
  } else if (id === 'carryFlame') {
    for (const b of state.braziers ?? []) {
      if (b.lit && b.mesh) setBrazierLit(b.mesh, true);
    }
  } else if (id === 'barricade' && Array.isArray(state.props)) {
    // Boards still up stay visible; pulled boards fall and fade in poseObjectives, which hides them afterwards.
    state.props.forEach((plank, i) => { if (plank && i < (state.left ?? 0)) plank.visible = true; });
  }
}
