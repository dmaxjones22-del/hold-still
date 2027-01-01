// Two players in a building with storeys: the guest takes the stairs, and the host has to agree about where they are.
// Usage: node tests/storeys-coop.mjs [map]
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { base: BASE, stop: stopServer } = await startGameServer({ port: envPort('STOREY_COOP_PORT') });
const MAP = process.argv[2] ?? 'hospital', failures = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`); if (!ok) failures.push(name); };
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const errors = [];
  const open = async (name) => {
    const page = await (await browser.newContext()).newPage();
    page.on('pageerror', (error) => errors.push(`${name}: ${error.stack ?? error}`));
    await page.goto(`${BASE}/?debug&map=${MAP}&monster=watcher&mode=fuses&force=1`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    for (let i = 0; i < 800 && !(await page.evaluate(() => !!(window.holdStill?.coop && window.holdStill.game))); i++) await page.waitForTimeout(250);
    await page.waitForFunction(() => /glb/.test(window.holdStill.getModelDebugSnapshot?.()?.entries?.watcher ?? ''), null, { timeout: 240_000 });
    await page.evaluate(() => window.holdStill.renderer.setAnimationLoop(null));
    return page;
  };
  const host = await open('Host'), guest = await open('Guest');
  const code = await host.evaluate((map) => new Promise((resolve) => { const { coop } = window.holdStill; coop.net.on('lobby', () => resolve(coop.code)); coop.hostGame({ name: 'Host', map, monster: 'watcher', mission: 'fuses' }); }), MAP);
  await guest.evaluate((room) => new Promise((resolve) => { const { coop } = window.holdStill; coop.net.on('lobby', (m) => { if (m.players.length > 1) resolve(); }); coop.joinGame({ code: room, name: 'Guest' }); }), code);
  const started = [host, guest].map((page) => page.evaluate(() => new Promise((resolve, reject) => { const { coop, game } = window.holdStill; coop.net.on('started', () => { game.coop = coop; game.start().then(resolve, reject); }); })));
  await Promise.all([host, guest].map((page) => page.evaluate(() => window.holdStill.coop.setReady(true))));
  await host.waitForFunction(() => window.holdStill.ui.lobby.players.every((p) => p.ready), null, { timeout: 20_000 });
  await host.evaluate(() => window.holdStill.coop.start());
  await Promise.all(started);
  for (const page of [host, guest]) await page.waitForFunction(() => window.holdStill.game.mode === 'playing', null, { timeout: 120_000 });
  // The monster is kept out of it; this is about the players.
  await host.evaluate(() => { const { game } = window.holdStill; game.gates.openAll(); game.monster.update = () => {}; let last = performance.now(); setInterval(() => { const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; game.update(dt, new Set()); }, 33); });
  await guest.evaluate(() => {
    const { game } = window.holdStill, { player, level } = game;
    window.goal = null; let path = [], last = performance.now();
    setInterval(() => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), keys = new Set(); last = now;
      if (window.goal && Math.hypot(window.goal.x - player.x, window.goal.z - player.z) > 0.8) {
        if (!path.length) path = level.findPath(player.x, player.z, window.goal.x, window.goal.z);
        while (path.length && Math.hypot(path[0].x - player.x, path[0].z - player.z) < 0.5) path.shift();
        const next = path[0] ?? window.goal; player.yaw = Math.atan2(-(next.x - player.x), -(next.z - player.z)); keys.add('KeyW');
      }
      const storey = level.storeyOf(player.x); game.update(dt, keys); if (level.storeyOf(player.x) !== storey) path = [];
    }, 33);
  });
  const storeys = await guest.evaluate(() => window.holdStill.game.level.storeys.length);
  for (const storey of Array.from({ length: storeys }, (_, i) => i)) {
    await guest.evaluate((i) => { const { level } = window.holdStill.game, here = level.floor.filter((c) => level.storeyOf(c.x) === i && c.char === '.'); window.goal = here[Math.floor(here.length * 0.4)]; }, storey);
    let worst = 0, there = false;
    for (let i = 0; i < 420 && !there; i++) {
      await guest.waitForTimeout(250);
      const g = await guest.evaluate(() => { const { player } = window.holdStill.game; return { x: player.x, z: player.z, there: Math.hypot(window.goal.x - player.x, window.goal.z - player.z) <= 0.9 }; });
      worst = Math.max(worst, await host.evaluate((at) => { const { game } = window.holdStill, [r] = game.coop.remotes.values(); return Math.hypot(game.level.fold(r.at, at.x).x - at.x, r.at.z - at.z); }, g));
      there = g.there;
    }
    await guest.waitForTimeout(800);
    const seen = await host.evaluate(() => { const { level, coop } = window.holdStill.game, [r] = coop.remotes.values(); return { storey: level.storeyOf(r.at.x), drawn: level.storeyOf(r.x), y: Math.round(r.root.position.y * 10) / 10 }; });
    const height = await guest.evaluate(() => { const { level, player } = window.holdStill.game; return Math.round(level.heightAt(player.x, player.z) * 10) / 10; });
    check(`guest reaches storey ${storey} and the host agrees`, there && seen.storey === storey && seen.drawn === storey && Math.abs(seen.y - height) < 0.2 && worst < 3, { ...seen, height, worst: Math.round(worst * 10) / 10 });
  }
  check('no errors', !errors.length, errors.slice(0, 3));
} finally { await browser?.close(); stopServer(); }
console.log(failures.length ? `${failures.length} failed` : 'Co-op stairs work.');
process.exit(failures.length ? 1 : 0);
