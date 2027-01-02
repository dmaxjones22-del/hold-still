// WebSocket client for Hold Still co-op rooms. Once in a room it keeps the player's place across dropped connections.
import { wsUrl } from './server.js';

/** Waits between reconnect attempts. Together they stay inside the server's 15 s grace period. */
const RETRY_MS = [200, 500, 1000, 2000, 3000, 4000];
/** Out of date by the time a connection is back, so not worth queueing. */
const LIVE_ONLY = new Set(['pose', 'state', 'action']);

export class NetClient {
  constructor() {
    this.ws = null;
    this.playerId = null;
    this.connected = false;
    this.session = null; // { code, token } while in a room
    this.retries = 0;
    this.handlers = new Map();
    this.queue = [];
    this.pingTimer = null;
    this.pingId = 0;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
    return () => {
      const list = this.handlers.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }

  emit(type, payload) {
    for (const fn of [...(this.handlers.get(type) || [])]) fn(payload);
  }

  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    if (this.retryTimer) return;
    this.#open();
  }

  /** Takes up a place in a room that an earlier connection held. */
  resume(session) {
    this.session = session;
    this.#open();
  }

  #open() {
    const ws = new WebSocket(wsUrl());
    const previous = this.ws;
    const replacing = previous?.readyState === 1;
    const resuming = this.session !== null;
    // While moving to a fresh connection the old one keeps working until the new one is ready.
    if (!replacing) this.ws = ws;

    ws.onopen = () => {
      if (resuming) {
        ws.send(JSON.stringify({ type: 'resume', code: this.session?.code, token: this.session?.token }));
        return;
      }
      this.#ready(ws);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.connected = false;
      this.emit('close', {});
      if (this.session) this.#retry();
      else this.queue.length = 0;
    };
    ws.onerror = () => {
      if (this.ws === ws && !this.session) this.emit('error', { message: 'Connection failed' });
    };
    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg === null || typeof msg !== 'object') return;
      if (msg.type === 'resumed') {
        this.playerId = msg.playerId;
        const old = this.ws;
        this.ws = ws;
        if (old !== ws) old?.close();
        this.#ready(ws);
      } else if (msg.type === 'resumeFailed') {
        if (replacing) return;
        this.session = null;
        this.emit('ended', { reason: 'connection_lost' });
        return;
      } else if (msg.type === 'hello' || msg.type === 'welcome') {
        // A resuming connection gets its old id back in `resumed`; this one is temporary.
        if (resuming && !this.connected) return;
        if (this.ws !== ws) return;
        this.playerId = msg.playerId;
      } else if (msg.type === 'session') {
        this.session = { code: msg.code, token: msg.token };
      } else if (msg.type === 'renew') {
        if (this.session) this.#open();
        return;
      } else if (msg.type === 'left' || msg.type === 'ended') {
        this.session = null;
      }
      this.emit(msg.type, msg);
      this.emit('message', msg);
    };
  }

  #ready(ws) {
    this.connected = true;
    this.retries = 0;
    for (const msg of this.queue.splice(0)) ws.send(msg);
    this.#startHeartbeat(ws);
    this.emit('open', {});
  }

  #startHeartbeat(ws) {
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (ws.readyState !== 1) return;
      ws.send(JSON.stringify({ type: 'ping', id: ++this.pingId }));
    }, 20_000);
    if (this.pingTimer.unref) this.pingTimer.unref();
  }

  #retry() {
    if (this.retryTimer) return;
    const wait = RETRY_MS[this.retries++];
    if (wait === undefined) {
      this.session = null;
      this.retries = 0;
      this.queue.length = 0;
      this.emit('ended', { reason: 'connection_lost' });
      return;
    }
    this.emit('reconnecting', {});
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.session) this.#open();
    }, wait);
  }

  send(type, payload = {}) {
    const raw = JSON.stringify({ type, ...payload });
    if (!this.connected || this.ws?.readyState !== 1) {
      if (LIVE_ONLY.has(type)) return;
      this.queue.push(raw);
      this.connect();
      return;
    }
    this.ws.send(raw);
  }

  create({ name, map, mapSeed, monster, mission, wildcardMax, wildcardChance, campaignChapter, unknown, gauntletParty, playMode, weekly, freePlay, difficulty, gauntlet, daily, dailyDate }) {
    this.send('create', { name, map, mapSeed, monster, mission, wildcardMax, wildcardChance, campaignChapter, unknown, gauntletParty, playMode, weekly, freePlay, difficulty, gauntlet, daily, dailyDate });
  }

  join({ code, name }) {
    this.send('join', { code, name });
  }

  leave() {
    this.session = null;
    this.send('leave');
  }

  setSettings(settings) {
    this.send('setSettings', settings);
  }

  start() {
    this.send('start');
  }

  pose(pose) {
    this.send('pose', { pose });
  }

  action(action, data = {}) {
    this.send('action', { action, data });
  }

  state(state) {
    this.send('state', { state });
  }

  gameOver(result) {
    this.send('gameOver', { result });
  }

  chat(text) {
    this.send('chat', { text });
  }

  returnLobby() {
    this.send('returnLobby');
  }
}
