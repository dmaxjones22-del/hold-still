// Playwright: search containers on two maps; screenshots closed vs opened.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.LOOT_SMOKE_PORT) || 8824;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = process.env.SCREENS_DIR || path.join(ROOT, 'test-results');
const ART = '/opt/cursor/artifacts';
const MAPS = ['original', 'hospital'];

fs.mkdirSync(OUT, { recursive: true });
try { fs.mkdirSync(ART, { recursive: true }); } catch { /* optional */ }

function waitForPort(port, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = createConnection({ port, host: '127.0.0.1' }, () => { socket.end(); resolve(); });
      socket.on('error', () => {
        if (Date.now() - start > timeoutMs) reject(new Error('port not open'));
        else setTimeout(tryOnce, 200);
      });
    };
    tryOnce();
  });
}

const child = spawn(process.execPath, ['server/index.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

const failures = [];
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
};

try {
  await waitForPort(PORT);
  const browser = await chromium.launch({
    headless: true,
    executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });

  for (const map of MAPS) {
    const page = await context.newPage();
    await page.goto(`${BASE}/play/?debug&map=${map}&monster=watcher&mode=fuses&force=1`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 60000 });
    await page.evaluate(async () => {
      const { game, renderer, ui } = window.holdStill;
      renderer.setAnimationLoop(null);
      const start = game.start();
      await Promise.race([start, new Promise((r) => setTimeout(r, 4000))]);
      if (game.mode !== 'playing') game.setMode('playing');
      ui.show?.('none');
      game.monster.update = () => {};
      game.player.flashlightOn = true;
      game.player.battery = 1;
    });
    const n = await page.evaluate(() => window.holdStill.game.world.containers?.length ?? 0);
    check(`${map}: has containers`, n >= 8, n);

    const posed = await page.evaluate(() => {
      const { game } = window.holdStill;
      const box = game.world.containers[0];
      if (!box) return null;
      const x = box.x - box.dirX * 1.15;
      const z = box.z - box.dirZ * 1.15;
      Object.assign(game.player, {
        x, z,
        yaw: Math.atan2(x - box.x, z - box.z),
        pitch: 0.15,
      });
      game.player.flashlightOn = true;
      game.update(1 / 30, new Set());
      return { x: box.x, z: box.z, open: box.open, searched: box.searched, type: box.type };
    });
    check(`${map}: closed container`, posed && posed.open === false, posed);

    const closedPath = path.join(OUT, `container-${map}-closed.png`);
    await page.screenshot({ path: closedPath });
    try { fs.copyFileSync(closedPath, path.join(ART, `container-${map}-closed.png`)); } catch { /* */ }

    await page.evaluate(() => {
      const { game } = window.holdStill;
      const keys = new Set(['KeyE']);
      for (let i = 0; i < 40; i++) game.update(1 / 20, keys);
    });
    const opened = await page.evaluate(() => {
      const box = window.holdStill.game.world.containers[0];
      return { open: box.open, searched: box.searched, type: box.type };
    });
    check(`${map}: searched open`, opened.searched === true && opened.open === true, opened);

    const openPath = path.join(OUT, `container-${map}-open.png`);
    await page.screenshot({ path: openPath });
    try { fs.copyFileSync(openPath, path.join(ART, `container-${map}-open.png`)); } catch { /* */ }

    const floor = await page.evaluate(() => {
      const { game } = window.holdStill;
      return game.world.items.filter((it) => !it.onFurniture && !it.containerIndex && it.kind !== 'fuse' && !it.pendingSearch).map((it) => it.kind);
    });
    check(`${map}: no loose floor loot`, floor.length === 0, floor);
    await page.close();
  }

  await browser.close();
} catch (err) {
  console.error(err);
  console.error(log.slice(-2000));
  failures.push(String(err));
} finally {
  child.kill('SIGTERM');
}

if (failures.length) {
  console.error('\nloot smoke failed:', failures);
  process.exit(1);
}
console.log('\nloot smoke ok');
