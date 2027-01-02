// Plays every floor-gate mini game through the real controls (keyboard E / F / C, walking with W) in a browser,
// solo and as the co-op guest, and checks that the next floor actually opens.
// Usage: node tests/floor-minigames-play.mjs [solo|coop|all]
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const WHICH = process.argv[2] ?? 'all';
const { base: BASE, stop } = await startGameServer({ port: envPort('FLOOR_MINIGAME_PORT') });
const failures = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`); if (!ok) failures.push(name); };

// One seed per mini game (school unless noted), so every floor gate of that kind is played.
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
  // In co-op the other peer is stepped by the test between calls, so each step here is one frame of this page.
  D.step = (n = 1) => { for (let i = 0; i < n; i++) game.update(1 / 30, keys); };
  D.down = (code) => { if (!keys.has(code)) { keys.add(code); } };
  D.up = (code) => keys.delete(code);

  D.face = (x, z) => { const p = game.player; p.yaw = Math.atan2(-(x - p.x), -(z - p.z)); p.pitch = 0; };
  D.standNear = (t, gap = 1.0) => {
    const { level, player } = game;
    const offs = [];
    for (const r of [gap, 0.6, 1.4]) for (let a = 0; a < 16; a++) offs.push([Math.cos((a * Math.PI) / 8) * r, Math.sin((a * Math.PI) / 8) * r]);
    for (const [dx, dz] of offs) {
      const x = t.x + dx, z = t.z + dz, cell = level.cellAt(x, z);
      if (!cell || level.blocksMovement(cell) || level.isInsideSolid(x, z)) continue;
      if (!level.canSee(x, z, t.x, t.z)) continue;
      player.x = x; player.z = z; D.face(t.x, t.z); D.step(2);
      if (game.target && game.target.kind === 'minigame' && Math.hypot(game.target.x - t.x, game.target.z - t.z) < 0.01) return true;
    }
    // fall back: closest spot, facing it
    player.x = t.x + gap; player.z = t.z; D.face(t.x, t.z); D.step(2);
    return game.target?.kind === 'minigame';
  };
  D.walk = (goal, limit = 900, opts = {}) => {
    const { player, level } = game; let path = [];
    for (let t = 0; t < limit; t++) {
      if (Math.hypot(goal.x - player.x, goal.z - player.z) < (opts.near ?? 0.6)) { keys.delete('KeyW'); keys.delete('ShiftLeft'); return { there: true }; }
      if (!path.length) path = level.findPath(player.x, player.z, goal.x, goal.z);
      const next = path[0] ?? goal;
      if (Math.hypot(next.x - player.x, next.z - player.z) < 0.35 && path.length) { path.shift(); continue; }
      D.face(next.x, next.z);
      keys.add('KeyW'); if (opts.sprint) keys.add('ShiftLeft'); else keys.delete('ShiftLeft');
      if (opts.breath) keys.add('HoldBreath'); else keys.delete('HoldBreath');
      const storey = level.storeyOf(player.x);
      game.update(1 / 30, keys);
      if (level.storeyOf(player.x) !== storey) path = [];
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
  await page.exposeFunction('__pressKey', async (code) => { await page.keyboard.press(code); });
  await page.evaluate(installDriver);
  await page.evaluate(() => { window.driver.tap = async (code) => { await window.__pressKey(code); window.driver.step(2); }; });
  return { page, errors };
}

// Solve one run (by index in gates.runs) as the local player, using only keys and walking.
async function solveRun(page, runIndex) {
  return page.evaluate(async (ri) => {
    const { game } = window.holdStill, D = window.driver, { player, level } = game;
    const run = game.gates.runs[ri];
    const pieces = () => game.gates.interactables().filter((t) => t.run === run);
    const station = () => pieces().find((t) => t.role === 'station');
    const shut = () => game.gates.shutFor(run.station);
    const before = { shutBlocked: shut().every((c) => level.blocksMovement(c)), shutCount: shut().length, open: [...game.gates.openFloors] };
    const notes = [];
    const targetIs = (role) => game.target?.kind === 'minigame' && game.target.role === role;
    const id = run.id;
    if (id === 'crankLift' || id === 'barricade') {
      const ok = D.standNear(station());
      notes.push({ targeted: ok, prompt: D.prompt() });
      D.down('KeyE');
      for (let i = 0; i < 30 * 20 && !run.solved; i++) D.step(1);
      D.up('KeyE'); D.step(1);
    } else if (id === 'wallCode') {
      for (const mark of run.state.marks) {
        if (player.flashlightOn) await D.tap('KeyF');
        D.walk({ x: mark.x, z: mark.z }, 1500, { near: 1.2 });
        if (!player.flashlightOn) await D.tap('KeyF');
        for (let i = 0; i < 15; i++) D.step(1);
      }
      notes.push({ seen: run.state.marks.map((m) => m.seen), flashlight: player.flashlightOn });
      const ok = D.standNear(station());
      notes.push({ targeted: ok, prompt: D.prompt() });
      // Press E: the first three presses put up 1, 1, 1; then each press raises one digit in turn.
      for (let i = 0; i < 3 && !run.solved; i++) await D.tap('KeyE');
      for (let guard = 0; guard < 40 && !run.solved; guard++) await D.tap('KeyE');
      notes.push({ entered: [...run.state.entered], code: [...run.state.code] });
    } else if (id === 'chimes') {
      // Work the order out like a player: keep the bells that worked, replay them after a wrong ring, try the next one.
      const bells = pieces().filter((t) => t.role === 'bell');
      const ring = async (bell) => {
        D.walk({ x: bell.x, z: bell.z }, 900, { near: 1.3 });
        D.standNear(bell, 1.0);
        if (!targetIs('bell')) { notes.push({ missBell: bell.slot, target: game.target?.kind ?? null }); return false; }
        await D.tap('KeyE');
        return true;
      };
      const known = [];
      let tries = 0;
      while (!run.solved && tries < 40) {
        let found = false;
        for (const bell of bells) {
          if (known.includes(bell.slot)) continue;
          tries++;
          let ok = true;
          for (const slot of (run.state.step === 0 ? known : [])) { const b4 = run.state.step; await ring(bells.find((b) => b.slot === slot)); notes.push({ replay: slot, b4, after: run.state.step, target: game.target?.role, tslot: game.target?.slot }); if (run.state.step === 0 && !run.solved) ok = false; }
          if (!ok) { notes.push({ replayFailed: [...known] }); break; }
          await ring(bell);
          if (run.solved || run.state.step === known.length + 1) { known.push(bell.slot); found = true; break; }
        }
        if (!found) { notes.push({ stuck: [...known] }); break; }
      }
      notes.push({ known, order: [...run.state.order], tries });
    } else if (id === 'carryFlame') {
      const source = pieces().find((t) => t.role === 'source');
      for (let n = 0; n < 3 && !run.solved; n++) {
        D.walk({ x: source.x, z: source.z }, 900, { near: 1.3 });
        D.standNear(source, 1.0);
        notes.push({ sourceTarget: game.target?.role ?? game.target?.kind ?? null });
        await D.tap('KeyE');
        if (!run.state.carrying) { notes.push({ noFlame: n }); break; }
        const next = pieces().find((t) => t.role === 'brazier' && !run.state.braziers[t.slot].lit);
        if (!next) break;
        D.walk({ x: next.x, z: next.z }, 1200, { near: 1.3 });
        D.standNear(next, 1.0);
        notes.push({ brazierTarget: game.target?.role ?? null, carrying: run.state.carrying });
        await D.tap('KeyE');
      }
      notes.push({ lit: run.state.braziers.map((b) => b.lit) });
    } else if (id === 'twoPlates') {
      const crate = pieces().find((t) => t.role === 'crate');
      D.walk({ x: crate.x, z: crate.z }, 1200, { near: 1.3 });
      D.standNear(crate, 1.0);
      notes.push({ crateTarget: game.target?.role ?? null, prompt: D.prompt() });
      await D.tap('KeyE');
      const [p0, p1] = run.state.plates;
      notes.push({ crateOnPlate0: Math.hypot(run.state.crate.x - p0.x, run.state.crate.z - p0.z) < 0.1 });
      D.walk({ x: p1.x, z: p1.z }, 1500, { near: 0.4 });
      for (let i = 0; i < 30 * 5 && !run.solved; i++) D.step(1);
      notes.push({ held: run.state.held, onPlate: Math.hypot(player.x - p1.x, player.z - p1.z) });
    } else if (id === 'redLight') {
      game.gates.laneOf(run.state);
      const { start, end } = run.state;
      // Go to the start of the lane, then cross, stopping whenever it turns round.
      D.walk({ x: start.x, z: start.z }, 1500, { near: 0.8 });
      const goal = { x: end.x, z: end.z };
      let path = [], caught = 0, lastPos = { x: player.x, z: player.z };
      for (let t = 0; t < 30 * 120 && !run.state.crossed; t++) {
        const facing = run.state.facing || run.state.tell > 0;
        if (facing) { D.step(1); continue; }
        if (!path.length) path = level.findPath(player.x, player.z, goal.x, goal.z);
        const next = path[0] ?? goal;
        if (Math.hypot(next.x - player.x, next.z - player.z) < 0.35 && path.length) { path.shift(); continue; }
        D.face(next.x, next.z);
        window.holdStill.input.keys.add('KeyW');
        const storey = level.storeyOf(player.x);
        D.step(1);
        window.holdStill.input.keys.delete('KeyW');
        if (level.storeyOf(player.x) !== storey) path = [];
        if (Math.hypot(player.x - start.x, player.z - start.z) < 0.3 && Math.hypot(lastPos.x - start.x, lastPos.z - start.z) > 1.5) { caught++; path = []; }
        lastPos = { x: player.x, z: player.z };
        if (Math.hypot(goal.x - player.x, goal.z - player.z) < 0.8) { D.step(3); if (!run.state.crossed) notes.push({ atEndNotCrossed: true }); break; }
      }
      notes.push({ crossed: run.state.crossed, caught });
    } else if (id === 'gasStairwell') {
      const endCell = level.at(...run.station.lane.end.grid);
      const r = D.walk({ x: endCell.x, z: endCell.z }, 3000, { near: 1.0, breath: true, until: () => run.state.reached });
      D.step(3);
      notes.push({ walk: r, reached: run.state.reached, lungs: player.lungs, health: player.health });
    }
    D.step(2);
    const after = { solved: run.solved, shutOpen: shut().every((c) => !level.blocksMovement(c)), open: [...game.gates.openFloors], serves: run.station.serves.floor };
    return { id, before, after, notes };
  }, runIndex);
}


// ---------------------------------------------------------------- co-op: the guest does every mini game
async function coopSession(browser, c) {
  const open = async () => {
    const page = await (await browser.newContext()).newPage();
    await page.goto(`${BASE}/?debug&map=${c.map}&monster=watcher&mode=fuses&force=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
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
    await page.exposeFunction('__pressKey', async (code) => { await page.keyboard.press(code); });
    await page.evaluate(() => { window.driver.tap = async (code) => { await window.__pressKey(code); window.driver.step(2); }; });
  }
  await guest.mouse.click(300, 200).catch(() => {});
  return { host, guest, errors };
}

/** Runs a guest-side action while both peers keep stepping, so poses and requests keep flowing. */
async function withPump(host, guest, fn) {
  let done = false;
  const pump = (async () => {
    while (!done) {
      await host.evaluate(() => window.driver.step(1)).catch(() => {});
      await guest.evaluate(() => window.driver.step(1)).catch(() => {});
      await new Promise((r) => setTimeout(r, 5));
    }
  })();
  try { return await fn(); } finally { done = true; await pump; }
}

async function coopPlay(browser, c) {
  const { host, guest, errors } = await coopSession(browser, c);
  try {
    const runs = await host.evaluate(() => window.holdStill.game.gates.runs.map((r) => r.id));
    // Put the host somewhere harmless and open earlier gates so the guest can reach this one.
    for (let i = 0; i < runs.length; i++) {
      const res = await withPump(host, guest, () => solveRun(guest, i));
      // let snapshots reach the guest
      await withPump(host, guest, async () => { await guest.waitForTimeout(1500); });
      const hostState = await host.evaluate((i) => { const g = window.holdStill.game, r = g.gates.runs[i]; return { solved: r.solved, shutOpen: g.gates.shutFor(r.station).every((c) => !g.level.blocksMovement(c)), open: [...g.gates.openFloors], serves: r.station.serves.floor }; }, i);
      const guestState = await guest.evaluate((i) => { const g = window.holdStill.game, r = g.gates.runs[i]; return { solved: r.solved, shutOpen: g.gates.shutFor(r.station).every((c) => !g.level.blocksMovement(c)), open: [...g.gates.openFloors] }; }, i);
      const ok = hostState.solved && hostState.shutOpen && hostState.open.includes(hostState.serves) && guestState.solved && guestState.shutOpen;
      check(`co-op guest ${runs[i]} (${c.map}) solved on host and floor ${hostState.serves} opens for both`, ok, { res, hostState, guestState });
    }
    check(`co-op ${c.map} no page errors`, !errors.length, errors.slice(0, 3));
  } finally {
    await host.close(); await guest.close();
  }
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  if (WHICH === 'solo' || WHICH === 'all') {
    for (const c of CASES) {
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
    for (const c of CASES) await coopPlay(browser, c);
  }
} finally {
  await browser.close();
  stop();
}
console.log(failures.length ? `${failures.length} failed: ${failures.join('; ')}` : 'All floor mini games can be finished.');
process.exit(failures.length ? 1 : 0);
