// Hold Still co-op server: static files + WebSocket rooms.
// The host client's browser is authoritative for gameplay; this process brokers rooms and relays messages.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 8081;
const MAX_PLAYERS = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

const rooms = new Map(); // code -> Room
let nextPlayerId = 1;

function makeCode() {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(code)) return code;
  }
  throw new Error('Could not allocate a room code');
}

function send(ws, type, payload = {}) {
  if (ws.readyState !== 1) return;
  ws.send(JSON.stringify({ type, ...payload }));
}

function lobbyPayload(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      ready: p.ready,
      isHost: p.id === room.hostId,
    })),
  };
}

function broadcast(room, type, payload = {}, exceptId = null) {
  for (const player of room.players) {
    if (player.id === exceptId) continue;
    send(player.ws, type, payload);
  }
}

function destroyRoom(code, reason) {
  const room = rooms.get(code);
  if (!room) return;
  broadcast(room, 'ended', { reason });
  for (const player of room.players) {
    player.roomCode = null;
  }
  rooms.delete(code);
}

function leaveRoom(player, reason = 'left') {
  const code = player.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  if (!room) {
    player.roomCode = null;
    return;
  }
  room.players = room.players.filter((p) => p.id !== player.id);
  player.roomCode = null;
  if (room.players.length === 0) {
    rooms.delete(code);
    return;
  }
  if (player.id === room.hostId) {
    if (room.phase === 'lobby') {
      room.hostId = room.players[0].id;
      broadcast(room, 'lobby', lobbyPayload(room));
      broadcast(room, 'chat', { from: 0, name: 'System', text: `${player.name} left. ${room.players[0].name} is now host.` });
    } else {
      destroyRoom(code, 'host_left');
    }
    return;
  }
  if (room.phase === 'playing') {
    broadcast(room, 'playerLeft', { id: player.id, name: player.name, reason });
  }
  broadcast(room, 'lobby', lobbyPayload(room));
}

function handleMessage(player, raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    send(player.ws, 'error', { message: 'Bad message' });
    return;
  }
  const { type } = msg;
  if (type === 'ping') {
    send(player.ws, 'pong', { id: msg.id, t: Date.now() });
    return;
  }
  if (type === 'hello') {
    const name = String(msg.name || 'Survivor').slice(0, 18).trim() || 'Survivor';
    player.name = name;
    send(player.ws, 'welcome', { playerId: player.id, name: player.name });
    return;
  }
  if (type === 'create') {
    if (player.roomCode) leaveRoom(player);
    const code = makeCode();
    const settings = {
      map: String(msg.map || 'original'),
      monster: String(msg.monster || 'listener'),
      mission: String(msg.mission || 'fuses'),
    };
    const room = {
      code,
      hostId: player.id,
      phase: 'lobby',
      settings,
      players: [player],
      createdAt: Date.now(),
    };
    player.roomCode = code;
    player.name = String(msg.name || player.name || 'Survivor').slice(0, 18).trim() || 'Survivor';
    player.ready = true;
    rooms.set(code, room);
    send(player.ws, 'lobby', lobbyPayload(room));
    return;
  }
  if (type === 'join') {
    const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const room = rooms.get(code);
    if (!room) {
      send(player.ws, 'error', { message: 'Room not found' });
      return;
    }
    if (room.phase !== 'lobby') {
      send(player.ws, 'error', { message: 'Game already started' });
      return;
    }
    if (room.players.length >= MAX_PLAYERS) {
      send(player.ws, 'error', { message: 'Room is full' });
      return;
    }
    if (player.roomCode) leaveRoom(player);
    player.roomCode = code;
    player.name = String(msg.name || player.name || 'Survivor').slice(0, 18).trim() || 'Survivor';
    player.ready = true;
    room.players.push(player);
    broadcast(room, 'lobby', lobbyPayload(room));
    broadcast(room, 'chat', { from: 0, name: 'System', text: `${player.name} joined.` });
    return;
  }
  if (type === 'leave') {
    leaveRoom(player);
    send(player.ws, 'left', {});
    return;
  }

  const room = rooms.get(player.roomCode);
  if (!room) {
    send(player.ws, 'error', { message: 'Not in a room' });
    return;
  }

  if (type === 'setSettings') {
    if (player.id !== room.hostId || room.phase !== 'lobby') return;
    room.settings = {
      map: String(msg.map || room.settings.map),
      monster: String(msg.monster || room.settings.monster),
      mission: String(msg.mission || room.settings.mission),
    };
    broadcast(room, 'lobby', lobbyPayload(room));
    return;
  }
  if (type === 'start') {
    if (player.id !== room.hostId || room.phase !== 'lobby') return;
    if (room.players.length < 1) return;
    room.phase = 'playing';
    room.seed = (Math.random() * 1e9) | 0;
    broadcast(room, 'started', {
      settings: room.settings,
      seed: room.seed,
      hostId: room.hostId,
      players: room.players.map((p) => ({ id: p.id, name: p.name })),
    });
    return;
  }
  if (type === 'chat') {
    const text = String(msg.text || '').slice(0, 80).trim();
    if (!text) return;
    broadcast(room, 'chat', { from: player.id, name: player.name, text });
    return;
  }
  if (type === 'pose') {
    // Client pose / input → host (and not back to sender).
    if (room.phase !== 'playing') return;
    broadcast(room, 'pose', { from: player.id, pose: msg.pose }, player.id);
    return;
  }
  if (type === 'action') {
    if (room.phase !== 'playing') return;
    // Actions go to the host for validation.
    const host = room.players.find((p) => p.id === room.hostId);
    if (host) send(host.ws, 'action', { from: player.id, action: msg.action, data: msg.data });
    return;
  }
  if (type === 'state') {
    // Host snapshot → everyone else.
    if (player.id !== room.hostId || room.phase !== 'playing') return;
    broadcast(room, 'state', { state: msg.state }, player.id);
    return;
  }
  if (type === 'gameOver') {
    if (player.id !== room.hostId || room.phase !== 'playing') return;
    room.phase = 'over';
    broadcast(room, 'gameOver', { result: msg.result });
    return;
  }
  if (type === 'returnLobby') {
    if (player.id !== room.hostId) return;
    room.phase = 'lobby';
    broadcast(room, 'lobby', lobbyPayload(room));
    return;
  }
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(url.pathname);

    // Invite links on the marketing root jump into the game.
    if ((pathname === '/' || pathname === '/index.html') && url.searchParams.has('room')) {
      const dest = new URL('/play/', url.origin);
      for (const [key, value] of url.searchParams) dest.searchParams.set(key, value);
      res.writeHead(302, { Location: dest.pathname + dest.search });
      res.end();
      return;
    }

    if (pathname === '/play') {
      res.writeHead(302, { Location: '/play/' + (url.search || '') });
      res.end();
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    if (pathname === '/play/') pathname = '/play/index.html';
    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
      return;
    }
    const file = path.resolve(ROOT, '.' + pathname);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const cache = ['.jpg', '.jpeg', '.png', '.svg', '.woff2'].includes(ext)
      ? 'public, max-age=3600'
      : 'no-cache';
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cache,
    });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    res.writeHead(500);
    res.end('Error');
    console.error(err);
  }
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const player = {
    id: nextPlayerId++,
    ws,
    name: `Survivor ${nextPlayerId - 1}`,
    ready: false,
    roomCode: null,
  };
  send(ws, 'hello', { playerId: player.id });
  ws.on('message', (data) => handleMessage(player, data.toString()));
  ws.on('close', () => leaveRoom(player, 'disconnect'));
  ws.on('error', () => leaveRoom(player, 'disconnect'));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Hold Still co-op at http://localhost:${PORT}/  (WebSocket on same port)`);
});
