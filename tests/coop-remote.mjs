// Co-op with the game on one origin and the co-op server on another, as published: finding the server, waking it up,
// playing a round, and changing maps. Rendering is off and a timer steps the game, as in coop-rules.mjs.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { envPort, freePort } from './withGameServer.mjs';

const PORT = envPort('REMOTE_TEST_PORT') ?? await freePort();
const SITE = `http://game.test:${PORT}`; // the setting is ignored on localhost, so the browser is given a name for it
const LOCAL = `http://127.0.0.1:${PORT}`;
const COOP_PORT = envPort('REMOTE_COOP_PORT') ?? await freePort();
const COOP = `http://127.0.0.1:${COOP_PORT}`;
const STRANGER = `http://localhost:${PORT}`; // the same pages, but not an origin the co-op server knows
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(page, fn, arg, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true;
    await wait(40);
  }
  return false;
}
const onScreen = (page, name, ms) => until(page, (n) => window.holdStill?.ui.screen === n, name, ms);
const health = (base) => fetch(`${base}/health`).then((r) => r.json(), () => null);

const servers = [];
function start(entry, env) {
  servers.push(spawn(process.execPath, [entry], { env: { ...process.env, DATABASE_URL: '', ...env }, stdio: ['ignore', 'ignore', 'inherit'] }));
}

let browser;
const errors = [];
/** `configured` is the address in site-config.js. */
async function openPage(url, configured = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  if (configured) {
    await page.route('**/site-config.js', async (route) => {
      const body = (await readFile('site-config.js', 'utf8')).replace(/HOLD_STILL_COOP_URL = '.*'/, `HOLD_STILL_COOP_URL = '${configured}'`);
      await route.fulfill({ contentType: 'text/javascript', body });
    });
  }
  await page.addInitScript(() => {
    const ready = setInterval(() => {
      const hs = window.holdStill;
      if (!hs) return;
      clearInterval(ready);
      hs.renderer.setAnimationLoop(null);
      let last = performance.now();
      setInterval(() => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (dt > 0) hs.game.update(dt, hs.input.keys);
      }, 30);
      window.isReady = true;
    }, 5);
  });
  await page.goto(url);
  await until(page, () => window.isReady, null, 30000);
  return page;
}
const socket = (page) => page.evaluate(() => window.holdStill.coop.net.ws?.url);
const toast = (page) => page.evaluate(() => window.holdStill.ui.root.querySelector('.toast')?.textContent ?? '');

try {
  start('server/index.mjs', { PORT: String(PORT) });
  for (let i = 0; i < 100 && !(await health(LOCAL)); i++) await wait(100);
  browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--host-resolver-rules=MAP game.test 127.0.0.1'],
  });

  // The co-op server is asleep at first.
  const host = await openPage(`${SITE}/?debug&map=school`, COOP);
  await host.click('[data-action="play"]');
  await host.click('[data-action="freeplay"]');
  await host.click('[data-action="create-room"]');
  check('asleep: hosting says it is waiting for the server', await until(host, () => /Waking/.test(window.holdStill.ui.root.querySelector('.toast')?.textContent)));
  await host.keyboard.press('Escape');
  await host.keyboard.press('Escape');
  await host.keyboard.press('Escape');
  await onScreen(host, 'menu');
  check('asleep: going back stops the wait', /Stopped/.test(await toast(host)), await toast(host));
  await host.click('[data-action="play"]');
  await host.click('[data-action="freeplay"]');
  await host.click('[data-action="create-room"]');
  start('server/coop.mjs', { PORT: String(COOP_PORT), ALLOWED_ORIGINS: SITE });
  check('asleep: and gets a room once it is up', await onScreen(host, 'lobby', 15000), await toast(host));
  check('host: connects to the address in site-config.js', await socket(host) === `ws://127.0.0.1:${COOP_PORT}/ws`, await socket(host));
  await wait(300);
  const rooms = [(await health(COOP)).rooms, (await health(LOCAL)).rooms];
  check('host: the room is on the co-op server, once, and not on the site', rooms.join() === '1,0', rooms);

  // The guest gets there by ?server=, without the setting, and has to change maps on the way in.
  const code = await host.evaluate(() => window.holdStill.ui.lobby.code);
  const guest = await openPage(`${SITE}/?debug&room=${code}&server=${encodeURIComponent(COOP)}`);
  check('guest: is told which server the link names', (await toast(guest)).includes(`127.0.0.1:${COOP_PORT}`), await toast(guest));
  await guest.click('.coop-card form button[type="submit"]');
  await guest.waitForURL(/map=school/);
  const joined = await until(guest, () => window.isReady && window.holdStill.ui.screen === 'lobby', null, 30000);
  check('guest: joins through ?server=, and keeps it when the map changes', joined && await socket(guest) === await socket(host), guest.url());
  const invite = await guest.evaluate(() => window.holdStill.ui.lobby.invite);
  check('guest: invite links carry ?server= along', new URL(invite).searchParams.get('server') === COOP, invite);
  check('host: invite links stay short with the setting', !(await host.evaluate(() => window.holdStill.ui.lobby.invite)).includes('server='));

  await host.evaluate(() => window.holdStill.coop.setReady(true));
  await guest.evaluate(() => window.holdStill.coop.setReady(true));
  await until(host, () => window.holdStill.ui.lobby.players.every((p) => p.ready), null, 15000);
  await host.click('[data-action="start-coop"]');
  const started = await Promise.all([host, guest].map((page) => onScreen(page, 'hud')));
  await host.evaluate(() => { window.holdStill.game.monster.updateParty = () => {}; });
  check('round: starts for both', started.every(Boolean));
  await guest.evaluate(() => { window.holdStill.game.player.yaw += 1; });
  const yaw = await guest.evaluate(() => window.holdStill.game.player.yaw);
  check('round: the host sees the guest turn', await until(host, (y) => Math.abs([...window.holdStill.coop.remotes.values()][0].yaw - y) < 0.05, yaw), yaw);
  const item = await host.evaluate(() => window.holdStill.game.world.items.findIndex((it) => it.kind === 'fuse' && !it.taken));
  await host.evaluate((i) => {
    const { coop, game } = window.holdStill;
    const { x, z } = game.world.items[i];
    [...coop.remotes.values()][0].moveTo(x, z);
  }, item);
  await guest.evaluate((i) => {
    const { game } = window.holdStill;
    const { x, z } = game.world.items[i];
    Object.assign(game.player, { x, z });
    game.target = game.world.items[i];
    game.act('interact');
  }, item);
  check('round: the guest picks up a fuse for real', await until(guest, () => window.holdStill.game.player.fuses === 1)
    && await host.evaluate((i) => window.holdStill.game.world.items[i].taken, item));

  await guest.evaluate(() => window.holdStill.coop.net.ws.close());
  await until(guest, () => !window.holdStill.coop.net.connected);
  check('round: a dropped guest gets back in', await until(guest, () => window.holdStill.coop.net.connected)
    && await guest.evaluate(() => window.holdStill.game.mode) === 'playing');

  await host.evaluate(() => window.holdStill.game.world.restorePower());
  await until(guest, () => window.holdStill.game.level.exitOpen);
  for (const page of [guest, host]) {
    const exit = await page.evaluate(() => { const { x, z } = window.holdStill.game.level.find('X')[0]; return { x, z }; });
    if (page === guest) await host.evaluate(({ x, z }) => [...window.holdStill.coop.remotes.values()][0].moveTo(x, z), exit);
    await page.evaluate((spot) => { Object.assign(window.holdStill.game.player, spot); }, exit);
    await until(page, () => window.holdStill.coop.escaped || window.holdStill.game.mode === 'over');
  }
  const won = await Promise.all([host, guest].map(async (page) => await onScreen(page, 'results') && page.evaluate(() => window.holdStill.ui.result.escaped)));
  check('round: both escape', won.every(Boolean), won);

  const stranger = await openPage(`${STRANGER}/?debug`, COOP);
  const refused = await stranger.evaluate((url) => new Promise((resolve) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve(false);
    ws.onclose = () => resolve(true);
  }), `ws://127.0.0.1:${COOP_PORT}/ws`);
  check('origins: a page on another site is refused', refused);

  const plain = await openPage(`${LOCAL}/?debug&server=javascript:alert(1)`, COOP);
  await plain.click('[data-action="play"]');
  await plain.click('[data-action="play"]');
  await plain.click('[data-action="freeplay"]');
  await plain.click('[data-action="create-room"]');
  check('local: the setting is ignored on localhost, and so is an unusable ?server=', await onScreen(plain, 'lobby') && await socket(plain) === `ws://127.0.0.1:${PORT}/ws`, await socket(plain));
  check('no page errors', errors.length === 0, errors.slice(0, 5));
} catch (error) {
  check('ran to the end', false, String(error));
} finally {
  await browser?.close();
  for (const server of servers) server.kill();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nCo-op works across origins.');
process.exit(failures.length ? 1 : 0);
