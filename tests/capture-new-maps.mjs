// Screenshots of the expansion maps for the report (flashlight on, HUD hidden).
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

// Prefer a vantage that shows each map's signature silhouette, not just the title corridor.
const VIEWS = {
  forest: { from: 'M', dx: 0, dz: 2, yaw: 0.35, pitch: 0.32, ambient: 0.62 },
  warehouse: { from: 'P', dx: 0, dz: 8, yaw: Math.PI, pitch: 0.42, ambient: 0.55 },
  hospital: { from: 'title', dx: 0, dz: 0, yaw: -Math.PI / 2 + 0.24, pitch: -0.05, ambient: 0.45 },
  farm: { from: 'M', dx: 4, dz: 0, yaw: -0.9, pitch: 0.35, ambient: 0.7 },
  subway: { from: 'title', dx: 0, dz: 0, yaw: -Math.PI / 2 + 0.2, pitch: 0.05, ambient: 0.45 },
  lodge: { from: 'P', dx: 3, dz: 4, yaw: -0.4, pitch: 0.22, ambient: 0.5 },
};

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
  const view = VIEWS[map];
  await page.evaluate((view) => {
    const { game, renderer, post, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    game.start();
    ui.show('none');
    game.player.flashlightOn = true;
    game.player.battery = 1;
    let x; let z;
    if (view.from === 'title') {
      const title = game.level.map.title;
      x = (title.col + 0.5) * 2;
      z = (title.row + 0.5) * 2;
    } else {
      const [spot] = game.level.find(view.from);
      x = spot.x;
      z = spot.z;
    }
    game.player.x = x + view.dx;
    game.player.z = z + view.dz;
    game.player.yaw = view.yaw;
    game.player.pitch = view.pitch;
    const [m] = game.level.find('M');
    game.monster.x = m.x;
    game.monster.z = m.z;
    game.monster.update = function () {};
    game.world.eyeAdjustment = 1;
    game.world.ambient.intensity = view.ambient;
    for (let i = 0; i < 16; i++) game.update(0.05, new Set());
    game.look.fade = 0;
    post.render(game.scene, game.camera, game.time, game.look);
  }, view);
  await page.waitForTimeout(400);
  const file = `map-${map}.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  await page.screenshot({ path: path.join(ART, file) });
  await page.screenshot({ path: path.join(__dirname, '..', 'assets', 'maps', `${map}.jpg`), type: 'jpeg', quality: 82 });
  console.log('wrote', file);
  await page.close();
}

await browser.close();
console.log('done');
