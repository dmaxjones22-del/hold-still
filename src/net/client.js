// WebSocket client for Hold Still co-op rooms.
import { wsUrl } from './protocol.js';

export class NetClient {
  constructor() {
    this.ws = null;
    this.playerId = null;
    this.connected = false;
    this.handlers = new Map();
    this.queue = [];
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
    for (const fn of this.handlers.get(type) || []) fn(payload);
  }

  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    const ws = new WebSocket(wsUrl());
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      for (const msg of this.queue.splice(0)) ws.send(msg);
      this.emit('open', {});
    };
    ws.onclose = () => {
      this.connected = false;
      this.emit('close', {});
    };
    ws.onerror = () => this.emit('error', { message: 'Connection failed' });
    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.type === 'hello' || msg.type === 'welcome') this.playerId = msg.playerId;
      this.emit(msg.type, msg);
      this.emit('message', msg);
    };
  }

  send(type, payload = {}) {
    const raw = JSON.stringify({ type, ...payload });
    if (!this.ws || this.ws.readyState !== 1) {
      this.queue.push(raw);
      this.connect();
      return;
    }
    this.ws.send(raw);
  }

  create({ name, map, monster, mission }) {
    this.send('create', { name, map, monster, mission });
  }

  join({ code, name }) {
    this.send('join', { code, name });
  }

  leave() {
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
