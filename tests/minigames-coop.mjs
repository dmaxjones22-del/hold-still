// A solved floor gate opens for the guest as well as the host.
// The guest can also work a station: interact and hold go to the host, which stays in charge.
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

  const station = await host.evaluate(() => {
    const { game } = window.holdStill;
    game.monster.update = () => {};
    const run = game.gates.runs.find((row) => row.spec.hold || row.spec.interact) ?? game.gates.runs[0];
    if (run.id === 'wallCode') for (const mark of run.state.marks) mark.seen = true;
    const things = game.gates.interactables().filter((row) => row.run === run);
    const want = run.spec.hold ? 'station' : run.id === 'twoPlates' ? 'crate' : run.id === 'wallCode' ? 'digit' : run.id === 'chimes' ? 'bell' : run.id === 'carryFlame' ? 'source' : 'station';
    const thing = things.find((row) => row.role === want) ?? things[0];
    return { id: run.id, hold: !!run.spec.hold, index: thing.index, x: thing.x, z: thing.z, role: thing.role, crate: run.state.crate ? { x: run.state.crate.x, z: run.state.crate.z } : null };
  });
  check('station can be worked', Number.isInteger(station.index), station);

  await guest.evaluate((spot) => {
    const { game, coop } = window.holdStill;
    game.monster.update = () => {};
    game.player.x = spot.x;
    game.player.z = spot.z;
    coop._sendPose(new Set());
  }, station);
  await host.evaluate((spot) => {
    const remote = [...window.holdStill.coop.remotes.values()][0];
    if (remote) {
      remote._tx = spot.x;
      remote._tz = spot.z;
      remote.x = spot.x;
      remote.z = spot.z;
      remote.travel = 40;
      remote.poseAt = performance.now();
    }
  }, station);
  await guest.waitForTimeout(200);

  if (station.hold) {
    for (let i = 0; i < 20; i++) {
      await guest.evaluate((spot) => {
        const { coop, game } = window.holdStill;
        game.player.x = spot.x;
        game.player.z = spot.z;
        game.target = game.gates.interactables().find((thing) => thing.index === spot.index);
        coop._sendPose(new Set(['KeyE']));
      }, station);
      await host.waitForTimeout(50);
      await host.evaluate(() => {
        const { game, coop } = window.holdStill;
        const remote = [...coop.remotes.values()][0];
        if (remote) {
          remote.poseAt = performance.now();
          remote.travel = 40;
        }
        game._tickHoldInteract(0.45, new Set());
        coop.net.state(coop.buildSnapshot());
      });
    }
    const held = await host.evaluate((id) => {
      const run = window.holdStill.game.gates.runs.find((row) => row.id === id);
      return { id, solved: run.solved, progress: run.state.progress ?? (run.state.left == null ? 0 : 6 - run.state.left) };
    }, station.id);
    check('guest hold advances the host station', held.solved || held.progress > 0, held);
  } else {
    await guest.evaluate((spot) => {
      const { coop, game } = window.holdStill;
      game.player.x = spot.x;
      game.player.z = spot.z;
      const thing = game.gates.interactables().find((row) => row.index === spot.index);
      coop.interceptInteract(thing);
    }, station);
    let advanced = false, detail = null;
    for (let i = 0; i < 25 && !advanced; i++) {
      await host.evaluate(() => window.holdStill.coop.net.state(window.holdStill.coop.buildSnapshot()));
      detail = await host.evaluate((spot) => {
        const run = window.holdStill.game.gates.runs.find((row) => row.id === spot.id);
        return { id: run.id, solved: run.solved, turns: run.state.turns ?? 0, step: run.state.step ?? 0, entered: run.state.entered ?? null, carrying: run.state.carrying ?? null, crate: run.state.crate ? { x: run.state.crate.x, z: run.state.crate.z } : null };
      }, station);
      advanced = detail.solved || detail.turns > 0 || detail.step > 0 || detail.carrying === true || (detail.entered && detail.entered.some((n) => n !== 1)) || (station.crate && detail.crate && (detail.crate.x !== station.crate.x || detail.crate.z !== station.crate.z));
      if (!advanced) await guest.waitForTimeout(80);
    }
    check('guest interact advances the host station', advanced, detail);
  }

  const holdSpot = await host.evaluate(async () => {
    const { game } = window.holdStill;
    let run = game.gates.runs.find((row) => row.spec.hold && !row.solved);
    if (!run) {
      run = game.gates.runs.find((row) => !row.solved) ?? game.gates.runs[0];
      const { GAMES } = await import('/src/minigames/games.js');
      run.id = 'barricade';
      run.spec = GAMES.barricade;
      run.state = GAMES.barricade.setup({ gates: game.gates, station: run.station, level: game.level, map: game.level.map, game });
      run.solved = false;
    }
    const thing = game.gates.interactables().find((row) => row.run === run && row.role === 'station');
    return { id: run.id, index: thing.index, x: thing.x, z: thing.z };
  });
  await guest.evaluate((spot) => {
    const { game } = window.holdStill;
    game.player.x = spot.x;
    game.player.z = spot.z;
  }, holdSpot);
  for (let i = 0; i < 16; i++) {
    await guest.evaluate((spot) => {
      const { coop, game } = window.holdStill;
      game.player.x = spot.x;
      game.player.z = spot.z;
      game.target = game.gates.interactables().find((thing) => thing.index === spot.index) ?? { kind: 'minigame', index: spot.index, hold: true };
      coop._sendPose(new Set(['KeyE']));
    }, holdSpot);
    await host.waitForTimeout(40);
    await host.evaluate((spot) => {
      const remote = [...window.holdStill.coop.remotes.values()][0];
      if (remote) {
        remote._tx = spot.x;
        remote._tz = spot.z;
        remote.poseAt = performance.now();
        remote.holding = { what: 'minigame', index: spot.index };
      }
      window.holdStill.game._tickHoldInteract(0.5, new Set());
    }, holdSpot);
  }
  const held = await host.evaluate((id) => {
    const run = window.holdStill.game.gates.runs.find((row) => row.id === id);
    return { id, solved: run?.solved, progress: run?.state.progress ?? (run?.state.left == null ? 0 : 6 - run.state.left) };
  }, holdSpot.id);
  check('guest hold advances the host station', held.solved || held.progress > 0, held);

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
