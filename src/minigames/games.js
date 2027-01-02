// The eight floor-gate mini games. Each one keeps its own state and can be solved from tests without a renderer.
import * as THREE from 'three';
import { startChimeDemo, strikeBell, updateChimes } from './chimes.js';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function prop(kind, color, x, y, z) {
  const group = new THREE.Group();
  group.name = kind;
  if (kind === 'crank') {
    group.add(box(0.12, 1.1, 0.12, color, 0, 0.55, 0), box(0.55, 0.08, 0.08, 0xc4b48a, 0.2, 1.05, 0));
  } else if (kind === 'bell') {
    group.add(box(0.08, 0.7, 0.08, 0x3a342c, 0, 1.7, 0), new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.32, 8), mat(color)));
    group.children[1].position.y = 1.35;
  } else if (kind === 'brazier') {
    group.add(box(0.45, 0.7, 0.45, 0x3a342c, 0, 0.35, 0), box(0.28, 0.18, 0.28, color, 0, 0.78, 0));
  } else if (kind === 'plate') {
    group.add(box(1.1, 0.08, 1.1, color, 0, 0.04, 0));
  } else if (kind === 'plank') {
    group.add(box(1.6, 0.16, 0.12, color, 0, 1.1, 0));
  } else if (kind === 'vent') {
    group.add(box(0.7, 0.45, 0.12, color, 0, 1.4, 0));
  } else if (kind === 'keypad') {
    group.add(box(0.28, 0.4, 0.08, color, 0, 1.3, 0));
  } else if (kind === 'crate') {
    group.add(box(0.8, 0.8, 0.8, color, 0, 0.4, 0));
  } else {
    group.add(box(0.4, 0.4, 0.4, color, 0, 0.2, 0));
  }
  group.position.set(x, y, z);
  return group;
}

const cellPoint = (level, map, spot) => {
  const grid = spot.grid ?? spot.cell;
  const [row, col] = grid;
  const cell = level.at(row, col);
  return { x: cell.x, z: cell.z, y: cell.y, row, col };
};

function dice(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Shared helpers the gate controller hands each game. */
export function gameContext(gates, station) {
  return { gates, station, level: gates.level, map: gates.map, game: gates.game };
}

export const GAMES = {
  redLight: {
    id: 'redLight',
    name: 'Red Light',
    fits: () => true,
    placeholders: [],
    setup(ctx) {
      const rand = dice(ctx.gates.seed + ctx.station.floor * 17);
      const lane = ctx.station.lane;
      // Lane spots only carry grid cells; the crossing check needs world positions.
      const point = (spot) => ({ ...spot, ...cellPoint(ctx.level, ctx.map, spot) });
      return {
        id: 'redLight',
        facing: false,
        tell: 0,
        nextTurn: 1.6 + rand() * 1.4,
        start: point(lane.start),
        end: point(lane.end),
        crossed: false,
        props: [],
      };
    },
    prompt(state) {
      return state.facing ? 'It is looking. Hold still.' : 'Cross while its back is turned';
    },
    update(state, dt, ctx) {
      state.nextTurn -= dt;
      if (state.tell > 0) {
        state.tell -= dt;
        if (state.tell <= 0) state.facing = !state.facing;
      } else if (state.nextTurn <= 0) {
        state.tell = 0.45;
        state.nextTurn = 1.4 + Math.random() * 1.8;
      }
      const who = ctx.gates.movers();
      const laneStorey = ctx.gates.level.storeyOf(state.end.x);
      for (const body of who) {
        if (ctx.gates.level.storeys && ctx.gates.level.storeyOf(body.x) !== laneStorey) continue;
        const along = alongLane(body, state.start, state.end);
        // Reaching the figure's end of the lane (along = 1) is the finish, so check it before skipping the lane ends.
        if (along > 0.92 && along < 1.3 && acrossLane(body, state.start, state.end) < 3.2) {
          state.crossed = true;
          continue;
        }
        if (along < 0.08 || along > 0.98) continue;
        if (state.facing && !body.isStill && !body.locker) {
          ctx.gates.caught(body, state.start);
          ctx.game?.makeNoise(body.x, body.z, 32);
          ctx.game?.hud?.say('It saw you move.', 2.2);
        }
      }
      return state.crossed;
    },
  },

  crankLift: {
    id: 'crankLift',
    name: 'Crank Lift',
    fits: () => true,
    placeholders: ['crank'],
    setup(ctx) {
      const at = cellPoint(ctx.level, ctx.map, ctx.station);
      const mesh = prop('crank', 0x8a6232, at.x, at.y, at.z);
      ctx.gates.place(mesh);
      return { id: 'crankLift', progress: 0, at, props: [mesh], hold: true };
    },
    prompt(state) {
      return `Hold [E] Crank ${Math.round(state.progress * 100)}%`;
    },
    hold(state, dt, ctx, holder) {
      if (!holder) return false;
      state.progress = Math.min(1, state.progress + dt / 8);
      state.noise = (state.noise ?? 0) - dt;
      if (state.noise <= 0) {
        state.noise = 0.5;
        ctx.game?.makeNoise(holder.x, holder.z, 22);
      }
      return state.progress >= 1;
    },
  },

  wallCode: {
    id: 'wallCode',
    name: 'Wall Code',
    fits: (map, floor) => !map.theme?.outdoor || floor > 0,
    placeholders: ['keypad'],
    setup(ctx) {
      const rand = dice(ctx.gates.seed + 91 + ctx.station.floor);
      const code = [0, 1, 2].map(() => 1 + Math.floor(rand() * 9));
      const marks = ctx.station.marks.map((spot, i) => ({ ...cellPoint(ctx.level, ctx.map, spot), digit: code[i], seen: false }));
      const at = cellPoint(ctx.level, ctx.map, ctx.station);
      const mesh = prop('keypad', 0x2c3330, at.x, at.y, at.z);
      ctx.gates.place(mesh);
      return { id: 'wallCode', code, marks, entered: [], at, props: [mesh] };
    },
    prompt(state) {
      const found = state.marks.filter((m) => m.seen).length;
      if (found < 3) return `Find the three digits (${found}/3). They show in the flashlight.`;
      return `[E] Enter code ${state.code.join('')} (${state.entered.length}/3)`;
    },
    update(state, dt, ctx) {
      // Anyone's flashlight shows the digits, so a guest can find them without the host.
      const lit = ctx.gates.movers().filter((body) => body.flashlightOn);
      if (!lit.length) return false;
      for (const body of lit) {
        for (const mark of state.marks) {
          if (Math.hypot(body.x - mark.x, body.z - mark.z) < 2.4) mark.seen = true;
        }
      }
      return false;
    },
    interact(state, ctx) {
      if (state.marks.some((m) => !m.seen)) {
        ctx.game?.hud?.say('The digits only show in the flashlight.', 2);
        return false;
      }
      // Once all three digits are found, each press dials the next digit of the code.
      if (state.entered.length < 3) {
        state.entered.push(state.code[state.entered.length]);
      }
      if (state.entered.length === 3 && state.entered.join('') === state.code.join('')) return true;
      return false;
    },
    /** Test helper: reveal and enter the real code. */
    solve(state) {
      for (const mark of state.marks) mark.seen = true;
      state.entered = [...state.code];
      return true;
    },
  },

  chimes: {
    id: 'chimes',
    name: 'Chimes',
    fits: () => true,
    placeholders: ['bell'],
    setup(ctx) {
      const rand = dice(ctx.gates.seed + 40 + ctx.station.floor);
      const bells = ctx.station.bells.map((spot, i) => {
        const at = cellPoint(ctx.level, ctx.map, spot);
        const mesh = prop('bell', 0xb08a3a, at.x, at.y, at.z);
        ctx.gates.place(mesh);
        return { ...at, i, mesh, ringing: false, ringSeq: 0 };
      });
      const order = bells.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      return { id: 'chimes', bells, order: order.slice(0, Math.min(5, order.length)), step: 0, demo: { playing: false, play: 0, shown: [] }, ringSeq: 0, ringLog: [], props: bells.map((b) => b.mesh) };
    },
    prompt(state) {
      if (state.demo?.playing) return 'Listen to the bells…';
      return `[E] Ring the bells in order ${state.step}/${state.order.length}`;
    },
    update: updateChimes,
    ring(state, index, ctx) {
      if (state.demo?.playing) return false;
      if (!state.bells[index]) return false;
      strikeBell(state, index, ctx);
      if (state.order[state.step] !== index) {
        state.step = 0;
        const bell = state.bells[index];
        ctx.game?.makeNoise(bell.x, bell.z, 28);
        ctx.game?.hud?.say('Wrong bell. The tune starts again.', 2);
        startChimeDemo(state, 0.8);
        return false;
      }
      state.step += 1;
      return state.step >= state.order.length;
    },
  },

  carryFlame: {
    id: 'carryFlame',
    name: 'Carry the Flame',
    fits: () => true,
    placeholders: ['brazier'],
    setup(ctx) {
      const sourceAt = cellPoint(ctx.level, ctx.map, ctx.station);
      const source = prop('brazier', 0xff8a30, sourceAt.x, sourceAt.y, sourceAt.z);
      ctx.gates.place(source);
      const braziers = ctx.station.braziers.map((spot) => {
        const at = cellPoint(ctx.level, ctx.map, spot);
        const mesh = prop('brazier', 0x4a4038, at.x, at.y, at.z);
        ctx.gates.place(mesh);
        return { ...at, lit: false, mesh };
      });
      return { id: 'carryFlame', source: sourceAt, braziers, carrying: false, props: [source, ...braziers.map((b) => b.mesh)] };
    },
    prompt(state) {
      const lit = state.braziers.filter((b) => b.lit).length;
      return state.carrying ? `Carry the flame (${lit}/3). Do not sprint.` : `[E] Take the flame (${lit}/3)`;
    },
    update(state, dt, ctx) {
      if (!state.carrying) return state.braziers.every((b) => b.lit);
      const carrier = (state.carrier && state.carrier !== 'host'
        ? ctx.gates.movers().find((b) => b.id === state.carrier)
        : ctx.game?.player) ?? ctx.game?.player;
      if (!carrier) return state.braziers.every((b) => b.lit);
      const sprinting = carrier.sprinting === true || (!carrier.isStill && Math.hypot(carrier.velocity?.x ?? 0, carrier.velocity?.z ?? 0) > 4.2);
      if (sprinting || carrier.downed) {
        state.carrying = false;
        state.carrier = null;
        ctx.game?.hud?.say('The flame went out.', 2);
      }
      return state.braziers.every((b) => b.lit);
    },
    interact(state, ctx, target, holder) {
      if (target.role === 'source' || target.role === 'station') {
        state.carrying = true;
        state.carrier = holder?.id ?? 'host';
        return false;
      }
      const brazier = state.braziers[target.slot ?? target.index];
      if (!brazier || brazier.lit) return false;
      if (!state.carrying) {
        ctx.game?.hud?.say('Take a flame from the first brazier.', 2);
        return false;
      }
      brazier.lit = true;
      brazier.mesh.children[1].material.color.set(0xff8a30);
      state.carrying = false;
      return state.braziers.every((b) => b.lit);
    },
  },

  barricade: {
    id: 'barricade',
    name: 'Barricade',
    fits: () => true,
    placeholders: ['plank'],
    setup(ctx) {
      const at = cellPoint(ctx.level, ctx.map, ctx.station);
      const planks = Array.from({ length: 6 }, (_, i) => {
        const mesh = prop('plank', 0x6a4a2a, at.x, at.y + i * 0.22, at.z);
        ctx.gates.place(mesh);
        return mesh;
      });
      return { id: 'barricade', left: 6, pull: 0, at, props: planks, hold: true };
    },
    prompt(state) {
      return `Hold [E] Pry a plank (${6 - state.left} / 6)`;
    },
    hold(state, dt, ctx, holder) {
      if (!holder || state.left <= 0) return state.left <= 0;
      state.pull += dt;
      if (state.pull < 0.7) return false;
      state.pull = 0;
      state.left -= 1;
      const plank = state.props[state.left];
      if (plank) plank.visible = false;
      ctx.game?.makeNoise(holder.x, holder.z, 24);
      return state.left <= 0;
    },
  },

  gasStairwell: {
    id: 'gasStairwell',
    name: 'Gas Stairwell',
    fits: (map, floor) => !map.theme?.outdoor || /cave|cellar|tunnel|culvert/.test(`${map.floors?.[floor]?.id ?? ''} ${map.floors?.[floor]?.name ?? ''}`),
    placeholders: ['vent'],
    setup(ctx) {
      const vents = ctx.station.vents.map((spot) => {
        const at = cellPoint(ctx.level, ctx.map, spot);
        const mesh = prop('vent', 0x6a7870, at.x, at.y, at.z);
        ctx.gates.place(mesh);
        return { ...at, mesh };
      });
      return { id: 'gasStairwell', vents, reached: false, props: vents.map((v) => v.mesh) };
    },
    prompt() {
      return 'Hold your breath. Catch air at a vent.';
    },
    update(state, dt, ctx) {
      const bodies = ctx.gates.movers();
      for (const body of bodies) {
        if (!ctx.gates.inGas(body, ctx.station)) continue;
        const vent = state.vents.some((v) => Math.hypot(body.x - v.x, body.z - v.z) < 1.3);
        if (vent) {
          body.lungs = Math.min(1, (body.lungs ?? 1) + dt * 0.8);
          continue;
        }
        if (body.holdingBreath) body.lungs = Math.max(0, (body.lungs ?? 1) - dt / 6);
        else {
          body.lungs = Math.max(0, (body.lungs ?? 1) - dt / 3);
          if ((body.lungs ?? 1) <= 0) {
            body.health = Math.max(0, (body.health ?? 1) - dt * 0.08);
            ctx.game?.makeNoise(body.x, body.z, 16);
          }
        }
      }
      // Whoever gets past the gas opens the way, guest or host.
      if (bodies.some((body) => ctx.gates.pastGas(body, ctx.station))) state.reached = true;
      return state.reached;
    },
  },

  twoPlates: {
    id: 'twoPlates',
    name: 'Two Plates',
    fits: () => true,
    placeholders: ['plate', 'crate'],
    setup(ctx) {
      const plates = ctx.station.plates.map((spot) => {
        const at = cellPoint(ctx.level, ctx.map, spot);
        const mesh = prop('plate', 0x6a7068, at.x, at.y, at.z);
        ctx.gates.place(mesh);
        return { ...at, mesh };
      });
      const crateAt = cellPoint(ctx.level, ctx.map, ctx.station.crate);
      const crate = prop('crate', 0x6a4a2a, crateAt.x, crateAt.y, crateAt.z);
      ctx.gates.place(crate);
      return { id: 'twoPlates', plates, crate: { ...crateAt, mesh: crate }, held: 0, props: [...plates.map((p) => p.mesh), crate] };
    },
    prompt(state) {
      return state.held > 0 ? `Hold both plates ${state.held.toFixed(1)} / 3` : '[E] Drag the crate, or stand on a plate';
    },
    update(state, dt, ctx) {
      const bodies = ctx.gates.movers();
      const on = state.plates.map((plate) => bodies.some((b) => Math.hypot(b.x - plate.x, b.z - plate.z) < 0.85) || Math.hypot(state.crate.x - plate.x, state.crate.z - plate.z) < 0.9);
      if (on.every(Boolean)) state.held += dt;
      else state.held = 0;
      return state.held >= 3;
    },
    interact(state, ctx, target, holder) {
      if (target.role !== 'crate' || !holder) return false;
      const plate = state.plates[0];
      state.crate.x = plate.x;
      state.crate.z = plate.z;
      state.crate.mesh.position.set(plate.x, state.crate.y, plate.z);
      ctx.game?.makeNoise(holder.x, holder.z, 20);
      return false;
    },
  },
};

/** Metres from the lane's centre line. */
function acrossLane(body, start, end) {
  const dx = end.x - start.x, dz = end.z - start.z;
  const len = Math.hypot(dx, dz) || 1;
  return Math.abs((body.x - start.x) * dz - (body.z - start.z) * dx) / len;
}

function alongLane(body, start, end) {
  const dx = end.x - start.x, dz = end.z - start.z;
  const len = Math.hypot(dx, dz) || 1;
  return ((body.x - start.x) * dx + (body.z - start.z) * dz) / (len * len);
}

export { prop };
