// Screenshots of the four new maps for the report.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.SCREENS_DIR || path.join(__dirname, '..', 'test-results');
const ART = '/opt/cursor/artifacts';
const BASE = process.env.BASE || 'http://127.0.0.1:8821';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const MAPS = ['forest', 'warehouse', 'hospital', 'farm', 'subway', 'lodge'];

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });

for (const map of MAPS) {
  const page = await context.newPage();
  await page.goto(`${BASE}/play/?debug&map=${map}&monster=listener&mode=fuses&force=1`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 30000 });
  await page.evaluate(() => {
    const { game, renderer, post, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    game.start();
    ui.show('hud');
    game.player.flashlightOn = true;
    game.player.battery = 1;
    // Park the monster out of frame and look down the title corridor.
    const title = game.level.map.title;
    const viewX = (title.col + 0.5) * 2;
    const viewZ = (title.row + 0.5) * 2;
    game.player.x = viewX;
    game.player.z = viewZ;
    game.player.yaw = -Math.PI / 2 + 0.24;
    game.player.pitch = -0.08;
    const [m] = game.level.find('M');
    game.monster.x = m.x;
    game.monster.z = m.z;
    game.monster.update = function () {};
    for (let i = 0; i < 12; i++) game.update(0.05, new Set());
    game.look.fade = 0;
    post.render(game.scene, game.camera, game.time, game.look);
  });
  await page.waitForTimeout(400);
  const file = `map-${map}.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  await page.screenshot({ path: path.join(ART, file) });
  // Also refresh the picker thumbnail.
  await page.screenshot({ path: path.join(__dirname, '..', 'assets', 'maps', `${map}.jpg`), type: 'jpeg', quality: 82 });
  console.log('wrote', file);
  await page.close();
}

await browser.close();
console.log('done');
