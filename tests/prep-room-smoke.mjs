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
  await page.screenshot({ path: `${SHOTS}/prep-room-cloak-no-pack.png` });

  await page.click('[data-prep-panel="look"]');
  await page.click('[data-cosmetic="pack_small"]');
  const packed = await page.evaluate(() => window.holdStillUI.equippedCosmetics.backpack);
  check('equip day pack', packed === 'pack_small', packed);
  await wait(900);
  await page.screenshot({ path: `${SHOTS}/prep-room-cloak-with-pack.png` });
  await page.click('[data-cosmetic="pack_none"]');
  await wait(600);

  await page.click('[data-prep-panel="look"]');
  await page.click('[data-cosmetic="jacket_olive"]');
  await page.click('[data-cosmetic="hat_cap"]');
  await page.click('[data-cosmetic="hair_bun"]');
  const look = await page.evaluate(() => window.holdStillUI.equippedCosmetics);
  check('customize jacket', look.jacket === 'jacket_olive', look);
  check('customize hat', look.hat === 'hat_cap', look);
  check('customize hair', look.hair === 'hair_bun', look);
  await wait(900);
  await page.screenshot({ path: `${SHOTS}/prep-room-customized.png` });

  // Colour picker recolours the chosen slot and follows the selected category.
  const setColor = async (hex) => {
    await page.evaluate((hex) => {
      const input = window.holdStillUI.root.querySelector('input[data-color-slot]');
      input.value = hex;
      input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }, hex);
    await wait(300);
  };
  await page.click('[data-hpr-category="jacket"]');
  await setColor('#ff2020');
  await page.click('[data-hpr-category="pants"]');
  await wait(300);
  const pickerSlot = await page.evaluate(() => window.holdStillUI.root.querySelector('input[data-color-slot]')?.dataset.colorSlot);
  check('color picker follows category', pickerSlot === 'pants', pickerSlot);
  await setColor('#20c020');
  const colors = await page.evaluate(() => window.holdStillUI.appearanceColors);
  check('jacket color saved', colors.jacket === 0xff2020, colors);
  check('pants color saved', colors.pants === 0x20c020, colors);
  await page.screenshot({ path: `${SHOTS}/prep-room-colors.png` });

  // Slots open their picker directly; no "Open ..." buttons for perks, charms or loadout.
  await page.click('[data-prep-panel="overview"]');
  await wait(300);
  const openButtons = await page.evaluate(() => [...window.holdStillUI.root.querySelectorAll('.hpr-open')].map((b) => b.textContent.trim()));
  check('no open buttons for perks, charms, loadout', !openButtons.some((t) => /Perks|Charms|Loadout/.test(t)), openButtons);
  await page.screenshot({ path: `${SHOTS}/prep-room-overview-slots.png` });

  await page.click('[data-prep-slot="perks:1"]');
  await wait(200);
  await page.click('[data-perk="keenEars"]');
  let perks = await page.evaluate(() => window.holdStillUI.selection.soloPerks);
  check('perk slot 2 filled from slot click', perks[1] === 'keenEars', perks);
  await page.click('[data-prep-slot="perks:1"]');
  await wait(200);
  await page.click('[data-perk="nightEyes"]');
  perks = await page.evaluate(() => window.holdStillUI.selection.soloPerks);
  check('filled perk slot swaps', perks[1] === 'nightEyes', perks);
  await page.click('[data-perk-remove="nightEyes"]');
  perks = await page.evaluate(() => window.holdStillUI.selection.soloPerks);
  check('perk removed', !(perks ?? []).includes('nightEyes'), perks);

  await page.click('[data-prep-panel="overview"]');
  await page.click('[data-prep-slot="charms:1"]');
  await wait(200);
  await page.click('.hpr-charm[data-charm="owlFeather"]');
  let charms = await page.evaluate(() => window.holdStillUI.equippedCharms);
  check('charm slot 2 filled from slot click', charms[1] === 'owlFeather', charms);

  await page.evaluate(() => {
    const p = window.holdStillProfile;
    const d = p.get();
    d.stash = { ...(d.stash ?? {}), battery: 2, flare: 2 };
    p.save(d);
    window.holdStillUI.equippedLoadout = [];
    window.holdStillUI.render();
  });
  await page.click('[data-prep-panel="overview"]');
  await page.click('[data-prep-slot="stash:1"]');
  await wait(200);
  await page.click('[data-loadout-item="flare"]');
  let loadout = await page.evaluate(() => window.holdStillUI.equippedLoadout);
  check('starting slot 2 filled from slot click', loadout[1] === 'flare', loadout);
  await page.click('[data-prep-slot="stash:1"]');
  await wait(200);
  await page.click('[data-loadout-item="battery"]');
  loadout = await page.evaluate(() => window.holdStillUI.equippedLoadout);
  check('filled starting slot swaps', loadout[1] === 'battery', loadout);
  await page.screenshot({ path: `${SHOTS}/prep-room-loadout-slots.png` });
  await page.click('[data-loadout-remove="1"]');
  loadout = await page.evaluate(() => window.holdStillUI.equippedLoadout);
  check('starting item removed', !(loadout ?? []).includes('battery'), loadout);

  // Saved cosmetics survive a reload while TEST_MAXED_PROFILE is on.
  await page.reload();
  check('reboot', await until(page, () => window.isReady));
  const saved = await page.evaluate(() => ({ eq: window.holdStillUI.equippedCosmetics, colors: window.holdStillUI.appearanceColors }));
  check('cosmetics persist reload', saved.eq?.hat === 'hat_cap' && saved.eq?.jacket === 'jacket_olive', saved);
  check('colors persist reload', saved.colors?.jacket === 0xff2020 && saved.colors?.pants === 0x20c020, saved);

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
