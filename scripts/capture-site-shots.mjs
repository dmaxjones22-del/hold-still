// Capture a few in-game stills for the marketing site (after models finish loading).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:8877';
const OUT = path.resolve('assets/site');
fs.mkdirSync(OUT, { recursive: true });

const SHOTS = [
  {
    file: 'shot-basement.jpg',
    map: 'original',
    monster: 'watcher',
    view: { from: 'P', dx: 0, dz: 4, yaw: Math.PI, pitch: 0.08, ambient: 0.55 },
  },
  {
    file: 'shot-school.jpg',
    map: 'school',
    monster: 'hollow',
    view: { from: 'P', dx: 1, dz: 5, yaw: Math.PI, pitch: 0.05, ambient: 0.5 },
  },
  {
    file: 'shot-woods.jpg',
    map: 'forest',
    monster: 'still',
    view: { from: 'P', dx: 0, dz: 5, yaw: Math.PI, pitch: 0.12, ambient: 0.72 },
  },
  {
    file: 'hero.jpg',
    map: 'hospital',
    monster: 'watcher',
    view: { from: 'P', dx: 0, dz: 4, yaw: Math.PI, pitch: 0.08, ambient: 0.52 },
  },
];

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 810 } });

for (const shot of SHOTS) {
  const page = await context.newPage();
  const qs = new URLSearchParams({
    debug: '',
    map: shot.map,
    monster: shot.monster,
    mode: 'fuses',
    force: '1',
    wildcard: 'off',
  });
  await page.goto(`${BASE}/play/?${qs}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForFunction(() => window.holdStill?.ui?.screen === 'menu', null, { timeout: 60_000 });

  await page.click('[data-action="play"]');
  await page.click('[data-action="freeplay"]');
  await page.waitForFunction(() => window.holdStill?.ui?.screen === 'mode', null, { timeout: 15_000 });
  await page.click('[data-action="start-solo"]');
  await page.waitForFunction(() => window.holdStill?.ui?.screen === 'hud', null, { timeout: 180_000 });
  await page.waitForTimeout(500);

  await page.evaluate((view) => {
    const { game, renderer, post, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    ui.show('none');
    game.player.flashlightOn = true;
    game.player.battery = 1;
    const [spot] = game.level.find(view.from);
    game.player.x = spot.x + view.dx;
    game.player.z = spot.z + view.dz;
    game.player.yaw = view.yaw;
    game.player.pitch = view.pitch;
    const [m] = game.level.find('M');
    if (m) {
      game.monster.x = m.x;
      game.monster.z = m.z;
      game.monster.update = function () {};
    }
    game.world.eyeAdjustment = 1;
    if (view.ambient != null) game.world.ambient.intensity = view.ambient;
    for (let i = 0; i < 24; i++) game.update(0.05, new Set());
    game.look.fade = 0;
    post.render(game.scene, game.camera, game.time, game.look);
  }, shot.view);

  await page.waitForTimeout(300);
  const dest = path.join(OUT, shot.file);
  await page.screenshot({ path: dest, type: 'jpeg', quality: 84 });
  console.log('wrote', dest);
  await page.close();
}

await browser.close();
console.log('site shots ready');
