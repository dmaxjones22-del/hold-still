// Lit in-game screenshots for every map (menuModelsReady + fade-in), saved to test-results and artifacts.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.SCREENS_DIR || path.join(__dirname, '..', 'test-results');
const ART = '/opt/cursor/artifacts';
const BASE = process.env.BASE || 'http://127.0.0.1:8821';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const MAPS = ['original', 'flooded', 'school', 'mine', 'forest', 'warehouse', 'hospital', 'farm', 'subway', 'lodge'];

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
  const q = map === 'original' ? '' : `map=${map}&`;
  await page.goto(`${BASE}/?debug&${q}monster=watcher&mode=fuses`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const { game, renderer, post, ui, menuModelsReady } = window.holdStill;
    await menuModelsReady;
    renderer.setAnimationLoop(null);
    game.start();
    ui.show('none');
    game.player.flashlightOn = true;
    game.player.battery = 1;
    const title = game.level.map.title;
    game.player.x = (title.col + 0.5) * 2 + 4;
    game.player.z = (title.row + 0.5) * 2;
    game.player.yaw = -Math.PI / 2 + 0.2;
    game.player.pitch = 0.15;
    game.world.eyeAdjustment = 1;
    game.world.ambient.intensity = Math.max(game.world.ambient.intensity, 0.55);
    for (let i = 0; i < 24; i++) game.update(0.05, new Set());
    game.look.fade = 0;
    post.render(game.scene, game.camera, game.time, game.look);
  });
  await page.waitForTimeout(500);
  const file = `map-lit-${map}.png`;
  for (const dir of [OUT, ART]) await page.screenshot({ path: path.join(dir, file) });
  console.log('wrote', file);
  await page.close();
}

await browser.close();