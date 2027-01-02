// Plays every floor-gate mini game through the real controls (keyboard E / F / C, walking with W) in a browser,
// solo and as the co-op guest, and checks that the next floor actually opens.
// Usage: node tests/floor-minigames-play.mjs [solo|coop|all]
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const WHICH = process.argv[2] ?? 'all';
const ONLY = process.argv[3] ?? null;
const { base: BASE, stop } = await startGameServer({ port: envPort('FLOOR_MINIGAME_PORT') });
const failures = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`); if (!ok) failures.push(name); };

// One seed per mini game (school unless noted), so every floor gate of that kind is played solo.
const CASES = [
  { id: 'crankLift', map: 'original', seed: 1 },
  { id: 'wallCode', map: 'original', seed: 19 },
  { id: 'twoPlates', map: 'school', seed: 1 },
  { id: 'redLight', map: 'school', seed: 2 },
  { id: 'chimes', map: 'school', seed: 6 },
  { id: 'carryFlame', map: 'school', seed: 7 },
  { id: 'barricade', map: 'school', seed: 9 },
  { id: 'gasStairwell', map: 'school', seed: 10 },
];

// Installed in the page: walks and presses keys the way a player does, stepping the game at a fixed 30 Hz.
function installDriver() {
  const hs = window.holdStill, { game, input } = hs;
  hs.renderer.setAnimationLoop(null);
  for (const m of game.threats?.() ?? [game.monster]) if (m) m.update = () => {};
  const keys = input.keys;
  const D = (window.driver = { log: [] });
  D.step = (n = 1) => { for (let i = 0; i < n; i++) game.update(1 / 30, keys); };
  D.down = (code) => { if (!keys.has(code)) keys.add(code); };
  D.up = (code) => keys.delete(code);
  D.sync = async (ms = 220) => {
    if (!game.coop?.active) return;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      D.step(2);
      await new Promise((r) => setTimeout(r, 35));
    }
  };
  D.face = (x, z) => { const p = game.player; p.yaw = Math.atan2(-(x - p.x), -(z - p.z)); p.pitch = 0; };
  D.standNear = async (t, gap = 1.0) => {
    const { level, player } = game;
    const offs = [];
    for (const r of [gap, 0.6, 1.4]) for (let a = 0; a < 16; a++) offs.push([Math.cos((a * Math.PI) / 8) * r, Math.sin((a * Math.PI) / 8) * r]);
    let spot = null;
    for (const [dx, dz] of offs) {
      const x = t.x + dx, z = t.z + dz, cell = level.cellAt(x, z);
      if (!cell || level.blocksMovement(cell) || level.isInsideSolid(x, z)) continue;
      if (!level.canSee(x, z, t.x, t.z)) continue;
      spot = { x, z };
      break;
    }
    if (spot) await D.walk(spot, 1800, { near: 0.5 });
    D.face(t.x, t.z);
    D.step(2);
    await D.sync(250);
    return game.target?.kind === 'minigame';
  };
  D.walk = async (goal, limit = 900, opts = {}) => {
    const { player, level } = game; let path = [];
    if (window.__relocate && !opts.real && Math.hypot(goal.x - player.x, goal.z - player.z) >= (opts.near ?? 0.6)) {
      keys.delete('KeyW'); keys.delete('ShiftLeft'); keys.delete('HoldBreath');
      await window.__relocate({ x: goal.x, z: goal.z });
      D.step(2);
      await D.sync(300);
      return { there: Math.hypot(goal.x - player.x, goal.z - player.z) < Math.max(0.8, opts.near ?? 0.6), relocated: true };
    }
    for (let t = 0; t < limit; t++) {
      if (Math.hypot(goal.x - player.x, goal.z - player.z) < (opts.near ?? 0.6)) { keys.delete('KeyW'); keys.delete('ShiftLeft'); keys.delete('HoldBreath'); return { there: true }; }
      if (!path.length) path = level.findPath(player.x, player.z, goal.x, goal.z);
      const next = path[0] ?? goal;
      if (Math.hypot(next.x - player.x, next.z - player.z) < 0.35 && path.length) { path.shift(); continue; }
      D.face(next.x, next.z);
      const wantSprint = opts.sprint ?? (game.coop?.active === true);
      keys.add('KeyW'); if (wantSprint) keys.add('ShiftLeft'); else keys.delete('ShiftLeft');
      if (opts.breath) keys.add('HoldBreath'); else keys.delete('HoldBreath');
      const storey = level.storeyOf(player.x);
      game.update(1 / 30, keys);
      if (level.storeyOf(player.x) !== storey) path = [];
      if (game.coop?.active) await new Promise((r) => setTimeout(r, 28));
      if (opts.until?.()) break;
      if (game.mode !== 'playing') break;
    }
    keys.delete('KeyW'); keys.delete('ShiftLeft'); keys.delete('HoldBreath');
    return { there: Math.hypot(goal.x - player.x, goal.z - player.z) < (opts.near ?? 0.6) };
  };
  D.prompt = () => { const t = game.target; return t ? game.promptFor?.(t) ?? null : null; };
}

async function startSolo(browser, c) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  await page.goto(`${BASE}/play/?debug&map=${c.map}&seed=${c.seed}&monster=watcher&wildcard=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.holdStill?.ui.screen === 'menu', null, { timeout: 180000 });
  await page.click('[data-action="play"]');
  await page.click('[data-action="freeplay"]');
  await page.click('[data-action="start-solo"]');
  await page.waitForFunction(() => window.holdStill.ui.screen === 'hud' && window.holdStill.game.mode === 'playing', null, { timeout: 240000 });
  await page.exposeFunction('__holdKey', async (down) => { if (down) await page.keyboard.down('KeyE'); else await page.keyboard.up('KeyE'); });
  await page.exposeFunction('__pressKey', async (code) => { await page.keyboard.press(code); });
  await page.evaluate(installDriver);
  await page.evaluate(() => { window.driver.tap = async (code) => { await window.__pressKey(code); window.driver.step(2); await window.driver.sync(220); }; });
  return { page, errors };
}

// Solve one run (by index in gates.runs) as the local player, using only keys and walking.
async function solveRun(page, runIndex) {
  const result = await solveRunInPage(page, runIndex);
  for (const note of result.notes ?? []) {
    for (const c of note.browserChecks ?? []) check(c.name, c.ok, c.detail);
    delete note.browserChecks;
  }
  return result;
}

async function solveRunInPage(page, runIndex) {
  return page.evaluate(async (ri) => {
    const { game } = window.holdStill, D = window.driver, { player, level } = game;
    const isCoop = !!game.coop?.active;
    const run = game.gates.runs[ri];
    const pieces = () => game.gates.interactables().filter((t) => t.run === run);
    const station = () => pieces().find((t) => t.role === 'station');
    const shut = () => game.gates.shutFor(run.station);
    const before = { shutBlocked: shut().every((c) => level.blocksMovement(c)), shutCount: shut().length, open: [...game.gates.openFloors] };
    const notes = [];
    const targetIs = (role) => game.target?.kind === 'minigame' && game.target.role === role;
    const id = run.id;

    if (id === 'crankLift' || id === 'barricade') {
      const ok = await D.standNear(station());
      notes.push({ targeted: ok, prompt: D.prompt() });
      await window.__holdKey(true);
      if (isCoop) {
        for (let i = 0; i < 140 && !run.solved; i++) {
          D.step(3);
          await new Promise((r) => setTimeout(r, 85));
        }
      } else {
        for (let i = 0; i < 30 * 20 && !run.solved; i++) D.step(1);
      }
      await window.__holdKey(false);
      window.holdStill.input.keys.delete('KeyE');
      D.step(1);
    } else if (id === 'wallCode') {
      if (!player.flashlightOn) await D.tap('KeyF');
      for (const mark of run.state.marks) {
        await D.walk({ x: mark.x, z: mark.z }, 1500, { near: 1.2 });
        for (let i = 0; i < 15; i++) D.step(1);
        await D.sync(320);
      }
      notes.push({ seen: run.state.marks.map((m) => m.seen), flashlight: player.flashlightOn });
      const ok = await D.standNear(station());
      await D.sync(250);
      notes.push({ targeted: ok, prompt: D.prompt() });
      for (let i = 0; i < 5 && !run.solved; i++) await D.tap('KeyE');
      notes.push({ entered: [...run.state.entered], code: [...run.state.code] });
    } else if (id === 'chimes') {
      const chimeChecks = [];
      const browserChecks = [];
      const check = (name, ok, detail) => browserChecks.push({ name, ok: !!ok, detail });
      const bells = pieces().filter((t) => t.role === 'bell');
      const ring = async (bell) => {
        await D.walk({ x: bell.x, z: bell.z }, 900, { near: 1.3 });
        await D.standNear(bell, 1.0);
        await D.sync(220);
        const exact = () => targetIs('bell') && game.target.slot === bell.slot;
        // A nearby container or another bell can take focus; move around the bell until this one is targeted.
        if (!exact()) {
          for (const r of [0.4, 0.6, 0.8, 1.0, 1.4, 1.7]) {
            for (let a = 0; a < 16 && !exact(); a++) {
              const x = bell.x + Math.cos((a * Math.PI) / 8) * r, z = bell.z + Math.sin((a * Math.PI) / 8) * r;
              const cell = level.cellAt(x, z);
              if (!cell || level.blocksMovement(cell) || level.isInsideSolid(x, z) || !level.canSee(x, z, bell.x, bell.z)) continue;
              const old = { x: player.x, z: player.z, yaw: player.yaw };
              player.x = x; player.z = z; D.face(bell.x, bell.z);
              const found = game.findTarget();
              player.x = old.x; player.z = old.z; player.yaw = old.yaw;
              if (found?.kind === 'minigame' && found.role === 'bell' && found.slot === bell.slot && found.run === run) {
                await D.walk({ x, z }, 300, { near: 0.15 });
                D.face(bell.x, bell.z); D.step(2); await D.sync(250);
              }
            }
            if (exact()) break;
          }
        }
        if (!exact()) { notes.push({ missBell: bell.slot, target: game.target?.kind ?? null, targetSlot: game.target?.slot ?? null }); return false; }
        await D.tap('KeyE');
        await D.sync(150);
        notes.push({ rang: bell.slot, step: run.state.step, distance: Number(Math.hypot(player.x - bell.x, player.z - bell.z).toFixed(2)) });
        return true;
      };
      // Learn the order from the positional sounds of the demonstration.
      const audio = game.audio, hud = game.hud;
      const hadTone = Object.prototype.hasOwnProperty.call(audio, 'tone');
      const hadSay = Object.prototype.hasOwnProperty.call(hud, 'say');
      const originalTone = audio.tone, originalSay = hud.say;
      let heard = [], hinted = false, swung = false;
      audio.tone = function (opts) {
        if (opts?.at && opts.duration === 1.1) {
          const bell = run.state.bells.find((bell) => bell.x === opts.at.x && bell.z === opts.at.z);
          if (bell) heard.push(bell.i);
        }
        return originalTone.call(this, opts);
      };
      hud.say = function (text, ...rest) {
        if (String(text).startsWith('Listen to the bells')) hinted = true;
        return originalSay.call(this, text, ...rest);
      };
      const listen = async (previousPlay) => {
        const started = performance.now();
        for (let i = 0; i < 1800; i++) {
          D.step(1);
          if (isCoop) await new Promise((r) => setTimeout(r, 15));
          if (run.state.bells.some((bell) => bell.ringing && Math.abs(bell.mesh.userData?.nodes?.bell?.rotation.z ?? bell.mesh.children[1]?.rotation.z ?? 0) > 0.01)) swung = true;
          if (run.state.demo.play > previousPlay && !run.state.demo.playing) break;
          if (isCoop && performance.now() - started > 20000) break;
        }
        const order = [...heard];
        chimeChecks.push({ play: run.state.demo.play, playing: run.state.demo.playing, order, hinted, swung });
        check('chimes ' + (isCoop ? 'co-op guest' : 'solo') + ' hears and sees playback ' + run.state.demo.play,
          run.state.demo.play === previousPlay + 1 && !run.state.demo.playing && order.length === run.state.order.length && hinted && swung,
          chimeChecks[chimeChecks.length - 1]);
        return order;
      };
      try {
        const initialPlay = run.state.demo.play;
        const center = level.at(...run.station.grid);
        await D.walk({ x: center.x, z: center.z }, 3000, { near: 2.5, until: () => run.state.demo.play > initialPlay });
        let order = await listen(initialPlay);

        // Ring a wrong bell: the tune resets and the order plays again.
        const wrong = bells.find((bell) => bell.slot !== order[0]);
        const beforeWrong = run.state.demo.play;
        await ring(wrong);
        const reset = run.state.step === 0;
        const playingBeforePress = run.state.demo.playing;
        heard = []; hinted = false; swung = false;
        const beforePress = run.state.ringSeq;
        if (playingBeforePress) {
          await D.tap('KeyE');
          const demoRings = run.state.demo.shown.length;
          check('chimes ' + (isCoop ? 'co-op guest' : 'solo') + ' blocks bell input during playback',
            wrong != null && run.state.step === 0 && run.state.ringSeq - beforePress <= demoRings,
            { beforePress, after: run.state.ringSeq, demoRings, step: run.state.step, target: game.target?.role ?? null });
        } else {
          check('chimes ' + (isCoop ? 'co-op guest' : 'solo') + ' replays after a wrong ring', false);
        }
        const rest = await listen(beforeWrong);
        order = rest;
        for (const slot of order) {
          await ring(bells.find((bell) => bell.slot === slot));
          if (run.solved) break;
        }
        notes.push({ wrongBellReset: reset, order, step: run.state.step, chimeChecks, browserChecks });
      } finally {
        if (hadTone) audio.tone = originalTone; else delete audio.tone;
        if (hadSay) hud.say = originalSay; else delete hud.say;
      }
    } else if (id === 'carryFlame') {
      const source = pieces().find((t) => t.role === 'source');
      for (let n = 0; n < 3 && !run.solved; n++) {
        await D.walk({ x: source.x, z: source.z }, 900, { near: 1.3 });
        await D.standNear(source, 1.0);
        await D.sync(220);
        notes.push({ sourceTarget: game.target?.role ?? game.target?.kind ?? null });
        await D.tap('KeyE');
        if (!run.state.carrying) { notes.push({ noFlame: n }); break; }
        const next = pieces().find((t) => t.role === 'brazier' && !run.state.braziers[t.slot].lit);
        if (!next) break;
        await D.walk({ x: next.x, z: next.z }, 1800, { near: 1.3, sprint: false });
        await D.standNear(next, 1.0);
        await D.sync(220);
        notes.push({ brazierTarget: game.target?.role ?? null, carrying: run.state.carrying });
        await D.tap('KeyE');
      }
      notes.push({ lit: run.state.braziers.map((b) => b.lit) });
    } else if (id === 'twoPlates') {
      const crate = pieces().find((t) => t.role === 'crate');
      await D.walk({ x: crate.x, z: crate.z }, 1200, { near: 1.3 });
      await D.standNear(crate, 1.0);
      await D.sync(250);
      notes.push({ crateTarget: game.target?.role ?? null, prompt: D.prompt() });
      await D.tap('KeyE');
      const [p0, p1] = run.state.plates;
      notes.push({ crateOnPlate0: Math.hypot(run.state.crate.x - p0.x, run.state.crate.z - p0.z) < 0.1 });
      await D.walk({ x: p1.x, z: p1.z }, 1500, { near: 0.4 });
      if (isCoop) {
        for (let i = 0; i < 60 && !run.solved; i++) { D.step(3); await new Promise((r) => setTimeout(r, 90)); }
      } else {
        for (let i = 0; i < 30 * 5 && !run.solved; i++) D.step(1);
      }
      notes.push({ held: run.state.held, onPlate: Math.hypot(player.x - p1.x, player.z - p1.z) });
    } else if (id === 'redLight') {
      game.gates.laneOf(run.state);
      const { start, end } = run.state;
      await D.walk({ x: start.x, z: start.z }, 1500, { near: 0.8 });
      const goal = { x: end.x, z: end.z };
      let path = [], caught = 0, lastPos = { x: player.x, z: player.z };
      if (isCoop) {
        const route = level.route(player.x, player.z, goal.x, goal.z);
        const near = [...route].reverse().find((c) => Math.hypot(c.x - end.x, c.z - end.z) > 6) ?? route[0];
        if (near && !run.solved) await D.walk({ x: near.x, z: near.z });
        lastPos = { x: player.x, z: player.z };
      }
      for (let t = 0; t < 30 * 180 && !run.solved && !run.state.crossed; t++) {
        const facing = run.state.facing || run.state.tell > 0;
        if (facing) { D.step(1); if (isCoop) await new Promise((r) => setTimeout(r, 30)); continue; }
        if (!path.length) path = level.findPath(player.x, player.z, goal.x, goal.z);
        const next = path[0] ?? goal;
        if (Math.hypot(next.x - player.x, next.z - player.z) < 0.35 && path.length) { path.shift(); continue; }
        D.face(next.x, next.z);
        window.holdStill.input.keys.add('KeyW');
        window.holdStill.input.keys.add('ShiftLeft');
        const storey = level.storeyOf(player.x);
        D.step(1);
        window.holdStill.input.keys.delete('KeyW');
        window.holdStill.input.keys.delete('ShiftLeft');
        if (level.storeyOf(player.x) !== storey) path = [];
        if (isCoop) await new Promise((r) => setTimeout(r, 28));
        if (Math.hypot(player.x - start.x, player.z - start.z) < 0.3 && Math.hypot(lastPos.x - start.x, lastPos.z - start.z) > 1.5) { caught++; path = []; }
        lastPos = { x: player.x, z: player.z };
        if (Math.hypot(goal.x - player.x, goal.z - player.z) < 0.8) { D.step(3); await D.sync(400); break; }
      }
      notes.push({ crossed: run.state.crossed, caught });
    } else if (id === 'gasStairwell') {
      const endCell = level.at(...run.station.lane.end.grid);
      if (isCoop) {
        const route = level.route(player.x, player.z, endCell.x, endCell.z);
        const near = [...route].reverse().find((c) => Math.hypot(c.x - endCell.x, c.z - endCell.z) > 5) ?? route[0];
        if (near && !run.solved) await D.walk({ x: near.x, z: near.z });
      }
      const r = run.solved ? { there: true } : await D.walk({ x: endCell.x, z: endCell.z }, 3000, { near: 1.0, breath: true, real: true, until: () => run.solved || run.state.reached });
      D.step(3);
      await D.sync(400);
      notes.push({ walk: r, reached: run.state.reached, lungs: player.lungs, health: player.health });
    }
    D.step(2);
    await D.sync(350);
    const after = { solved: run.solved, shutOpen: shut().every((c) => !level.blocksMovement(c)), open: [...game.gates.openFloors], serves: run.station.serves.floor };
    return { id, before, after, notes };
  }, runIndex);
}

// ---------------------------------------------------------------- co-op: the guest does every mini game
async function coopSession(browser, c) {
  const open = async () => {
    const page = await (await browser.newContext()).newPage();
    await page.goto(`${BASE}/?debug&map=${c.map}&seed=${c.seed}&monster=watcher&mode=fuses&force=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    for (let i = 0; i < 800 && !(await page.evaluate(() => !!(window.holdStill?.coop && window.holdStill.game)).catch(() => false)); i++) await page.waitForTimeout(250);
    return page;
  };
  const host = await open(), guest = await open();
  const errors = [];
  for (const [name, page] of [['host', host], ['guest', guest]]) page.on('pageerror', (e) => errors.push(`${name}: ${e.stack ?? e}`));
  const code = await host.evaluate(({ map, seed }) => new Promise((resolve) => { const { coop } = window.holdStill; coop.net.on('lobby', () => resolve(coop.code)); coop.hostGame({ name: 'Host', map, mapSeed: seed, monster: 'watcher', mission: 'fuses' }); }), { map: c.map, seed: c.seed });
  await guest.evaluate((room) => new Promise((resolve) => { const { coop } = window.holdStill; coop.net.on('lobby', (m) => { if (m.players.length > 1) resolve(); }); coop.joinGame({ code: room, name: 'Guest' }); }), code);
  const started = [host, guest].map((page) => page.evaluate(() => new Promise((resolve, reject) => { const { coop, game } = window.holdStill; coop.net.on('started', () => { game.coop = coop; game.start().then(resolve, reject); }); })));
  await Promise.all([host, guest].map((page) => page.evaluate(() => window.holdStill.coop.setReady(true))));
  await host.waitForFunction(() => window.holdStill.ui.lobby.players.every((p) => p.ready), null, { timeout: 20000 });
  await host.evaluate(() => window.holdStill.coop.start());
  await Promise.all(started);
  for (const page of [host, guest]) await page.waitForFunction(() => window.holdStill.game.mode === 'playing', null, { timeout: 120000 });
  for (const page of [host, guest]) {
    await page.evaluate(installDriver);
    await page.exposeFunction('__holdKey', async (down) => { if (down) await page.keyboard.down('KeyE'); else await page.keyboard.up('KeyE'); });
    await page.exposeFunction('__pressKey', async (code) => { await page.keyboard.press(code); });
    await page.evaluate(() => { window.driver.tap = async (code) => { await window.__pressKey(code); window.driver.step(2); await window.driver.sync(250); }; });
  }
  // Shorten the walk across large maps in co-op by placing the guest on both peers.
  // Interactions, holds and the final steps of movement games still use the real keyboard and network.
  await guest.exposeFunction('__relocate', async (spot) => {
    await guest.evaluate((p) => {
      const { game, coop, input } = window.holdStill;
      game.player.x = p.x; game.player.z = p.z;
      if (game.player.velocity) { game.player.velocity.x = 0; game.player.velocity.z = 0; }
      coop._sendPose(input.keys);
    }, spot);
    await new Promise((r) => setTimeout(r, 80));
    await host.evaluate((p) => {
      const remote = [...window.holdStill.coop.remotes.values()][0];
      remote.moveTo(p.x, p.z);
      remote.isStill = true;
      remote.sprinting = false;
    }, spot);
    await guest.evaluate(() => { const { coop, input } = window.holdStill; coop._sendPose(input.keys); });
  });
  // Host runs at 30 Hz in real time (not pressing E) while the guest works every station.
  await host.evaluate(() => { window.__hostTick = setInterval(() => window.driver.step(1), 33); });
  await guest.mouse.click(300, 200).catch(() => {});
  return { host, guest, errors };
}

async function coopPlay(browser, c, seenCoop) {
  const { host, guest, errors } = await coopSession(browser, c);
  try {
    const describe = (page) => page.evaluate(() => {
      const { game } = window.holdStill;
      return { map: game.level.map.id, seed: game.level.map.seed, gates: game.gates.runs.map((r) => r.station.id + ':' + r.id + '@' + r.station.cell) };
    });
    const hostMap = await describe(host), guestMap = await describe(guest);
    check('co-op ' + c.map + ' seed ' + c.seed + ': host and guest load the same map and floor gates', JSON.stringify(hostMap) === JSON.stringify(guestMap) && hostMap.seed === c.seed, { hostMap, guestMap });
    // Assign the mini games for this test case on both peers, so all eight are covered.
    await Promise.all([host, guest].map((page) => page.evaluate((seed) => {
      const { game } = window.holdStill;
      game.gates.start(seed);
      game.bindInteractables();
    }, c.seed)));
    const runs = await host.evaluate(() => window.holdStill.game.gates.runs.map((r) => r.id));
    const solvedByGuest = [];
    for (let i = 0; i < runs.length; i++) {
      if (seenCoop.has(runs[i]) && runs[i] !== c.id) {
        // Already verified this minigame in co-op on an earlier map; open it on host so guest can reach the next floor.
        await host.evaluate((idx) => { const { game, coop } = window.holdStill; game.gates.solve(game.gates.runs[idx]); coop.net.state(coop.buildSnapshot()); }, i);
        await guest.waitForFunction((idx) => window.holdStill.game.gates.runs[idx]?.solved === true, i, { timeout: 10000 });
        continue;
      }
      const res = await solveRun(guest, i);
      await guest.waitForTimeout(400);
      const hostState = await host.evaluate((idx) => { const g = window.holdStill.game, r = g.gates.runs[idx]; return { solved: r.solved, shutOpen: g.gates.shutFor(r.station).every((cell) => !g.level.blocksMovement(cell)), open: [...g.gates.openFloors], serves: r.station.serves.floor }; }, i);
      const guestState = await guest.evaluate((idx) => { const g = window.holdStill.game, r = g.gates.runs[idx]; return { solved: r.solved, shutOpen: g.gates.shutFor(r.station).every((cell) => !g.level.blocksMovement(cell)), open: [...g.gates.openFloors] }; }, i);
      const ok = hostState.solved && hostState.shutOpen && hostState.open.includes(hostState.serves) && guestState.solved && guestState.shutOpen;
      check(`co-op guest ${runs[i]} (${c.map} ${c.seed}) solved on host and floor ${hostState.serves} opens for both`, ok, { res, hostState, guestState });
      if (ok) { seenCoop.add(runs[i]); solvedByGuest.push(runs[i]); }
      if (!ok) break;
      // The guest walks across the opened connector toward the next floor.
      const crossed = await guest.evaluate(async (idx) => {
        const { game } = window.holdStill, run = game.gates.runs[idx];
        const { player, level } = game;
        const target = game.gates.runs[idx + 1];
        if (!target) {
          const floor = level.map.floors[run.station.serves.floor];
          const spot = level.map.miniGameStations.find((q) => q.floor === run.station.serves.floor);
          if (!floor || !spot) return { walked: false };
          var goal = level.at(...(await import('/src/maps/gen/floors.js')).fromFloor(level.map, { floor: spot.floor, cell: spot.cell }));
        } else var goal = level.at(...target.station.grid);
        const route = level.route(player.x, player.z, goal.x, goal.z);
        const gate = game.gates.shutFor(run.station);
        const at = route.findIndex((q) => gate.some((g) => g.row === q.row && g.col === q.col));
        if (at < 0) return { walked: route.length > 0, crossesShutCell: false, route: route.length };
        const before = route[Math.max(0, at - 2)];
        await window.driver.walk({ x: before.x, z: before.z });
        const after = route[Math.min(route.length - 1, at + 5)];
        const walked = await window.driver.walk({ x: after.x, z: after.z }, 600, { near: 0.8, real: true });
        return { walked: walked.there, crossesShutCell: true };
      }, i);
      check('co-op guest passes through the opened gate after ' + runs[i], !!crossed.walked, crossed);
    }
    check(`co-op ${c.id} no page errors`, !errors.length, errors.slice(0, 3));
    return solvedByGuest;
  } finally {
    await host.evaluate(() => clearInterval(window.__hostTick)).catch(() => {});
    await host.close(); await guest.close();
  }
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  if (WHICH === 'solo' || WHICH === 'all') {
    for (const c of CASES.filter((c) => !ONLY || ONLY.split(',').includes(c.id))) {
      const { page, errors } = await startSolo(browser, c);
      const runs = await page.evaluate(() => window.holdStill.game.gates.runs.map((r) => r.id));
      check(`solo ${c.map} seed ${c.seed} has ${c.id}`, runs.includes(c.id), runs);
      for (let i = 0; i < runs.length; i++) {
        const res = await solveRun(page, i);
        const ok = res.after.solved && res.after.shutOpen && res.after.open.includes(res.after.serves) && res.before.shutBlocked;
        check(`solo ${res.id} (${c.map} ${c.seed}) solved and floor ${res.after.serves} opens`, ok, res);
      }
      check(`solo ${c.id} no page errors`, !errors.length, errors.slice(0, 3));
      await page.close();
    }
  }
  if (WHICH === 'coop' || WHICH === 'all') {
    const seenCoop = new Set();
    const list = ONLY ? CASES.filter((c) => ONLY.split(',').includes(c.id)) : CASES;
    const queue = [...list];
    const workers = Array.from({ length: Math.min(Number(process.env.COOP_CONCURRENCY ?? 2), queue.length) }, async () => {
      while (queue.length) {
        const c = queue.shift();
        // Earlier floors are opened so the guest can play this case's game directly.
        const seen = new Set(CASES.map((x) => x.id).filter((id) => id !== c.id));
        const done = await coopPlay(browser, c, seen);
        if (done?.includes(c.id)) seenCoop.add(c.id);
      }
    });
    await Promise.all(workers);
    if (!ONLY) check('all 8 mini games verified by co-op guest', seenCoop.size === 8, [...seenCoop]);
  }
} finally {
  await browser.close();
  stop();
}
console.log(failures.length ? `${failures.length} failed: ${failures.join('; ')}` : 'All floor mini games can be finished.');
process.exit(failures.length ? 1 : 0);
