import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = Number(process.env.CHARMS_SMOKE_PORT) || 18093;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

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
      const hs = window.holdStill;
      if (!hs) return;
      clearInterval(ready);
      hs.renderer.setAnimationLoop(null);
      let last = performance.now();
      setInterval(() => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const { ui, coop } = hs;
        const paused = !coop.active && (ui.screen === 'pause' || ui.returnTo === 'pause');
        if (dt > 0 && !paused) hs.game.update(dt, hs.input.keys);
      }, 30);
      window.isReady = true;
    }, 5);
  });
  await page.goto(`${BASE}/play/?unlockAll&forceCharm=rabbitsFoot&debug`);
  check('boot', await until(page, () => window.isReady));

  await page.click('[data-action="prep"]');
  await page.click('[data-prep-panel="perks"]');
  await page.click('[data-perk="lightFeet"]');
  await page.click('[data-perk="keenEars"]');
  const perks = await page.evaluate(() => window.holdStill.ui.selection.soloPerks);
  check('equip perks', Array.isArray(perks) && perks.includes('lightFeet') && perks.includes('keenEars'), perks);

  await page.evaluate(() => {
    const p = window.holdStillProfile;
    const d = p.get();
    d.unlockedCharms = ['owlFeather', 'rabbitsFoot'];
    p.save(d);
    window.holdStillUI.equippedCharms = [];
    window.holdStillUI.render();
  });
  await page.click('[data-charm="owlFeather"]');
  const charms = await page.evaluate(() => window.holdStillUI.equippedCharms);
  check('equip charm', charms.includes('owlFeather'), charms);

  await page.click('[data-action="start-solo"]');
  check('hud', await until(page, () => window.holdStill?.ui.screen === 'hud'));

  await page.evaluate(() => {
    const { game } = window.holdStill;
    game.monster.update = () => {};
    game.monster.updateParty = () => {};
  });

  const found = await page.evaluate(() => {
    const { game } = window.holdStill;
    const pickup = (game.charmPickups ?? []).find((c) => !c.taken);
    if (!pickup) return { ok: false, n: game.charmPickups?.length ?? 0 };
    game.player.x = pickup.x;
    game.player.z = pickup.z;
    game.target = pickup;
    game.act('interact');
    return { ok: game.player.runFoundCharms?.includes('rabbitsFoot'), n: game.charmPickups.length, held: game.player.heldCharmIds };
  });
  check('find charm', found.ok, found);

  await page.evaluate(() => {
    const { game } = window.holdStill;
    game.objectives.canEscape = () => true;
    game.world.powered = true;
    game.level.exitOpen = true;
    const exit = game.level.find('X')[0];
    game.player.x = exit.x;
    game.player.z = exit.z;
    game.escape();
  });

  check('results', await until(page, () => window.holdStill?.ui.screen === 'results', null, 15000));

  const kept = await page.evaluate(() => {
    const html = window.holdStill.ui.root?.textContent ?? '';
    const profile = window.holdStillProfile.get();
    return { html, unlocked: profile.unlockedCharms, hasLine: /Charm kept/i.test(html) };
  });
  check('charm kept on profile', kept.unlocked.includes('rabbitsFoot'), kept.unlocked);
  check('charm kept on results', kept.hasLine, kept.html.slice(0, 400));
} catch (err) {
  check('smoke ran', false, String(err));
} finally {
  await browser?.close();
  server.kill();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nCharms smoke ok');
process.exit(failures.length ? 1 : 0);
