// Every newer threat forced on, seen and left to kill, and every newer item used, in a real browser on the real renderer.
// Usage: node tests/new-threats-smoke.mjs   (THREAT_SHOTS=folder also saves screenshots and videos; THREAT_TEST_PORT changes
// the port; ONLY=rot,items runs part of it)
import { spawn } from 'node:child_process';
import { mkdirSync, renameSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = Number(process.env.THREAT_TEST_PORT) || 18096;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.THREAT_SHOTS;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const MAINS = ['wraith', 'mourner', 'cold', 'inquisitor', 'sleeper', 'rot'];
const STRAYS = ['caller', 'reflection', 'illusioner'];
const SIZE = { width: 1280, height: 720 };
const only = process.env.ONLY?.split(',');
const wanted = (name) => !only || only.includes(name);

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}

/** Runs in the page: a hand on the clock, and a few ways of setting up a scene. */
function install() {
  const { game, renderer, post } = window.holdStill;
  renderer.setAnimationLoop(null);
  const label = Object.assign(document.createElement('div'), { id: 'smoke-label' });
  label.style.cssText = 'position:fixed;left:18px;top:14px;z-index:99999;font:600 18px sans-serif;color:#fff;background:#000a;padding:6px 12px;border-radius:6px;pointer-events:none';
  document.body.append(label);
  window.caption = (text) => { label.textContent = text; };
  window.keys = new Set();
  window.run = (seconds) => { for (let t = 0; t < seconds; t += 0.02) game.update(0.02, keys); };
  window.draw = () => post.render(game.scene, game.camera, game.time, game.look);
  window.far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  window.face = (who, at) => { who.yaw = Math.atan2(who.x - at.x, who.z - at.z); };
  window.stand = (x, z) => Object.assign(game.player, { x, z, velocity: { x: 0, z: 0 }, pitch: -0.05, flashlightOn: true, battery: 1 });
  /** Two spots this far apart with nothing between them and room round both. */
  window.clearing = (min, max) => {
    const { level } = game;
    const open = level.floor.filter((c) => c.char === '.' && !level.lockers.some((l) => far(l, c) < 2));
    for (const a of open) {
      const b = open.find((c) => far(a, c) >= min && far(a, c) <= max && level.canWalk(a.x, a.z, c.x, c.z, 0.5));
      if (b) return [a, b];
    }
    return null;
  };
}

const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, DATABASE_URL: '', PORT: String(PORT) }, stdio: 'ignore' });
let browser;

async function openGame(query, name) {
  const context = await browser.newContext({ viewport: SIZE, ...(SHOTS ? { recordVideo: { dir: `${SHOTS}/raw`, size: SIZE } } : {}) });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text()); });
  await page.goto(`${BASE}/play/?debug&${query}`);
  await page.waitForFunction(() => window.holdStill?.ui.screen === 'menu', null, { timeout: 90_000 });
  await page.click('[data-action="play"]');
  await page.click('[data-action="freeplay"]');
  await page.click('[data-action="start-solo"]');
  await page.waitForFunction(() => window.holdStill.ui.screen === 'hud' && window.holdStill.game.mode === 'playing', null, { timeout: 180_000 });
  await page.evaluate(install);
  await page.evaluate(() => run(1));
  return {
    page,
    errors,
    async shoot(shot) {
      await page.evaluate(() => draw());
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${shot}.png` });
    },
    /** Plays on screen, a drawn frame every tenth of a second. */
    async play(seconds) {
      for (let t = 0; t < seconds; t += 0.1) await page.evaluate(() => { if (window.holdStill.game.mode !== 'over') run(0.1); draw(); });
    },
    async close() {
      const video = page.video();
      await context.close();
      if (video && SHOTS) renameSync(await video.path(), `${SHOTS}/raw/${name}.webm`);
    },
  };
}

const POSE = {
  wraith: { state: 'fly', gap: [4, 5], speed: 5 },
  mourner: { state: 'sniff', gap: [3, 4] },
  cold: { state: 'chase', gap: [3, 4], speed: 1.5 },
  inquisitor: { state: 'walk', gap: [3, 4], speed: 2.2 },
  sleeper: { state: 'asleep', gap: [3, 4] },
  caller: { state: 'call', gap: [3, 4] },
  reflection: { state: 'chase', gap: [2.5, 4], speed: 2 },
  illusioner: { state: 'wander', gap: [3, 4], speed: 1.5 },
};

/** The Stray's own scenery, close up. */
async function shootScenery(kind, { page, shoot }) {
  if (kind === 'reflection') {
    for (const [i, look] of ['mirror', 'window', 'puddle'].entries()) {
      await page.evaluate((i) => {
        const { player, level } = window.holdStill.game;
        const surface = threat.surfaces[i];
        const { front, dx, dz } = surface;
        const back = [1.8, 1].map((d) => ({ x: front.x - dx * d, z: front.z - dz * d })).find((s) => level.canWalk(front.x, front.z, s.x, s.z, 0.3)) ?? front;
        stand(back.x, back.z);
        face(player, { x: front.x + dx, z: front.z + dz });
        player.pitch = surface.look === 'puddle' ? -0.6 : 0;
        Object.assign(threat, { visible: false, behind: surface, meter: 0.8 });
        threat.enter('lurk');
        run(0.2);
      }, i);
      await shoot(`glass-${look}`);
    }
    return;
  }
  await page.evaluate(() => {
    const { game } = window.holdStill;
    const { player, level, world } = game;
    const solid = (c, dr, dc) => level.blocksMovement(level.at(c.row + dr, c.col + dc));
    const spot = level.floor.find((c) => c.char === '.' && level.at(c.row - 1, c.col)?.char === '#' && level.at(c.row - 1, c.col + 1)?.char === '#' && level.at(c.row - 1, c.col - 1)?.char === '#'
      && !solid(c, 0, 1) && !solid(c, 0, -1) && !solid(c, 1, 0) && !solid(c, 2, 0) && !solid(c, 1, 1) && !solid(c, 1, -1));
    const real = world.items.find((item) => item.kind !== 'fuse').kind;
    const wall = spot.z - 0.97;
    threat.model.root.visible = false;
    Object.assign(threat, { x: 1, z: 1, visible: false });
    threat.props = [
      { id: 901, kind: 'door', x: spot.x, z: wall, yaw: 0 },
      { id: 902, kind: 'vent', x: spot.x - 2, z: wall, yaw: 0 },
      { id: 903, kind: 'mate', item: 'Sam', x: spot.x + 1.3, z: spot.z, yaw: 0 },
      { id: 904, kind: 'item', item: real, x: spot.x - 0.6, z: spot.z + 0.8, yaw: 0 },
      { id: 905, kind: 'fuse', x: spot.x + 0.3, z: spot.z + 0.8, yaw: 0 },
    ];
    stand(spot.x, spot.z + 3.2);
    player.yaw = 0;
    player.pitch = -0.2;
    run(0.3);
  });
  await shoot('fakes');
  await page.evaluate(() => { threat.showFor = 5; run(0.3); });
  await shoot('fakes-in-the-mirror');
  await page.evaluate(() => {
    const { game } = window.holdStill;
    const { level } = game;
    const solid = (c, dr, dc) => level.blocksMovement(level.at(c.row + dr, c.col + dc));
    const door = level.floor.find((c) => c.char === '.' && solid(c, 0, 1) && solid(c, 0, -1) && !solid(c, 1, 0) && !solid(c, -1, 0) && !solid(c, 2, 0) && !solid(c, 3, 0));
    threat.showFor = 0;
    threat.props = [];
    stand(door.x, door.z + 4.5);
    game.player.yaw = 0;
    run(0.3);
    window.doorway = door;
  });
  await shoot('doorway-real');
  await page.evaluate(() => { threat.props = [{ id: 906, kind: 'wall', x: doorway.x, z: doorway.z, yaw: 0 }]; run(0.3); });
  await shoot('doorway-hidden');
  const through = await page.evaluate(() => {
    const { player } = window.holdStill.game;
    keys.add('KeyW');
    run(4);
    keys.clear();
    return { z: player.z, door: doorway.z };
  });
  check('illusioner: a painted-over doorway can be walked through', through.z < through.door, through);
  await page.evaluate(() => { threat.props = []; });
}

async function tryThreat(kind) {
  const stray = STRAYS.includes(kind);
  const game = await openGame(stray ? `monster=watcher&wildcard=${kind}` : `monster=${kind}&wildcard=off`, kind);
  const { page, errors, shoot, play } = game;
  const loaded = await page.evaluate(({ kind, stray }) => {
    const { game } = window.holdStill;
    window.threat = stray ? game.wildcards.find((w) => w.kind === kind) : game.monster;
    if (stray) {
      Object.assign(game.monster, { update() {}, updateParty: null, x: 1, z: 1 });
      game.monster.model.root.visible = false;
    }
    caption(kind);
    return { kind: threat?.kind, animated: !!threat?.model?.usesAnimated };
  }, { kind, stray });
  check(`${kind}: is in the game`, loaded.kind === kind && (kind === 'rot' || loaded.animated), loaded);

  await page.evaluate(({ kind, pose }) => {
    const { game } = window.holdStill;
    const { player } = game;
    if (kind === 'rot') {
      for (let t = 0; t < 150; t += 0.1) threat.update(0.1, { ...player, x: -99, z: -99 }, []);
      const cells = [...threat.cells.keys()];
      const spots = game.level.floor.filter((c) => !threat.cells.has(c) && cells.some((r) => far(r, c) > 2 && far(r, c) < 4.5 && game.level.canWalk(c.x, c.z, r.x, r.z, 0.3)));
      const count = (c) => cells.filter((r) => far(r, c) < 9 && game.level.canSee(c.x, c.z, r.x, r.z)).length;
      const spot = spots.sort((a, b) => count(b) - count(a))[0];
      const seen = cells.filter((r) => far(r, spot) < 9 && game.level.canSee(spot.x, spot.z, r.x, r.z));
      stand(spot.x, spot.z);
      face(player, { x: seen.reduce((n, c) => n + c.x, 0) / seen.length, z: seen.reduce((n, c) => n + c.z, 0) / seen.length });
      player.pitch = -0.25;
      run(0.6);
      return;
    }
    const [a, b] = clearing(...pose.gap);
    stand(a.x, a.z);
    face(player, b);
    Object.assign(threat, { x: b.x, z: b.z, heading: Math.atan2(a.x - b.x, a.z - b.z), visible: true, prey: player, called: player });
    threat.enter(pose.state);
    if (kind === 'cold') threat.frost = 1;
    if (kind === 'reflection') threat.grinning = true;
    // Held where it is for its picture.
    threat.update = (dt) => { threat.stateTime += dt; threat.alive += dt; threat.speed = pose.speed ?? 0; threat.animate(dt); };
  }, { kind, pose: POSE[kind] });
  await play(2.4);
  const seen = await page.evaluate(() => ({ mode: window.holdStill.game.mode, visible: threat.model.root.visible }));
  check(`${kind}: shows, and nothing dies of it`, seen.mode === 'playing' && (kind === 'rot' || seen.visible), seen);
  await shoot(`threat-${kind}`);

  if (kind === 'reflection' || kind === 'illusioner') await shootScenery(kind, game);

  // Now for real.
  await page.evaluate(({ kind, pose }) => {
    const { game } = window.holdStill;
    delete threat.update;
    if (pose) {
      const [a, b] = clearing(...pose.gap);
      stand(a.x, a.z);
      face(game.player, b);
      Object.assign(threat, { x: b.x, z: b.z, visible: true, prey: game.player });
      threat.model.root.visible = true;
    }
    if (kind === 'rot') {
      const cell = [...threat.cells.keys()].sort((a, b) => far(a, game.player) - far(b, game.player))[0];
      stand(cell.x, cell.z);
    }
    if (kind === 'wraith') { threat.prey = null; threat.enter('wander'); }
    if (kind === 'mourner') threat.enter('chase');
    if (kind === 'inquisitor') keys.add('KeyS'); // it only runs at people who move
    if (kind === 'sleeper') threat.wake = 1;
    if (kind === 'caller') { threat.lair = game.level.cellAt(threat.x, threat.z); threat.enter('lurk'); }
    if (kind === 'reflection') { threat.chaseFor = 12; threat.enter('chase'); }
    if (kind === 'illusioner') { threat.prey = null; threat.fooled = game.player; threat.fooledFor = 9; }
    for (const m of [threat]) Object.assign(m, { alive: 99, stunFor: 0, restFor: 0 });
  }, { kind, pose: POSE[kind] });
  let mode = 'playing';
  for (let i = 0; i < 30 && mode === 'playing'; i++) {
    await play(0.5);
    mode = await page.evaluate(() => window.holdStill.game.mode);
  }
  const reason = await page.evaluate(() => window.holdStill.game.reason);
  check(`${kind}: catches someone who does nothing to stop it`, mode === 'caught' || mode === 'over', { mode, reason });
  let inView = { ahead: false };
  const lowest = kind === 'sleeper' ? 0.9 : 0.6; // its head bone is under the open mouth, so the bone sits low while the face is in frame
  if (kind !== 'rot') {
    // Animator kill cameras take a beat to settle on the head; sample through the clip.
    for (let i = 0; i < 24; i++) {
      await play(0.15);
      inView = await page.evaluate(() => {
        const { camera } = window.holdStill.game;
        camera.updateMatrixWorld(true);
        const head = threat.model.mesh.getObjectByName('Head');
        const at = head.getWorldPosition(head.position.clone()).project(camera);
        return { x: at.x, y: at.y, ahead: at.z < 1 };
      });
      if (inView.ahead && Math.abs(inView.x) < 0.5 && Math.abs(inView.y) < lowest) break;
    }
    check(`${kind}: you see its face`, inView.ahead && Math.abs(inView.x) < 0.5 && Math.abs(inView.y) < lowest, inView);
  } else {
    await play(0.3);
  }
  await shoot(`kill-${kind}`);
  // Kill clips from the animator GLBs last several seconds; wait until the round actually ends.
  for (let i = 0; i < 80; i++) {
    const now = await page.evaluate(() => window.holdStill.game.mode);
    if (now !== 'caught') break;
    await play(0.25);
  }
  const end = await page.evaluate(() => ({ mode: window.holdStill.game.mode, text: document.body.innerText.slice(0, 400) }));
  check(`${kind}: the end screen says what happened`, end.mode !== 'caught' && end.mode !== 'playing', end);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/end-${kind}.png` });
  check(`${kind}: no page errors`, errors.length === 0, errors.slice(0, 4));
  await game.close();
}

/** For each item: how to set the scene, and what must be true a second after using it. */
const ITEM_KINDS = ['salt', 'crowbar', 'soulcandle', 'handwarmer', 'airfreshener', 'walkietalkie', 'sheet', 'ducttape', 'smokebomb', 'bandage'];

async function tryItems() {
  const { page, errors, shoot, play, close } = await openGame('monster=watcher&wildcard=off', 'items');
  await page.evaluate(() => {
    const { game } = window.holdStill;
    game.monster.model.root.visible = false;
    Object.assign(game.monster, { x: 1, z: 1, update() {}, updateParty: null });
  });
  for (const kind of ITEM_KINDS) {
    const before = await page.evaluate((kind) => {
      const { game } = window.holdStill;
      const { player, monster, level } = game;
      caption(kind);
      game.activeItems.reset();
      const [a, b] = clearing(5, 8);
      stand(a.x, a.z);
      face(player, b);
      player.pitch = -0.45;
      player.inventory.reset();
      player.inventory.slots[0] = kind;
      player.inventory.selected = 0;
      if (kind === 'crowbar') {
        const reach = 1.4 / far(a, b);
        monster.model.root.visible = true;
        Object.assign(monster, { x: a.x + (b.x - a.x) * reach, z: a.z + (b.z - a.z) * reach, stunFor: 0 });
        window.stunned = 0;
        const { hitStun } = monster;
        monster.hitStun = function (...args) { window.stunned++; return hitStun?.apply(this, args); };
        player.pitch = -0.05;
      }
      if (kind === 'bandage') Object.assign(player, { stamina: 0.2, infection: 0.5 });
      if (kind === 'ducttape') {
        const solid = (cell, dr, dc) => level.blocksMovement(level.at(cell.row + dr, cell.col + dc));
        const door = level.floor.find((c) => c.char === '.' && solid(c, 0, 1) && solid(c, 0, -1) && !solid(c, 1, 0) && !solid(c, -1, 0) && !solid(c, 2, 0));
        stand(door.x, door.z + 1.8);
        player.yaw = 0;
        player.pitch = -0.1;
      }
      run(0.1);
      return { gap: far(player, monster), uses: player.inventory.charges[0] };
    }, kind);
    await play(0.4);
    await page.evaluate(() => window.holdStill.game.act('use'));
    await play(0.6);
    await shoot(`item-${kind}`);
    await play(1);
    const after = await page.evaluate((kind) => {
      const { game } = window.holdStill;
      const { player, monster, activeItems } = game;
      const inPlay = activeItems.active.some((item) => item.kind === kind);
      const works = {
        salt: inPlay, soulcandle: inPlay, airfreshener: inPlay, ducttape: inPlay, smokebomb: inPlay,
        crowbar: far(player, monster) > 2.4 && window.stunned > 0,
        handwarmer: player.handWarmFor > 20,
        walkietalkie: true,
        sheet: player.sheetFor > 5,
        bandage: player.infection === 0 && player.stamina > 0.9,
      }[kind];
      const result = { works, left: player.inventory.charges[0], held: player.inventory.slots[0], gap: far(player, monster), stunned: window.stunned };
      monster.model.root.visible = false;
      Object.assign(monster, { x: 1, z: 1 });
      return result;
    }, kind);
    check(`${kind}: does its job, and has uses left`, after.works && after.held === kind && after.left >= 1, { before, after });
  }
  check('items: no page errors', errors.length === 0, errors.slice(0, 4));
  await close();
}

try {
  if (SHOTS) mkdirSync(`${SHOTS}/raw`, { recursive: true });
  for (let i = 0; i < 50 && !(await fetch(`${BASE}/health`).then((r) => r.ok, () => false)); i++) await new Promise((done) => setTimeout(done, 100));
  browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  for (const kind of [...MAINS, ...STRAYS]) if (wanted(kind)) await tryThreat(kind);
  if (wanted('items')) await tryItems();
} finally {
  await browser?.close();
  server.kill();
}
console.log(failures.length ? `${failures.length} check(s) failed` : 'New-threat smoke checks passed.');
process.exit(failures.length ? 1 : 0);
