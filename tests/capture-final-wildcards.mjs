// HUD-off shots: Hush, Shadow (attached + detached), Swarm, tenant keys.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'test-results');
const ART = '/opt/cursor/artifacts';
const BASE = process.env.BASE || 'http://127.0.0.1:8821';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

async function snap(name) {
  const file = `${name}-1600.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  await page.screenshot({ path: path.join(ART, file) });
}

async function setup(wildcard) {
  await page.goto(`${BASE}/?debug&monster=watcher&wildcard=${wildcard}&mode=fuses&force=1`, {
    waitUntil: 'domcontentloaded', timeout: 60000,
  });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 45000 });
  await page.evaluate(async () => {
    const { game, renderer, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    ui.show('none');
    await game.start();
    game.player.flashlightOn = true;
    game.player.battery = 1;
  });
}

await setup('hush');
await page.evaluate(() => {
  const { game } = window.holdStill;
  const h = game.wildcards.find((w) => w.kind === 'hush');
  const [s] = game.level.find('S');
  game.player.x = s.x + 2;
  game.player.z = s.z;
  game.player.yaw = Math.PI / 2;
  h.x = s.x + 5;
  h.z = s.z;
  h.mute = 0.6;
  h.model._animThreat = h;
  for (let i = 0; i < 10; i++) h.animate?.(0.05);
  game.drawFrame?.(0.03);
});
await page.waitForTimeout(300);
await snap('wildcard-hush');

await setup('shadow');
await page.evaluate(() => {
  const { game } = window.holdStill;
  const sh = game.wildcards.find((w) => w.kind === 'shadow');
  const [s] = game.level.find('S');
  game.player.x = s.x + 1;
  game.player.z = s.z;
  sh.detached = false;
  sh._didDetachAnim = false;
  sh.x = game.player.x;
  sh.z = game.player.z;
  sh.model._animThreat = sh;
  for (let i = 0; i < 8; i++) sh.animate?.(0.05);
  game.drawFrame?.(0.03);
});
await page.waitForTimeout(300);
await snap('wildcard-shadow-attached');

await page.evaluate(() => {
  const { game } = window.holdStill;
  const sh = game.wildcards.find((w) => w.kind === 'shadow');
  sh.detached = true;
  sh._playDetach = true;
  sh._shadowLit = true;
  sh.speed = 3;
  for (let i = 0; i < 14; i++) sh.animate?.(0.05);
  game.drawFrame?.(0.03);
});
await page.waitForTimeout(350);
await snap('wildcard-shadow-detached');

await setup('swarm');
await page.evaluate(() => {
  const { game } = window.holdStill;
  const sw = game.wildcards.find((w) => w.kind === 'swarm');
  const [s] = game.level.find('S');
  game.player.x = s.x + 2;
  game.player.z = s.z + 1;
  sw.x = s.x + 4;
  sw.z = s.z;
  sw.alive = 10;
  sw.model._animThreat = sw;
  for (let i = 0; i < 12; i++) sw.animate?.(0.05);
  game.drawFrame?.(0.03);
});
await page.waitForTimeout(300);
await snap('wildcard-swarm');

await setup('tenant');
await page.evaluate(() => {
  const { game } = window.holdStill;
  const t = game.wildcards.find((w) => w.kind === 'tenant');
  const keys = t.keys;
  const [s] = game.level.find('S');
  game.player.x = keys.x - 1.2;
  game.player.z = keys.z;
  game.player.yaw = Math.PI / 4;
  game.player.pitch = 0.1;
  t.syncKeysPickup(0);
  for (let i = 0; i < 6; i++) t.animate?.(0.05);
  game.drawFrame?.(0.03);
});
await page.waitForTimeout(300);
await snap('wildcard-tenant-keys');

await browser.close();
console.log('Wrote final wildcard screenshots');