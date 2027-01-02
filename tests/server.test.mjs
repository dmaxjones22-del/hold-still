// Co-op server over real sockets: bad input, limits, public files, and keeping a player's place.
// The two-instance test needs TEST_DATABASE_URL (a Postgres database it may write to) and is skipped without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import pg from 'pg';
import WebSocket from 'ws';

let nextPort = 18100;

async function startServer(t, env = {}, entry = 'server/index.mjs') {
  const port = nextPort++;
  const child = spawn(process.execPath, [entry], {
    env: { ...process.env, DATABASE_URL: '', ...env, PORT: String(port) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  t.after(() => child.kill());
  const server = { child, http: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}/ws` };
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${server.http}/health`).then((r) => r.ok, () => false)) return server;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('server did not start');
}

class Client {
  static async open(server, options) {
    const client = new Client();
    client.inbox = [];
    client.waiting = [];
    client.ws = new WebSocket(server.ws, options);
    client.closed = once(client.ws, 'close');
    client.ws.on('error', () => {});
    client.ws.on('message', (data) => {
      const msg = JSON.parse(data);
      const i = client.waiting.findIndex((w) => w.wants(msg));
      if (i >= 0) client.waiting.splice(i, 1)[0].resolve(msg);
      else client.inbox.push(msg);
    });
    client.id = (await client.next('hello')).playerId;
    return client;
  }

  send(msg) { this.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); }

  next(type, test = () => true) {
    const wants = (msg) => msg.type === type && test(msg);
    const i = this.inbox.findIndex(wants);
    if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no "${type}" message arrived`)), 4000);
      this.waiting.push({ wants, resolve: (msg) => { clearTimeout(timer); resolve(msg); } });
    });
  }

  async host(name = 'Host') {
    this.send({ type: 'create', name });
    this.session = await this.next('session');
    await this.next('lobby');
    return this.session.code;
  }

  async join(code, name = 'Guest') {
    this.send({ type: 'join', code, name });
    this.session = await this.next('session');
    await this.next('lobby');
  }
}

async function readyAll(...clients) {
  for (const c of clients) c.send({ type: 'setReady', ready: true });
  await Promise.all(clients.map((c) => c.next('lobby', (m) => (m.players ?? []).every((p) => p.ready))));
}

async function startedPair(server, other = server) {
  const host = await Client.open(server);
  const guest = await Client.open(other);
  await guest.join(await host.host());
  await readyAll(host, guest);
  host.send({ type: 'start' });
  await Promise.all([host.next('started'), guest.next('started')]);
  return { host, guest };
}

test('co-op campaignChapter accepts Nell\'s List chapters and clamps above 28', async (t) => {
  const server = await startServer(t);
  const host = await Client.open(server);
  host.send({ type: 'create', name: 'Host', campaignChapter: 25 });
  await host.next('session');
  const lobby25 = await host.next('lobby');
  assert.equal(lobby25.settings.campaignChapter, 25);
  host.send({ type: 'setSettings', campaignChapter: 28 });
  const lobby28 = await host.next('lobby');
  assert.equal(lobby28.settings.campaignChapter, 28);
  host.send({ type: 'setSettings', campaignChapter: 99 });
  const lobbyCap = await host.next('lobby');
  assert.equal(lobbyCap.settings.campaignChapter, 28);
});

test('messages that are not {type} objects are refused, and other rooms carry on', async (t) => {
  const server = await startServer(t);
  const { host, guest } = await startedPair(server);
  const vandal = await Client.open(server);
  for (const bad of ['null', '[]', '1', '"hi"', 'true', '{}', '{"type":null}', '{"type":5}', '{nope', '']) {
    vandal.send(bad);
    assert.equal((await vandal.next('error')).message, 'Bad message', `for ${bad}`);
  }
  const code = await vandal.host();
  assert.match(code, /^[A-Z0-9]{4}$/);
  for (const odd of [
    { type: 'setSettings', map: null, monster: { a: 1 }, mission: [] }, { type: 'chat', text: null },
    { type: 'state', state: null }, { type: 'pose', pose: null }, { type: 'action', action: null, data: null },
    { type: 'join', code: { a: 1 }, name: null }, { type: 'resume', code: null, token: {} }, { type: '__proto__' },
    { type: 'gameOver', result: null }, { type: 'start' }, { type: 'gameOver', result: null },
  ]) vandal.send(odd);
  vandal.send({ type: 'ping', id: 7 });
  assert.equal((await vandal.next('pong')).id, 7);

  host.send({ type: 'state', state: { seconds: 1 } });
  assert.equal((await guest.next('state')).state.seconds, 1);
  assert.equal(server.child.exitCode, null);
});

test('a message over 16 KB closes only the connection that sent it', async (t) => {
  const server = await startServer(t);
  const { host, guest } = await startedPair(server);
  const vandal = await Client.open(server);
  vandal.send({ type: 'chat', text: 'x'.repeat(17 * 1024) });
  assert.equal((await vandal.closed)[0], 1009);
  host.send({ type: 'state', state: { pad: 'x'.repeat(12 * 1024) } });
  assert.equal((await guest.next('state')).state.pad.length, 12 * 1024);
});

test('animation clip fields are relayed, and a bad clip index is dropped', async (t) => {
  const server = await startServer(t);
  const { host, guest } = await startedPair(server);
  guest.send({ type: 'pose', pose: { x: 1, clipI: 4, clipT: 12, clipO: 0, sliding: true } });
  const pose = await host.next('pose');
  assert.equal(pose.pose.clipI, 4);
  assert.equal(pose.pose.clipT, 12);
  assert.equal(pose.pose.sliding, true);
  guest.send({ type: 'pose', pose: { x: 2, clipI: 'Walk' } });
  const cleaned = await host.next('pose');
  assert.equal(cleaned.pose.x, 2);
  assert.equal(cleaned.pose.clipI, undefined);

  host.send({ type: 'state', state: { seconds: 2, players: [{ id: 1, clipI: 7, clipT: 3 }], monster: { state: 'lost', clipI: 1, clipT: 5 } } });
  const snap = await guest.next('state');
  assert.equal(snap.state.players[0].clipI, 7);
  assert.equal(snap.state.monster.clipI, 1);
  host.send({ type: 'state', state: { seconds: 3, monster: { state: 'patrol' } } });
  const old = await guest.next('state');
  assert.equal(old.state.seconds, 3);
  assert.equal(old.state.monster.clipI, undefined);
});

test('only the host can send world state, and poses go only to the host', async (t) => {
  const server = await startServer(t);
  const { host, guest } = await startedPair(server);
  guest.send({ type: 'state', state: { seconds: 999 } });
  guest.send({ type: 'gameOver', result: { escaped: true } });
  guest.send({ type: 'pose', pose: { x: 1 } });
  assert.equal((await host.next('pose')).from, guest.id);
  assert.ok(!host.inbox.some((m) => m.type === 'state' || m.type === 'gameOver'));
});

test('joining by guesswork is throttled per connection and per address', async (t) => {
  const server = await startServer(t);
  const host = await Client.open(server);
  const code = await host.host();
  const first = await Client.open(server);
  for (let i = 0; i < 6; i++) {
    first.send({ type: 'join', code: `ZZ${i}1` });
    assert.equal((await first.next('error')).message, 'Room not found');
  }
  first.send({ type: 'join', code });
  assert.match((await first.next('error')).message, /Too many attempts/);

  // New connections from the same address get their own allowance only until the address runs out.
  let refused = false;
  for (let c = 0; c < 4 && !refused; c++) {
    const client = await Client.open(server);
    for (let i = 0; i < 5 && !refused; i++) {
      client.send({ type: 'join', code: `YY${c}${i}` });
      refused = /Too many attempts/.test((await client.next('error')).message);
    }
  }
  assert.ok(refused);
});

test('only public files are served', async (t) => {
  const server = await startServer(t);
  const get = (path) => fetch(server.http + path, { redirect: 'manual' });
  for (const path of ['/', '/play/', '/src/main.js', '/css/style.css', '/css/site.css', '/og.jpg']) {
    assert.equal((await get(path)).status, 200, path);
  }
  for (const path of ['/server/index.mjs', '/package.json', '/.git/HEAD', '/tests/coop-sync.mjs', '/README.md',
    '/node_modules/ws/package.json', '/src/..%2fpackage.json', '/src/%2e%2e/server/app.mjs', '/src/..%5cpackage.json', '/src/%00']) {
    assert.equal((await get(path)).status, 404, path);
  }
  const landing = await (await get('/')).text();
  assert.match(landing, /css\/site\.css/);
  assert.doesNotMatch(landing, /src="\/src\/boot\.js"/);
  const game = await (await get('/play/')).text();
  assert.match(game, /src="\/src\/boot\.js"/);
  for (const path of ['/play', '/play/', '/play/index.html', '/play/?room=ABCD']) {
    const answer = await get(path);
    assert.equal(answer.status, 200, path);
    assert.equal(await answer.text(), game, path);
  }
  const invite = await get('/?room=ABCD');
  assert.equal(invite.status, 302);
  assert.equal(invite.headers.get('location'), '/play/?room=ABCD');
  const health = await (await get('/health')).json();
  assert.equal(health.ok, true);
  assert.match(health.ip, /127\.0\.0\.1|::1/);
});

test('the co-op server on its own serves only its rooms, to the sites on its list', async (t) => {
  const game = 'https://game.example';
  const server = await startServer(t, { ALLOWED_ORIGINS: `${game}/, https://other.example`, CLIENT_IP_HEADER: 'CF-Connecting-IP' }, 'server/coop.mjs');
  const ask = (headers) => fetch(`${server.http}/health`, { headers });
  assert.equal((await ask({ origin: game })).headers.get('access-control-allow-origin'), game);
  assert.equal((await ask({ origin: 'https://evil.example' })).headers.get('access-control-allow-origin'), null);
  assert.equal((await (await ask({ 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '203.0.113.1' })).json()).ip, '203.0.113.9');
  assert.doesNotMatch(await (await fetch(`${server.http}/play/`)).text(), /<html/);

  for (const origin of ['https://evil.example', 'https://game.example.evil.example', 'null']) {
    const refused = new WebSocket(server.ws, { origin });
    const [error] = await once(refused, 'error');
    assert.match(error.message, /403/, origin);
  }
  const host = await Client.open(server, { origin: game });
  const guest = await Client.open(server, { origin: 'https://other.example' });
  await guest.join(await host.host());

  // The join limit goes by the address the proxy vouches for, whatever the visitor claims.
  const answers = [];
  for (let i = 0; i < 21; i++) {
    const guesser = await Client.open(server, { origin: game, headers: { 'cf-connecting-ip': '203.0.113.5', 'x-forwarded-for': `198.51.100.${i}` } });
    guesser.send({ type: 'join', code: 'ZZZZ' });
    answers.push((await guesser.next('error')).message);
  }
  assert.equal(answers[19], 'Room not found');
  assert.match(answers[20], /Too many attempts/);
});

test('a dropped player gets their place back, and loses it after the grace period', async (t) => {
  const server = await startServer(t, { DISCONNECT_GRACE_MS: '1200', PLAYING_DISCONNECT_GRACE_MS: '1200' });
  const { host, guest } = await startedPair(server);
  guest.ws.terminate();
  const back = await Client.open(server);
  back.send({ type: 'resume', code: guest.session.code, token: guest.session.token });
  const resumed = await back.next('resumed');
  assert.equal(resumed.playerId, guest.id);
  assert.equal(resumed.started.players.length, 2);
  host.send({ type: 'state', state: { seconds: 5 } });
  assert.equal((await back.next('state')).state.seconds, 5);
  assert.ok(!host.inbox.some((m) => m.type === 'playerLeft'));

  const thief = await Client.open(server);
  thief.send({ type: 'resume', code: guest.session.code, token: 'guess' });
  await thief.next('resumeFailed');

  back.ws.terminate();
  assert.equal((await host.next('playerLeft')).id, guest.id);
});

test('two server instances share rooms through Postgres', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const env = { DATABASE_URL: process.env.TEST_DATABASE_URL, DATABASE_URL_UNPOOLED: '', DISCONNECT_GRACE_MS: '1200' };
  assert.equal(spawnSync(process.execPath, ['scripts/migrate.mjs'], { env: { ...process.env, ...env } }).status, 0);
  const one = await startServer(t, env);
  const two = await startServer(t, env);
  const { host, guest } = await startedPair(one, two);

  guest.send({ type: 'pose', pose: { x: 3 } });
  assert.equal((await host.next('pose')).pose.x, 3);
  // Longer than one NOTIFY can carry, and with characters that take several bytes.
  const pad = 'é漢'.repeat(2500);
  for (let i = 0; i < 20; i++) host.send({ type: 'state', state: { i, pad: i === 0 ? pad : '' } });
  for (let i = 0; i < 20; i++) {
    const { state } = await guest.next('state');
    assert.equal(state.i, i);
    if (i === 0) assert.equal(state.pad, pad);
  }

  guest.ws.terminate();
  const back = await Client.open(one);
  back.send({ type: 'resume', code: guest.session.code, token: guest.session.token });
  assert.equal((await back.next('resumed')).playerId, guest.id);
  host.send({ type: 'gameOver', result: { escaped: true } });
  assert.equal((await back.next('gameOver')).result.escaped, true);
});

test('server instances share the limit on wrong codes', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const env = { DATABASE_URL: process.env.TEST_DATABASE_URL, DATABASE_URL_UNPOOLED: '', TRUST_PROXY: '1' };
  assert.equal(spawnSync(process.execPath, ['scripts/migrate.mjs'], { env: { ...process.env, ...env } }).status, 0);
  const db = new pg.Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  t.after(() => db.end());
  await db.query('delete from failed_joins');
  const servers = [await startServer(t, env), await startServer(t, env)];
  const [guesser, other] = ['203.0.113.5', '203.0.113.6'].map((ip) => ({ headers: { 'x-forwarded-for': ip } }));

  // Joins that find their room don't use up the allowance.
  const host = await Client.open(servers[0], other);
  const code = await host.host();
  for (let i = 0; i < 3; i++) {
    const guest = await Client.open(servers[i % 2], guesser);
    await guest.join(code);
    guest.send({ type: 'leave' });
    await guest.next('left');
  }

  // Everyone guesses at once, half on each instance.
  const crowd = await Promise.all(Array.from({ length: 40 }, (_, i) => Client.open(servers[i % 2], guesser)));
  const answers = await Promise.all(crowd.map((client, i) => {
    client.send({ type: 'join', code: `ZZ${i}` });
    return client.next('error');
  }));
  assert.equal(answers.filter((m) => m.message === 'Room not found').length, 20);
  assert.equal(answers.filter((m) => /Too many attempts/.test(m.message)).length, 20);

  const stranger = await Client.open(servers[1], other);
  await stranger.join(code);
  // A player who drops out keeps their place, even if someone at the same address has been guessing.
  stranger.ws.terminate();
  const back = await Client.open(servers[0], guesser);
  back.send({ type: 'resume', code, token: stranger.session.token });
  assert.equal((await back.next('resumed')).playerId, stranger.id);

  const { rows } = await db.query('select * from failed_joins');
  assert.ok(rows.length > 0 && !JSON.stringify(rows).includes('203.0.113'), 'addresses are not stored as they are');
  await db.query("update failed_joins set started_at = now() - interval '61 seconds'");
  const later = await Client.open(servers[0], guesser);
  later.send({ type: 'join', code: 'ZZZZ' });
  assert.equal((await later.next('error')).message, 'Room not found');
});

test('host cannot start until every player is ready', async (t) => {
  const server = await startServer(t);
  const host = await Client.open(server);
  const guest = await Client.open(server);
  await guest.join(await host.host());
  host.send({ type: 'start' });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(host.inbox.some((m) => m.type === 'started'), false);
  host.send({ type: 'setReady', ready: true });
  await host.next('lobby', (m) => m.players.find((p) => p.id === host.id)?.ready);
  host.send({ type: 'start' });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(host.inbox.some((m) => m.type === 'started'), false);
  guest.send({ type: 'setReady', ready: true });
  await host.next('lobby', (m) => m.players.every((p) => p.ready));
  host.send({ type: 'start' });
  assert.equal((await host.next('started')).type, 'started');
});

test('lobby perk picks are unique and appear in teamPerks', async (t) => {
  const server = await startServer(t);
  const host = await Client.open(server);
  const guest = await Client.open(server);
  const code = await host.host();
  await guest.join(code);
  if (host.inbox.some((m) => m.type === 'lobby')) await host.next('lobby');
  host.send({ type: 'pickPerk', perkId: 'lightFeet' });
  const lobbyA = await host.next('lobby', (m) => m.settings.teamPerks?.includes('lightFeet'));
  assert.deepEqual(lobbyA.settings.teamPerks, ['lightFeet']);
  await guest.next('lobby', (m) => m.settings.teamPerks?.includes('lightFeet'));
  guest.send({ type: 'pickPerk', perkId: 'keenEars' });
  const lobbyB = await guest.next('lobby', (m) => [...(m.settings.teamPerks ?? [])].sort().join() === 'keenEars,lightFeet');
  assert.deepEqual([...lobbyB.settings.teamPerks].sort(), ['keenEars', 'lightFeet']);
  await host.next('lobby', (m) => [...(m.settings.teamPerks ?? [])].sort().join() === 'keenEars,lightFeet');
  host.send({ type: 'pickPerk', perkId: null });
  const lobbyC = await host.next('lobby', (m) => m.players.find((p) => p.id === host.id)?.perkId == null);
  assert.equal(lobbyC.players.find((p) => p.id === host.id).perkId, null);
});

test('accounts register, login, bad password, and profile GET/PUT', async (t) => {
  const storePath = `/tmp/hold-still-accounts-${Date.now()}-${Math.random().toString(36).slice(2)}.json`;
  const server = await startServer(t, {
    SESSION_SECRET: 'test-session-secret-hold-still',
    ACCOUNT_STORE_PATH: storePath,
  });
  const jsonHeaders = { 'Content-Type': 'application/json' };
  const register = await fetch(`${server.http}/api/auth/register`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ username: 'survivor1', password: 'password123' }),
  });
  assert.equal(register.status, 201);
  const regBody = await register.json();
  assert.match(regBody.token, /^[\w.-]+$/);
  assert.equal(regBody.username, 'survivor1');

  const badLogin = await fetch(`${server.http}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ username: 'survivor1', password: 'wrongpass1' }),
  });
  assert.equal(badLogin.status, 401);

  const login = await fetch(`${server.http}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ username: 'survivor1', password: 'password123' }),
  });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  const auth = { Authorization: `Bearer ${token}` };

  const loaded = await fetch(`${server.http}/api/profile`, { headers: auth });
  assert.equal(loaded.status, 200);
  const loadedBody = await loaded.json();
  assert.equal(loadedBody.username, 'survivor1');
  assert.ok(loadedBody.profile);

  const nextProfile = { ...loadedBody.profile, marks: 42, xp: 120 };
  const saved = await fetch(`${server.http}/api/profile`, {
    method: 'PUT',
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ profile: nextProfile }),
  });
  assert.equal(saved.status, 200);
  const savedBody = await saved.json();
  assert.equal(savedBody.profile.marks, 42);
  assert.equal(savedBody.profile.xp, 120);

  // A stale/empty client must not wipe a better cloud profile.
  const wipe = await fetch(`${server.http}/api/profile`, {
    method: 'PUT',
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ profile: { ...savedBody.profile, xp: 0, marks: 0, stats: { ...savedBody.profile.stats, runs: 0 } } }),
  });
  assert.equal(wipe.status, 200);
  const wipeBody = await wipe.json();
  assert.equal(wipeBody.profile.xp, 120);
  assert.ok(wipeBody.profile.marks >= 0);

  // Same XP may still spend Marks (shop purchases).
  const spent = await fetch(`${server.http}/api/profile`, {
    method: 'PUT',
    headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ profile: { ...wipeBody.profile, marks: 10, xp: 120 } }),
  });
  assert.equal(spent.status, 200);
  assert.equal((await spent.json()).profile.marks, 10);

  const noAuth = await fetch(`${server.http}/api/profile`);
  assert.equal(noAuth.status, 401);
});

test('register rate limit returns 429 after burst', async (t) => {
  const storePath = `/tmp/hold-still-reg-limit-${Date.now()}.json`;
  const server = await startServer(t, {
    SESSION_SECRET: 'test-session-secret-hold-still',
    ACCOUNT_STORE_PATH: storePath,
  });
  const jsonHeaders = { 'Content-Type': 'application/json' };
  let lastStatus = 0;
  for (let i = 0; i < 10; i++) {
    const res = await fetch(`${server.http}/api/auth/register`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ username: `user_${i}`, password: 'password123' }),
    });
    lastStatus = res.status;
    if (lastStatus === 429) break;
  }
  assert.equal(lastStatus, 429);
});

test('websocket ping receives pong', async (t) => {
  const server = await startServer(t);
  const client = await Client.open(server);
  client.send({ type: 'ping', id: 42 });
  const pong = await client.next('pong');
  assert.equal(pong.id, 42);
});

test('co-op pings and mic reports are rate-limited and stripped of extra fields', async (t) => {
  const server = await startServer(t);
  const { host, guest } = await startedPair(server);
  for (let i = 0; i < 8; i++) guest.send({ type: 'action', action: 'ping', data: { kind: 'monster', x: 99, z: 99, samples: [1, 2, 3] } });
  const seen = [];
  const deadline = Date.now() + 400;
  while (Date.now() < deadline) {
    const next = host.inbox.find((msg) => msg.type === 'action' && msg.action === 'ping');
    if (!next) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      continue;
    }
    host.inbox.splice(host.inbox.indexOf(next), 1);
    seen.push(next);
  }
  assert.ok(seen.length >= 1 && seen.length <= 4, `ping flood relayed ${seen.length}`);
  assert.equal(seen[0].data.kind, 'monster');
  assert.equal(seen[0].data.x, undefined);
  assert.equal(seen[0].data.samples, undefined);

  guest.send({ type: 'action', action: 'mic', data: { level: 4, samples: [0.2, 0.3], pcm: 'nope' } });
  const mic = await host.next('action', (msg) => msg.action === 'mic');
  assert.equal(mic.data.level, 1);
  assert.equal(mic.data.samples, undefined);
  assert.equal(mic.data.pcm, undefined);

  guest.send({ type: 'action', action: 'drop', data: { slot: 0, kind: 'bottle', inventory: ['flare'] } });
  const drop = await host.next('action', (msg) => msg.action === 'drop');
  assert.equal(drop.data.kind, 'bottle');
  assert.equal(drop.data.inventory, undefined);
});
