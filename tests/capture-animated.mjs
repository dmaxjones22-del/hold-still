// In-game screenshots after GLB load completes (not loading overlay).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const ART = '/opt/cursor/artifacts';
const OUT = path.join(process.cwd(), 'test-results');
const BASE = process.env.BASE || 'http://127.0.0.1:8821';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.setDefaultTimeout(120_000);

async function shot(name) {
  for (const dir of [OUT, ART]) {
    await page.screenshot({ path: path.join(dir, `${name}-1600.png`) });
  }
}

/** Navigate, run start() through loading → playing, hide HUD chrome. */
async function readyGame(qs) {
  await page.goto(`${BASE}/${qs}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 60_000 });
  await page.evaluate(async () => {
    const { game, renderer, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    await game.start();
    if (game.mode !== 'playing') throw new Error(`expected playing, got ${game.mode}`);
    ui.show('none');
  });
}

await readyGame('?debug&monster=hollow&mode=fuses');
await page.evaluate(() => {
  const { game, renderer } = window.holdStill;
  const m = game.monster;
  const [s] = game.level.find('S');
  m.x = s.x + 4;
  m.z = s.z + 2;
  m.speed = 2.4;
  m.state = 'patrol';
  game.player.x = s.x;
  game.player.z = s.z;
  game.player.flashlightOn = true;
  for (let i = 0; i < 30; i++) {
    m.model.update(0.05, { threat: m, speed: m.speed });
    renderer.render(game.scene, game.camera);
  }
});
await shot('animated-hollow-walk');

await readyGame('?debug&monster=crawler&mode=fuses');
await page.evaluate(() => {
  const { game, renderer } = window.holdStill;
  const m = game.monster;
  const [s] = game.level.find('S');
  m.x = s.x + 3;
  m.z = s.z;
  m.speed = 2.8;
  m.state = 'patrol';
  for (let i = 0; i < 30; i++) {
    m.model.update(0.05, { threat: m, speed: m.speed });
    renderer.render(game.scene, game.camera);
  }
});
await shot('animated-crawler-stalk');

await readyGame('?debug&monster=watcher&mode=fuses');
await page.evaluate(() => {
  const { game, renderer } = window.holdStill;
  const [s] = game.level.find('S');
  game.player.x = s.x;
  game.player.z = s.z;
  game.monster.x = s.x + 0.7;
  game.monster.z = s.z;
  game.caught('chase');
  for (let i = 0; i < 50 && game.mode === 'caught'; i++) {
    game.update(0.033, new Set());
    renderer.render(game.scene, game.camera);
  }
});
await shot('animated-fp-kill-watcher');

await readyGame('?debug&monster=watcher&mode=fuses');
await page.evaluate(() => {
  const { game, renderer } = window.holdStill;
  const [s] = game.level.find('S');
  game.monster.x = s.x + 1.2;
  game.monster.z = s.z;
  game.monster.model.root.position.set(s.x + 1.2, game.monster.model.root.position.y, s.z);
  game.player.flashlightOn = true;
});
await page.evaluate(async () => {
  const { game, renderer } = window.holdStill;
  await window.holdStill.previewCoopPairedKill('watcher', 0);
  for (let i = 0; i < 45; i++) {
    game.monster.model.update(0.05, { threat: game.monster });
    window._pairedPreviewBody?.mixer?.update(0.05);
    renderer.render(game.scene, game.camera);
  }
});
await shot('animated-coop-paired-kill-watcher');

await readyGame('?debug&monster=watcher&wildcard=hush&mode=fuses&force=1');
await page.evaluate(() => {
  const { game, renderer } = window.holdStill;
  const w = game.wildcards?.find((x) => x.kind === 'hush');
  const [s] = game.level.find('S');
  if (w?.model) {
    w.x = s.x + 5;
    w.z = s.z + 1;
    w.speed = 1.2;
    for (let i = 0; i < 25; i++) {
      w.model.update(0.05, { threat: w });
      renderer.render(game.scene, game.camera);
    }
  }
});
await shot('animated-wildcard-hush');

await readyGame('?debug&monster=watcher&wildcard=swarm&mode=fuses&force=1');
await page.evaluate(() => {
  const { game, renderer } = window.holdStill;
  const w = game.wildcards?.find((x) => x.kind === 'swarm');
  const [s] = game.level.find('S');
  if (w?.model) {
    w.x = s.x + 4;
    w.z = s.z;
    for (let i = 0; i < 25; i++) {
      w.model.update(0.05, { threat: w });
      renderer.render(game.scene, game.camera);
    }
  }
});
await shot('animated-wildcard-swarm');

await browser.close();
console.log('Screenshots in', ART);