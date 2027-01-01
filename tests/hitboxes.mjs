// Checks in a real browser that hitboxes match what is there, that nobody can get out of a map through a gap between
// props, and that every monster-proof looking nook can still be reached. Usage: node tests/hitboxes.mjs [map,map]
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { base: BASE, stop } = await startGameServer({ port: envPort('HITBOX_TEST_PORT') });
let failed = 0;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => { failed++; console.log('ERROR', error.message); });
  await page.goto(`${BASE}/play/?debug&map=original&monster=watcher`);
  await page.waitForFunction(() => window.holdStill?.game, null, { timeout: 180_000 });
  await page.evaluate(() => window.holdStill.renderer.setAnimationLoop(null));
  const ids = process.argv[2]?.split(',') ?? await page.evaluate(async () => Object.keys((await import('/src/maps/gen/index.js')).GENERATORS));
  for (const id of ids) {
    const result = await page.evaluate(async (name) => {
      const THREE = await import('three'), { GENERATORS } = await import('/src/maps/gen/index.js'), { Level } = await import('/src/level.js'), { World } = await import('/src/world.js');
      const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.FogExp2(0, 0.05);
      const { loadFurniture } = await import('/src/furniture/loader.js');
      await loadFurniture();
      const level = new Level(GENERATORS[name](7)); new World(scene, level, () => {});
      // Fills every spot a body can stand on, starting from the start, moving as the player does.
      const STEP = 0.2, key = (x, z) => `${Math.round(x / STEP)},${Math.round(z / STEP)}`, [start] = level.find('S');
      const stands = (x, z) => { const body = { x, z }; const crossed = level.collide(body, 0.32); return Math.hypot(body.x - x - crossed, body.z - z) < 0.02 ? body : null; };
      const seen = new Map([[key(start.x, start.z), start]]), queue = [start];
      for (const at of queue) for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
        const x = Math.round((at.x + dx) / STEP) * STEP, z = Math.round((at.z + dz) / STEP) * STEP, k = key(x, z);
        if (seen.has(k)) continue;
        const body = stands(x, z); seen.set(k, body);
        if (body && x > -4 && z > -4 && x < level.cols * 2 + 4 && z < level.rows * 2 + 4) queue.push(body);
      }
      const escaped = [], stuck = [], nooks = queue.filter(({ x, z }) => { const cell = level.cellAt(x, z); if (!cell || x < 0 || z < 0 || x > level.cols * 2 || '#X~^v<>'.includes(cell.char)) escaped.push([x, z, cell?.char]); return cell && level.blocksMovement(cell); });
      const missed = level.floor.filter((cell) => !queue.some(({ x, z }) => Math.hypot(x - cell.x, z - cell.z) < 0.9));
      // From the floor beside it, something chasing must be able to get within reach of anyone in a nook.
      for (let i = 0; i < nooks.length; i += Math.max(1, Math.floor(nooks.length / 500))) {
        const { x, z } = nooks[i], path = level.route(start.x, start.z, x, z), last = path.at(-1) ?? start, hunter = { x: last.x, z: last.z };
        for (let t = 0; t < 90 && Math.hypot(hunter.x - x, hunter.z - z) > 1.1; t++) { const far = Math.hypot(x - hunter.x, z - hunter.z); hunter.x += ((x - hunter.x) / far) * 0.08; hunter.z += ((z - hunter.z) / far) * 0.08; level.collide(hunter, 0.25); }
        if (Math.hypot(hunter.x - x, hunter.z - z) > 1.1 || !level.canSee(hunter.x, hunter.z, x, z)) stuck.push([+x.toFixed(1), +z.toFixed(1), level.cellAt(x, z).char]);
      }
      const props = level.cells.filter((cell) => '=%T-|'.includes(cell.char) && !cell.phantom);
      return { props: props.length, fitted: props.filter((cell) => cell.box).length, nooks: nooks.length, escaped: escaped.length, missed: missed.length, unreachable: stuck.length, sample: [...escaped, ...stuck].slice(0, 6) };
    }, id);
    const ok = !result.escaped && !result.missed && !result.unreachable;
    if (!ok) failed++;
    console.log(ok ? 'PASS' : 'FAIL', id, JSON.stringify(result));
  }
} finally { await browser.close(); stop(); }
process.exit(failed ? 1 : 0);
