// Gore kills: clip pick + prop spawn when on; fallback without props when off.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { envPort, startGameServer } from './withGameServer.mjs';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const { base: BASE, stop: stopServer } = await startGameServer({ port: envPort('GORE_KILL_PORT') });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${BASE}/?debug&monster=watcher&mode=fuses&wildcard=off`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 60000 });

async function runKill(goreOn) {
  return page.evaluate(async (gore) => {
    const { game, renderer, ui, menuModelsReady } = window.holdStill;
    ui.settings.values.gore = gore;
    renderer.setAnimationLoop(null);
    await menuModelsReady;
    await game.start();
    const monster = game.monster;
    const [start] = game.level.find('S');
    game.player.x = start.x;
    game.player.z = start.z;
    monster.x = start.x + 0.6;
    monster.z = start.z;
    game.caught('chase');
    let maxProps = 0;
    for (let i = 0; i < 280 && game.mode === 'caught'; i++) {
      game.update(0.033, new Set());
      maxProps = Math.max(maxProps, game._goreKillFx?._spawned?.length ?? 0);
    }
    const props = maxProps;
    return {
      gore,
      mode: game.mode,
      clip: monster._killClipName,
      fpKill: Boolean(game._fpKill),
      props,
      showGore: game._killShowGore,
    };
  }, goreOn);
}

const on = await runKill(true);
assert.equal(errors.length, 0, errors.join('; '));
assert.ok(on.clip?.startsWith('Gore Kill'), `expected gore clip, got ${on.clip}`);
assert.ok(on.props > 0, `expected gore props spawned, got ${on.props}`);

await page.goto(`${BASE}/?debug&monster=watcher&mode=fuses&wildcard=off`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.holdStill !== undefined, null, { timeout: 60000 });

const off = await runKill(false);
assert.ok(off.clip?.startsWith('Kill '), `expected clean fallback clip, got ${off.clip}`);
assert.equal(off.props, 0, 'gore off should not spawn props');

await browser.close();
stopServer();
console.log('Gore kill checks passed.', { on, off });