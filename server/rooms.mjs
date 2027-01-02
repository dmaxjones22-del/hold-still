// Rooms: who is in them, who hosts, and passing messages along. The host player's browser decides the gameplay.
import { randomBytes, randomInt } from 'node:crypto';
import { cleanEquippedCosmetics, cleanAppearanceColors } from '../src/cosmetics.js';
import { cleanHungTrophies } from '../src/trophies.js';
import { SlidingWindow, TokenBucket } from './limits.mjs';
import { openStore } from './store.mjs';
import { cleanGauntletParty, gauntletPartyCheck, gauntletRoomSettings } from '../src/gauntlet/run.js';
import { LAST_CHAPTER } from '../src/campaign/limits.js';
import { cleanPose, cleanSnapshot } from './animRelay.mjs';

const MAX_PLAYERS = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** How long a dropped player keeps their place, so a reload or a network blip doesn't end the game. */
const GRACE_MS = Number(process.env.DISCONNECT_GRACE_MS) || 15_000;
const PLAYING_GRACE_MS = Number(process.env.PLAYING_DISCONNECT_GRACE_MS) || 60_000;

/** Guests in a live round get a long grace for reload; the host keeps the short window. */
function disconnectGraceMs(room, player) {
  if (room?.phase !== 'playing') return GRACE_MS;
  if (player?.id === room.hostId) return GRACE_MS;
  return PLAYING_GRACE_MS;
}

function playerGraceExpired(room, player, now) {
  return Boolean(player.goneAt && now - player.goneAt > disconnectGraceMs(room, player));
}
const SWEEP_MS = 1000;
/** Messages waiting on one connection before it is treated as a flood. */
const MAX_BACKLOG = 400;
const MAX_DROPPED = 600;

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, limit) => (typeof value === 'string' ? value.replace(/\p{C}/gu, '').slice(0, limit).trim() : '');
const cleanName = (value) => text(value, 18) || 'Survivor';
const cleanCode = (value) => text(value, 16).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const cleanSetting = (value, fallback) => (typeof value === 'string' && /^[a-z0-9_-]{1,24}$/i.test(value) ? value : fallback);
const PERK_IDS = new Set([
  'lightFeet', 'deepLungs', 'strongArm', 'nightEyes', 'quickHands', 'fieldMedic', 'keenEars', 'secondWind',
  'packRat', 'featherweight', 'faintSoul', 'coldBlooded', 'scentless', 'sureSwing', 'steadyHands', 'lucky', 'ironGut',
  'unbroken',
]);
const CHARM_IDS = new Set([
  'rabbitsFoot', 'owlFeather', 'driedLavender', 'crackedLens', 'emberStone',
  'leadCoin', 'veiledLocket', 'duskCloak', 'lastBreath',
  'emberKeeper', 'slipFree', 'ghostTread',
]);
// Valid ids only — no owned/level lock (TEST_MAXED_PROFILE is a client read overlay).
const cleanPerk = (value) => (typeof value === 'string' && PERK_IDS.has(value) ? value : null);
const cleanCharmList = (value) => {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const id of value) {
    if (typeof id === 'string' && CHARM_IDS.has(id) && !out.includes(id) && out.length < 2) out.push(id);
  }
  return out;
};
const LOADOUT_IDS = new Set([
  'bottle', 'battery', 'flare', 'soundgrenade', 'snare', 'salts', 'adrenaline', 'mirror', 'musicbox', 'worklamp',
  'salt', 'crowbar', 'soulcandle', 'handwarmer', 'airfreshener', 'walkietalkie', 'sheet', 'ducttape', 'smokebomb', 'bandage',
]);
const cleanLoadout = (value) => {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (typeof entry === 'string' && LOADOUT_IDS.has(entry) && out.length < 2 && !out.includes(entry)) out.push(entry);
  }
  return out;
};
const teamPerks = (players) => {
  const out = [];
  const seen = new Set();
  for (const p of players ?? []) {
    const id = cleanPerk(p?.perkId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
};
const cleanInt = (value, fallback, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

function makeCode() {
  let code = '';
  for (let i = 0; i < 4; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return code;
}

function lobbyPayload(room) {
  const perks = teamPerks(room.players);
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: { ...room.settings, teamPerks: perks },
    players: room.players.map((p) => ({
      id: p.id, name: p.name, ready: !!p.ready, isHost: p.id === room.hostId, perkId: cleanPerk(p.perkId) || null,
      loadout: cleanLoadout(p.loadout), charmIds: cleanCharmList(p.charmIds),
      cosmetics: cleanEquippedCosmetics(p.cosmetics),
      colors: cleanAppearanceColors(p.colors, p.cosmetics),
      hungTrophies: cleanHungTrophies(p.hungTrophies),
      cleanEscapes: p.cleanEscapes && typeof p.cleanEscapes === 'object' ? p.cleanEscapes : {},
    })),
  };
}

const startedPayload = (room) => ({
  settings: { ...room.settings, teamPerks: teamPerks(room.players) },
  seed: room.seed,
  hostId: room.hostId,
  players: room.players.map((p) => ({
    id: p.id, name: p.name, perkId: cleanPerk(p.perkId) || null, loadout: cleanLoadout(p.loadout),
    charmIds: cleanCharmList(p.charmIds), cosmetics: cleanEquippedCosmetics(p.cosmetics),
    colors: cleanAppearanceColors(p.colors, p.cosmetics),
    hungTrophies: cleanHungTrophies(p.hungTrophies),
    cleanEscapes: p.cleanEscapes && typeof p.cleanEscapes === 'object' ? p.cleanEscapes : {},
  })),
});

const system = (message) => ({ type: 'chat', from: 0, name: 'System', text: message });
const lobby = (room) => ({ type: 'lobby', ...lobbyPayload(room) });

/** Takes a player out of a room. Returns the room (null if it ends) and the messages for whoever is left. */
function removePlayer(room, id, reason) {
  const leaving = room.players.find((p) => p.id === id);
  if (!leaving) return { room, out: [] };
  room.players = room.players.filter((p) => p.id !== id);
  if (room.players.length === 0) return { room: null, out: [] };
  if (id === room.hostId) {
    if (room.phase === 'playing') return { room: null, out: [{ msg: { type: 'ended', reason: 'host_left' } }] };
    const next = room.players.find((p) => !p.goneAt) ?? room.players[0];
    room.hostId = next.id;
    // Only a host can bring a finished room back to the lobby, and the old one just left.
    room.phase = 'lobby';
    return { room, out: [{ msg: lobby(room) }, { msg: system(`${leaving.name} left. ${next.name} is now host.`) }] };
  }
  const out = [];
  if (room.phase === 'playing') out.push({ msg: { type: 'playerLeft', id, name: leaving.name, reason } });
  out.push({ msg: lobby(room) });
  return { room, out };
}

/** Drops everyone whose grace period has run out. */
function dropExpired(room, now) {
  let current = room;
  const out = [];
  for (const { id } of room.players.filter((p) => playerGraceExpired(room, p, now))) {
    if (!current) break;
    const step = removePlayer(current, id, 'disconnect');
    current = step.room;
    out.push(...step.out);
  }
  return { room: current, out };
}

export class RoomHub {
  constructor() {
    this.store = openStore({ onMessage: (message) => this.#fromOtherInstance(message) });
    this.players = new Map(); // player id -> connection on this instance
    this.rooms = new Map(); // code -> last known room, for rooms with players here
    this.nextConnection = 1;
    this.createdRooms = new SlidingWindow(30, 60_000);
    this.sweeper = setInterval(() => this.#sweep(), SWEEP_MS);
    this.sweeper.unref();
  }

  async health() {
    try {
      await this.store.ready();
      return { ok: true, rooms: this.rooms.size, store: this.store.kind };
    } catch (err) {
      console.error('health:', err.message);
      return { ok: false, rooms: this.rooms.size, store: this.store.kind };
    }
  }

  close() {
    clearInterval(this.sweeper);
    this.store.close();
  }

  // ---------------------------------------------------------------- connections

  connect(ws, ip) {
    const conn = {
      key: `${this.store.instance}:${this.nextConnection++}`,
      ws,
      ip,
      playerId: randomInt(1, 2 ** 31),
      name: 'Survivor',
      code: null,
      messages: new TokenBucket(90, 180),
      pings: new TokenBucket(2, 3),
      shares: new TokenBucket(4, 5),
      mics: new TokenBucket(8, 10),
      joins: new SlidingWindow(6, 10_000),
      creates: new SlidingWindow(5, 60_000),
      dropped: 0,
      backlog: 0,
      work: Promise.resolve(),
    };
    this.players.set(conn.playerId, conn);
    this.#send(conn, { type: 'hello', playerId: conn.playerId });
    ws.on('message', (data) => this.#receive(conn, data));
    ws.on('close', () => this.#enqueue(conn, () => this.#disconnected(conn)));
    // `ws` always follows an error, such as an oversized message, with a close.
    ws.on('error', () => {});
  }

  #receive(conn, data) {
    if (!conn.messages.take()) {
      if (++conn.dropped > MAX_DROPPED) conn.ws.close(1008, 'Too many messages');
      return;
    }
    let msg = null;
    try {
      msg = JSON.parse(data.toString());
    } catch { /* reported below, like any other bad message */ }
    if (!isPlainObject(msg) || typeof msg.type !== 'string') {
      this.#error(conn, 'Bad message');
      return;
    }
    if (conn.backlog > MAX_BACKLOG) {
      conn.ws.close(1008, 'Too many messages');
      return;
    }
    this.#enqueue(conn, () => this.#handle(conn, msg));
  }

  /** Runs one connection's work in order. Whatever goes wrong stays with that connection. */
  #enqueue(conn, job) {
    conn.backlog++;
    conn.work = conn.work.then(job).catch((err) => {
      console.error('message failed:', err);
      this.#error(conn, 'Something went wrong');
    }).finally(() => { conn.backlog--; });
  }

  #send(conn, msg) {
    if (conn.ws.readyState === 1) conn.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  #error(conn, message) {
    this.#send(conn, { type: 'error', message });
  }

  async #disconnected(conn) {
    if (this.players.get(conn.playerId) === conn) this.players.delete(conn.playerId);
    if (!conn.code) return;
    await this.#change(conn.code, (room) => {
      const player = room.players.find((p) => p.key === conn.key);
      if (player) player.goneAt = Date.now();
      return { room, out: [] };
    });
  }

  // ---------------------------------------------------------------- room state

  /**
   * Changes a stored room and tells everyone in it. `change(room)` returns { room, out }, where `out` is a list of
   * { msg, to, except }. Returns false if there is no such room.
   */
  async #change(code, change) {
    let result = null;
    let audience = [];
    await this.store.update(code, (stored) => {
      if (!stored) return null;
      const fresh = dropExpired(stored, Date.now());
      audience = fresh.room ? fresh.room.players.map((p) => ({ ...p })) : [];
      if (!fresh.room) return null;
      const { room, out } = change(fresh.room);
      if (room) room.version = (room.version ?? 0) + 1;
      result = { room, out: [...fresh.out, ...out] };
      return room;
    });
    if (!result) {
      this.rooms.delete(code);
      return false;
    }
    this.#deliver(code, result, result.room ? result.room.players : audience);
    return true;
  }

  #deliver(code, { room, out }, players) {
    this.#remember(code, room);
    this.#sendLocal(code, out, players);
    const others = new Set(players.map((p) => p.key.split(':')[0]));
    others.delete(this.store.instance);
    for (const instance of others) this.store.publish(instance, { code, room, out, players });
  }

  #remember(code, room) {
    const here = room?.players.some((p) => p.key.startsWith(`${this.store.instance}:`));
    if (!here) this.rooms.delete(code);
    else if ((this.rooms.get(code)?.version ?? 0) <= room.version) this.rooms.set(code, room);
  }

  #sendLocal(code, out, players) {
    for (const { msg, to, except } of out) {
      for (const player of players) {
        if ((to && player.id !== to) || player.id === except) continue;
        const conn = this.players.get(player.id);
        if (!conn || conn.key !== player.key) continue;
        this.#send(conn, msg);
        if (msg.type === 'ended') conn.code = null;
      }
    }
  }

  #fromOtherInstance({ code, room, out, players, relay }) {
    if (relay) {
      for (const id of relay.to) {
        const conn = this.players.get(id);
        if (conn?.code === code) this.#send(conn, relay.msg);
      }
      return;
    }
    this.#remember(code, room);
    this.#sendLocal(code, out, players);
  }

  /** Gameplay traffic: straight to the other players, without touching the stored room. */
  #relay(room, msg, wants) {
    const elsewhere = new Map();
    // Serialised once for everyone it goes to, not once per recipient.
    let raw = null;
    for (const player of room.players) {
      if (!wants(player)) continue;
      const instance = player.key.split(':')[0];
      if (instance === this.store.instance) {
        const conn = this.players.get(player.id);
        if (conn) {
          raw ??= JSON.stringify(msg);
          this.#send(conn, raw);
        }
      } else elsewhere.set(instance, [...(elsewhere.get(instance) ?? []), player.id]);
    }
    for (const [instance, to] of elsewhere) this.store.publish(instance, { code: room.code, relay: { to, msg } });
  }

  #sweep() {
    const now = Date.now();
    this.store.sweep();
    this.createdRooms.sweep(now);
    for (const [code, room] of this.rooms) {
      if (!room.players.some((p) => playerGraceExpired(room, p, now))) continue;
      this.#expire(code).catch((err) => console.error('sweep failed:', err.message));
    }
  }

  async #expire(code) {
    let result = null;
    let audience = [];
    await this.store.update(code, (stored) => {
      if (!stored) return null;
      audience = stored.players.map((p) => ({ ...p }));
      result = dropExpired(stored, Date.now());
      if (result.room) result.room.version = (result.room.version ?? 0) + 1;
      return result.room;
    });
    if (result) this.#deliver(code, result, result.room ? result.room.players : audience);
    else this.rooms.delete(code);
  }

  // ---------------------------------------------------------------- messages

  async #leave(conn) {
    const { code, playerId } = conn;
    if (!code) return;
    conn.code = null;
    await this.#change(code, (room) => removePlayer(room, playerId, 'left'));
  }

  #newPlayer(conn, token) {
    return { id: conn.playerId, name: conn.name, key: conn.key, token, goneAt: null, ready: false };
  }

  async #create(conn, msg) {
    if (conn.creates.blocked('create') || this.createdRooms.blocked(conn.ip)) return this.#error(conn, 'Too many rooms created. Wait a minute.');
    conn.creates.add('create');
    this.createdRooms.add(conn.ip);
    await this.#leave(conn);
    await this.store.ready();
    conn.name = cleanName(msg.name ?? conn.name);
    const token = randomBytes(18).toString('base64url');
    const room = {
      code: '',
      hostId: conn.playerId,
      phase: 'lobby',
      settings: {
        map: cleanSetting(msg.map, 'original'),
        mapSeed: (() => {
          const n = cleanInt(msg.mapSeed, 0, 0, 1e9);
          return n >= 1 ? n : null;
        })(),
        monster: cleanSetting(msg.monster, 'hollow'),
        mission: cleanSetting(msg.mission, 'fuses'),
        wildcardMax: cleanInt(msg.wildcardMax, 1, 0, 3),
        wildcardChance: cleanInt(msg.wildcardChance, 35, 0, 100),
        campaignChapter: cleanInt(msg.campaignChapter, 0, 0, LAST_CHAPTER),
        unknown: msg.unknown === true,
        gauntletParty: cleanGauntletParty(msg.gauntletParty),
        playMode: ['campaign', 'gauntlet', 'challenges', 'freeplay'].includes(msg.playMode) ? msg.playMode : (cleanInt(msg.campaignChapter, 0, 0, 20) ? 'campaign' : 'freeplay'),
        weekly: msg.weekly === true,
        freePlay: msg.freePlay === true || msg.playMode === 'freeplay',
        difficulty: ['easy', 'normal', 'hard'].includes(msg.difficulty) ? msg.difficulty : 'normal',
        gauntlet: gauntletRoomSettings(msg.gauntlet),
        daily: !!msg.daily,
        dailyDate: !!msg.daily && typeof msg.dailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(msg.dailyDate)
          ? msg.dailyDate
          : null,
      },
      players: [this.#newPlayer(conn, token)],
      version: 1,
    };
    for (let attempt = 0; attempt < 10; attempt++) {
      room.code = makeCode();
      if (!(await this.store.create(room.code, room))) continue;
      conn.code = room.code;
      this.#send(conn, { type: 'session', code: room.code, token, playerId: conn.playerId });
      this.#deliver(room.code, { room, out: [{ msg: lobby(room) }] }, room.players);
      return undefined;
    }
    return this.#error(conn, 'Could not make a room. Try again.');
  }

  async #join(conn, msg) {
    const tooMany = 'Too many attempts. Wait a moment and try again.';
    if (conn.joins.blocked('join')) return this.#error(conn, tooMany);
    conn.joins.add('join');
    const code = cleanCode(msg.code);
    if (code === conn.code) return undefined;
    await this.store.ready();
    if (!(await this.store.countJoin(conn.ip))) return this.#error(conn, tooMany);
    conn.name = cleanName(msg.name ?? conn.name);
    const token = randomBytes(18).toString('base64url');
    let refusal = null;
    const previous = conn.code;
    const found = await this.#change(code, (room) => {
      if (room.phase !== 'lobby') refusal = 'Game already started';
      else if (room.players.length >= MAX_PLAYERS) refusal = 'Room is full';
      else {
        const lock = room.settings?.gauntletParty;
        if (lock?.length > 1) {
          const seat = { id: conn.playerId, name: conn.name };
          const check = gauntletPartyCheck({ party: lock }, [...room.players, seat]);
          if (check.extra.length) {
            refusal = 'This Gauntlet save is for a different party. Nobody new can take a seat.';
          } else if (room.players.length >= lock.length) {
            refusal = 'This Gauntlet save already has its party.';
          }
        }
      }
      if (refusal) return { room, out: [] };
      room.players.push(this.#newPlayer(conn, token));
      const session = { type: 'session', code, token, playerId: conn.playerId };
      // The session goes first: a joiner on the wrong map reloads the page as soon as it sees the lobby.
      return { room, out: [{ to: conn.playerId, msg: session }, { msg: lobby(room) }, { msg: system(`${conn.name} joined.`) }] };
    });
    if (!found) return this.#error(conn, 'Room not found');
    await this.store.forgiveJoin(conn.ip);
    if (refusal) return this.#error(conn, refusal);
    if (previous) await this.#leave(conn);
    conn.code = code;
    return undefined;
  }

  /** Puts a reconnecting player back in their place. */
  async #resume(conn, msg) {
    const code = cleanCode(msg.code);
    const token = typeof msg.token === 'string' ? msg.token : '';
    // Not limited by address: tokens can't be guessed, and someone else's wrong codes mustn't end this player's round.
    if (conn.joins.blocked('join')) return this.#send(conn, { type: 'resumeFailed' });
    conn.joins.add('join');
    await this.store.ready();
    let back = null;
    await this.#change(code, (room) => {
      const player = room.players.find((p) => p.token === token);
      if (!player) return { room, out: [] };
      // From here on, messages for this player go to the new connection.
      if (this.players.get(conn.playerId) === conn) this.players.delete(conn.playerId);
      Object.assign(conn, { playerId: player.id, name: player.name, code });
      this.players.set(player.id, conn);
      Object.assign(player, { key: conn.key, goneAt: null });
      back = { type: 'resumed', playerId: player.id, lobby: lobbyPayload(room), started: room.phase === 'playing' ? startedPayload(room) : null };
      const out = [{ to: player.id, msg: back }];
      // A guest coming back into a live round needs the next snapshot to be a full one.
      if (room.phase === 'playing' && player.id !== room.hostId) out.push({ to: room.hostId, msg: { type: 'needKeyframe', id: player.id } });
      return { room, out };
    });
    if (back) return undefined;
    return this.#send(conn, { type: 'resumeFailed' });
  }

  async #handle(conn, msg) {
    switch (msg.type) {
      case 'ping': return this.#send(conn, { type: 'pong', id: msg.id, t: Date.now() });
      case 'hello':
        conn.name = cleanName(msg.name);
        return this.#send(conn, { type: 'welcome', playerId: conn.playerId, name: conn.name });
      case 'create': return this.#create(conn, msg);
      case 'join': return this.#join(conn, msg);
      case 'resume': return this.#resume(conn, msg);
      case 'leave':
        await this.#leave(conn);
        return this.#send(conn, { type: 'left' });
    }

    let room = this.rooms.get(conn.code);
    if (!room && conn.code) {
      room = await this.store.get(conn.code);
      if (room) this.#remember(conn.code, room);
    }
    if (!room) return this.#error(conn, 'Not in a room');
    const isHost = conn.playerId === room.hostId;
    const playing = room.phase === 'playing';

    if (msg.type === 'setReady' && room.phase === 'lobby') {
      await this.#change(conn.code, (room) => {
        const player = room.players.find((p) => p.id === conn.playerId);
        if (!player) return { room, out: [] };
        player.ready = !!msg.ready;
        return { room, out: [{ msg: lobby(room) }] };
      });
      return undefined;
    }

    if (msg.type === 'pickPerk' && room.phase === 'lobby') {
      await this.#change(conn.code, (room) => {
        const player = room.players.find((p) => p.id === conn.playerId);
        if (!player) return { room, out: [] };
        const clear = msg.perkId === null || msg.perkId === '';
        const pick = clear ? null : cleanPerk(msg.perkId);
        if (!clear && !pick) return { room, out: [] };
        if (pick) {
          const taken = room.players.some((p) => p.id !== conn.playerId && p.perkId === pick);
          if (taken) return { room, out: [] };
        }
        player.perkId = pick;
        return { room, out: [{ msg: lobby(room) }] };
      });
      return undefined;
    }

    if (msg.type === 'pickCharms' && room.phase === 'lobby') {
      await this.#change(conn.code, (room) => {
        const player = room.players.find((p) => p.id === conn.playerId);
        if (!player) return { room, out: [] };
        player.charmIds = cleanCharmList(msg.charmIds);
        return { room, out: [{ msg: lobby(room) }] };
      });
      return undefined;
    }

    if (msg.type === 'setLoadout' && room.phase === 'lobby') {
      await this.#change(conn.code, (room) => {
        const player = room.players.find((p) => p.id === conn.playerId);
        if (!player) return { room, out: [] };
        player.loadout = cleanLoadout(msg.loadout);
        return { room, out: [] };
      });
      return undefined;
    }

    if (msg.type === 'pickCosmetics' && room.phase === 'lobby') {
      await this.#change(conn.code, (room) => {
        const player = room.players.find((p) => p.id === conn.playerId);
        if (!player) return { room, out: [] };
        player.cosmetics = cleanEquippedCosmetics(msg.cosmetics);
        player.colors = cleanAppearanceColors(msg.colors, player.cosmetics);
        player.hungTrophies = cleanHungTrophies(msg.hungTrophies);
        player.cleanEscapes = msg.cleanEscapes && typeof msg.cleanEscapes === 'object' ? msg.cleanEscapes : {};
        return { room, out: [{ msg: lobby(room) }] };
      });
      return undefined;
    }

    switch (msg.type) {
      case 'chat': {
        const line = text(msg.text, 80);
        if (line) this.#relay(room, { type: 'chat', from: conn.playerId, name: conn.name, text: line }, () => true);
        return undefined;
      }
      case 'pose':
        if (playing && !isHost && isPlainObject(msg.pose)) {
          this.#relay(room, { type: 'pose', from: conn.playerId, pose: cleanPose(msg.pose) }, (p) => p.id === room.hostId);
        }
        return undefined;
      case 'action':
        if (playing && !isHost && typeof msg.action === 'string') {
          const data = isPlainObject(msg.data) ? msg.data : {};
          if (!this.#allowShareAction(conn, msg.action)) return undefined;
          this.#relay(room, { type: 'action', from: conn.playerId, action: msg.action, data: this.#cleanActionData(msg.action, data) }, (p) => p.id === room.hostId);
        }
        return undefined;
      case 'state':
        if (playing && isHost && isPlainObject(msg.state)) {
          this.#relay(room, { type: 'state', state: cleanSnapshot(msg.state) }, (p) => p.id !== conn.playerId);
        }
        return undefined;
    }
    if (isHost) await this.#hostCommand(conn, msg);
    return undefined;
  }

  /** Extra buckets for pings, item sharing and mic reports. Other actions keep the general message limit. */
  #allowShareAction(conn, action) {
    if (action === 'ping') return conn.pings.take();
    if (action === 'drop' || action === 'hand') return conn.shares.take();
    if (action === 'mic') return conn.mics.take();
    return true;
  }

  /** Drop anything that is not a small number or short word. Mic reports keep only a level. */
  #cleanActionData(action, data) {
    if (action === 'mic') {
      const level = Number(data.level);
      return { level: Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0, seq: Number.isInteger(data.seq) ? data.seq : undefined };
    }
    if (action === 'ping') {
      const kind = data.kind === 'monster' || data.kind === 'freeze' || data.kind === 'come' ? data.kind : '';
      return { kind, seq: Number.isInteger(data.seq) ? data.seq : undefined };
    }
    if (action === 'drop' || action === 'hand' || action === 'use') {
      return {
        slot: Number.isInteger(data.slot) ? data.slot : undefined,
        kind: typeof data.kind === 'string' ? data.kind.slice(0, 24) : undefined,
        to: Number.isInteger(data.to) ? data.to : undefined,
        seq: Number.isInteger(data.seq) ? data.seq : undefined,
      };
    }
    if (action === 'interact') {
      return {
        what: typeof data.what === 'string' ? data.what.slice(0, 24) : undefined,
        index: Number.isInteger(data.index) ? data.index : undefined,
        seq: Number.isInteger(data.seq) ? data.seq : undefined,
      };
    }
    return data;
  }

  /** Lobby and round changes. Checked again on the stored room, which may have changed since. */
  #hostCommand(conn, msg) {
    return this.#change(conn.code, (room) => {
      const out = [];
      if (room.hostId !== conn.playerId) return { room, out };
      if (msg.type === 'setSettings' && room.phase === 'lobby') {
        const { map, mapSeed, monster, mission, wildcardMax, wildcardChance, campaignChapter } = room.settings;
        const daily = !!room.settings.daily;
        room.settings = {
          map: daily ? map : cleanSetting(msg.map, map),
          mapSeed: daily ? (mapSeed ?? null) : (() => {
            const n = cleanInt(msg.mapSeed, mapSeed ?? 0, 0, 1e9);
            return n >= 1 ? n : null;
          })(),
          monster: daily ? monster : cleanSetting(msg.monster, monster),
          mission: daily ? mission : cleanSetting(msg.mission, mission),
          wildcardMax: cleanInt(msg.wildcardMax, wildcardMax ?? 1, 0, 3),
          wildcardChance: cleanInt(msg.wildcardChance, wildcardChance ?? 35, 0, 100),
          campaignChapter: daily ? 0 : cleanInt(msg.campaignChapter, campaignChapter ?? 0, 0, LAST_CHAPTER),
          unknown: msg.unknown == null ? room.settings.unknown === true : msg.unknown === true,
          gauntletParty: room.settings.gauntletParty ?? [],
          playMode: ['campaign', 'gauntlet', 'challenges', 'freeplay'].includes(msg.playMode) ? msg.playMode : (room.settings.playMode || 'freeplay'),
          weekly: msg.weekly === true || room.settings.weekly === true,
          freePlay: msg.freePlay === true || msg.playMode === 'freeplay' || room.settings.freePlay === true,
          difficulty: ['easy', 'normal', 'hard'].includes(msg.difficulty) ? msg.difficulty : (room.settings.difficulty || 'normal'),
          gauntlet: room.settings.gauntlet ?? null,
          daily,
          dailyDate: room.settings.dailyDate ?? null,
        };
        out.push({ msg: lobby(room) });
      } else if (msg.type === 'start' && room.phase === 'lobby') {
        if (!room.players.length || room.players.some((p) => !p.ready)) return { room, out };
        const lock = room.settings.gauntletParty;
        if (lock?.length > 1) {
          const check = gauntletPartyCheck({ party: lock }, room.players);
          if (!check.ok) return { room, out };
        }
        room.phase = 'playing';
        room.seed = randomInt(1, 1e9);
        out.push({ msg: { type: 'started', ...startedPayload(room) } });
      } else if (msg.type === 'gameOver' && room.phase === 'playing') {
        room.phase = 'over';
        out.push({ msg: { type: 'gameOver', result: isPlainObject(msg.result) ? msg.result : {} } });
      } else if (msg.type === 'returnLobby') {
        room.phase = 'lobby';
        for (const p of room.players) p.ready = false;
        out.push({ msg: lobby(room) });
      }
      return { room, out };
    });
  }
}
