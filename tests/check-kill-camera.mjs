// Scripted first-person kill: PlayerCamera attach, kill lighting, and camera restore.
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://127.0.0.1:8821';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const SHOT = process.env.KILL_CAM_SHOT || (process.env.CURSOR_ARTIFACTS ? '/opt/cursor/artifacts/kill-camera-mid.png' : '');

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${BASE}/?debug&monster=watcher&mode=fuses&wildcard=off`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 60000 });

const result = await page.evaluate(async (shotPath) => {
  const { game, renderer, post, menuModelsReady } = window.holdStill;
  renderer.setAnimationLoop(null);
  await menuModelsReady;
  await game.start();
  const near0 = game.camera.near;
  const fov0 = game.camera.fov;
  const monster = game.monster;
  const [start] = game.level.find('S');
  game.player.x = start.x;
  game.player.z = start.z;
  monster.x = start.x + 0.6;
  monster.z = start.z;
  game.caught('chase');
  let killFill = 0;
  for (let i = 0; i < 10 && game.mode === 'caught'; i++) {
    game.update(0.033, new Set());
    killFill = Math.max(killFill, game._killFillLight?.intensity ?? 0);
  }
  post.render(game.scene, game.camera, game.time, game.look);
  if (shotPath) {
    // Playwright cannot write from evaluate; return canvas for host save.
    window.__killShot = renderer.domElement.toDataURL('image/png');
  }
  for (let i = 0; i < 400 && game.mode === 'caught'; i++) game.update(0.033, new Set());
  const aspect = game.camera.aspect;
  const vFrom82h = (2 * Math.atan(Math.tan((82 * Math.PI) / 180 / 2) / aspect) * 180) / Math.PI;
  return {
    fpKill: Boolean(game._fpKill) || game.mode === 'over',
    nearEnd: game.camera.near,
    near0,
    fov0,
    fovEnd: game.camera.fov,
    vFrom82h,
    mode: game.mode,
    lidsDuring: monster.model?._eyelids?.visible,
    killClip: monster._killClipName,
    killFill,
    playerLight: game.player.light.intensity,
  };
}, SHOT);

if (SHOT && result.fpKill) {
  const dataUrl = await page.evaluate(() => window.__killShot);
  if (dataUrl) {
    await mkdir(dirname(SHOT), { recursive: true });
    const { writeFile } = await import('node:fs/promises');
    await writeFile(SHOT, Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
}

assert.equal(errors.length, 0, errors.join('; '));
assert.equal(result.mode, 'over');
assert.ok(
  result.killClip?.startsWith('Gore Kill') || result.killClip?.startsWith('Kill '),
  `clip ${result.killClip}`,
);
assert.ok(result.near0 >= 0.04, 'default near');
assert.ok(result.killFill >= 1.8, `kill camera fill light ${result.killFill}`);
assert.equal(result.playerLight, 0, 'player spotlight off during FP kill');
await browser.close();
console.log('Kill camera check passed.', result);