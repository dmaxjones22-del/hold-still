/**
 * Proves animated (then rigged) GLBs load under slow network: parallel load + late swap.
 * Delays each assets/models GLB request by 1.5s (serial cumulative would exceed old 8s cap).
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9883;
const BASE = `http://127.0.0.1:${PORT}`;
const DELAY_MS = 1500;

function meshHasSkinned(object) {
  if (!object) return false;
  let found = false;
  object.traverse((node) => { if (node.isSkinnedMesh) found = true; });
  return found;
}

function modelUsesRiggedGlb(model) {
  if (!model?.root) return false;
  return meshHasSkinned(model.root);
}

const server = spawn('node', ['server/index.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

async function waitForServer() {
  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      const res = await fetch(`${BASE}/`);
      if (res.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`server did not start\n${serverLog}`);
}

function shutdown() {
  server.kill('SIGTERM');
}

process.on('exit', shutdown);
process.on('SIGINT', () => { shutdown(); process.exit(1); });

await waitForServer();

const browser = await chromium.launch({
  headless: true,
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();

await page.route('**/assets/models/**/*.glb', async (route) => {
  await new Promise((r) => setTimeout(r, DELAY_MS));
  await route.continue();
});

await page.goto(`${BASE}/?debug&wildcard=tenant&monster=watcher`, { waitUntil: 'domcontentloaded' });
await page.click('[data-action="solo"]');
await page.click('[data-action="start-solo"]');
await page.waitForFunction(() => window.holdStill?.game?.mode === 'playing', null, { timeout: 180000 });

const probe = await page.evaluate(() => {
  const { game, getModelDebugSnapshot } = window.holdStill;
  const mainRigged = (() => {
    let skinned = false;
    game.monster?.model?.root?.traverse?.((n) => { if (n.isSkinnedMesh) skinned = true; });
    return skinned;
  })();
  const wild = {};
  for (const w of game.wildcards ?? []) {
    let skinned = false;
    w.model?.root?.traverse?.((n) => { if (n.isSkinnedMesh) skinned = true; });
    wild[w.kind] = skinned;
  }
  return { mainRigged, wild, debug: getModelDebugSnapshot?.() };
});

assert.ok(probe.mainRigged, 'main monster should use rigged GLB (SkinnedMesh)');
assert.ok(probe.wild.tenant, 'tenant wildcard should be rigged');

for (const kind of ['hush', 'swarm']) {
  await page.goto(`${BASE}/?debug&wildcard=${kind}&monster=watcher`, { waitUntil: 'domcontentloaded' });
  await page.click('[data-action="solo"]');
  await page.click('[data-action="start-solo"]');
  await page.waitForFunction(() => window.holdStill?.game?.mode === 'playing', null, { timeout: 180000 });
  const rigged = await page.evaluate((wildKind) => {
    const w = window.holdStill.game.wildcards?.find((m) => m.kind === wildKind);
    let skinned = false;
    w?.model?.root?.traverse?.((n) => { if (n.isSkinnedMesh) skinned = true; });
    return skinned;
  }, kind);
  assert.ok(rigged, `${kind} wildcard should be skinned GLB`);
}
const skinnedSource = (key) => probe.debug?.entries?.[key];
assert.ok(skinnedSource('tenant') === 'animated-glb' || skinnedSource('tenant') === 'rigged-glb');
assert.ok(skinnedSource('watcher') === 'animated-glb' || skinnedSource('watcher') === 'rigged-glb');

console.log('Throttled model load checks passed.');
await browser.close();
shutdown();
process.exit(0);