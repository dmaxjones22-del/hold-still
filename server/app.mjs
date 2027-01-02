// HTTP side of the co-op server: public files, /health, and WebSocket upgrades handed to the rooms.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { publicPath } from './public-files.mjs';
import { RoomHub } from './rooms.mjs';
import { createAuthHandler } from './authHttp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_MESSAGE_BYTES = 16 * 1024;
/** Marketing site at `/`. The game lives under `/play/`. */
const LANDING_PATHS = ['/', '/index.html'];
const GAME_PATHS = ['/play', '/play/', '/play/index.html'];
/** Query keys that mean "open the game", including old `/?room=` invite links. */
const GAME_QUERY_KEYS = new Set([
  'room', 'map', 'monster', 'mode', 'server', 'debug', 'force',
  'wildcard', 'wildcards', 'wildcardChance', 'stray', 'strays', 'seed', 'host', 'daily',
]);
const HEARTBEAT_MS = 15_000;
const MAX_CONNECTIONS = 1000;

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

function clientIp(req, { trustProxy, clientIpHeader }) {
  const named = clientIpHeader && req.headers[clientIpHeader];
  if (named) return String(named).trim();
  // Behind the host's proxy every socket has the proxy's address, so the forwarded one is the only one that helps.
  const forwarded = trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'unknown';
}

function sendFile(res, pathname) {
  const relative = publicPath(pathname);
  const file = relative && path.join(ROOT, relative);
  if (!file || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  const cache = ['.jpg', '.jpeg', '.png', '.svg', '.woff2'].includes(ext) ? 'public, max-age=3600' : 'no-cache';
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
  fs.createReadStream(file).pipe(res);
}

/** Pages on this server's own address may always connect. Programs send no origin, and could send any, so they pass. */
function originAllowed(req, allowedOrigins) {
  const { origin, host } = req.headers;
  if (!allowedOrigins || !origin || allowedOrigins.includes(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * `allowedOrigins` lists the sites whose pages may use this server. Without it, any may.
 * `clientIpHeader` names a header the host's proxy always sets itself. Visitors can put anything first in
 * x-forwarded-for where the proxy only adds to it.
 * `serveFiles` is off where the host serves the static files itself.
 * `renewMs` asks each client to reconnect after that long, for hosts that limit how long a connection may live.
 */
export function createGameServer({
  trustProxy = false, clientIpHeader = '', allowedOrigins = null, serveFiles = true, renewMs = 0,
  accountStore = null,
} = {}) {
  const hub = new RoomHub();
  const handleAuth = accountStore
    ? createAuthHandler({ accountStore, allowedOrigins, getClientIp: (req) => clientIp(req, { trustProxy, clientIpHeader }) })
    : null;

  async function handle(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }

    if (handleAuth && await handleAuth(req, res, pathname)) return;

    if (pathname === '/health' || !serveFiles) {
      const store = await hub.health();
      const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
      if (allowedOrigins?.includes(req.headers.origin)) headers['Access-Control-Allow-Origin'] = req.headers.origin;
      res.writeHead(store.ok ? 200 : 503, headers);
      // `ip` is what the join limit counts this caller as, to check that a proxy isn't hiding everyone behind one address.
      res.end(JSON.stringify({ ...store, ip: clientIp(req, { trustProxy, clientIpHeader }) }));
      return;
    }

    // Old invite / deep links were `/?room=CODE` (and other game params). Send them to /play/.
    if (LANDING_PATHS.includes(pathname)) {
      for (const key of url.searchParams.keys()) {
        if (GAME_QUERY_KEYS.has(key)) {
          res.writeHead(302, { Location: `/play/${url.search}`, 'Cache-Control': 'no-store' });
          res.end();
          return;
        }
      }
      sendFile(res, '/index.html');
      return;
    }
    if (GAME_PATHS.includes(pathname)) {
      sendFile(res, '/play/index.html');
      return;
    }
    sendFile(res, pathname);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) res.writeHead(500);
      res.end('Error');
    });
  });

  const wss = new WebSocketServer({
    server,
    maxPayload: MAX_MESSAGE_BYTES,
    verifyClient: ({ req }, done) => done(originAllowed(req, allowedOrigins), 403, 'Origin not allowed'),
  });
  wss.on('connection', (ws, req) => {
    if (wss.clients.size > MAX_CONNECTIONS) {
      ws.on('error', () => {});
      ws.close(1013, 'Server is full');
      return;
    }
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    hub.connect(ws, clientIp(req, { trustProxy, clientIpHeader }));
    if (renewMs) {
      const timer = setTimeout(() => {
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'renew' }));
      }, renewMs);
      ws.on('close', () => clearTimeout(timer));
    }
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();
  server.on('close', () => {
    clearInterval(heartbeat);
    hub.close();
  });

  return { server, hub };
}
