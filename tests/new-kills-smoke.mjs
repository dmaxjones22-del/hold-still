// Plays the newer monsters' own kills through the real kill camera, with gore on and off, on the real renderer.
// Usage: node tests/new-kills-smoke.mjs   (KILL_SHOTS=folder also saves a picture of each; ONLY=wraith,caller runs part of it)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = Number(process.env.KILL_TEST_PORT) || 18097;
const SHOTS = process.env.KILL_SHOTS;
const only = process.env.ONLY?.split(',');
const STRAYS = ['caller', 'reflection', 'illusioner'];
const KINDS = ['wraith', 'mourner', 'cold', 'inquisitor', 'sleeper', 'rot', ...STRAYS].filter((kind) => !only || only.includes(kind));
const LOWEST_CAMERA = { sleeper: 0.05, rot: -0.5 };

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}

const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, DATABASE_URL: '', PORT: String(PORT) }, stdio: 'ignore' });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

try {
  for (let i = 0; i < 50 && !(await fetch(`http://127.0.0.1:${PORT}/`).catch(() => null)); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  for (const kind of KINDS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const who = STRAYS.includes(kind) ? `monster=watcher&wildcard=${kind}` : `monster=${kind}&wildcard=off`;
    await page.goto(`http://127.0.0.1:${PORT}/?debug&mode=fuses&${who}`);
    await page.waitForFunction(() => window.holdStill, null, { timeout: 60_000 });
    for (const gore of [true, false]) {
      const label = `${kind}, gore ${gore ? 'on' : 'off'}`;
      await page.evaluate(async ([what, goreOn]) => {
        const { game, renderer, ui, menuModelsReady } = window.holdStill;
        ui.settings.values.gore = goreOn;
        renderer.setAnimationLoop(null);
        await menuModelsReady;
        await game.start();
        const threat = window.threat = game.monster.kind === what ? game.monster : game.wildcards.find((m) => m.kind === what);
        const { x, z } = game.level.find('S')[0];
        Object.assign(game.player, { x, z });
        Object.assign(threat, { x: x + 0.6, z, visible: true });
        threat.model.root.visible = true;
        threat.model.root.position.set(threat.x, threat.model.root.position.y, z);
        game.player.update(0.02, new Set());
        if (what === 'reflection') threat.enter('chase'); // in its glass it has no body to kill with
        threat.onCatch('chase');
        window.seen = { lowest: 9, props: 0, clip: threat._killClipName, own: game.killer === threat };
        window.playTo = (seconds) => {
          for (let i = 0; i < 600 && game.mode === 'caught' && threat.model._current.time < seconds; i++) {
            game.update(1 / 30, new Set());
            if (game.mode !== 'caught') break;
            seen.lowest = Math.min(seen.lowest, game.camera.position.y - game.level.heightAt(threat.x, threat.z));
            seen.props = Math.max(seen.props, game._goreKillFx?._spawned?.length ?? 0);
          }
        };
      }, [kind, gore]);
      for (const at of [1.5, 3.2, 5]) {
        const picture = await page.evaluate((seconds) => {
          const { game, post, renderer } = window.holdStill;
          playTo(seconds);
          game.look.fade = 0;
          post.render(game.scene, game.camera, game.time, game.look);
          return renderer.domElement.toDataURL('image/png');
        }, at);
        if (SHOTS) writeFileSync(`${SHOTS}/${kind}-${gore ? 'gore' : 'clean'}-${at}.png`, Buffer.from(picture.split(',')[1], 'base64'));
      }
      const end = await page.evaluate(() => { playTo(99); return { ...seen, mode: window.holdStill.game.mode }; });
      check(`${label}: it plays its own kill, not the main monster's`, end.own && end.clip?.startsWith(gore ? 'Gore Kill' : 'Kill '), end);
      check(`${label}: ${gore ? 'gore props appear' : 'no gore props'}`, gore ? end.props > 0 : end.props === 0, end);
      check(`${label}: the view stays off the floor`, end.lowest > (LOWEST_CAMERA[kind] ?? 0.15), end);
      check(`${label}: ends the run`, end.mode === 'over', end);
      console.log(`     ${end.clip}, lowest view ${end.lowest.toFixed(2)} m`);
    }
    check(`${kind}: no page errors`, errors.length === 0, errors);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nEvery new kill plays.');
process.exit(failures.length ? 1 : 0);
