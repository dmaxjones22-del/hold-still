import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const SHOTS = process.env.GAUNTLET_SHOTS || '/opt/cursor/artifacts';
mkdirSync(SHOTS, { recursive: true });
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const { port, base, stop } = await startGameServer({ port: envPort('GAUNTLET_SHOT_PORT') });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(page, fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate(fn).catch(() => false)) return true;
    await wait(40);
  }
  return false;
}

let browser;
try {
  browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => {
    const ready = setInterval(() => {
      if (!window.holdStill) return;
      clearInterval(ready);
      window.isReady = true;
    }, 5);
  });
  await page.goto(`${base}/play/?unlockAll&debug`);
  if (!await until(page, () => window.isReady)) throw new Error('boot');
  await page.evaluate(() => {
    window.holdStill.renderer.setAnimationLoop(null);
  });

  await page.click('[data-action="play"]');
  await page.click('[data-action="gauntlet"]');
  if (!await until(page, () => window.holdStill.ui.screen === 'mode')) throw new Error('gauntlet');
  await wait(200);
  await page.screenshot({ path: `${SHOTS}/gauntlet-menu.png` });

  await page.click('[data-action="back"]');
  await page.click('[data-action="challenges"]');
  if (!await until(page, () => window.holdStill.ui.screen === 'challenges')) throw new Error('weekly');
  await wait(200);
  await page.screenshot({ path: `${SHOTS}/weekly-challenge.png` });

  await page.click('[data-action="boards"]');
  if (!await until(page, () => window.holdStill.ui.screen === 'boards')) throw new Error('boards');
  await wait(200);
  await page.screenshot({ path: `${SHOTS}/gauntlet-boards.png` });

  await page.evaluate(() => {
    window.holdStill.ui.saferoom = { depth: 20, next: 21, seconds: 60, weekly: false };
    window.holdStill.ui.show('saferoom');
  });
  await wait(200);
  await page.screenshot({ path: `${SHOTS}/gauntlet-saferoom.png` });
  console.log('wrote screenshots to', SHOTS);
} finally {
  await browser?.close();
  stop();
}
