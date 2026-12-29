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

const VIEWS = {
  forest: [
    { from: 'P', dx: 0, dz: 5, yaw: Math.PI, pitch: 0.12, ambient: 0.72 },
    { from: 'S', dx: 6, dz: -4, yaw: 2.2, pitch: 0.28, ambient: 0.65, stars: { pitch: 0.38, yaw: -0.2 } },
  ],
  warehouse: [
    { from: 'S', dx: -10, dz: -6, yaw: 0, pitch: 0.48, ambient: 0.55 },
    { from: 'P', dx: 4, dz: 2, yaw: -1.2, pitch: 0.35, ambient: 0.5 },
  ],
  hospital: [
    { from: 'P', dx: 0, dz: 4, yaw: Math.PI, pitch: 0.08, ambient: 0.55 },
    { from: 'S', dx: -5, dz: 3, yaw: 0.6, pitch: 0.2, ambient: 0.5 },
  ],
  farm: [
    { from: 'M', dx: 4, dz: 0, yaw: -0.9, pitch: 0.35, ambient: 0.7 },
    { from: 'S', dx: 0, dz: -6, yaw: 0, pitch: 0.4, ambient: 0.68, stars: { pitch: 0.42, yaw: -1.1 } },
  ],
  subway: [
    { from: 'S', dx: 0, dz: -4, yaw: 0, pitch: 0.1, ambient: 0.55 },
    { from: 'P', dx: -3, dz: 5, yaw: 2.8, pitch: 0.15, ambient: 0.52 },
  ],
  lodge: [
    { from: 'P', dx: 3, dz: 4, yaw: -0.4, pitch: 0.22, ambient: 0.5 },
    { from: 'S', dx: -8, dz: -2, yaw: 0.3, pitch: 0.38, ambient: 0.55 },
  ],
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

  const views = VIEWS[map];
  for (let i = 0; i < views.length; i++) {
    const view = views[i];
    if (view.stars) {
      await frame(view, { flashlight: false, naturalAmbient: true, pitch: view.stars.pitch, yaw: view.stars.yaw });
    } else {
      await frame(view);
    }
    const suffix = i === 0 ? '' : '-b';
    const file = `map-${map}${suffix}.png`;
    await page.screenshot({ path: path.join(OUT, file) });
    await page.screenshot({ path: path.join(ART, file) });
    if (i === 0) {
      await page.screenshot({
        path: path.join(__dirname, '..', 'assets', 'maps', `${map}.jpg`),
        type: 'jpeg',
        quality: 82,
      });
    }
    console.log('wrote', file);
  }
  await page.close();
}

await browser.close();
console.log('done');