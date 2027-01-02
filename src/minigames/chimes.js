// The Chimes station plays its order aloud. The host owns the playback; every peer animates and sounds
// the rings recorded in the shared mini-game state.
export const CHIME_INTERVAL = 0.8;
export const CHIME_TRIGGER = 5;
const CHIME_BELL_TRIGGER = 3;
const CHIME_LEAVE = 10;
const CHIME_COOLDOWN = 10;
const SWING_TIME = 3;
const NOTES = [523.25, 587.33, 659.25, 783.99, 880];

const hostTimers = new WeakMap();
const localViews = new WeakMap();

function timer(state) {
  let t = hostTimers.get(state);
  if (!t) {
    t = { next: 0, cooldown: 0, inside: false };
    hostTimers.set(state, t);
  }
  return t;
}

function distanceToArea(gates, state, station, body, bellsRadiusOnly = false) {
  const level = gates.level;
  if (level.storeys && state.bells.length && level.storeyOf(body.x) !== level.storeyOf(state.bells[0].x)) return { station: Infinity, bell: Infinity };
  const grid = station?.grid ?? null;
  const center = grid ? level.at(grid[0], grid[1]) : null;
  let bell = Infinity;
  for (const b of state.bells) bell = Math.min(bell, Math.hypot(body.x - b.x, body.z - b.z));
  return { station: center && !bellsRadiusOnly ? Math.hypot(body.x - center.x, body.z - center.z) : Infinity, bell };
}

function near(gates, state, station, body) {
  const d = distanceToArea(gates, state, station, body);
  return d.station <= CHIME_TRIGGER || d.bell <= CHIME_BELL_TRIGGER;
}

function begin(state, delay = 0) {
  const t = timer(state);
  if (state.demo.playing) return;
  state.demo.playing = true;
  state.demo.play += 1;
  state.demo.shown = [];
  t.next = delay;
}

/** Record one ring for the visual and audio layers on every peer. */
export function strikeBell(state, index, ctx) {
  const bell = state.bells[index];
  if (!bell) return;
  const seq = (state.ringSeq ?? 0) + 1;
  state.ringSeq = seq;
  bell.ringSeq = seq;
  bell.ringing = true;
  state.ringLog = [...(state.ringLog ?? []), [seq, index]].slice(-8);
  bell.rungAt = chimeClock(ctx.gates);
}

function chimeClock(gates) {
  return gates?._objectiveTime ?? gates?._chimeTime ?? 0;
}

export function startChimeDemo(state, delay = 0) {
  begin(state, delay);
}

export function updateChimes(state, dt, ctx) {
  const { gates } = ctx;
  const station = ctx.station;
  const t = timer(state);
  const bodies = gates.movers().filter((body) => !body.downed);

  if (!state.demo.playing) t.cooldown = Math.max(0, t.cooldown - dt);

  let close = false;
  for (const body of bodies) {
    if (near(gates, state, station, body)) close = true;
  }

  const atStation = bodies.some((body) => distanceToArea(gates, state, station, body).station <= CHIME_TRIGGER);
  const leftStation = bodies.every((body) => distanceToArea(gates, state, station, body).station > CHIME_LEAVE);
  if (state.demo.play === 0) {
    if (close) {
      t.inside = true;
      begin(state);
    }
  } else if (atStation && !t.inside) {
    t.inside = true;
    if (!state.demo.playing && t.cooldown <= 0) begin(state);
  } else if (leftStation) {
    t.inside = false;
  }

  if (!state.demo.playing) return false;
  t.next -= dt;
  while (state.demo.playing && t.next <= 1e-9) {
    const i = state.demo.shown.length;
    if (i < state.order.length) {
      const index = state.order[i];
      strikeBell(state, index, ctx);
      state.demo.shown.push(index);
      const bell = state.bells[index];
      ctx.game?.makeNoise(bell.x, bell.z, 28);
      t.next += CHIME_INTERVAL;
    } else {
      state.demo.playing = false;
      t.cooldown = CHIME_COOLDOWN;
    }
  }
  return false;
}

function sound(game, bell, index) {
  const audio = game?.audio;
  if (!audio?.tone) return;
  const f = NOTES[index % NOTES.length];
  const at = { x: bell.x, z: bell.z };
  audio.tone({ at, type: 'sine', from: f, duration: 1.1, gain: 0.34, echo: 0.45 });
  audio.tone({ at, type: 'sine', from: f * 2.76, duration: 0.55, gain: 0.12, echo: 0.3 });
  audio.tone({ at, type: 'triangle', from: f * 2, duration: 0.35, gain: 0.06, echo: 0.2 });
}

function labels(list) {
  return list.map((i) => i + 1).join(' – ');
}

/** Local presentation on host and guests: sounds, HUD hint, and the swinging part of each bell. */
export function presentChimes(gates, dt) {
  gates._chimeTime = (gates._chimeTime ?? 0) + dt;
  const game = gates.game;
  for (const run of gates.runs) {
    if (run.id !== 'chimes') continue;
    const { state } = run;
    const clock = chimeClock(gates);
    let view = localViews.get(state);
    if (!view) {
      view = { seq: 0, play: 0, playing: false, seen: state.bells.map(() => 0) };
      localViews.set(state, view);
    }

    for (const [seq, index] of state.ringLog ?? []) {
      if (seq <= view.seq) continue;
      view.seq = seq;
      const bell = state.bells[index];
      if (!bell) continue;
      view.seen[index] = seq;
      bell.rungAt = clock;
      bell.ringing = true;
      sound(game, bell, index);
    }

    for (const bell of state.bells) {
      const since = bell.rungAt == null ? Infinity : Math.max(0, clock - bell.rungAt);
      bell.ringing = since < SWING_TIME;
      const mesh = bell.mesh;
      if (!mesh) continue;
      const swing = since < SWING_TIME ? Math.sin(since * 11) * 0.45 * Math.exp(-since * 1.6) : 0;
      const nodes = mesh.userData?.nodes;
      if (nodes?.bell) {
        nodes.bell.rotation.z = swing;
        if (nodes.clapper) nodes.clapper.rotation.z = since < SWING_TIME ? Math.sin(since * 11 - 0.9) * 0.3 * Math.exp(-since * 1.6) : 0;
      } else if (mesh.name === 'bell' && mesh.children[1]?.isMesh) {
        // The placeholder bell hangs from the top of its cone.
        const cone = mesh.children[1];
        cone.rotation.z = swing;
        cone.position.x = 0.16 * Math.sin(swing);
        cone.position.y = 1.51 - 0.16 * Math.cos(swing);
      }
    }

    const player = game?.player;
    const d = player ? distanceToArea(gates, state, run.station, player) : { station: Infinity, bell: Infinity };
    const watching = !run.solved && Math.min(d.station, d.bell) <= 14;
    const hud = game?.hud;
    if (state.demo?.playing && !run.solved) {
      const key = state.demo.play + ':' + state.demo.shown.length;
      if (watching && hud && view.key !== key) {
        hud.say(state.demo.shown.length ? `Listen to the bells… ${labels(state.demo.shown)}` : 'Listen to the bells…', 1.6);
        view.key = key;
      }
    } else if (view.playing && watching && hud) {
      hud.say(`Now ring the bells in order: ${labels(state.demo.shown)}`, 5);
    }
    view.playing = !!state.demo?.playing;
  }
}

export function chimePrompt(run, slot) {
  if (run.state.demo?.playing) return 'Listen to the bells…';
  return `[E] Ring bell ${slot + 1}`;
}

export { near as nearChimes };
