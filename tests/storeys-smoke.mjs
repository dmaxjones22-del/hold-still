// Walks a real player up and down a building with storeys, in a real browser. Usage: node tests/storeys-smoke.mjs [map]
// STOREY_SHOTS=folder also saves pictures.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { base: BASE, stop: stopServer } = await startGameServer({ port: envPort('STOREY_TEST_PORT') });
const MAP = process.argv[2] ?? 'hospital', SHOTS = process.env.STOREY_SHOTS, failures = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`); if (!ok) failures.push(name); };
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = [];
  page.on('pageerror', (error) => errors.push(String(error.stack ?? error)));
  page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text()); });
  await page.goto(`${BASE}/play/?debug&map=${MAP}&monster=watcher&wildcard=off`);
  await page.waitForFunction(() => window.holdStill?.ui.screen === 'menu', null, { timeout: 180_000 });
  await page.click('[data-action="solo"]');
  await page.click('[data-action="start-solo"]');
  await page.waitForFunction(() => window.holdStill.ui.screen === 'hud' && window.holdStill.game.mode === 'playing', null, { timeout: 240_000 });
  await page.evaluate(() => {
    const { game, renderer, post } = window.holdStill;
    renderer.setAnimationLoop(null);
    window.brain = { update: game.monster.update };
    game.monster.update = () => {};
    game.gates.openAll();
    window.draw = () => { const back = game.world.foldStoreys(game.scene, game.camera); post.render(game.scene, game.camera, game.time, game.look, null); back(); };
    // Walks the way a person does: turns towards the next cell and holds W.
    window.walk = (goal, limit = 400, until = () => false) => {
      const { player, level } = game, seen = [];
      let path = [], jump = 0, last = null;
      for (let t = 0; t < limit; t += 1 / 30) {
        if (Math.hypot(goal.x - player.x, goal.z - player.z) < 0.7) return { there: true, t, seen, jump };
        if (!path.length) path = level.findPath(player.x, player.z, goal.x, goal.z);
        const next = path[0] ?? goal;
        if (Math.hypot(next.x - player.x, next.z - player.z) < 0.35) { path.shift(); continue; }
        player.yaw = Math.atan2(-(next.x - player.x), -(next.z - player.z)); player.pitch = 0;
        const storey = level.storeyOf(player.x), before = { x: player.x, z: player.z };
        game.update(1 / 30, new Set(['KeyW']));
        if (level.storeyOf(player.x) !== storey) path = [];
        jump = Math.max(jump, Math.hypot(level.fold(player, before.x).x - before.x, player.z - before.z));
        const at = `${level.storeyOf(player.x)}`; if (at !== last) seen.push(last = at);
        if (game.mode !== 'playing' || until()) return { stopped: game.mode, t, seen, jump };
      }
      return { there: false, seen, jump };
    };
    game.update(1 / 30, new Set()); draw();
  });
  if (SHOTS) await page.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
  let shot = 0;
  const shoot = async (name) => { await page.evaluate(() => draw()); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${String(shot++).padStart(2, '0')}-${name}.png` }); } };
  await shoot('start');
  const programs = () => page.evaluate(() => window.holdStill.renderer.info.programs.length);
  const count = await page.evaluate(() => window.holdStill.game.level.storeys.length);
  const midway = await page.evaluate(() => { const { game } = window.holdStill, away = game.level.floor.filter((c) => game.level.storeyOf(c.x) !== game.level.storeyOf(game.player.x)), goal = away[away.length >> 1]; return walk(goal, 400, () => game.level.cellAt(game.player.x, game.player.z).ramp); });
  check('gets onto the stairs', !!midway.stopped, midway);
  await shoot('stairs');
  const down = await page.evaluate(() => { const { level } = window.holdStill.game, p = level.find('P')[0]; return walk(level.nearestFloor(p.x, p.z)); });
  check('walks to the generator', down.there, down);
  check('never jumps', down.jump < 0.4, down.jump);
  await shoot('generator');
  for (let i = 0; i < count; i++) {
    const result = await page.evaluate((storey) => { const { level } = window.holdStill.game, here = level.floor.filter((c) => level.storeyOf(c.x) === storey && c.char === '.'); return walk(here[Math.floor(here.length * 0.37)]); }, i);
    check(`walks to storey ${i}`, result.there, result);
    await shoot(`storey${i}`);
  }
  await page.evaluate(() => { for (let i = 0; i < 4; i++) draw(); });
  const warm = await programs();
  const lights = await page.evaluate(() => { const { game } = window.holdStill, { world } = game, out = []; for (let i = 0; i < world.storeys.length; i++) { world.showStorey(i); const n = {}; game.scene.traverse((o) => { if (o.isLight && o.visible) n[o.type + o.castShadow] = (n[o.type + o.castShadow] ?? 0) + 1; }); out.push(JSON.stringify(Object.entries(n).sort())); } return out; });
  check('every storey has the same number of lights', new Set(lights).size === 1, new Set(lights).size === 1 ? lights[0] : lights);
  const hunted = await page.evaluate(() => {
    const { game } = window.holdStill, { monster, level, player } = game;
    delete monster.update; player.crouching = false;
    monster.state = 'patrol'; monster.stunFor = 0; monster.stateTime = 10; monster.goal = null;
    const from = level.storeyOf(monster.x);
    const next = Math.min(level.storeys.length - 1, from + 1) === from ? from - 1 : from + 1;
    const away = level.floor.filter((c) => c.char === '.' && level.storeyOf(c.x) === next);
    const goal = away.slice().sort((a, b) => level.reach(monster, a) - level.reach(monster, b))[0] ?? away[0];
    // The player goes to the next floor and waits there making noise. Standing still keeps them from being caught.
    const { update } = monster; monster.update = () => {}; const first = walk(goal, 800); monster.update = update; delete monster.update;
    monster.state = 'patrol'; monster.stunFor = 0; monster.stateTime = 10;
    const storeys = new Set([level.storeyOf(monster.x)]);
    for (let t = 0; t < 600 && game.mode === 'playing'; t += 1 / 30) { game.makeNoise(player.x, player.z, 35); game.update(1 / 30, new Set()); storeys.add(level.storeyOf(monster.x)); if (storeys.size > 1) break; }
    return { first, mode: game.mode, storeys: [...storeys], gap: level.gap(monster, player), goal: goal && { x: goal.x, z: goal.z, storey: next } };
  });
  check('the monster can use the stairs', hunted.first.there && hunted.storeys.length > 1, hunted);
  check('no new shaders while playing', (await programs()) - warm <= 4, [warm, await programs()]);
  check('no errors', !errors.length, errors.slice(0, 4));
} finally { await browser?.close(); stopServer(); }
console.log(failures.length ? `${failures.length} failed` : 'All storey checks passed.');
process.exit(failures.length ? 1 : 0);
