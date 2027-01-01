// A solved floor gate opens for the guest as well as the host.
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { base, stop } = await startGameServer({ port: envPort('MINIGAME_COOP_PORT') });
const failures = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`); if (!ok) failures.push(name); };
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const open = async () => {
    const page = await browser.newPage();
    await page.goto(`${base}/?debug&map=school&monster=watcher&mode=fuses&force=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.holdStill?.coop && window.holdStill?.game, null, { timeout: 120000 });
    return page;
  };
  const host = await open(), guest = await open();
  const code = await host.evaluate(() => new Promise((resolve) => { const { coop } = window.holdStill; coop.net.on('lobby', () => resolve(coop.code)); coop.hostGame({ name: 'Host', map: 'school', monster: 'watcher', mission: 'fuses' }); }));
  await guest.evaluate((room) => new Promise((resolve) => { const { coop } = window.holdStill; coop.net.on('lobby', (m) => { if (m.players.length > 1) resolve(); }); coop.joinGame({ code: room, name: 'Guest' }); }), code);
  const started = [host, guest].map((page) => page.evaluate(() => new Promise((resolve, reject) => { const { coop, game } = window.holdStill; coop.net.on('started', () => { game.coop = coop; game.start().then(resolve, reject); }); })));
  await host.evaluate(() => window.holdStill.coop.setReady(true));
  await guest.evaluate(() => window.holdStill.coop.setReady(true));
  await host.waitForFunction(() => window.holdStill.ui.lobby.players.every((p) => p.ready), null, { timeout: 20000 });
  await host.evaluate(() => window.holdStill.coop.start());
  await Promise.all(started);
  const blocked = async (page) => page.evaluate(() => {
    const run = window.holdStill.game.gates.runs[0];
    const shut = window.holdStill.game.gates.shutFor(run.station)[0];
    return window.holdStill.game.level.blocksMovement(shut);
  });
  check('host gate starts shut', await blocked(host));
  check('guest gate starts shut', await blocked(guest));
  await host.evaluate(() => {
    const { coop, game } = window.holdStill;
    game.gates.solve(game.gates.runs[0]);
    coop.net.state(coop.buildSnapshot());
  });
  let guestOpen = false;
  for (let i = 0; i < 40 && !guestOpen; i++) {
    await host.evaluate(() => window.holdStill.coop.net.state(window.holdStill.coop.buildSnapshot()));
    guestOpen = await guest.evaluate(() => window.holdStill.game.gates.runs[0]?.solved === true && !window.holdStill.game.level.blocksMovement(window.holdStill.game.gates.shutFor(window.holdStill.game.gates.runs[0].station)[0]));
    if (!guestOpen) await guest.waitForTimeout(250);
  }
  check('guest sees the floor open', guestOpen);
} finally {
  await browser?.close();
  stop();
}
console.log(failures.length ? `${failures.length} failed` : 'Co-op gates work.');
process.exit(failures.length ? 1 : 0);
