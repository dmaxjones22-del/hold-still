// Patient Zero bodies, raised zombies, and co-op conversion. Pure rules so node tests can run them
// without Three.js. Host (or solo) owns every raise, conversion and zombie grab.

export const KIND = 'patientzero';
export const RAISE_SECONDS = 4;
export const RISE_SECONDS = 4;
export const WEIGH_SECONDS = 4;
export const SHEET_COVER_SECONDS = 18;
export const ZOMBIE_SPEED = 1.25;
export const ZOMBIE_GRAB = 1.15;
export const BODY_REACH = 2.2;
export const SALT_BODY_RANGE = 2.4;
export const FLARE_BODY_RANGE = 2.6;
export const SHEET_BODY_RANGE = 2.4;

const between = (a, b) => Math.hypot((a.x ?? 0) - (b.x ?? 0), (a.z ?? 0) - (b.z ?? 0));

function rngFrom(seed) {
  let s = (Math.floor(Number(seed)) || 1) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function startOf(level) {
  return level?.find?.('S')?.[0] ?? { x: 0, z: 0 };
}

function exitOf(level) {
  return level?.find?.('X')?.[0] ?? null;
}

function worldOfSpot(level, spot) {
  if (!spot) return null;
  if (Number.isFinite(spot.x) && Number.isFinite(spot.z)) return { x: spot.x, z: spot.z };
  const cell = 2;
  if (Number.isInteger(spot.row) && Number.isInteger(spot.col)) {
    const found = level?.at?.(spot.row, spot.col);
    if (found && Number.isFinite(found.x)) return { x: found.x, z: found.z };
    return { x: spot.col * cell + 1, z: spot.row * cell + 1 };
  }
  return null;
}

function usableBodySpot(level, spot, start, exit) {
  if (!spot) return false;
  if (between(spot, start) < 8) return false;
  if (exit && between(spot, exit) < 4) return false;
  if (level?.blocksMovement && level.cellAt && level.blocksMovement(level.cellAt(spot.x, spot.z))) return false;
  return true;
}

/** Places 4–5 bodies in solo and 1–2 in co-op, away from start and never on the exit. */
export function seedBodySpots(level, { coop = false, seed = 1 } = {}) {
  const rng = rngFrom(seed);
  const start = startOf(level);
  const exit = exitOf(level);
  const want = coop ? (rng() < 0.5 ? 1 : 2) : (rng() < 0.5 ? 4 : 5);
  const marked = (level?.map?.strays?.bodies ?? [])
    .map((spot) => worldOfSpot(level, spot))
    .filter((spot) => usableBodySpot(level, spot, start, exit));
  const floor = (level?.floor ?? [])
    .filter((cell) => usableBodySpot(level, cell, start, exit));
  const pool = shuffle(marked.length ? marked : floor, rng);
  const picked = [];
  for (const spot of pool) {
    if (picked.length >= want) break;
    if (picked.some((other) => between(other, spot) < 6)) continue;
    picked.push({ x: spot.x, z: spot.z });
  }
  if (picked.length < want) {
    for (const spot of shuffle(floor, rng)) {
      if (picked.length >= want) break;
      if (picked.some((other) => between(other, spot) < 4)) continue;
      if (!usableBodySpot(level, spot, start, exit)) continue;
      picked.push({ x: spot.x, z: spot.z });
    }
  }
  return picked;
}

function emptyBody(id, x, z) {
  return {
    id, x, z,
    status: 'lying',
    raiseT: 0,
    coverFor: 0,
    weighT: 0,
    fromPlayer: null,
  };
}

export function createInfectedState() {
  return {
    bodies: [],
    zombies: [],
    conversions: [],
    firstDownedBy: {},
    nextBodyId: 1,
    nextZombieId: 1,
    seeded: false,
    raiseTarget: null,
  };
}

export function resetInfected(state) {
  const next = createInfectedState();
  Object.assign(state, next);
  return state;
}

export function seedInfected(state, level, opts = {}) {
  resetInfected(state);
  const spots = seedBodySpots(level, opts);
  for (const spot of spots) {
    state.bodies.push(emptyBody(state.nextBodyId++, spot.x, spot.z));
  }
  state.seeded = true;
  return state;
}

export function raisableBodies(state) {
  return (state?.bodies ?? []).filter((body) => body.status === 'lying' || body.status === 'raising');
}

export function nearestRaisable(state, from) {
  return raisableBodies(state).reduce((best, body) => (
    !best || between(from, body) < between(from, best) ? body : best
  ), null);
}

export function bodyById(state, id) {
  return (state?.bodies ?? []).find((body) => body.id === id) ?? null;
}

export function nearestBody(state, from, range = BODY_REACH) {
  return (state?.bodies ?? [])
    .filter((body) => body.status === 'lying' || body.status === 'raising' || body.status === 'covered')
    .filter((body) => between(from, body) <= range)
    .sort((a, b) => between(from, a) - between(from, b))[0] ?? null;
}

function stopRaise(state, body) {
  if (!body) return;
  if (body.status === 'raising') {
    body.status = 'lying';
    body.raiseT = 0;
  }
  if (state.raiseTarget === body.id) state.raiseTarget = null;
}

/** Salt: quiet and permanent. */
export function saltBody(state, body) {
  if (!body || body.status === 'salted' || body.status === 'burned' || body.status === 'weighed' || body.status === 'risen') return false;
  stopRaise(state, body);
  body.status = 'salted';
  body.coverFor = 0;
  return true;
}

/** Flare: burns the body. Visible light. */
export function burnBody(state, body) {
  if (!body || body.status === 'salted' || body.status === 'burned' || body.status === 'weighed' || body.status === 'risen') return false;
  stopRaise(state, body);
  body.status = 'burned';
  body.coverFor = 0;
  return true;
}

/** Old Sheet: covers a body for a limited time. */
export function coverBody(state, body, seconds = SHEET_COVER_SECONDS) {
  if (!body || !['lying', 'raising', 'covered'].includes(body.status)) return false;
  stopRaise(state, body);
  body.status = 'covered';
  body.coverFor = seconds;
  return true;
}

/** Hold E: weigh a body down. Free, but you are exposed while you do it. */
export function weighBody(state, body, dt, need = WEIGH_SECONDS) {
  if (!body || !['lying', 'raising', 'covered'].includes(body.status)) return false;
  stopRaise(state, body);
  body.weighT = (body.weighT ?? 0) + dt;
  if (body.weighT >= need) {
    body.status = 'weighed';
    body.coverFor = 0;
    return true;
  }
  return false;
}

export function saltNearBodies(state, at, range = SALT_BODY_RANGE) {
  let n = 0;
  for (const body of state?.bodies ?? []) {
    if (between(body, at) <= range && saltBody(state, body)) n += 1;
  }
  return n;
}

export function burnNearBodies(state, at, range = FLARE_BODY_RANGE) {
  let n = 0;
  for (const body of state?.bodies ?? []) {
    if (between(body, at) <= range && burnBody(state, body)) n += 1;
  }
  return n;
}

export function coverNearBodies(state, at, range = SHEET_BODY_RANGE) {
  let n = 0;
  for (const body of state?.bodies ?? []) {
    if (between(body, at) <= range && coverBody(state, body)) n += 1;
  }
  return n;
}

export function interruptRaise(state) {
  const body = bodyById(state, state.raiseTarget);
  stopRaise(state, body);
}

export function beginRaise(state, body) {
  if (!body || body.status !== 'lying') return false;
  body.status = 'raising';
  body.raiseT = 0;
  state.raiseTarget = body.id;
  return true;
}

export function tickBodies(state, dt) {
  for (const body of state?.bodies ?? []) {
    if (body.status === 'covered') {
      body.coverFor -= dt;
      if (body.coverFor <= 0) {
        body.status = 'lying';
        body.coverFor = 0;
      }
    }
  }
}

export function finishRaise(state, body) {
  if (!body || body.status !== 'raising') return null;
  body.status = 'risen';
  body.raiseT = RAISE_SECONDS;
  if (state.raiseTarget === body.id) state.raiseTarget = null;
  return spawnZombie(state, body.x, body.z, { fromBody: body.id, fromPlayer: body.fromPlayer });
}

export function spawnZombie(state, x, z, extra = {}) {
  const zombie = {
    id: state.nextZombieId++,
    kind: 'zombie',
    x, z,
    heading: 0,
    speed: 0,
    state: extra.state ?? 'rise',
    stateTime: 0,
    fromBody: extra.fromBody ?? null,
    fromPlayer: extra.fromPlayer ?? null,
    grabCooldown: 0,
  };
  state.zombies.push(zombie);
  return zombie;
}

export function recordFirstDown(state, playerId, killerKind) {
  if (playerId == null || !killerKind) return;
  if (state.firstDownedBy[playerId]) return;
  state.firstDownedBy[playerId] = killerKind;
}

export function killerKindOf(by, state, playerId) {
  if (by?.kind) return by.kind;
  return state?.firstDownedBy?.[playerId] ?? null;
}

export function isPatientZeroKill(by, state, playerId) {
  return killerKindOf(by, state, playerId) === KIND;
}

/** Starts the 4 s rise. Permanent: no cure, no Smelling Salts. */
export function beginConversion(state, { id, x, z }) {
  if (state.conversions.some((row) => row.id === id)) return state.conversions.find((row) => row.id === id);
  const row = { id, t: 0, x, z, risen: false };
  state.conversions.push(row);
  return row;
}

export function isConverted(state, id) {
  return (state?.conversions ?? []).some((row) => row.id === id);
}

export function tickConversions(state, dt) {
  const risen = [];
  for (const row of state?.conversions ?? []) {
    if (row.risen) continue;
    row.t += dt;
    if (row.t >= RISE_SECONDS) {
      row.risen = true;
      risen.push(spawnZombie(state, row.x, row.z, { fromPlayer: row.id, state: 'rise' }));
    }
  }
  return risen;
}

export function dropMissionItems(game, who, at) {
  if (!game || !who || !at) return [];
  const slots = who.inventory?.slots ?? who.inventory;
  if (!Array.isArray(slots)) return [];
  const dropped = [];
  for (let i = 0; i < slots.length; i++) {
    const kind = slots[i];
    if (!kind) continue;
    if (!['medicine', 'camera', 'fuel', 'carkeys', 'keycard'].includes(kind)) continue;
    slots[i] = null;
    if (who.inventory?.charges) who.inventory.charges[i] = null;
    if (game.drops?.spawn) {
      game.drops.spawn({ kind, x: at.x, z: at.z, from: who.id ?? 0 });
    } else {
      const thing = (game.objectives?.things ?? []).find((item) => item.kind === kind && item.taken);
      if (thing) {
        thing.taken = false;
        thing.x = at.x;
        thing.z = at.z;
      }
    }
    dropped.push(kind);
  }
  if (who.fuses) {
    // Fuses stay with the body as a world pickup if the run uses them.
  }
  return dropped;
}

function saltBlocks(game, from, to) {
  const fx = game?.worldEffects;
  if (!fx) return false;
  if (typeof fx.spiritBlockedBySalt === 'function' && fx.spiritBlockedBySalt(from, to)) return true;
  if (typeof fx.saltNear === 'function' && fx.saltNear(to)) return true;
  return false;
}

function stepZombie(zombie, target, dt, game) {
  const dx = target.x - zombie.x;
  const dz = target.z - zombie.z;
  const dist = Math.hypot(dx, dz) || 1;
  const next = { x: zombie.x + (dx / dist) * ZOMBIE_SPEED * dt, z: zombie.z + (dz / dist) * ZOMBIE_SPEED * dt };
  if (saltBlocks(game, zombie, next)) {
    zombie.speed = 0;
    return;
  }
  zombie.x = next.x;
  zombie.z = next.z;
  zombie.heading = Math.atan2(dx, dz);
  zombie.speed = ZOMBIE_SPEED;
  game?.level?.collide?.(zombie, 0.28);
}

/** Host/solo: zombies hunt living survivors. Salt lines stop them. */
export function tickZombies(state, dt, party, game) {
  const living = (party ?? []).filter((s) => s && !s.downed && !s.escaped && !s.dead);
  const grabs = [];
  for (const zombie of state?.zombies ?? []) {
    zombie.stateTime += dt;
    zombie.grabCooldown = Math.max(0, (zombie.grabCooldown ?? 0) - dt);
    if (zombie.state === 'rise') {
      zombie.speed = 0;
      if (zombie.stateTime >= 3.4) {
        zombie.state = 'hunt';
        zombie.stateTime = 0;
      }
      continue;
    }
    if (!living.length) {
      zombie.speed = 0;
      zombie.state = 'idle';
      continue;
    }
    const prey = living.reduce((best, s) => (!best || between(zombie, s) < between(zombie, best) ? s : best), null);
    zombie.state = 'hunt';
    if (prey && between(zombie, prey) <= ZOMBIE_GRAB && !prey.locker && zombie.grabCooldown <= 0) {
      zombie.speed = 0;
      zombie.state = 'grab';
      zombie.grabCooldown = 1.6;
      grabs.push({ zombie, prey });
      continue;
    }
    if (prey) stepZombie(zombie, prey, dt, game);
  }
  return grabs;
}

export function snapshotInfected(state) {
  if (!state) return null;
  return {
    bodies: (state.bodies ?? []).slice(0, 12).map((body) => ({
      id: body.id,
      x: body.x,
      z: body.z,
      status: body.status,
      raiseT: body.raiseT ?? 0,
      coverFor: body.coverFor ?? 0,
      weighT: body.weighT ?? 0,
      fromPlayer: body.fromPlayer ?? null,
    })),
    zombies: (state.zombies ?? []).slice(0, 12).map((zombie) => ({
      id: zombie.id,
      x: zombie.x,
      z: zombie.z,
      yaw: zombie.heading ?? 0,
      state: zombie.state,
      speed: zombie.speed ?? 0,
      fromPlayer: zombie.fromPlayer ?? null,
    })),
    conversions: (state.conversions ?? []).slice(0, 8).map((row) => ({
      id: row.id, t: row.t, x: row.x, z: row.z, risen: !!row.risen,
    })),
    firstDownedBy: { ...(state.firstDownedBy ?? {}) },
    raiseTarget: Number.isInteger(state.raiseTarget) ? state.raiseTarget : null,
  };
}

const BODY_STATUS = new Set(['lying', 'raising', 'risen', 'salted', 'burned', 'covered', 'weighed']);
const ZOMBIE_STATES = new Set(['rise', 'idle', 'hunt', 'grab']);

export function readInfected(raw) {
  if (!raw || typeof raw !== 'object') {
    return { bodies: [], zombies: [], conversions: [], firstDownedBy: {}, raiseTarget: null };
  }
  const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
  const bodies = (Array.isArray(raw.bodies) ? raw.bodies : []).slice(0, 12).map((row, i) => ({
    id: Number.isInteger(row?.id) ? row.id : i + 1,
    x: num(row?.x),
    z: num(row?.z),
    status: BODY_STATUS.has(row?.status) ? row.status : 'lying',
    raiseT: num(row?.raiseT),
    coverFor: num(row?.coverFor),
    weighT: num(row?.weighT),
    fromPlayer: Number.isInteger(row?.fromPlayer) ? row.fromPlayer : null,
  }));
  const zombies = (Array.isArray(raw.zombies) ? raw.zombies : []).slice(0, 12).map((row, i) => ({
    id: Number.isInteger(row?.id) ? row.id : i + 1,
    x: num(row?.x),
    z: num(row?.z),
    heading: num(row?.yaw ?? row?.heading),
    state: ZOMBIE_STATES.has(row?.state) ? row.state : 'hunt',
    speed: num(row?.speed),
    fromPlayer: Number.isInteger(row?.fromPlayer) ? row.fromPlayer : null,
  }));
  const conversions = (Array.isArray(raw.conversions) ? raw.conversions : []).slice(0, 8).map((row) => ({
    id: Number.isInteger(row?.id) ? row.id : 0,
    t: num(row?.t),
    x: num(row?.x),
    z: num(row?.z),
    risen: row?.risen === true,
  })).filter((row) => row.id);
  const firstDownedBy = {};
  if (raw.firstDownedBy && typeof raw.firstDownedBy === 'object') {
    for (const [key, value] of Object.entries(raw.firstDownedBy)) {
      if (!/^\d{1,8}$/.test(key)) continue;
      if (typeof value === 'string' && value.length <= 24) firstDownedBy[key] = value;
    }
  }
  const raiseTarget = Number.isInteger(raw.raiseTarget) ? raw.raiseTarget : null;
  return { bodies, zombies, conversions, firstDownedBy, raiseTarget };
}

export function applyInfectedSnapshot(state, raw) {
  const clean = readInfected(raw);
  state.bodies = clean.bodies;
  state.zombies = clean.zombies.map((zombie) => ({ ...zombie, kind: 'zombie', stateTime: 0, grabCooldown: 0 }));
  state.conversions = clean.conversions;
  state.firstDownedBy = clean.firstDownedBy;
  state.raiseTarget = clean.raiseTarget;
  state.seeded = true;
  return state;
}

/** Reconnect: guests take the host lists; host keeps simulating. */
export function reconnectInfected(state, raw, { isHost = false } = {}) {
  if (isHost) return snapshotInfected(state);
  applyInfectedSnapshot(state, raw);
  return snapshotInfected(state);
}

export function livingAfterConversion(survivors, state) {
  return (survivors ?? []).filter((s) => s && !isConverted(state, s.id) && !s.converted);
}
