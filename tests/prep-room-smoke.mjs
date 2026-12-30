import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = Number(process.env.PREP_SMOKE_PORT) || 18094;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const SHOTS = process.env.PREP_SHOTS || '/opt/cursor/artifacts';

mkdirSync(SHOTS, { recursive: true });

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(page, fn, arg, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true;
    await wait(50);
  }
  return false;
}

const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, DATABASE_URL: '', PORT: String(PORT) },
  stdio: ['ignore', 'ignore', 'inherit'],
});

let browser;
try {
  for (let i = 0; i < 100 && !(await fetch(`${BASE}/health`).then((r) => r.ok, () => false)); i++) await wait(100);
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
  await page.goto(`${BASE}/play/?unlockAll&debug`);
  check('boot', await until(page, () => window.isReady));

  await page.click('[data-action="prep"]');
  check('prep screen', await until(page, () => window.holdStill?.ui.screen === 'prep'));
  await wait(800);
  await page.screenshot({ path: `${SHOTS}/prep-room-default.png` });

  await page.click('[data-prep-panel="charms"]');
  await page.evaluate(() => {
    const p = window.holdStillProfile;
    const d = p.get();
    d.unlockedCharms = ['duskCloak', 'owlFeather'];
    p.save(d);
    window.holdStillUI.equippedCharms = [];
    window.holdStillUI.render();
  });
  await page.click('[data-charm="duskCloak"]');
  const cloaked = await page.evaluate(() => window.holdStillUI.equippedCharms.includes('duskCloak'));
  check('equip dusk cloak', cloaked);
  await wait(600);
  await page.screenshot({ path: `${SHOTS}/prep-room-charm.png` });

  await page.click('[data-prep-panel="look"]');
  await page.click('[data-cosmetic="jacket_olive"]');
  await page.click('[data-cosmetic="hat_cap"]');
  const look = await page.evaluate(() => window.holdStillUI.equippedCosmetics);
  check('customize jacket', look.jacket === 'jacket_olive', look);
  check('customize hat', look.hat === 'hat_cap', look);
  await wait(600);
  await page.screenshot({ path: `${SHOTS}/prep-room-customized.png` });

  await page.keyboard.press('Escape');
  await page.click('[data-action="credits"]');
  check('profile screen', await until(page, () => window.holdStill?.ui.screen === 'credits'));
  const profileText = await page.evaluate(() => window.holdStill.ui.root.textContent);
  check('profile has sign-in', /Sign in/i.test(profileText));
  check('profile has credits', /Three\.js/i.test(profileText));
  check('profile has charms', /Owned charms/i.test(profileText));
  await page.screenshot({ path: `${SHOTS}/profile-tab.png` });
} catch (err) {
  check('smoke ran', false, String(err));
} finally {
  await browser?.close();
  server.kill();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nPrep Room smoke ok');
process.exit(failures.length ? 1 : 0);
