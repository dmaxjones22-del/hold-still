// HUD-off 1600x900 screenshots: each rigged monster in two animation states + co-op survivor.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.SCREENS_DIR || path.join(ROOT, 'test-results');
const ART = '/opt/cursor/artifacts';
const BASE = process.env.BASE || 'http://127.0.0.1:8821';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const MONSTERS = [
  { id: 'watcher', a: 'patrol', b: 'hunt' },
  { id: 'still', a: 'frozen', b: 'move' },
  { id: 'hollow', a: 'patrol', b: 'listen' },
  { id: 'crawler', a: 'crawl', b: 'scurry' },
  { id: 'mimic', a: 'disguise', b: 'reveal' },
  { id: 'tally', a: 'patrol', b: 'sniff' },
  { id: 'moth', a: 'hover', b: 'fly' },
  { id: 'lullaby', a: 'idle_dormant', b: 'wake' },
  { id: 'taxidermist', a: 'pose_hold', b: 'snap_move' },
  { id: 'grinner', a: 'idle_peek', b: 'lunge' },
  { id: 'collector', wildcard: 'collector', a: 'idle', b: 'snatch' },
  { id: 'puppeteer', wildcard: 'puppeteer', a: 'idle', b: 'grab' },
  { id: 'hunger', wildcard: 'hunger', a: 'pulse', b: 'dormant' },
];

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ART, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await context.newPage();

async function snap(label) {
  const file = `${label}-1600.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  await page.screenshot({ path: path.join(ART, file) });
}

for (const spec of MONSTERS) {
  const qs = spec.wildcard
    ? `?debug&monster=watcher&wildcard=${spec.wildcard}&mode=fuses&force=1`
    : `?debug&monster=${spec.id}&mode=fuses&force=1`;
  await page.goto(`${BASE}/${qs}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 45000 });
  await page.evaluate(async ({ spec: s }) => {
    const { game, renderer, ui } = window.holdStill;
    renderer.setAnimationLoop(null);
    ui.show('none');
    await game.start();
    const m = s.wildcard
      ? (game.wildcards?.find((w) => w.kind === s.wildcard) ?? game.monster)
      : game.monster;
    const { player, level } = game;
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
    m.speed = s.b === 'snap_move' || s.b === 'fly' || s.b === 'scurry' ? 4 : 0;
    if (s.a === 'frozen') { m.watched = true; m.model && (m.model.frozen = 1); }
    if (s.b === 'move') { m.watched = false; m.model && (m.model.frozen = 0); m.enter?.('stalking'); }
    if (s.b === 'hunt') m.enter?.('hunt');
    if (s.b === 'listen') m.enter?.('listen');
    if (s.b === 'sniff') m.enter?.('listen');
    if (s.b === 'snatch') m.enter?.('snatch');
    if (s.b === 'grab') m.enter?.('snatch');
    if (s.b === 'reveal') { m.model?.setRevealed?.(true); m.revealed = true; }
    if (s.a === 'disguise') m.model?.setDisguise?.({ name: 'Alex', variant: 1 });
    if (s.b === 'dormant') m.sated = 10;
    if (s.b === 'fly') m.enter?.('drawn');
    if (s.b === 'wake') m.enter?.('wake');
    if (s.b === 'lunge') { m.model && (m.model.grin = 1); m.enter?.('lunge'); }
    game.monsterLift.position.set(0, 0, 0);
    if (m.model) m.model._animThreat = m;
    for (let i = 0; i < 8; i++) m.animate?.(0.05);
    game.drawFrame?.(0.03);
    window.__capState = 'a';
  }, { spec });
  await page.waitForTimeout(250);
  await snap(`rigged-${spec.id}-${spec.a}`);

  await page.evaluate(({ spec: s }) => {
    const { game } = window.holdStill;
    const m = s.wildcard
      ? (game.wildcards?.find((w) => w.kind === s.wildcard) ?? game.monster)
      : game.monster;
    m.speed = s.b === 'pose_hold' ? 0 : (s.b === 'snap_move' ? 3.5 : m.speed);
    if (s.b === 'move') { m.watched = false; m.enter?.('stalking'); }
    if (s.b === 'hunt') m.enter?.('hunt');
    if (s.b === 'listen') m.enter?.('listen');
    if (s.b === 'sniff') m.enter?.('listen');
    if (s.b === 'snatch') m.enter?.('snatch');
    if (s.b === 'grab') m.enter?.('snatch');
    if (s.b === 'reveal') { m.model?.setRevealed?.(true); m.revealed = true; }
    if (s.b === 'dormant') m.sated = 10;
    if (s.b === 'fly') { m.speed = 3; m.enter?.('drawn'); }
    if (s.b === 'wake') m.enter?.('wake');
    if (s.b === 'lunge') { m.model && (m.model.grin = 1); m.enter?.('lunge'); }
    if (s.b === 'scurry') m.enter?.('chase');
    if (m.model) m.model._animThreat = m;
    for (let i = 0; i < 12; i++) m.animate?.(0.05);
    game.drawFrame?.(0.03);
  }, { spec });
  await page.waitForTimeout(250);
  await snap(`rigged-${spec.id}-${spec.b}`);
}

await page.goto(`${BASE}/?debug&force=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.holdStillUI !== undefined);
await page.evaluate(() => {
  window.holdStillUI.show('coop');
  document.querySelectorAll('#hud, .hud').forEach((el) => { el.style.display = 'none'; });
});
await page.waitForTimeout(400);
await snap('survivors-coop-lobby');

await browser.close();
console.log(`Wrote ${MONSTERS.length * 2 + 1} rigged model screenshots`);