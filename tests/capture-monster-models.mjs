// HUD-off 1600x900 screenshots: each selectable monster near the player under the flashlight.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.SCREENS_DIR || path.join(ROOT, 'test-results');
const ART = '/opt/cursor/artifacts';
const BASE = process.env.BASE || 'http://127.0.0.1:8821';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const MONSTERS = ['watcher', 'still', 'hollow', 'crawler', 'mimic', 'tally', 'moth', 'lullaby', 'taxidermist', 'grinner'];

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await context.newPage();

for (const monster of MONSTERS) {
  await page.goto(`${BASE}/?debug&monster=${monster}&mode=fuses&force=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 45000 });
  await page.evaluate((kind) => {
    const { game, renderer, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    game.start();
    ui.show('none');
    const { monster: m, player, level } = game;
    player.flashlightOn = true;
    player.battery = 1;
    const [start] = level.find('S');
    player.x = start.x + 2;
    player.z = start.z;
    player.yaw = Math.PI / 2;
    player.pitch = 0.08;
    m.x = start.x + 6;
    m.z = start.z;
    m.heading = Math.PI;
    m.anger = 0.2;
    if (m.reset) m.reset();
    m.x = start.x + 6;
    m.z = start.z;
    m.heading = Math.PI;
    m.enter?.('patrol');
    game.monsterLift.position.set(0, 0, 0);
    m.model?.root?.position?.set(m.x, 0, m.z);
    m.animate?.(0.03);
    game.drawFrame?.(0.03);
  }, monster);
  await page.waitForTimeout(200);
  const file = `monster-${monster}-flashlight-1600.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  await page.screenshot({ path: path.join(ART, file) });
}

await page.goto(`${BASE}/?debug&force=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.holdStillUI !== undefined);
await page.evaluate(() => {
  window.holdStillUI.show('coop');
  document.querySelectorAll('#hud, .hud').forEach((el) => { el.style.display = 'none'; });
});
await page.waitForTimeout(400);
const coopFile = 'survivors-coop-lobby-1600.png';
await page.screenshot({ path: path.join(OUT, coopFile) });
await page.screenshot({ path: path.join(ART, coopFile) });

await browser.close();
console.log(`Wrote ${MONSTERS.length + 1} monster-model screenshots`);