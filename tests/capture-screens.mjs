// Capture real in-game screenshots for the marketing gallery.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'media', 'screenshots');
const PORT = 8793;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

fs.mkdirSync(OUT, { recursive: true });

function waitForPort(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = createConnection({ port, host: '127.0.0.1' }, () => {
        socket.end();
        resolve();
      });
      socket.on('error', () => {
        if (Date.now() - start > timeoutMs) reject(new Error(`Port ${port} not open`));
        else setTimeout(tryOnce, 100);
      });
    };
    tryOnce();
  });
}

async function ready(page) {
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (await page.evaluate(() => !!(window.holdStill && window.holdStill.game))) return;
    await page.waitForTimeout(200);
  }
  throw new Error('game not ready');
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
  console.log('wrote', file);
}

const child = spawn(process.execPath, ['server/index.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});

try {
  await waitForPort(PORT);
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
  });

  // Title screen
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/play/?debug&force=1`, { waitUntil: 'networkidle', timeout: 60000 });
    await ready(page);
    await page.waitForTimeout(1200);
    await shot(page, 'title');
    await page.close();
  }

  async function enterPlay(page, setup) {
    await page.evaluate((fnBody) => {
      const { game } = window.holdStill;
      // Hide title / lobby chrome the way main.js does when playing.
      for (const panel of document.querySelectorAll('.screen')) panel.classList.add('hidden');
      document.querySelector('#hud')?.classList.remove('hidden');
      game.start();
      // eslint-disable-next-line no-new-func
      Function('game', fnBody)(game);
      for (let i = 0; i < 8; i++) game.update(0.05, new Set());
    }, setup);
    await page.waitForTimeout(700);
  }

  // In-hospital gameplay look
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/play/?debug&map=original&monster=listener&mode=fuses&force=1`, {
      waitUntil: 'networkidle',
      timeout: 60000,
    });
    await ready(page);
    await enterPlay(page, `
      game.player.x = 18.4;
      game.player.z = 27;
      game.player.yaw = -Math.PI / 2;
      game.player.pitch = 0;
      game.player.flashlightOn = true;
      game.player.battery = 1;
      game.monster.x = 30;
      game.monster.z = 27;
      game.monster.heading = Math.PI / 2;
      game.monster.animate?.(0.05);
    `);
    await shot(page, 'hospital');
    await page.close();
  }

  // Still One
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/play/?debug&map=original&monster=still&mode=fuses&force=1`, {
      waitUntil: 'networkidle',
      timeout: 60000,
    });
    await ready(page);
    await enterPlay(page, `
      game.player.x = 20;
      game.player.z = 27;
      game.player.yaw = -Math.PI / 2;
      game.player.pitch = 0;
      game.player.flashlightOn = true;
      game.player.battery = 1;
      game.monster.x = 26.5;
      game.monster.z = 27;
      game.monster.heading = Math.PI / 2;
      game.monster.watched = true;
      game.monster.animate?.(0.05);
    `);
    await shot(page, 'still-one');
    await page.close();
  }

  // Co-op lobby
  {
    const page = await context.newPage();
    await page.goto(`${BASE}/play/?debug&force=1&host=1`, { waitUntil: 'networkidle', timeout: 60000 });
    await ready(page);
    await page.evaluate(async () => {
      const { coop } = window.holdStill;
      await new Promise((resolve) => {
        coop.net.on('lobby', () => resolve());
        coop.hostGame({ name: 'Host', map: 'original', monster: 'listener', mission: 'fuses' });
      });
    });
    await page.waitForTimeout(600);
    await shot(page, 'coop-lobby');
    await page.close();
  }

  await browser.close();
  console.log('screenshots ready in', OUT);
} finally {
  child.kill('SIGTERM');
}
