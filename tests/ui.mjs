// Goes through every screen of the interface with real clicks and keys, and checks that it shows and changes the real game.
// Rendering is switched off and the game is stepped by a timer, because headless WebGL is far slower than real time.
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { port: PORT, base: BASE, stop: stopServer } = await startGameServer({ port: envPort('UI_TEST_PORT') });
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const ONLY = process.argv[2];

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(page, fn, arg, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true;
    await wait(40);
  }
  return false;
}

let browser;
const errors = [];

async function openPage(path, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(String(e)));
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
        const paused = !coop.active && (ui.screen === 'pause' || ui.returnTo === 'pause' && ['settings', 'howto'].includes(ui.screen));
        if (dt > 0 && !paused) hs.game.update(dt, hs.input.keys);
      }, 30);
      window.isReady = true;
    }, 5);
  });
  await page.goto(BASE + path);
  await until(page, () => window.isReady, null, 30000);
  return page;
}

const press = (page, action) => page.click(`[data-action="${action}"]`);
const pick = async (page, field, value) => {
  const option = page.locator(`.mode-picker-list [data-pick="${field}"][data-value="${value}"], [data-pick="${field}"][data-value="${value}"]`).last();
  if (!(await option.isVisible().catch(() => false))) {
    await page.click(`[data-picker-toggle="${field}"]`);
  }
  await option.click();
};
const screen = (page) => page.evaluate(() => window.holdStill.ui.screen);
const onScreen = (page, name, ms) => until(page, (n) => window.holdStill?.ui.screen === n, name, ms);
const hud = (page, part) => page.evaluate((name) => window.holdStill.ui.root.querySelector(`[data-h="${name}"]`).textContent, part);
const hudShows = (page, part, text) => until(page, ([name, wanted]) =>
  window.holdStill.ui.root.querySelector(`[data-h="${name}"]`).textContent.includes(wanted), [part, text], 3000);
const slots = (page) => page.evaluate(() => [...window.holdStill.ui.root.querySelectorAll('.slot')]
  .map((slot) => (slot.classList.contains('selected') ? '*' : '') + slot.dataset.item).join());
const run = (page) => page.evaluate(() => {
  const { game } = window.holdStill;
  return [game.level.map?.id ?? 'original', game.monster.kind, game.objectives.mission, game.mode].join();
});
/** Keeps the monster out of it. */
const park = (page) => page.evaluate(() => { const { monster } = window.holdStill.game; monster.update = () => {}; monster.updateParty = () => {}; });

/** From the main menu into a solo run. */
async function goIn(page, picks = {}) {
  await press(page, 'play');
  await press(page, 'freeplay');
  for (const [field, value] of Object.entries(picks)) await pick(page, field, value);
  await press(page, 'start-solo');
  await onScreen(page, 'hud');
  await park(page);
}

/** Presses [E] on something in the world, chosen by the text of a function. */
const use = (page, find) => page.evaluate((source) => {
  const { game } = window.holdStill;
  game.target = Function('game', `return ${source}`)(game);
  game.act('interact');
}, find);

/** Buttons that stand out from how they look with nothing highlighted, by their text. */
const lit = (page) => page.evaluate(() => {
  const { root } = window.holdStill.ui;
  const look = (button) => {
    const { backgroundColor, backgroundImage, borderColor, boxShadow, color, outlineStyle } = getComputedStyle(button);
    return [backgroundColor, backgroundImage, borderColor, boxShadow, color, outlineStyle].join();
  };
  const buttons = [...root.querySelectorAll('.modal .btn, .screen-view button')].filter((b) => b.offsetParent && !b.closest('[inert]'));
  const { input } = root.querySelector('.hs').dataset;
  const now = buttons.map(look);
  root.querySelector('.hs').dataset.input = 'none';
  const rest = buttons.map(look);
  root.querySelector('.hs').dataset.input = input;
  // A filled button is allowed to step back, even with the mouse left on it.
  return buttons.flatMap((b, i) => (now[i] !== rest[i] && !(b.matches('.primary') && !b.matches(input === 'mouse' ? ':hover' : ':focus')) ? [i] : []));
});

/** The most any colour differs between two screenshots of the same size. */
const difference = (page, ...shots) => page.evaluate(async (sources) => {
  const [one, two] = await Promise.all(sources.map(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height).data;
  }));
  return one.reduce((most, value, i) => Math.max(most, Math.abs(value - two[i])), 0);
}, shots.map((shot) => shot.toString('base64')));

const tests = {
  async highlight() {
    const page = await openPage('/?debug', { reducedMotion: 'reduce' });
    check('highlight: Play has it at first, for the keyboard', (await lit(page)).join() === '0', await lit(page));
    const settingsIdx = String(await page.evaluate(() => {
      const { root } = window.holdStill.ui;
      const buttons = [...root.querySelectorAll('.modal .btn, .screen-view button')].filter((b) => b.offsetParent && !b.closest('[inert]'));
      return buttons.findIndex((b) => b.dataset.action === 'settings');
    }));
    await page.hover('[data-action="settings"]');
    check('highlight: hovering another item takes it from Play', (await lit(page)).join() === settingsIdx, { lit: await lit(page), settingsIdx });
    await page.mouse.move(700, 100);
    check('highlight: Play does not get it back when the mouse leaves', (await lit(page)).length === 0, await lit(page));
    await page.hover('[data-action="credits"]');
    await page.keyboard.press('ArrowDown');
    check('highlight: the arrow keys carry on from the hovered item, and only one is lit', (await lit(page)).join() === settingsIdx, { lit: await lit(page), settingsIdx });
    await page.keyboard.press('Enter');
    check('highlight: Enter opens the lit item', await screen(page) === 'settings');
    await page.keyboard.press('Escape');

    /** Hovers everything on this screen, and then walks through it with the keyboard under a mouse that stays put. */
    const sweep = async (name) => {
      const buttons = page.locator('.modal .btn:visible, .screen-view button:visible');
      const modal = await page.locator('.modal').count();
      const total = await buttons.count();
      const wrong = [];
      for (let i = 0; i < total; i++) {
        const button = buttons.nth(i);
        if (!(await button.isEnabled()) || (modal && !(await button.evaluate((b) => !!b.closest('.modal'))))) continue;
        await button.hover();
        const [text, others, filled] = [await button.innerText(), await lit(page), await page.evaluate(() => {
          // In a row of choices, a filled button that is not the hovered one looks like a second pick.
          const groups = '.pause-actions, .result-actions, .settings-foot, .modal';
          const hovered = [...window.holdStill.ui.root.querySelectorAll('.btn:hover')][0];
          const primary = hovered?.closest(groups)?.querySelector('.btn.primary');
          return primary && primary !== hovered ? getComputedStyle(primary).backgroundColor : '';
        })];
        if (others.length > 1 || /rgb\((217, 210, 192|32, 38, 43)\)/.test(filled)) wrong.push({ text, others, filled });
      }
      for (let i = 0; i < total + 2; i++) {
        await page.keyboard.press('Tab');
        const others = await lit(page);
        if (others.length > 1) wrong.push({ key: i, others });
      }
      check(`highlight: one at a time in ${name}`, total > 0 && wrong.length === 0, wrong.slice(0, 4));
    };
    await sweep('the main menu');
    await press(page, 'play');
    await sweep('play');
    await press(page, 'freeplay');
    await sweep('free play mode');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    for (const [action, name] of [['credits', 'credits'], ['prep', 'prep room']]) {
      await press(page, action);
      await sweep(name);
      await page.keyboard.press('Escape');
    }
    await press(page, 'settings');
    await press(page, 'howto');
    await sweep('how to survive');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await press(page, 'settings');
    for (const tab of ['graphics', 'audio', 'controls', 'gameplay', 'accessibility']) {
      await page.click(`[data-tab="${tab}"]`);
      await sweep(`settings, ${tab}`);
    }
    await press(page, 'back');
    await goIn(page);
    await page.keyboard.press('Escape');
    await sweep('pause');
    await press(page, 'abandon');
    await sweep('a question');
    await press(page, 'cancel-modal');
    await page.evaluate(() => window.holdStill.ui.showResults({ escaped: false, seconds: 5 }));
    await sweep('results');
    await page.evaluate(() => window.holdStill.ui.showResults({ escaped: true, seconds: 5 }));
    await sweep('results after escaping');
    await page.context().close();
  },

  async scrolling() {
    const page = await openPage('/?debug', { reducedMotion: 'reduce' });
    await page.addStyleTag({ content: 'canvas { visibility: hidden !important; }' }); // the scene behind the menu never stops moving
    const screens = [['howto'], ['credits'], ['setup', { mode: 'solo' }], ['setup', { mode: 'host' }], ['coop'],
      ...['graphics', 'audio', 'controls', 'gameplay', 'accessibility'].map((tab) => ['settings', { tab }])];
    for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      const wrong = [];
      for (const [name, data] of screens) {
        await page.evaluate(([n, d]) => window.holdStill.ui.show(n, d), [name, data]);
        const end = await page.evaluate(() => {
          const { root } = window.holdStill.ui;
          const area = root.querySelector('.settings-content')
            ?? root.querySelector('.setup-scroll')
            ?? root.querySelector('.lobby-scroll')
            ?? root.querySelector('.content');
          area.scrollTop = area.scrollHeight;
          const texts = [...area.querySelectorAll('*')].filter((el) => el.offsetParent && [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
          const last = texts.map((el) => el.getBoundingClientRect()).reduce((low, r) => (r.bottom > low.bottom ? r : low));
          const bar = root.querySelector('.bottombar, .settings-foot, .setup-bottom')?.getBoundingClientRect()
            ?? root.querySelector('.bottombar').getBoundingClientRect();
          return { x: last.x, y: last.y, width: last.width, height: last.height, gap: bar.top - last.bottom, below: innerHeight - bar.bottom, page: root.querySelector('.page').scrollHeight - innerHeight };
        });
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${data?.mode ?? data?.tab ?? 'end'}-${height}.png` });
        if (end.gap < 8 || end.page > 0) {
          wrong.push({ name, ...data, ...end });
          continue;
        }
        // The last line has to look the same with the bars gone.
        const clip = { x: end.x, y: end.y - 4, width: end.width, height: end.height + 10 };
        const shown = await page.screenshot({ clip });
        await page.evaluate(() => { for (const bar of window.holdStill.ui.root.querySelectorAll('.bottombar, .settings-foot, .topbar')) bar.style.visibility = 'hidden'; });
        const bare = await page.screenshot({ clip });
        const drawnOver = await difference(page, shown, bare);
        if (drawnOver > 3) wrong.push({ name, ...data, ...end, drawnOver }); // it rounds by 1 between frames
      }
      check(`scrolling: nothing crosses the last line of any screen at ${width}x${height}`, wrong.length === 0, wrong);
    }
    await page.evaluate(() => window.holdStill.ui.show('howto'));
    await page.keyboard.press('End');
    check('scrolling: the keyboard scrolls how to survive', await until(page, () => window.holdStill.ui.root.querySelector('.content').scrollTop > 0, null, 2000));
    await page.context().close();
  },

  async scale() {
    const page = await openPage('/?debug', { reducedMotion: 'reduce' });
    await goIn(page); // for a pause screen with a real run on it
    for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      const wrong = await page.evaluate(() => {
        const { ui } = window.holdStill;
        const bad = [];
        for (const name of ['menu', 'pause']) {
          for (let scale = 75; scale <= 140; scale += 5) {
            ui.hs.style.setProperty('--ui-scale', scale / 100);
            ui.show(name);
            const box = (selector) => ui.root.querySelector(selector).getBoundingClientRect();
            const [left, right] = name === 'menu' ? ['.menu-actions', '.menu-run'] : ['.pause-actions', '.pause-summary'];
            const boxes = [...ui.root.querySelectorAll(`.title-kicker, .main-title, .pause-main > *, ${left}, ${right}`)].map((el) => el.getBoundingClientRect());
            const above = Math.min(...boxes.map((b) => b.top)) - box('.topbar').bottom;
            const below = box('.bottombar').top - Math.max(...boxes.map((b) => b.bottom));
            const between = box(right).left - box(left).right;
            if (Math.min(above, below, between) < 8) bad.push({ name, scale, above, below, between });
          }
        }
        return bad;
      });
      check(`scale: the menu and pause fit between the bars at every UI scale at ${width}x${height}`, wrong.length === 0, wrong);
    }
    await page.context().close();
  },

  async menus() {
    const page = await openPage('/?debug');
    check('menu: opens on the main menu', await screen(page) === 'menu');
    const old = await page.evaluate(() => [...document.querySelectorAll('#hud, .screen')].filter((el) => el.offsetParent !== null || getComputedStyle(el).display !== 'none').map((el) => el.id));
    check('menu: the old screens are hidden, and what the missions write to is still there', old.length === 0
      && await page.evaluate(() => !!document.querySelector('#objective') && !!document.querySelector('#fuses')), old);
    const labels = await page.evaluate(() => [...window.holdStill.ui.root.querySelectorAll('.menu-actions .menu-btn-label')].map((el) => el.textContent));
    check('menu: the four primary buttons are Play, Prep Room, Profile, Settings', labels.join('|') === 'Play|Prep Room|Profile|Settings', labels);
    for (const [action, name, heading] of [
      ['settings', 'settings', 'Settings'], ['credits', 'credits', 'Profile'],
      ['prep', 'prep', 'Prep Room'],
    ]) {
      await press(page, action);
      const shown = await screen(page) === name && (await page.textContent(`.page-${name}`)).includes(heading);
      await page.keyboard.press('Escape');
      check(`menu: ${action} opens, and Esc goes back`, shown && await screen(page) === 'menu');
    }
    await press(page, 'play');
    check('menu: Play opens the mode list', await screen(page) === 'play' && (await page.textContent('.page-play')).includes('Free Play'));
    await press(page, 'campaign');
    check('play: campaign opens level select', await screen(page) === 'campaign' && (await page.textContent('.page-campaign')).includes('Find Nell'));
    await page.keyboard.press('Escape');
    await press(page, 'gauntlet');
    check('play: gauntlet opens the mode page', await screen(page) === 'mode' && (await page.textContent('.page-mode')).includes('Gauntlet'));
    await page.keyboard.press('Escape');
    await press(page, 'challenges');
    check('play: challenges opens level select', await screen(page) === 'challenges' && (await page.textContent('.page-challenges')).includes('Week'));
    await press(page, 'challenge-level');
    check('challenges: level opens the mode page', await screen(page) === 'mode' && (await page.textContent('.page-mode')).includes('Challenges'));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await press(page, 'freeplay');
    check('play: free play opens the mode page', await screen(page) === 'mode' && (await page.textContent('.page-mode')).includes('Free Play rewards only Marks and XP'));
    const freeStrays = await page.evaluate(() => ({
      on: [...window.holdStill.ui.root.querySelectorAll('[data-strays]')].map((b) => b.textContent + ':' + b.className),
      settingsOn: window.holdStill.ui.settings.values.wildcardOn,
    }));
    check('free play: Strays toggle follows the Settings switch', freeStrays.settingsOn !== false
      && freeStrays.on.some((s) => s.startsWith('On:') && s.includes('primary')), freeStrays);
    await page.keyboard.press('Escape');
    check('play: free play Esc goes back', await screen(page) === 'play');
    await page.keyboard.press('Escape');
    check('play: Esc returns to the main menu', await screen(page) === 'menu');
    await press(page, 'settings');
    await press(page, 'howto');
    const guide = await page.textContent('.item-guide');
    check('how to: lists the ten carryables', ['Glass Bottle', 'Battery', 'Adrenaline', 'Sound Grenade', 'Music Box', 'Flare', 'Snare', 'Smelling Salts', 'Hand Mirror', 'Work Lamp'].every((item) => guide.includes(item)) && !guide.includes('Noisemaker'), guide);
    const journalText = await page.textContent('.page-howto');
    check('how to: journal starts locked', journalText.includes('Monster journal') && journalText.includes('Meet it in a run to fill this page.') && !journalText.includes('The Watcher'), journalText.slice(0, 400));
    await press(page, 'back');
    check('how to: returns to settings', await screen(page) === 'settings');
    await press(page, 'back');
    await press(page, 'play');
    await press(page, 'freeplay');
    const pickerCounts = {
      maps: await page.locator('[data-pick="map"]').count(),
      monsters: await page.locator('[data-pick="monster"]').count(),
      missions: await page.locator('[data-pick="mission"]').count(),
      name: await page.locator('#hs-host-name').count(),
    };
    console.log('host setup picker counts', pickerCounts);
    check('menu: free play mode page has pickers and a name',
      pickerCounts.maps >= 8 && pickerCounts.monsters >= 10 && pickerCounts.missions >= 7 && pickerCounts.name === 1,
      pickerCounts);
    await press(page, 'back');
    await press(page, 'back');
    check('menu: nothing leads to a website any more', await page.locator('[data-action="exit"]').count() === 0);
    await press(page, 'credits');
    const source = await page.getAttribute('.credits-grid a', 'href');
    check('credits: link to the source', source === 'https://github.com/maxthedeveloper123/hold-still', source);
    await press(page, 'back');
    await press(page, 'prep');
    check('menu: prep room opens', await screen(page) === 'prep' && (await page.textContent('.page-prep')).includes('Prep Room'));
    await page.setViewportSize({ width: 1024, height: 600 });
    await press(page, 'credits');
    await onScreen(page, 'credits');
    const owned = await page.evaluate(() => {
      const pageEl = window.holdStill.ui.root.querySelector('.page-credits');
      const head = [...pageEl.querySelectorAll('h3, .hpr-head h3, .hpr-head')].find((el) => /owned charms/i.test(el.textContent));
      if (!head) return { found: false };
      head.scrollIntoView({ block: 'center' });
      const r = head.getBoundingClientRect();
      const view = pageEl.getBoundingClientRect();
      return { found: true, top: r.top, bottom: r.bottom, viewBottom: view.bottom, viewTop: view.top, overflow: getComputedStyle(pageEl).overflowY };
    });
    check('profile: owned charms fit or scroll at 1024x600', owned.found && owned.bottom <= owned.viewBottom + 2 && owned.top >= owned.viewTop - 2, owned);
    await press(page, 'back');
    await press(page, 'prep');
    await page.click('[data-prep-panel="look"]');
    await page.click('[data-hpr-category="shoes"]');
    const shoesCam = await page.evaluate(() => {
      const stage = window.holdStill.ui._prepStage;
      const cam = stage?.cam ?? null;
      return { shot: stage?.shotName, target: cam?.target, distance: cam?.distance };
    });
    check('prep: shoes keep the full-body look shot', (shoesCam.shot === 'look' || shoesCam.target == null || shoesCam.target > 0.7)
      && (shoesCam.distance == null || shoesCam.distance > 3), shoesCam);
    await page.click('[data-hpr-category="head"]');
    await page.click('[data-cosmetic="head_tan"]');
    await wait(400);
    await page.click('[data-cosmetic="head_fair"]');
    await wait(500);
    const fairCam = await page.evaluate(() => {
      const stage = window.holdStill.ui._prepStage;
      const canvas = window.holdStill.ui._prepCanvas;
      return {
        shot: stage?.shotName, target: stage?.cam?.target, distance: stage?.cam?.distance,
        head: window.holdStill.ui.equippedCosmetics?.head,
        cssW: canvas?.clientWidth, cssH: canvas?.clientHeight, bufW: canvas?.width, bufH: canvas?.height,
      };
    });
    check('prep: Fair keeps the full-body look shot', fairCam.head === 'head_fair'
      && (fairCam.shot === 'look' || fairCam.target == null || fairCam.target > 0.7)
      && (fairCam.distance == null || fairCam.distance > 3), fairCam);
    const pr = fairCam.cssW ? fairCam.bufW / fairCam.cssW : 1;
    check('prep: Fair preview canvas matches its layout size', !fairCam.cssW
      || (pr >= 0.99 && Math.abs(fairCam.bufH / fairCam.cssH - pr) < 0.05), fairCam);
    await page.context().close();
  },

  async settings() {
    const page = await openPage('/?debug');
    await press(page, 'settings');
    for (const tab of ['graphics', 'audio', 'controls', 'gameplay', 'accessibility']) {
      await page.click(`[data-tab="${tab}"]`);
      check(`settings: ${tab} opens`, await page.locator(`[role="tab"][data-tab="${tab}"][aria-selected="true"]`).count() === 1
        && await page.locator('.setting-row').count() > 0);
    }
    const slide = (id, value) => page.locator(`#hs-set-${id}`).fill(String(value));
    await page.click('[data-tab="graphics"]');
    await slide('fov', 90);
    await slide('grain', 0);
    await page.click('#hs-set-shadows');
    await page.selectOption('#hs-set-resolution', 'high');
    await page.click('[data-tab="audio"]');
    await slide('master', 50);
    await slide('music', 10);
    const micOff = await page.evaluate(() => {
      const root = window.holdStill.ui.root;
      return {
        on: root.querySelector('#hs-set-micAttract')?.getAttribute('aria-checked'),
        sensitivity: root.querySelector('#hs-set-micSensitivity')?.value,
        meter: !!root.querySelector('[data-mic-meter]'),
      };
    });
    check('settings: mic noise starts off, with a meter and sensitivity', micOff.on === 'false' && micOff.sensitivity === '55' && micOff.meter, micOff);
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError'); };
    });
    await page.click('#hs-set-micAttract');
    const micDenied = await until(page, () => {
      const root = window.holdStill.ui.root;
      return window.holdStill.ui.settings.values.micAttract === false
        && root.querySelector('#hs-set-micAttract')?.getAttribute('aria-checked') === 'false';
    }, null, 3000);
    check('settings: a refused microphone turns the option back off', micDenied, await page.evaluate(() => ({
      saved: window.holdStill.ui.settings.values.micAttract,
      shown: window.holdStill.ui.root.querySelector('#hs-set-micAttract')?.getAttribute('aria-checked'),
    })));
    await page.click('[data-tab="accessibility"]');
    await page.click('#hs-set-reduceFlashing');
    await slide('cameraShake', 20);
    await slide('uiScale', 90);
    await page.click('[data-tab="controls"]');
    const binds = await page.evaluate(() => Object.fromEntries(['pingMonster', 'pingFreeze', 'pingCome', 'dropItem', 'handItem'].map((action) => [
      action, window.holdStill.ui.root.querySelector(`[data-bind="${action}"][data-index="0"]`)?.textContent,
    ])));
    check('settings: ping, drop and hand have default keys', binds.pingMonster === 'G' && binds.pingFreeze === 'H'
      && binds.pingCome === 'V' && binds.dropItem === 'X' && binds.handItem === 'R', binds);
    await page.click('[data-bind="forward"][data-index="0"]');
    await page.keyboard.press('KeyI');
    await page.click('[data-bind="interact"][data-index="0"]');
    await page.keyboard.press('KeyG');
    await page.click('[data-bind="flashlight"][data-index="0"]');
    await page.keyboard.press('KeyZ');
    const swapped = await page.textContent('[data-bind="crouch"][data-index="0"]');
    check('settings: taking a used key swaps the two', swapped === 'F', swapped);

    await page.click('[data-tab="gameplay"]');
    await slide('wildcardMax', 2);
    await slide('wildcardChance', 60);
    const straysOn = await page.evaluate(() => {
      const root = window.holdStill.ui.root;
      return {
        on: root.querySelector('#hs-set-wildcardOn')?.getAttribute('aria-checked'),
        maxDisabled: root.querySelector('#hs-set-wildcardMax')?.disabled,
        chanceDisabled: root.querySelector('#hs-set-wildcardChance')?.disabled,
        max: root.querySelector('#hs-set-wildcardMax')?.value,
        chance: root.querySelector('#hs-set-wildcardChance')?.value,
      };
    });
    check('settings: Strays start on, with the sliders usable', straysOn.on === 'true' && !straysOn.maxDisabled && !straysOn.chanceDisabled
      && straysOn.max === '2' && straysOn.chance === '60', straysOn);
    await page.click('#hs-set-wildcardOn');
    const straysOff = await page.evaluate(() => {
      const root = window.holdStill.ui.root;
      const maxRow = root.querySelector('#hs-set-wildcardMax')?.closest('.setting-row');
      return {
        on: root.querySelector('#hs-set-wildcardOn')?.getAttribute('aria-checked'),
        maxDisabled: root.querySelector('#hs-set-wildcardMax')?.disabled,
        chanceDisabled: root.querySelector('#hs-set-wildcardChance')?.disabled,
        grey: maxRow?.classList.contains('is-disabled'),
        max: window.holdStill.ui.settings.values.wildcardMax,
        chance: window.holdStill.ui.settings.values.wildcardChance,
        saved: JSON.parse(localStorage.getItem('holdStill.ui.settings.v1') || '{}'),
      };
    });
    check('settings: Strays off greys the sliders and keeps their values', straysOff.on === 'false' && straysOff.maxDisabled && straysOff.chanceDisabled
      && straysOff.grey && straysOff.max === 2 && straysOff.chance === 60 && straysOff.saved.wildcardOn === false
      && straysOff.saved.wildcardMax === 2 && straysOff.saved.wildcardChance === 60, straysOff);
    await page.click('#hs-set-wildcardOn');
    const straysBack = await page.evaluate(() => ({
      on: window.holdStill.ui.root.querySelector('#hs-set-wildcardOn')?.getAttribute('aria-checked'),
      maxDisabled: window.holdStill.ui.root.querySelector('#hs-set-wildcardMax')?.disabled,
      max: window.holdStill.ui.settings.values.wildcardMax,
      chance: window.holdStill.ui.settings.values.wildcardChance,
    }));
    check('settings: turning Strays back on restores the sliders', straysBack.on === 'true' && !straysBack.maxDisabled
      && straysBack.max === 2 && straysBack.chance === 60, straysBack);
    await page.click('#hs-set-wildcardOn');

    await page.reload();
    await until(page, () => window.isReady, null, 30000);
    await goIn(page);
    await until(page, () => Math.abs(window.holdStill.audio.master.gain.value - 0.425) < 0.01, null, 3000);
    const applied = await page.evaluate(() => {
      const { game, renderer, audio, ui, post } = window.holdStill;
      return {
        fov: game.camera.fov, shadows: renderer.shadowMap.enabled, master: audio.master.gain.value, music: audio.music.gain.value,
        motion: game.player.cameraMotion, calm: game.player.reduceFlashing, scale: ui.hs.style.getPropertyValue('--ui-scale'),
        grain: post.material?.uniforms.uGrain.value,
      };
    });
    check('settings: survive a reload and reach the game', applied.fov === 90 && !applied.shadows && Math.abs(applied.master - 0.425) < 0.01
      && Math.abs(applied.music - 0.1) < 0.02 && applied.motion === 0.2 && applied.calm && applied.scale === '0.9' && !applied.grain, applied);
    const straysSaved = await page.evaluate(() => ({
      on: window.holdStill.ui.settings.values.wildcardOn,
      max: window.holdStill.ui.settings.values.wildcardMax,
      chance: window.holdStill.ui.settings.values.wildcardChance,
      spawnMax: window.holdStill.game.wildcardMax,
    }));
    check('settings: Strays off survives a reload and keeps the slider values', straysSaved.on === false && straysSaved.max === 2
      && straysSaved.chance === 60 && straysSaved.spawnMax === 0, straysSaved);

    const place = () => page.evaluate(() => { const { x, z } = window.holdStill.game.player; return { x, z }; });
    const walked = async (key) => {
      const from = await place();
      await page.keyboard.down(key);
      await wait(700);
      await page.keyboard.up(key);
      const to = await place();
      return Math.hypot(to.x - from.x, to.z - from.z);
    };
    const [before, after] = [await walked('KeyW'), await walked('KeyI')];
    check('keys: the new key walks, and the old one no longer does', before < 0.05 && after > 0.4, { before, after });
    const lit = () => page.evaluate(() => window.holdStill.game.player.flashlightOn);
    const wasLit = await lit();
    await page.keyboard.press('KeyF');
    const crept = await page.evaluate(() => window.holdStill.game.player.crouching);
    const same = await lit();
    await page.keyboard.press('KeyZ');
    check('keys: swapped keys do each other\'s job', same === wasLit && crept && await lit() !== wasLit);

    await page.evaluate(() => {
      const { game } = window.holdStill;
      const item = game.world.items.find((it) => it.kind === 'bottle' && !it.taken);
      const cell = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: item.x + dx * 0.9, z: item.z + dz * 0.9 }))
        .find(({ x, z }) => !game.level.blocksMovement(game.level.cellAt(x, z)));
      Object.assign(game.player, cell, { yaw: Math.atan2(cell.x - item.x, cell.z - item.z), pitch: -0.6 });
    });
    await until(page, () => !!window.holdStill.game.target, null, 3000);
    await wait(100);
    const prompt = await hud(page, 'prompt');
    await page.keyboard.press('KeyE');
    const ignored = await slots(page);
    await page.keyboard.press('KeyG');
    await wait(100);
    check('keys: the prompt names the new key, and only it picks things up', prompt.includes('G') && !ignored.includes('bottle')
      && (await slots(page)).includes('bottle'), { prompt, ignored, now: await slots(page) });

    await page.keyboard.press('Escape');
    await press(page, 'settings');
    await page.click('[data-tab="controls"]');
    await press(page, 'reset-tab');
    await press(page, 'confirm-modal');
    await press(page, 'back');
    await press(page, 'resume');
    check('keys: resetting brings the old ones back', await walked('KeyS') > 0.3);
    await page.context().close();
  },

  async hudLayout() {
    const overlap = (page) => page.evaluate(() => {
      const root = window.holdStill?.ui?.hudView;
      if (!root || root.hidden) return { overlap: true, missing: true };
      const keys = ['.hud-objective', '.hud-meters', '.hud-bottom-center', '.hud-hint'];
      const rects = keys.map((sel) => {
        const el = root.querySelector(sel);
        if (!el) return null;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return null;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return null;
        return r;
      }).filter(Boolean);
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i];
          const b = rects[j];
          if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) return { overlap: true };
        }
      }
      const vw = window.innerWidth;
      return { overlap: rects.some((r) => r.right > vw - 1 || r.left < 1) };
    });

    for (const size of [{ width: 640, height: 480 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport: size });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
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
            if (dt > 0) hs.game.update(dt, hs.input.keys);
          }, 30);
          window.isReady = true;
        }, 5);
      });
      await page.goto(`${BASE}/?debug&force`);
      await until(page, () => window.isReady, null, 30000);
      await press(page, 'play');
      await press(page, 'freeplay');
      await press(page, 'start-solo');
      await onScreen(page, 'hud');
      const hit = await overlap(page);
      check(`hud: panels do not overlap or clip at ${size.width}x${size.height}`, !hit.overlap, hit);
      await context.close();
    }
  },

  async solo() {
    const page = await openPage('/?debug');
    await goIn(page, { monster: 'hollow', mission: 'fuses' });
    check('solo: starts what was picked', await run(page) === 'original,hollow,fuses,playing', await run(page));
    check('hud: names the mission and starts with empty pockets', (await hud(page, 'objective')).includes('Fuse Run') && await slots(page) === '*,,,flashlight', await slots(page));

    await page.evaluate(() => { for (const kind of ['flare', 'snare', 'musicbox']) window.holdStill.game.player.inventory.add(kind); });
    await page.keyboard.press('Digit2');
    await wait(100);
    check('hud: shows what is carried and what is selected', await slots(page) === 'flare,*snare,musicbox,flashlight', await slots(page));
    await page.mouse.wheel(0, 100);
    await wait(100);
    check('hud: the wheel moves the selection', await slots(page) === 'flare,snare,*musicbox,flashlight', await slots(page));
    await page.keyboard.press('Digit4');
    await wait(100);
    check('hud: 4 selects the flashlight slot', await slots(page) === 'flare,snare,musicbox,*flashlight', await slots(page));
    await page.keyboard.press('Digit3');
    await wait(100);
    await page.keyboard.press('KeyQ');
    await wait(100);
    check('hud: a used item leaves its slot', !(await slots(page)).includes('musicbox'), await slots(page));
    await page.keyboard.press('Digit1');
    await page.keyboard.press('KeyX');
    await wait(100);
    const dropped = await page.evaluate(() => window.holdStill.game.drops.snapshot());
    check('solo: X drops the selected item onto the floor', dropped.some((drop) => drop.kind === 'flare')
      && !(await slots(page)).includes('flare'), { dropped, slots: await slots(page) });
    await page.keyboard.press('Digit4');
    await page.keyboard.press('KeyX');
    await wait(100);
    check('solo: the flashlight stays in its own slot', (await slots(page)).includes('flashlight')
      && (await page.evaluate(() => window.holdStill.game.drops.snapshot())).every((drop) => drop.kind !== 'flashlight'));
    await page.keyboard.press('KeyF');
    await wait(100);
    const off = await hud(page, 'equipment');
    await page.evaluate(() => { window.holdStill.game.player.battery = 0.4; });
    await wait(100);
    const light = await page.textContent('[data-meter="battery"] .meter-value');
    check('hud: flashlight and battery', /Flashlight Off/.test(off) && /^(39|40)%$/.test(light), { off, light });

    await use(page, "game.world.items.find((item) => item.kind === 'fuse' && !item.taken)");
    check('hud: a fuse in hand', await hudShows(page, 'equipment', '0 fitted · 1 carried') && (await hud(page, 'objective')).includes('Find fuses · 1/3'));
    await use(page, "game.interactables.find((thing) => thing.kind === 'generator')");
    check('hud: a fuse fitted', await hudShows(page, 'equipment', '1 fitted · 0 carried'), await hud(page, 'equipment'));

    await page.keyboard.press('Escape');
    check('pause: Esc pauses', await screen(page) === 'pause' && (await page.textContent('.pause-summary')).includes('Fuse Run'));
    const seconds = () => page.evaluate(() => window.holdStill.game.seconds);
    const from = await seconds();
    await press(page, 'howto');
    await press(page, 'back');
    await press(page, 'settings');
    await wait(300);
    await press(page, 'back');
    check('pause: time stands still, also in its settings', await seconds() === from && await screen(page) === 'pause');
    await page.keyboard.press('Escape');
    await wait(300);
    check('pause: Esc goes back in', await screen(page) === 'hud' && await seconds() > from);
    await page.keyboard.press('KeyP');
    await press(page, 'restart');
    await press(page, 'confirm-modal');
    await wait(200);
    check('pause: restarting starts again', await screen(page) === 'hud' && await seconds() < 2 && await slots(page) === '*,,,flashlight');

    await park(page);
    await page.evaluate(() => window.holdStill.game.caught('chase'));
    check('results: being caught', await onScreen(page, 'results', 15000) && await page.locator('.page-results.won').count() === 0);
    const recapText = await page.textContent('.page-results');
    check('results: death recap names what gave you away', /What gave you away/.test(recapText) && recapText.length > 20, recapText.slice(0, 500));
    await press(page, 'retry');
    await onScreen(page, 'hud', 20000);
    await until(page, () => window.holdStill.game.mode === 'playing', null, 25000);
    await park(page);
    check('results: going back in', await run(page) === 'original,hollow,fuses,playing' && await screen(page) === 'hud');

    await page.evaluate(() => {
      const { game } = window.holdStill;
      game.world.restorePower();
      const [exit] = game.level.find('X');
      Object.assign(game.player, { x: exit.x, z: exit.z });
    });
    const out = await onScreen(page, 'results', 15000);
    const text = await page.textContent('.page-results');
    check('results: getting out, with a best time', out && text.includes('You got out') && text.includes('New best time'), text);
    await press(page, 'change-run');
    check('results: choosing another run', await screen(page) === 'mode');
    await press(page, 'back');
    await press(page, 'back');
    check('menu: shows the best time', await screen(page) === 'menu' && /\d:\d\d/.test(await page.textContent('.menu-run')));

    await goIn(page);
    await page.keyboard.press('Escape');
    await press(page, 'abandon');
    await press(page, 'confirm-modal');
    check('pause: abandoning goes to the menu', await screen(page) === 'menu' && (await run(page)).endsWith('title'), await run(page));
    await page.context().close();
  },

  async missions() {
    const page = await openPage('/?debug');
    const again = async (mission) => {
      await page.evaluate(() => window.holdStill.ui.emit('main-menu'));
      await goIn(page, { mission });
    };
    await again('keycard');
    await use(page, "game.objectives.things.find((thing) => thing.kind === 'keycard')");
    await use(page, 'game.objectives.notes[0]');
    check('keycard: the card and the notes', await hudShows(page, 'equipment', 'Keycard found') && await hudShows(page, 'objective', '1/3'), await hud(page, 'objective'));
    await use(page, 'game.objectives.notes[1]');
    await use(page, 'game.objectives.notes[2]');
    await use(page, "({ kind: 'lockedExit', x: game.world.exit.x, z: game.world.exit.z })");
    check('keycard: the exit unlocked', await hudShows(page, 'objective', 'Get to the exit'), await hud(page, 'objective'));

    await again('radio');
    await use(page, 'game.objectives.radioThing');
    check('radio: carried', await hudShows(page, 'objective', 'it is crying'), await hud(page, 'objective'));
    await use(page, 'game.objectives.cradleThing');
    check('radio: in the cradle', await hudShows(page, 'equipment', 'In the cradle'), await hud(page, 'equipment'));

    await again('rescue');
    check('rescue: nobody yet', await hudShows(page, 'objective', 'Find the survivor'));
    await use(page, 'game.objectives.survivorThing');
    check('rescue: following, with a distance', await hudShows(page, 'objective', 'following you') && await hudShows(page, 'equipment', 'm away'), await hud(page, 'objective'));
    await page.context().close();
  },

  async links() {
    const page = await openPage('/?debug');
    await press(page, 'play');
    await press(page, 'freeplay');
    await pick(page, 'monster', 'crawler');
    await pick(page, 'mission', 'radio');
    await pick(page, 'map', 'mine');
    await press(page, 'start-solo');
    await page.waitForURL(/map=mine/);
    await until(page, () => window.isReady, null, 30000);
    check('map: another map loads, and the mode page is waiting there', await onScreen(page, 'mode'));
    await press(page, 'start-solo');
    await onScreen(page, 'hud');
    check('map: with everything as picked', await run(page) === 'mine,crawler,radio,playing', await run(page));
    await page.context().close();

    const linked = await openPage('/?debug&map=school&monster=still&mode=keycard');
    const menu = await linked.textContent('.menu-run');
    await goIn(linked);
    check('links: ?map= ?monster= ?mode=', await run(linked) === 'school,still,keycard,playing' && /Still One/.test(menu) && /Keycard/.test(menu), [await run(linked), menu]);
    await linked.context().close();

    const invited = await openPage('/?debug&room=ABCD');
    check('links: ?room= opens joining with the code filled in', await screen(invited) === 'coop' && await invited.inputValue('#hs-join-code') === 'ABCD');
    await invited.click('.coop-card form button[type="submit"]');
    const refused = await until(invited, () => window.holdStill.ui.root.querySelector('.page-coop [data-error]')?.textContent);
    check('links: a wrong code says so', refused && await screen(invited) === 'coop');
    await invited.context().close();
    const play = await openPage('/play/?debug&room=ABCD&map=mine&mode=radio');
    const there = await play.evaluate(() => [window.holdStill.ui.screen, window.holdStill.ui.joinCode, window.holdStill.game.level.map?.id, window.holdStill.ui.selection.mission].join());
    check('links: /play/ is the game, with query params intact', there === 'coop,ABCD,mine,radio', there);
    await play.context().close();
    const hosting = await openPage('/?debug&host=1');
    check('links: ?host=1 opens the free play mode page', await screen(hosting) === 'mode' && await hosting.locator('#hs-host-name').count() === 1);
    await hosting.context().close();

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await context.newPage();
    await phone.goto(`${BASE}/play/`);
    check('mobile: "play on desktop" covers everything', await phone.evaluate(() => !!document.elementFromPoint(195, 400)?.closest('#mobile-block')));
    await context.close();
  },

  async coop() {
    const host = await openPage('/?debug');
    await press(host, 'play');
    await press(host, 'freeplay');
    await press(host, 'coop');
    await press(host, 'host');
    await pick(host, 'mission', 'keycard');
    await host.fill('#hs-host-name', 'Ada');
    await press(host, 'create-room');
    check('co-op: hosting opens the lobby', await onScreen(host, 'lobby'));
    const code = (await host.textContent('.room-code')).trim();
    const invite = await host.inputValue('#hs-invite');
    check('co-op: with a code and an invite link', /^[A-Z0-9]{4}$/.test(code) && invite.includes(`room=${code}`), { code, invite });

    const guest = await openPage('/?debug');
    await press(guest, 'play');
    await press(guest, 'freeplay');
    await press(guest, 'coop');
    await guest.fill('#hs-join-name', 'Ben');
    await guest.fill('#hs-join-code', code.toLowerCase());
    await guest.click('.coop-card form button[type="submit"]');
    check('co-op: joining by code', await onScreen(guest, 'lobby') && await until(host, () => window.holdStill.ui.lobby.players.length === 2));
    const roster = await guest.textContent('.player-slots');
    check('co-op: both are in the roster', roster.includes('Ada') && roster.includes('Ben') && roster.includes('Host'), roster);
    check('co-op: only the host has the controls', await guest.locator('[data-action="start-coop"]').count() === 0 && await guest.isDisabled('#hs-lobby-monster')
      && await host.isEnabled('#hs-lobby-monster'));
    await host.selectOption('#hs-lobby-monster', 'crawler');
    check('co-op: the guest sees the host change the run', await until(guest, () => window.holdStill.ui.root.querySelector('#hs-lobby-monster').value === 'crawler'));
    await guest.fill('#hs-lobby-chat', 'ready');
    await guest.press('#hs-lobby-chat', 'Enter');
    check('co-op: lobby messages', await until(host, () => window.holdStill.ui.root.querySelector('.lobby-chat-log').textContent.includes('ready')));
    await guest.click('[data-action="settings"]');
    await host.selectOption('#hs-lobby-mission', 'fuses');
    await wait(300);
    check('co-op: a lobby change does not close open settings', await screen(guest) === 'settings');
    await press(guest, 'back');

    check('co-op: start stays disabled until ready', await host.locator('[data-action="start-coop"]').isDisabled());
    await press(host, 'lobby-ready');
    await press(guest, 'lobby-ready');
    check('co-op: ready syncs', await until(host, () => window.holdStill.ui.lobby.players.every((p) => p.ready)));
    await press(host, 'start-coop');
    for (const page of [host, guest]) await onScreen(page, 'hud');
    await park(host);
    check('co-op: both are in the same run', await run(host) === 'original,crawler,fuses,playing' && await run(guest) === await run(host), [await run(host), await run(guest)]);
    check('co-op: the HUD lists the team', await hudShows(guest, 'team', 'Ada') && await hudShows(host, 'team', 'Ben') && (await hud(host, 'team')).includes('2 / 4'));

    await guest.keyboard.press('Enter');
    await guest.keyboard.type('over here');
    const moved = await guest.evaluate(() => window.holdStill.input.keys.size);
    await guest.keyboard.press('Enter');
    check('co-op: a ping in the round', await hudShows(host, 'chat', 'over here') && moved === 0 && await screen(guest) === 'hud');

    await host.evaluate(() => { [...window.holdStill.coop.remotes.values()][0].inventory[0] = 'flare'; });
    check('co-op: the guest\'s slots follow the host', await until(guest, () => window.holdStill.ui.root.querySelector('.slot').dataset.item === 'flare'));

    await guest.keyboard.press('Escape');
    const from = await guest.evaluate(() => window.holdStill.game.seconds);
    await wait(500);
    const menu = await guest.textContent('.page-pause');
    check('co-op: the menu says the game goes on, and it does', menu.includes('Co-op does not pause') && await guest.evaluate(() => window.holdStill.game.seconds) > from);
    await press(guest, 'resume');

    const start = await host.evaluate(() => { const { x, z } = window.holdStill.game.level.find('S')[0]; return { x, z }; });
    await host.evaluate((spot) => { Object.assign(window.holdStill.game.player, spot); }, start);
    await guest.evaluate(({ x, z }) => { Object.assign(window.holdStill.game.player, { x: x + 1, z }); }, start);
    await host.evaluate(({ x, z }) => {
      const { coop } = window.holdStill;
      const [remote] = coop.remotes.values();
      remote.moveTo(x + 1, z);
      coop.downRemote(remote.id, 'chase');
      const grab = coop.grab ?? [...(coop.grabs?.values?.() ?? [])][0];
      if (grab) {
        grab.t = (grab.contact ?? 0) + 0.05;
        coop._applyKillSave('downed', grab);
      }
    }, start);
    check('co-op: going down', await hudShows(guest, 'center', 'You are down') && await hudShows(host, 'team', 'Down') && await hudShows(host, 'prompt', 'Revive Ben'));
    await host.keyboard.down('KeyE');
    const bar = await until(host, () => {
      const now = Number(window.holdStill.ui.root.querySelector('.revive-bar')?.getAttribute('aria-valuenow'));
      return now > 20 && now < 100;
    });
    const up = await until(guest, () => !window.holdStill.coop.downed);
    await host.keyboard.up('KeyE');
    check('co-op: reviving, with progress', bar && up && await until(guest, () => !window.holdStill.ui.root.querySelector('.down-banner')));

    await host.evaluate(() => window.holdStill.game.world.restorePower());
    await until(guest, () => window.holdStill.game.level.exitOpen);
    const exit = await host.evaluate(() => { const { x, z } = window.holdStill.game.level.find('X')[0]; return { x, z }; });
    const leave = async (page) => {
      if (page === guest) await host.evaluate(({ x, z }) => [...window.holdStill.coop.remotes.values()][0].moveTo(x, z), exit);
      await page.evaluate((spot) => { Object.assign(window.holdStill.game.player, spot); }, exit);
    };
    await leave(host);
    check('co-op: out first, and waiting', await hudShows(host, 'center', 'Waiting for the rest'));
    await leave(guest);
    const done = await Promise.all([host, guest].map((page) => onScreen(page, 'results')));
    const teams = await Promise.all([host, guest].map((page) => page.textContent('.result-team')));
    check('co-op: both see who escaped', done.every(Boolean) && teams.every((team) => team.match(/Escaped/g)?.length === 2), teams);

    await press(host, 'return-lobby');
    check('co-op: back to the lobby together', await onScreen(host, 'lobby') && await onScreen(guest, 'lobby'));
    await press(guest, 'leave-lobby');
    await press(guest, 'confirm-modal');
    check('co-op: leaving', await screen(guest) === 'menu' && await until(host, () => window.holdStill.ui.lobby.players.length === 1));
    await goIn(guest);
    check('co-op: solo still works afterwards', (await run(guest)).endsWith('playing') && !(await guest.evaluate(() => window.holdStill.ui.hud.state.coop)));

    const third = await openPage(`/?debug&room=${code}`);
    await third.click('.coop-card form button[type="submit"]');
    await onScreen(third, 'lobby');
    await press(host, 'lobby-ready');
    await press(third, 'lobby-ready');
    await until(host, () => window.holdStill.ui.lobby.players.every((p) => p.ready));
    await press(host, 'start-coop');
    await onScreen(third, 'hud');
    await host.context().close();
    check(
      'co-op: the host leaving ends it with only the main menu to go to',
      await onScreen(third, 'results', 20_000) && (await third.locator('[data-action="return-lobby"]').count()) === 0,
    );
    await press(third, 'results-menu');
    check('co-op: and the menu works', await screen(third) === 'menu');
    await Promise.all([guest, third].map((page) => page.context().close()));
  },

  async progression() {
    const page = await openPage('/?debug');
    await press(page, 'prep');
    check('progression: prep screen', await onScreen(page, 'prep'));
    await page.evaluate(() => {
      const p = window.holdStillProfile;
      const d = p.get();
      d.marks = 500;
      d.xp = 3500;
      d.unlockedPerks = ['lightFeet', 'keenEars', 'nightEyes'];
      p.save(d);
      window.holdStillUI.render();
    });
    await page.click('[data-prep-panel="stash"]');
    await page.waitForTimeout(80);
    await page.click('[data-buy-item="bottle"]');
    await page.waitForTimeout(100);
    const stash = await page.evaluate(() => window.holdStillProfile.get().stash.bottle);
    check('progression: bought bottle', stash === 1);
    await page.click('[data-prep-slot="stash:0"]');
    await page.click('[data-loadout-item="bottle"]');
    await press(page, 'back');
    await onScreen(page, 'menu');
    await goIn(page, { monster: 'hollow' });
    const inv = await slots(page);
    check('progression: loadout in run', inv.includes('bottle'), inv);
    await page.context().close();
  },

  async saferoom() {
    const page = await openPage('/?debug', { reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.evaluate(() => {
      const store = window.holdStillProfile;
      const d = store.stored();
      d.marks = Math.max(d.marks, 400);
      store.save(d, { asStored: true });
      const ui = window.holdStill.ui;
      ui.options.freezeTimers = true;
      ui.saferoom = {
        depth: 3, next: 4, seconds: 60, left: 32, weekly: false,
        inventory: ['bottle'], inventorySlots: 3, battery: 0.42, modifiers: [], party: [{ id: 0, name: 'solo' }],
      };
      store.saveGauntletRun({
        seed: 1, weekly: false, modifiers: [], board: 'solo', players: 1, index: 3, depth: 3,
        cleanEscapes: 0, activeMs: 0, alive: [0], inventory: ['bottle'], inventorySlots: 3, battery: 0.42,
        ended: false, won: false, savedBetweenLevels: true, hostOwned: true,
        party: [{ id: 0, name: 'solo' }], levels: [],
      });
      ui.show('saferoom');
    });
    const mid = await page.evaluate(() => {
      const root = window.holdStill.ui.root;
      return {
        left: root.querySelector('[data-saferoom-left]')?.textContent,
        urgent: root.querySelector('.page-saferoom')?.classList.contains('is-urgent'),
        buy: !!root.querySelector('[data-saferoom-buy="battery"]'),
        marks: root.querySelector('.saferoom-carry .panel-title .mono')?.textContent ?? '',
        receivedSlot: !!root.querySelector('[data-saferoom-received]'),
      };
    });
    check('saferoom: mid-countdown is visible and restock is offered', mid.left === '32' && !mid.urgent && mid.buy && /Marks/.test(mid.marks) && mid.receivedSlot, mid);

    await page.evaluate(() => {
      window.holdStill.ui.saferoom.left = 8;
      window.holdStill.ui.render();
    });
    const late = await page.evaluate(() => ({
      left: window.holdStill.ui.root.querySelector('[data-saferoom-left]')?.textContent,
      urgent: window.holdStill.ui.root.querySelector('.page-saferoom')?.classList.contains('is-urgent'),
      label: window.holdStill.ui.root.querySelector('[data-saferoom-clock-label]')?.textContent,
    }));
    check('saferoom: last 10 seconds use urgency styling', late.left === '8' && late.urgent && /Night starting/.test(late.label), late);

    await page.click('[data-saferoom-buy="battery"]');
    await wait(80);
    const bought = await page.evaluate(() => ({
      inventory: window.holdStillProfile.get().gauntletRun.inventory,
      toast: window.holdStill.ui.root.querySelector('.toasts')?.textContent ?? '',
      carried: [...window.holdStill.ui.root.querySelectorAll('.saferoom-slot b')].map((el) => el.textContent),
      cost: window.holdStill.ui.root.querySelector('[data-saferoom-buy="battery"]')?.closest('.saferoom-shop-row')?.querySelector('.saferoom-shop-cost')?.textContent ?? '',
    }));
    check('saferoom: buying a battery fills a pocket and reports the Marks cost', bought.inventory.includes('battery') && /Battery added/.test(bought.toast) && /Marks/.test(bought.toast) && bought.carried.includes('Battery'), bought);

    await page.evaluate(() => window.holdStill.ui.settings.set('uiScale', 140));
    await wait(50);
    const scaled = await page.evaluate(() => {
      const root = window.holdStill.ui.root;
      const clock = root.querySelector('.saferoom-clock')?.getBoundingClientRect();
      const buy = root.querySelector('[data-saferoom-buy="bottle"]')?.getBoundingClientRect();
      const ready = root.querySelector('[data-action="gauntlet-ready"]')?.getBoundingClientRect();
      return {
        clock: clock && clock.height > 20 && clock.bottom < innerHeight,
        buy: buy && buy.width > 20 && buy.bottom < innerHeight,
        ready: ready && ready.height > 20 && ready.bottom < innerHeight,
      };
    });
    check('saferoom: countdown, restock and Ready stay on screen at 140%', scaled.clock && scaled.buy && scaled.ready, scaled);
    await page.context().close();
  },

  async itemReceived() {
    const page = await openPage('/?debug', { reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await goIn(page);
    await use(page, "game.world.items.find((item) => item.kind === 'fuse' && !item.taken)");
    await wait(80);
    const midrun = await page.evaluate(() => ({
      toast: !!window.holdStill.ui.root.querySelector('.item-received-toast, .item-received-reveal, .item-received-layer'),
      found: window.holdStill.ui.runReceived.list().map((item) => item.id),
    }));
    check('item received: a pickup is tracked and does not pop up', !midrun.toast && midrun.found.includes('fuse'), midrun);

    await page.evaluate(() => window.holdStill.game.caught('chase'));
    await onScreen(page, 'results', 15000);
    const few = await page.evaluate(() => {
      const section = window.holdStill.ui.root.querySelector('.items-received');
      return {
        text: section?.textContent ?? '',
        entries: section?.querySelectorAll('.items-received-entry').length ?? 0,
        groups: [...(section?.querySelectorAll('.items-received-group-label') ?? [])].map((el) => el.textContent),
        overlay: !!window.holdStill.ui.root.querySelector('.item-received-reveal, .item-received-toast'),
      };
    });
    check('item received: results list the run without a pop-up', !few.overlay && /Items received/.test(few.text) && /Fuse/.test(few.text) && few.entries >= 2 && few.groups.includes('Found this run'), few);

    await page.evaluate(() => {
      const ui = window.holdStill.ui;
      ui.result.received = {
        found: [
          { id: 'bottle', qty: 2 }, { id: 'battery', qty: 1 }, { id: 'flare', qty: 1 },
          { id: 'fuse', qty: 3 }, { id: 'keycard', qty: 1 }, { id: 'note', qty: 2 }, { id: 'radio', qty: 1 },
        ].map((item) => ({ ...item })),
        rewards: [
          { id: 'xp', name: 'Experience', qty: 128, type: 'Reward' },
          { id: 'marks', name: 'Marks', qty: 53, type: 'Reward' },
          { id: 'rabbitsFoot', name: "Rabbit's Foot", qty: 1, type: 'Charm kept' },
          { id: 'level', name: 'Level 4', qty: 1, type: 'Unlock' },
          { id: 'trophy-beaten', name: 'Beaten trophy: The Watcher', qty: 1, type: 'Trophy' },
          { id: 'chapter', name: 'Chapter cleared', qty: 1, type: 'Campaign' },
          { id: 'gauntlet_conqueror', name: 'Gauntlet Conqueror', qty: 1, type: 'Badge' },
        ],
      };
      ui.render();
    });
    const many = await page.evaluate(() => {
      const section = window.holdStill.ui.root.querySelector('.items-received');
      const grids = [...(section?.querySelectorAll('.items-received-grid') ?? [])];
      return {
        entries: section?.querySelectorAll('.items-received-entry').length ?? 0,
        overflow: grids.some((grid) => grid.classList.contains('is-overflow')),
        text: section?.textContent ?? '',
      };
    });
    check('item received: many entries use a compact overflow grid', many.entries >= 12 && many.overflow && /Marks/.test(many.text) && /Glass Bottle/.test(many.text), many);

    await page.evaluate(() => {
      const ui = window.holdStill.ui;
      ui.settings.set('uiScale', 140);
      ui.options.freezeTimers = true;
      ui.saferoom = {
        depth: 3, next: 4, seconds: 60, left: 32, weekly: false,
        inventory: ['bottle'], inventorySlots: 3, battery: 0.42,
        received: ui.result.received,
      };
      ui.show('saferoom');
    });
    const safe = await page.evaluate(() => {
      const root = window.holdStill.ui.root;
      const slot = root.querySelector('.page-saferoom [data-saferoom-received]');
      const section = slot?.querySelector('.items-received');
      const box = section?.getBoundingClientRect();
      const clock = root.querySelector('.saferoom-clock')?.getBoundingClientRect();
      const restock = root.querySelector('.saferoom-shop')?.getBoundingClientRect();
      return {
        text: section?.textContent ?? '',
        page: root.querySelector('.page-saferoom')?.textContent ?? '',
        height: box?.height ?? 0,
        inSlot: !!section,
        clockVisible: clock && clock.height > 20 && clock.bottom < innerHeight,
        restockVisible: restock && restock.height > 40 && restock.top < innerHeight,
        overlay: !!root.querySelector('.item-received-reveal, .modal .items-received'),
      };
    });
    check('item received: Gauntlet safe room lists the same summary at 140%', /Items received/.test(safe.text) && /Next night|Restock/.test(safe.page) && safe.height > 40 && safe.inSlot && safe.clockVisible && safe.restockVisible && !safe.overlay, safe);
    await page.context().close();
  },
};

try {
  browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  for (const [name, test] of Object.entries(tests)) {
    if (ONLY && name !== ONLY) continue;
    try {
      await test();
    } catch (error) {
      check(`${name}: ran to the end`, false, String(error));
    }
  }
  check('no page errors', errors.length === 0, errors.slice(0, 5));
} finally {
  await browser?.close();
  stopServer();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nThe interface holds.');
process.exit(failures.length ? 1 : 0);
