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
  forest: { from: 'P', dx: 0, dz: 5, yaw: Math.PI, pitch: 0.12, ambient: 0.72, stars: { pitch: 0.38, yaw: -0.2 } },
  warehouse: { from: 'S', dx: -10, dz: -6, yaw: 0, pitch: 0.48, ambient: 0.55 },
  hospital: { from: 'P', dx: 0, dz: 4, yaw: Math.PI, pitch: 0.08, ambient: 0.55 },
  farm: { from: 'M', dx: 4, dz: 0, yaw: -0.9, pitch: 0.35, ambient: 0.7, stars: { pitch: 0.42, yaw: -1.1 } },
  subway: { from: 'S', dx: 0, dz: -4, yaw: 0, pitch: 0.1, ambient: 0.55 },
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
  await page.goto(`${BASE}/?debug&map=${map}&monster=listener&mode=fuses&force=1`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 30000 });
  const view = VIEWS[map];
  const frame = async (view, { flashlight = true, naturalAmbient = false, pitch, yaw } = {}) => {
    await page.evaluate(({ view, flashlight, naturalAmbient, pitch, yaw }) => {
      const { game, renderer, post, ui } = window.holdStill;
      renderer.setAnimationLoop(null);
      game.start();
      ui.show('none');
      game.player.flashlightOn = flashlight;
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
      game.player.yaw = yaw ?? view.yaw;
      game.player.pitch = pitch ?? view.pitch;
      const [m] = game.level.find('M');
      game.monster.x = m.x;
      game.monster.z = m.z;
      game.monster.update = function () {};
      game.world.eyeAdjustment = naturalAmbient ? 0 : 1;
      if (!naturalAmbient && view.ambient != null) game.world.ambient.intensity = view.ambient;
      for (let i = 0; i < 16; i++) game.update(0.05, new Set());
      game.look.fade = 0;
      post.render(game.scene, game.camera, game.time, game.look);
    }, { view, flashlight, naturalAmbient, pitch, yaw });
    await page.waitForTimeout(400);
  };

  await frame(view);
  const file = `map-${map}.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  await page.screenshot({ path: path.join(ART, file) });
  await page.screenshot({ path: path.join(__dirname, '..', 'assets', 'maps', `${map}.jpg`), type: 'jpeg', quality: 82 });
  console.log('wrote', file);

  if (view.stars) {
    await frame(view, { flashlight: false, naturalAmbient: true, pitch: view.stars.pitch, yaw: view.stars.yaw });
    const starsFile = `map-${map}-starry.png`;
    await page.screenshot({ path: path.join(OUT, starsFile) });
    await page.screenshot({ path: path.join(ART, starsFile) });
    console.log('wrote', starsFile);
  }

  await page.close();
}

await browser.close();
console.log('done');
