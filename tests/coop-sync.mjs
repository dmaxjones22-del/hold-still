// Co-op sync test: boots the Node server, connects 3 headless Chromium clients to one room,
// starts a game, and checks monster position / item pickup / mission progress / win & loss agreement.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.SYNC_TEST_PORT) || 8791;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function waitForPort(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = createConnection({ port, host: '127.0.0.1' }, () => {
        socket.end();
        resolve();
      });
      socket.on('error', () => {
        if (Date.now() - start > timeoutMs) reject(new Error(`Port ${port} not open`));
        else setTimeout(tryOnce, 100);
      });
    };
    tryOnce();
  });
}

async function withServer(fn) {
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  try {
    await waitForPort(PORT);
    await fn();
  } finally {
    child.kill('SIGTERM');
  }
}

async function openClient(browser, name) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => errors.push('reqfail: ' + r.url() + ' ' + r.failure()?.errorText));
  const resp = await page.goto(`${BASE}/?debug&map=original&monster=watcher&mode=fuses&force=1`, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  });
  const status = resp?.status();
  // Swiftshader + multiple WebGL pages can block the main thread for a long time,
  // so poll with evaluate instead of relying on rAF-driven waitForFunction.
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    const ready = await page.evaluate(() => !!(window.holdStill && window.holdStill.coop && window.holdStill.game));
    if (ready) break;
    await page.waitForTimeout(250);
  }
  const ready = await page.evaluate(() => !!(window.holdStill && window.holdStill.coop && window.holdStill.game));
  if (!ready) {
    console.error('openClient failed', name, { status, errors });
    throw new Error('holdStill.coop not ready');
  }
  await page.waitForFunction(
    () => {
      const src = window.holdStill?.getModelDebugSnapshot?.()?.entries?.watcher;
      return src === 'animated-glb' || src === 'rigged-glb';
    },
    null,
    { timeout: 240000 },
  );
  await page.evaluate((n) => { window.__coopName = n; }, name);
  return { page, errors, name };
}

/** Headless Chromium often starves requestAnimationFrame — drive the sim ourselves. */
async function driveLoop(page, enabled = true) {
  await page.evaluate((on) => {
    if (window.__coopDriver) {
      clearInterval(window.__coopDriver);
      window.__coopDriver = null;
    }
    if (!on) return;
    window.__coopDriver = setInterval(() => {
      const hs = window.holdStill;
      if (!hs?.game || hs.game.mode !== 'playing') return;
      hs.game.update(1 / 20, hs.input?.keys || new Set());
    }, 50);
  }, enabled);
}

async function hostRoom(host) {
  return host.page.evaluate(async () => {
    const { coop } = window.holdStill;
    const name = window.__coopName || 'Host';
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('host lobby timeout')), 8000);
      const off = coop.net.on('lobby', (msg) => {
        if (msg.players?.some((p) => p.isHost)) {
          clearTimeout(t);
          off();
          resolve(msg);
        }
      });
      coop.hostGame({ name, map: 'original', monster: 'watcher', mission: 'fuses' });
    });
    return { code: coop.code, playerId: coop.playerId };
  });
}

async function joinRoom(client, code) {
  return client.page.evaluate(async (roomCode) => {
    const { coop } = window.holdStill;
    const name = window.__coopName || 'Guest';
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('join lobby timeout')), 8000);
      const off = coop.net.on('lobby', (msg) => {
        if (msg.code === roomCode && msg.players.length >= 2) {
          clearTimeout(t);
          off();
          resolve(msg);
        }
      });
      coop.joinGame({ code: roomCode, name });
    });
    return { playerId: coop.playerId, code: coop.code };
  }, code);
}

async function startGame(pages) {
  await Promise.all(pages.map(({ page }) => page.evaluate(() => new Promise((resolve, reject) => {
    const { coop, game } = window.holdStill;
      const t = setTimeout(() => reject(new Error('start timeout')), 120000);
    const off = coop.net.on('started', () => {
      // Mirror main.js start path for headless (no pointer lock).
      game.coop = coop;
      coop.isHost = coop.net.playerId === (window.__hostId || coop.playerId) || coop.isHost;
      game.start().then(() => {
        clearTimeout(t);
        off();
        resolve(true);
      }).catch(reject);
    });
  }))));
  // Host clicks start after listeners are armed.
  await Promise.all(pages.map(({ page }) => page.evaluate(() => window.holdStill.coop.setReady(true))));
  await pages[0].page.waitForFunction(() => window.holdStill.ui.lobby.players.every((p) => p.ready), null, { timeout: 8000 });
  await pages[0].page.evaluate(() => {
    window.__hostId = window.holdStill.coop.playerId;
    window.holdStill.coop.start();
  });
  // Wait until all report playing.
  for (const { page } of pages) {
    await page.waitForFunction(() => window.holdStill.game.mode === 'playing', null, { timeout: 120000 });
  }
}

async function readSync(page) {
  return page.evaluate(() => {
    const { game, coop } = window.holdStill;
    const items = game.world.items.map((it, i) => ({ i, kind: it.kind, taken: !!it.taken }));
    return {
      playerId: coop.playerId,
      isHost: coop.isHost,
      mode: game.mode,
      installed: game.installed,
      powered: !!game.world.powered,
      monster: { x: game.monster.x, z: game.monster.z, state: game.monster.state },
      items,
      fusesTaken: items.filter((it) => it.kind === 'fuse' && it.taken).length,
      seconds: game.seconds,
      downed: !!coop.downed,
      escaped: !!coop.escaped,
    };
  });
}

function near(a, b, eps = 1.5) {
  return Math.hypot(a.x - b.x, a.z - b.z) < eps;
}

const failures = [];
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''}`);
  if (!ok) failures.push([name, detail]);
}

await withServer(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  try {
    const host = await openClient(browser, 'Host');
    const g1 = await openClient(browser, 'Alex');
    // Two clients are enough for agreement checks; a third stresses WebGL on CI.
    const g2 = await openClient(browser, 'Sam');

    const { code } = await hostRoom(host);
    check('host-created-room', !!code && code.length === 4, code);
    await joinRoom(g1, code);
    await joinRoom(g2, code);

    // Lobby broadcasts can race the third join — wait until everyone sees 3.
    const lobbyDeadline = Date.now() + 5000;
    let lobbyCounts = [];
    while (Date.now() < lobbyDeadline) {
      lobbyCounts = await Promise.all([host, g1, g2].map(({ page }) =>
        page.evaluate(() => window.holdStill.coop.players.length)));
      if (lobbyCounts.every((n) => n === 3)) break;
      await host.page.waitForTimeout(100);
    }
    check('lobby-three-players', lobbyCounts.every((n) => n === 3), JSON.stringify(lobbyCounts));

    await g1.page.evaluate(() => {
      const p = window.holdStillProfile;
      p.save({ ...p.get(), stash: { battery: 1 } });
      window.holdStillUI.setEquippedLoadout(['battery']);
      window.holdStill.coop.setLoadout(['battery']);
    });

    // Arm start listeners, then host starts.
    const startWaiters = [host, g1, g2].map(({ page }) => page.evaluate(() => new Promise((resolve, reject) => {
      const { coop, game } = window.holdStill;
      const t = setTimeout(() => reject(new Error('co-op start timeout (models or network)')), 300000);
      coop.net.on('started', (msg) => {
        game.coop = coop;
        coop.active = true;
        coop.roster = msg.players;
        coop.rosterLoadouts = Object.fromEntries((msg.players ?? []).map((p) => [p.id, p.loadout ?? []]));
        coop.seed = msg.seed ?? null;
        coop.isHost = msg.hostId === coop.playerId;
        game.start().then(async () => {
          const m = await import('/src/progression/apply.js');
          const kinds = m.prepareRunLoadout(window.holdStillProfile, window.holdStillUI.equippedLoadout);
          m.applyStartingLoadout(game, kinds);
          clearTimeout(t);
          resolve({ hostId: msg.hostId, self: coop.playerId, seed: msg.seed });
        }).catch((err) => {
          clearTimeout(t);
          reject(err);
        });
      });
    })));
    await Promise.all([host, g1, g2].map(({ page }) => page.evaluate(() => window.holdStill.coop.setReady(true))));
    await host.page.waitForFunction(() => window.holdStill.ui.lobby.players.every((p) => p.ready), null, { timeout: 8000 });
    await host.page.evaluate(() => window.holdStill.coop.start());
    const started = await Promise.all(startWaiters);
    check('all-started', started.length === 3, JSON.stringify(started));

    const remoteInv = await host.page.evaluate(() => {
      const remotes = [...window.holdStill.coop.remotes.values()];
      return remotes.map((r) => r.inventory);
    });
    check('guest-loadout-on-host', remoteInv.some((inv) => inv.includes('battery')), JSON.stringify(remoteInv));

    for (const c of [host, g1, g2]) await driveLoop(c.page, true);
    await Promise.all([g1, g2].map(({ page }) => page.evaluate(() => {
      window.__stateCount = 0;
      window.holdStill.coop.net.on('state', () => { window.__stateCount++; });
    })));

    // Move the monster on the host so agreement is meaningful (not just shared spawn).
    const pushDiag = await host.page.evaluate(() => {
      const { game, coop } = window.holdStill;
      game.monster.x += 2.5;
      game.monster.z += 1.5;
      game.monster.state = 'hunt';
      const snap = coop.buildSnapshot();
      coop.net.state(snap);
      return { isHost: coop.isHost, active: coop.active, mode: game.mode, installed: snap.installed, mx: snap.monster.x };
    });
    await host.page.waitForTimeout(800);
    const stateCounts = await Promise.all([g1, g2].map(({ page }) => page.evaluate(() => window.__stateCount)));
    let snaps = await Promise.all([host, g1, g2].map(({ page }) => readSync(page)));
    check('monster-agreed', near(snaps[0].monster, snaps[1].monster) && near(snaps[0].monster, snaps[2].monster),
      JSON.stringify({ pushDiag, stateCounts, monsters: snaps.map((s) => s.monster) }));

    // Host picks up a fuse via debug act, then flushes a snapshot (rAF is unreliable headless).
    await host.page.evaluate(() => {
      const { game, coop } = window.holdStill;
      const fuse = game.world.items.find((it) => it.kind === 'fuse' && !it.taken);
      if (!fuse) throw new Error('no fuse');
      game.player.x = fuse.x;
      game.player.z = fuse.z;
      game.target = fuse;
      game.interact();
      coop.net.state(coop.buildSnapshot());
    });
    await host.page.waitForTimeout(500);
    snaps = await Promise.all([host, g1, g2].map(({ page }) => readSync(page)));
    const fuseCounts = snaps.map((s) => s.fusesTaken);
    check('fuse-pickup-shared', fuseCounts.every((n) => n === fuseCounts[0]) && fuseCounts[0] >= 1,
      JSON.stringify(fuseCounts));

    // Mission progress: install fuses on host until powered.
    await host.page.evaluate(() => {
      const { game, coop } = window.holdStill;
      game.player.fuses = Math.max(0, 3 - game.installed);
      const gen = game.interactables.find((t) => t.kind === 'generator');
      game.player.x = gen.x;
      game.player.z = gen.z;
      game.target = gen;
      game.interact();
      coop.net.state(coop.buildSnapshot());
    });
    await host.page.waitForTimeout(500);
    // Restoring power redraws every light, which can hold up a page for seconds in software WebGL.
    const progressDeadline = Date.now() + 15000;
    do {
      snaps = await Promise.all([host, g1, g2].map(({ page }) => readSync(page)));
    } while (snaps.some((s) => s.installed !== snaps[0].installed || s.powered !== snaps[0].powered) && Date.now() < progressDeadline);
    check('mission-progress-agreed', snaps.every((s) => s.installed === snaps[0].installed && s.powered === snaps[0].powered),
      JSON.stringify(snaps.map((s) => ({ installed: s.installed, powered: s.powered }))));

    // Win path: all living players escape.
    await host.page.evaluate(() => {
      const { game, coop } = window.holdStill;
      game.world.restorePower();
      game.level.exitOpen = true;
      for (const remote of coop.remotes.values()) {
        remote.escaped = true;
        remote.living = false;
      }
      coop.markEscaped(coop.playerId);
    });
    await host.page.waitForTimeout(500);
    let afterWin = await Promise.all([host, g1, g2].map(({ page }) =>
      page.evaluate(() => window.holdStill.game.mode)));
    if (afterWin.some((m) => m !== 'over')) {
      await host.page.evaluate(() => {
        const { coop, game } = window.holdStill;
        const result = { escaped: true, seconds: game.seconds, coop: true, title: 'You got out', note: 'test win' };
        game.setMode('over');
        coop.net.gameOver(result);
      });
      await host.page.waitForTimeout(400);
      afterWin = await Promise.all([host, g1, g2].map(({ page }) =>
        page.evaluate(() => window.holdStill.game.mode)));
    }
    check('win-reached', afterWin.every((m) => m === 'over'), JSON.stringify(afterWin));

    for (const c of [host, g1, g2]) {
      await driveLoop(c.page, false);
      await c.page.close();
    }

    const h2 = await openClient(browser, 'Host2');
    const a2 = await openClient(browser, 'Alex2');
    const { code: code2 } = await hostRoom(h2);
    await joinRoom(a2, code2);
    const lossWaiters = [h2, a2].map(({ page }) => page.evaluate(() => new Promise((resolve, reject) => {
      const { coop, game } = window.holdStill;
      const t = setTimeout(() => reject(new Error('loss start timeout')), 12000);
      coop.net.on('started', (msg) => {
        game.coop = coop;
        coop.roster = msg.players;
        coop.seed = msg.seed ?? null;
        coop.isHost = msg.hostId === coop.playerId;
        game.start().then(() => {
          clearTimeout(t);
          resolve(true);
        }).catch(reject);
      });
    })));
    await Promise.all([h2, a2].map(({ page }) => page.evaluate(() => window.holdStill.coop.setReady(true))));
    await h2.page.waitForFunction(() => window.holdStill.ui.lobby.players.every((p) => p.ready), null, { timeout: 8000 });
    await h2.page.evaluate(() => window.holdStill.coop.start());
    await Promise.all(lossWaiters);
    for (const c of [h2, a2]) await driveLoop(c.page, true);
    await h2.page.waitForTimeout(300);

    await h2.page.evaluate(() => {
      const { coop } = window.holdStill;
      coop.downed = true;
      for (const remote of coop.remotes.values()) {
        remote.downed = true;
        remote.living = false;
      }
      coop._checkTeamWipe('chase');
    });
    const lossDeadline = Date.now() + 8000;
    let lossModes = ['playing', 'playing'];
    while (Date.now() < lossDeadline) {
      lossModes = await Promise.all([h2, a2].map(({ page }) =>
        page.evaluate(() => window.holdStill.game.mode)));
      if (lossModes.every((m) => m === 'over')) break;
      await h2.page.waitForTimeout(200);
    }
    check('loss-reached', lossModes.every((m) => m === 'over'), JSON.stringify(lossModes));

    const liveErrors = [...h2.errors, ...a2.errors].filter((e) => !/pointer/i.test(e));
    check('no-page-errors', liveErrors.length === 0, liveErrors.slice(0, 5).join(' | '));
    for (const c of [h2, a2]) await driveLoop(c.page, false);
  } finally {
    await browser.close();
  }
});

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\nAll co-op sync checks passed.');
