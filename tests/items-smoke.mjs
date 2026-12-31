// Spawns, picks up and uses every carryable item in a real browser, on the real renderer.
// Usage: node tests/items-smoke.mjs   (ITEMS_SHOTS=folder also saves screenshots; ITEMS_TEST_PORT changes the port)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { port: PORT, base: BASE, stop: stopServer } = await startGameServer({ port: envPort('ITEMS_TEST_PORT') });
const SHOTS = process.env.ITEMS_SHOTS;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const KINDS = ['bottle', 'battery', 'adrenaline', 'soundgrenade', 'musicbox', 'flare', 'snare', 'salts', 'mirror', 'worklamp'];
const MISSION_KINDS = ['medicine', 'camera', 'fuel', 'carkeys'];
const GLOWING = ['flare', 'worklamp', 'handwarmer', 'soulcandle'];
const LASTING = ['musicbox', 'flare', 'snare', 'worklamp'];

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text()); });

  await page.goto(`${BASE}/play/?debug&monster=watcher&wildcard=off`);
  await page.waitForFunction(() => window.holdStill?.ui.screen === 'menu', null, { timeout: 60_000 });
  await page.click('[data-action="play"]');
  await page.click('[data-action="freeplay"]');
  await page.click('[data-action="start-solo"]');
  await page.waitForFunction(() => window.holdStill.ui.screen === 'hud' && window.holdStill.game.mode === 'playing', null, { timeout: 180_000 });
  // The test steps the game itself, so slow software rendering can't change what happens.
  await page.evaluate(() => {
    const { game, renderer, post } = window.holdStill;
    renderer.setAnimationLoop(null);
    // Parked out of the way and out of the pictures. Only the snare check moves it.
    Object.assign(game.monster, { update() {}, updateParty: null, x: 1, z: 1 });
    game.monster.model.root.visible = false;
    window.run = (seconds) => { for (let t = 0; t < seconds; t += 0.02) game.update(0.02, new Set()); };
    window.draw = () => post.render(game.scene, game.camera, game.time, game.look, game.heldView.visible ? game.heldView : null);
    run(3);
  });
  const shoot = async (name) => {
    await page.evaluate(() => draw());
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };

  for (const kind of KINDS) {
    const placed = await page.evaluate(async (what) => {
      const { FLOOR_SCALE } = await import('/src/itemModels.js');
      const { itemMesh } = await import('/src/items.js');
      const { game } = window.holdStill;
      const { player, world, level } = game;
      player.inventory.reset();
      let item = world.items.find((entry) => entry.kind === what && !entry.pendingSearch)
        ?? world.items.find((entry) => entry.kind === what);
      if (!item) {
        const spawn = level.find('S')[0];
        const object = itemMesh(what);
        item = { kind: what, x: spawn.x, y: spawn.y + 0.04, z: spawn.z, object, taken: false };
        world.items.push(item);
        world.place(object, item.x, item.y, item.z, 0, world.group);
        game.interactables.push(item);
      }
      item.pendingSearch = false;
      if (!game.interactables.includes(item)) game.interactables.push(item);
      world.items.forEach((other) => { if (other !== item && Math.hypot(other.x - item.x, other.z - item.z) < 2.5) world.setTaken(other, true); });
      world.setTaken(item, false);
      const spot = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i * Math.PI / 4)
        .map((turn) => ({ x: item.x + Math.sin(turn) * 1.1, z: item.z + Math.cos(turn) * 1.1 }))
        .find(({ x, z }) => !level.blocksMovement(level.cellAt(x, z)) && level.canWalk(item.x, item.z, x, z, 0.3));
      if (!spot) return { mode: game.mode, target: game.target?.kind, missingSpot: true };
      Object.assign(player, { ...spot, velocity: { x: 0, z: 0 }, yaw: Math.atan2(spot.x - item.x, spot.z - item.z), pitch: -0.95, flashlightOn: true, battery: 0.3 });
      run(0.6);
      const names = [];
      item.object.traverse((part) => { if (part.isMesh) names.push(part.name); });
      return { mode: game.mode, target: game.target?.kind, visible: item.object.visible, names, scale: item.object.scale.x, floorScale: FLOOR_SCALE };
    }, kind);
    check(`${kind}: spawns with the new model, in reach`, placed?.target === kind && placed.visible && placed.names[0] === 'body' && placed.scale === placed.floorScale, placed);
    await shoot(`floor-${kind}`);

    const taken = await page.evaluate(() => {
      const { game } = window.holdStill;
      const item = game.target;
      game.act('interact');
      run(0.1);
      return { slot: game.player.inventory.current, gone: item?.taken && !item.object.visible };
    });
    check(`${kind}: picked up`, taken.slot === kind && taken.gone, taken);

    const used = await page.evaluate((what) => {
      const { game } = window.holdStill;
      const { player, world, activeItems } = game;
      player.pitch = -0.6;
      run(0.1);
      const before = { battery: player.battery };
      game.act('use');
      const thrown = what === 'bottle' ? world.flying.length : activeItems.active.filter((item) => item.kind === what).length;
      const item = activeItems.active.find((entry) => entry.kind === what);
      run(1);
      return {
        thrown,
        empty: player.inventory.current === null,
        held: game.heldView.kind,
        effect: {
          bottle: () => world.flying.length === 0 && world.shards.length > 0,
          battery: () => player.battery > before.battery + 0.3,
          adrenaline: () => player.adrenaline > 0,
          soundgrenade: () => item?.landed && !activeItems.active.includes(item),
          musicbox: () => item?.landed && item.rings > 0,
          flare: () => item?.landed && activeItems.lightOf(item).intensity > 10 && item.mesh.getObjectByName('flame').scale.x > 0.5,
          snare: () => item?.landed && !item.sprung && Math.abs(item.mesh.getObjectByName('jawFront').rotation.x) < 1e-6,
          salts: () => player.saltsFor > 0,
          mirror: () => player.mirrorFor > 0,
          worklamp: () => item?.landed && activeItems.lightOf(item).intensity > 10,
        }[what](),
      };
    }, kind);
    check(`${kind}: the hand is empty once it is used`, used.held === null, used);
    const thrownOk = ['battery', 'adrenaline', 'salts', 'mirror'].includes(kind) ? used.thrown === 0 : used.thrown === 1;
    check(`${kind}: used`, thrownOk && used.empty && used.effect, used);

    if (LASTING.includes(kind)) {
      await page.evaluate(() => {
        const { player, activeItems } = window.holdStill.game;
        const item = activeItems.active[0];
        if (!item?.mesh) return;
        const { position } = item.mesh;
        const back = Math.hypot(player.x - position.x, player.z - position.z);
        Object.assign(player, { yaw: Math.atan2(player.x - position.x, player.z - position.z), pitch: -Math.atan2(1.6, back) });
        run(0.2);
      });
      await shoot(`in-play-${kind}`);
    }
    if (kind === 'snare') {
      const jaws = await page.evaluate(() => {
        const { game } = window.holdStill;
        const item = game.activeItems.active[0];
        if (!item?.mesh) return { sprung: false };
        Object.assign(game.monster, { x: item.mesh.position.x, z: item.mesh.position.z });
        run(0.5);
        return { sprung: item.sprung, front: item.mesh.getObjectByName('jawFront').rotation.x, back: item.mesh.getObjectByName('jawBack').rotation.x };
      });
      check('snare: the jaws snap shut on a monster', jaws.sprung && jaws.front < -1.4 && jaws.back > 1.4, jaws);
      await shoot('in-play-snare-shut');
      await page.evaluate(() => { const { monster } = window.holdStill.game; Object.assign(monster, { x: 1, z: 1, snareHold: 0, snarePin: null }); });
    }
    await page.evaluate(() => { window.holdStill.game.activeItems.reset(); run(0.5); });
  }

  const everyKind = [...await page.evaluate(async () => Object.keys((await import('/src/itemModels.js')).ITEM_NAMES)), ...MISSION_KINDS];
  for (const kind of everyKind) {
    for (const light of ['lit', 'dark']) {
      const held = await page.evaluate(async ([what, on]) => {
        const { Box3, Vector3 } = await import('three');
        const { game } = window.holdStill;
        const { player, heldView } = game;
        player.inventory.reset();
        player.inventory.slots[0] = what;
        Object.assign(player, { flashlightOn: on, battery: 1, pitch: 0 });
        run(1);
        draw(); // places everything
        const { x, y, z } = new Box3().setFromObject(heldView.model.item).getCenter(new Vector3()).project(heldView.camera);
        return { kind: heldView.kind, visible: heldView.visible, raised: heldView.raised, glow: heldView.glow.intensity, x, y, z };
      }, [kind, light === 'lit']);
      const placed = held.x > 0.1 && held.x < 0.9 && held.y < 0 && held.y > -0.9 && held.z < 1;
      check(`${kind}: held in the lower right, ${light}`, held.kind === kind && held.visible && held.raised === 1 && placed && (held.glow > 0) === GLOWING.includes(kind), held);
      await shoot(`held-${light}-${kind}`);
    }
  }

  const swap = await page.evaluate(() => {
    const { game } = window.holdStill;
    const { player, heldView } = game;
    player.inventory.reset();
    player.inventory.slots.splice(0, 2, 'bottle', 'flare');
    run(1);
    player.inventory.select(1);
    run(0.06);
    const lowering = { kind: heldView.kind, raised: heldView.raised };
    run(0.6);
    return { lowering, after: { kind: heldView.kind, raised: heldView.raised } };
  });
  check('held: changing slot lowers one item and raises the next', swap.lowering.kind === 'bottle' && swap.lowering.raised < 1
    && swap.after.kind === 'flare' && swap.after.raised === 1, swap);

  const hidden = await page.evaluate(() => {
    const { game } = window.holdStill;
    const { player, heldView } = game;
    const without = (target, key, value) => {
      const before = target[key];
      target[key] = value;
      const { visible } = heldView;
      target[key] = before;
      return !visible;
    };
    return {
      shown: heldView.visible,
      caught: without(game, 'mode', 'caught'),
      locker: without(player, 'tuck', 1),
      out: without(game, 'coop', { out: true }),
    };
  });
  check('held: hidden when caught, in a locker, or out of the run', Object.values(hidden).every(Boolean), hidden);

  check('no page errors', errors.length === 0, errors.slice(0, 5));
} finally {
  await browser?.close();
  stopServer();
}
console.log(failures.length ? `${failures.length} item check(s) failed` : 'Item smoke checks passed.');
process.exit(failures.length ? 1 : 0);
