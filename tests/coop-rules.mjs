// Plays the co-op rules in real browsers through the real menus: who owns what, revives, both ways to win, and the UI.
// Rendering is switched off and the game is stepped by a timer, because headless WebGL is far slower than real time.
import { chromium } from 'playwright';
import { envPort, startGameServer } from './withGameServer.mjs';

const { port: PORT, base: BASE, stop: stopServer } = await startGameServer({ port: envPort('COOP_TEST_PORT') });
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const ONLY = process.argv[2];

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`}`);
  if (!ok) failures.push(name);
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls without requestAnimationFrame, which headless browsers can starve. A page that is reloading counts as "not yet". */
async function until(page, fn, arg, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true;
    await wait(40);
  }
  return false;
}

let browser;
const errors = [];

async function openPage(path, viewport = { width: 1280, height: 720 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const ready = setInterval(() => {
      const hs = window.holdStill;
      if (!hs) return;
      clearInterval(ready);
      hs.renderer.setAnimationLoop(null);
      let last = performance.now();
      window.stepper = setInterval(() => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (dt > 0) hs.game.update(dt, hs.input.keys);
      }, 30);
      window.ends = [];
      const { onEnded } = hs.coop;
      hs.coop.onEnded = (result) => { window.ends.push(result); onEnded(result); };
    }, 5);
  });
  await page.goto(BASE + path);
  return page;
}

const ready = (page) => until(page, () => !!window.ends, null, 30000);

const inLobby = () => window.holdStill.coop.active && window.holdStill.ui.screen === 'lobby';

async function hostRoom(query = '', name = 'Host') {
  const page = await openPage(`/?debug${query}`);
  await ready(page);
  await page.click('[data-action="play"]');
  await page.click('[data-action="freeplay"]');
  await page.fill('#hs-host-name', name);
  await page.click('[data-action="create-room"]');
  await until(page, inLobby);
  return { page, code: await page.evaluate(() => window.holdStill.ui.lobby.code) };
}

async function joinRoom(code, name = 'Guest') {
  const page = await openPage(`/?debug&room=${code}`);
  await ready(page);
  await page.fill('#hs-join-name', name);
  await page.click('.coop-card form button[type="submit"]');
  await until(page, inLobby);
  return page;
}

/** Starts a round, and keeps the monster out of it: these tests say who gets caught. */
async function startRound(host, guest) {
  if (await host.evaluate(() => window.holdStill.game.mode === 'over')) {
    await host.click('[data-action="return-lobby"]');
    await until(guest, inLobby);
  }
  await host.evaluate(() => window.holdStill.coop.setReady(true));
  await guest.evaluate(() => window.holdStill.coop.setReady(true));
  await until(host, () => window.holdStill.ui.lobby.players.every((p) => p.ready));
  await host.click('[data-action="start-coop"]');
  for (const page of [host, guest]) {
    await until(page, () => window.holdStill.game.mode === 'playing');
    await page.evaluate(() => { window.ends.length = 0; });
  }
  await host.evaluate(() => { window.holdStill.game.monster.updateParty = () => {}; });
  await until(guest, () => !!window.holdStill.coop.latestState);
}

/** Puts a player somewhere, on their own page and on the host's record of them. */
async function place(host, page, spot) {
  // Don't return the player: Playwright serializing it stalls the page for seconds.
  await page.evaluate(({ x, z }) => { Object.assign(window.holdStill.game.player, { x, z }); }, spot);
  if (page === host) return;
  const id = await page.evaluate(() => window.holdStill.coop.playerId);
  await host.evaluate(([who, { x, z }]) => window.holdStill.coop.remotes.get(who).moveTo(x, z), [id, spot]);
  await wait(150);
}

/** Finish a grab as a post-contact save so the victim is downed (not freed, not dead). */
const finishDownedSave = (page) => page.evaluate(() => {
  const { coop } = window.holdStill;
  const grab = coop.grab ?? [...(coop.grabs?.values?.() ?? [])][0];
  if (!grab) return false;
  grab.t = (grab.contact ?? 0) + 0.05;
  coop._applyKillSave('downed', grab);
  return true;
});

const START = (page) => page.evaluate(() => { const { x, z } = window.holdStill.game.level.find('S')[0]; return { x, z }; });
/** Open floor at least `min` metres from `from`, so tests do not assume the old basement grid. */
const FLOOR_AWAY = (page, from, min = 4) => page.evaluate(({ from, min }) => {
  const { level } = window.holdStill.game;
  const start = level.cellAt(from.x, from.z) ?? level.find('S')[0];
  const queue = [[start, 0]];
  const seen = new Set([`${start.row},${start.col}`]);
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let pick = start;
  for (const [cell, steps] of queue) {
    const d = Math.hypot(cell.x - from.x, cell.z - from.z);
    if (d >= min && level.canSee(from.x, from.z, cell.x, cell.z)) { pick = cell; break; }
    pick = cell;
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (!next || level.blocksMovement(next) || seen.has(`${next.row},${next.col}`)) continue;
      seen.add(`${next.row},${next.col}`);
      queue.push([next, steps + 1]);
    }
  }
  return { x: pick.x, z: pick.z };
}, { from, min });
const remoteOn = (host) => host.evaluate(() => {
  const [r] = window.holdStill.coop.remotes.values();
  return { x: r.at.x, z: r.at.z, inventory: r.inventory, fuses: r.fuses, locker: r.lockerIndex, downed: r.downed, escaped: r.escaped };
});
const selfOn = (page) => page.evaluate(() => {
  const { game, coop } = window.holdStill;
  const { player } = game;
  return {
    x: player.x, z: player.z, inventory: player.inventory.slots, fuses: player.fuses,
    locker: game.level.lockers.indexOf(player.locker), downed: coop.downed, escaped: coop.escaped,
  };
});

/** Presses [E] on item number `index`. */
const pressOnItem = (page, index) => page.evaluate((i) => {
  const { game } = window.holdStill;
  game.target = game.world.items[i];
  game.act('interact');
}, index);
const pressOnLocker = (page, index, kind = 'locker') => page.evaluate(([i, what]) => {
  const { game } = window.holdStill;
  const locker = game.level.lockers[i];
  game.target = { kind: what, locker, x: locker.x, z: locker.z };
  game.act('interact');
}, [index, kind]);

const takenOn = (page, i) => page.evaluate((n) => window.holdStill.game.world.items[n].taken, i);

/** A fresh room for one mission, already playing. */
async function missionRound(mission) {
  const { page: host, code } = await hostRoom(`&mode=${mission}`);
  const guest = await joinRoom(code);
  await startRound(host, guest);
  return { host, guest, close: () => Promise.all([host, guest].map((page) => page.context().close())) };
}
const mission = (page, source) => page.evaluate((code) => Function('o', 'game', 'coop', `return ${code}`)(
  window.holdStill.game.objectives, window.holdStill.game, window.holdStill.coop), source);
const missionIs = (page, source, ms = 3000) => until(page, (code) => Function('o', 'game', 'coop', `return ${code}`)(
  window.holdStill.game.objectives, window.holdStill.game, window.holdStill.coop), source, ms);
/** The guest walks up to a mission thing, given as code, and presses [E] on it. */
async function guestPress({ host, guest }, thing) {
  await place(host, guest, await mission(guest, `({ x: ${thing}.x, z: ${thing}.z })`));
  await guest.evaluate((code) => {
    const { game } = window.holdStill;
    game.target = Function('o', `return ${code}`)(game.objectives);
    game.act('interact');
  }, thing);
  await wait(250);
}
/** Puts someone at a mission thing and has them hold [E] until it is done, or the time runs out. */
async function holdUntil({ host }, page, thing, done, ms) {
  await place(host, page, await mission(page, `({ x: ${thing}.x, z: ${thing}.z })`));
  await page.evaluate(() => window.holdStill.input.keys.add('KeyE'));
  const ok = await missionIs(host, done, ms);
  await page.evaluate(() => window.holdStill.input.keys.delete('KeyE'));
  return ok;
}
const endOn = async (page) => {
  await until(page, () => window.ends.length > 0, null, 12000); // a team kill plays for up to 8 s first
  return page.evaluate(() => { const [end] = window.ends; return end && { escaped: end.escaped, title: end.title }; });
};
const bothSee = async ({ host, guest }, title) => {
  const seen = [await endOn(host), await endOn(guest)];
  return [seen.every((end) => end?.escaped && end.title === title), seen];
};

const tests = {
  async pickups({ host, guest }) {
    await startRound(host, guest);
    const items = await host.evaluate(() => window.holdStill.game.world.items.map(({ kind, x, z, taken }, i) => ({ i, kind, x, z, taken })));
    const bottle = items.find((it) => it.kind === 'bottle' && !it.taken);
    const fuse = items.find((it) => it.kind === 'fuse' && !it.taken);

    await pressOnItem(guest, bottle.i);
    await wait(300);
    check('pickup: refused from across the map', !(await takenOn(host, bottle.i)) && !(await takenOn(guest, bottle.i)));

    await place(host, guest, bottle);
    await pressOnItem(guest, bottle.i);
    await wait(1200); // long enough for many poses to have tried to wipe it
    const has = [await selfOn(guest), await remoteOn(host)];
    check('pickup: a guest keeps a bottle, and it leaves the map for both', has.every((p) => p.inventory.includes('bottle'))
      && await takenOn(host, bottle.i) && await takenOn(guest, bottle.i), has);
    const heldOnHost = () => host.evaluate(() => { const [r] = window.holdStill.coop.remotes.values(); r.update(0.02); return r.hand.kind; });
    const heldBottle = await heldOnHost();
    await guest.evaluate(() => { const { inventory } = window.holdStill.game.player; inventory.select((inventory.slots.indexOf('bottle') + 1) % 3); });
    await wait(400);
    const heldNothing = await heldOnHost();
    check('held: the host sees what is in the selected pocket in the guest\'s hand', heldBottle === 'bottle' && !heldNothing, { heldBottle, heldNothing });
    await host.evaluate(() => { const { inventory } = window.holdStill.game.player; inventory.select(1); inventory.slots[1] = 'flare'; });
    await wait(400);
    const heldByHost = await guest.evaluate(() => { const [r] = window.holdStill.coop.remotes.values(); r.update(0.02); return r.hand.kind; });
    await host.evaluate(() => { const { inventory } = window.holdStill.game.player; inventory.slots[1] = null; inventory.select(0); });
    check('held: a guest sees what the host is holding', heldByHost === 'flare', heldByHost);

    await place(host, guest, fuse);
    await pressOnItem(guest, fuse.i);
    await wait(600);
    check('pickup: a guest keeps a fuse', (await selfOn(guest)).fuses === 1 && (await remoteOn(host)).fuses === 1);

    const generator = await host.evaluate(() => { const { x, z } = window.holdStill.game.world.generator; return { x, z: z + 1.6 }; });
    await place(host, guest, generator);
    await guest.evaluate(() => {
      const { game } = window.holdStill;
      game.target = game.interactables.find((t) => t.kind === 'generator');
      game.act('interact');
    });
    await wait(500);
    const fitted = await Promise.all([host, guest].map((p) => p.evaluate(() => window.holdStill.game.installed)));
    check('pickup: a guest fits a fuse for everyone', fitted.every((n) => n === 1) && (await selfOn(guest)).fuses === 0, fitted);

    await guest.evaluate(() => {
      const { game } = window.holdStill;
      const { inventory } = game.player;
      inventory.select(inventory.slots.indexOf('bottle'));
      game.act('use');
    });
    await wait(500);
    const thrown = [await selfOn(guest), await remoteOn(host)];
    check('pickup: throwing the bottle uses it up on both', thrown.every((p) => !p.inventory.includes('bottle')), thrown);
  },

  async items({ host, guest }) {
    await startRound(host, guest);
    const start = await START(host);
    await place(host, guest, start);
    const playing = (page) => page.evaluate(() => window.holdStill.game.activeItems.active.map((item) => item.kind));
    const use = (kind) => guest.evaluate((what) => {
      const { game } = window.holdStill;
      const { inventory } = game.player;
      inventory.select(Math.max(0, inventory.slots.indexOf(what)));
      game.act('use');
    }, kind);
    for (const kind of ['soundgrenade', 'musicbox', 'flare', 'snare']) {
      await host.evaluate((what) => {
        const [remote] = window.holdStill.coop.remotes.values();
        remote.inventory[0] = what;
        window.holdStill.game.activeItems.reset();
        window.inPlay = 0;
        const { add } = window.holdStill.game.activeItems;
        window.holdStill.game.activeItems.add = function counted(spec) { window.inPlay++; delete this.add; return add.call(this, spec); };
      }, kind);
      await until(guest, (what) => window.holdStill.game.player.inventory.slots.includes(what), kind);
      await use(kind);
      const shown = await until(guest, (what) => window.holdStill.game.activeItems.active.some((item) => item.kind === what), kind, 2000);
      await wait(200);
      const after = [await selfOn(guest), await remoteOn(host)];
      check(`items: a guest's ${kind} goes into play once, for both`, shown && await host.evaluate(() => window.inPlay) === 1
        && after.every((p) => !p.inventory.includes(kind)), { shown, after, playing: await playing(host) });
    }
    await host.evaluate(() => {
      const [remote] = window.holdStill.coop.remotes.values();
      remote.inventory[0] = 'battery';
      remote.battery = 0.2;
    });
    await until(guest, () => window.holdStill.game.player.inventory.slots.includes('battery'));
    await guest.evaluate(() => { window.holdStill.game.player.battery = 0.2; });
    await use('battery');
    await wait(400);
    const charged = await guest.evaluate(() => ({
      battery: window.holdStill.game.player.battery,
      held: window.holdStill.game.player.inventory.slots.includes('battery'),
      thrown: window.holdStill.game.activeItems.active.some((item) => item.kind === 'battery'),
    }));
    check('items: a guest using a battery charges the light instead of throwing it', charged.battery > 0.5 && !charged.held && !charged.thrown, charged);

    await host.evaluate(() => {
      const [remote] = window.holdStill.coop.remotes.values();
      remote.inventory[0] = 'adrenaline';
    });
    await until(guest, () => window.holdStill.game.player.inventory.slots.includes('adrenaline'));
    await use('adrenaline');
    await wait(300);
    const stim = await guest.evaluate(() => ({
      adrenaline: window.holdStill.game.player.adrenaline,
      held: window.holdStill.game.player.inventory.slots.includes('adrenaline'),
      thrown: window.holdStill.game.activeItems.active.some((item) => item.kind === 'adrenaline'),
    }));
    check('items: a guest using adrenaline gets the boost instead of throwing it', stim.adrenaline > 0 && !stim.held && !stim.thrown, stim);

    await host.evaluate(() => {
      const [remote] = window.holdStill.coop.remotes.values();
      remote.inventory[0] = 'salts';
    });
    await until(guest, () => window.holdStill.game.player.inventory.slots.includes('salts'));
    await use('salts');
    await wait(300);
    const salts = await guest.evaluate(() => ({
      saltsFor: window.holdStill.game.player.saltsFor,
      held: window.holdStill.game.player.inventory.slots.includes('salts'),
      thrown: window.holdStill.game.activeItems.active.some((item) => item.kind === 'salts'),
    }));
    check('items: a guest using smelling salts gets the buff instead of throwing them', salts.saltsFor > 0 && !salts.held && !salts.thrown, salts);

    await host.evaluate(() => window.holdStill.game.activeItems.reset());
    await guest.evaluate(() => {
      const { net } = window.holdStill.coop;
      net.action('use', { slot: 0, kind: 'flare' });
      net.action('item', { kind: 'flare', x: 5, y: 1, z: 5, velocity: [0, 0, 0] });
    });
    await wait(400);
    check('items: a guest cannot use what they do not have', (await playing(host)).length === 0);
  },

  async lockers({ host, guest }) {
    await startRound(host, guest);
    const front = await host.evaluate(() => { const { x, z } = window.holdStill.game.level.lockers[0].front; return { x, z }; });
    await place(host, guest, front);
    await pressOnLocker(guest, 0);
    await wait(1000);
    check('locker: a guest hides, and stays hidden', (await selfOn(guest)).locker === 0 && (await remoteOn(host)).locker === 0);

    await place(host, host, front);
    await pressOnLocker(host, 0);
    check('locker: the host cannot take one in use', (await selfOn(host)).locker === -1);

    await pressOnLocker(guest, 0, 'leave');
    await wait(500);
    check('locker: a guest can leave', (await selfOn(guest)).locker === -1 && (await remoteOn(host)).locker === -1);

    await pressOnLocker(host, 0);
    await place(host, guest, front);
    await pressOnLocker(guest, 0);
    await wait(500);
    check('locker: a guest cannot take one in use',
      (await selfOn(host)).locker === 0 && (await selfOn(guest)).locker === -1 && (await remoteOn(host)).locker === -1);
  },

  async spoofing({ host, guest }) {
    await startRound(host, guest);
    const start = await START(host);
    await place(host, guest, start);
    await host.evaluate(() => {
      const { monster } = window.holdStill.game;
      window.heard = [];
      const { hear } = monster;
      monster.hear = function spy(x, z, radius) { window.heard.push({ x, z, radius }); return hear.call(this, x, z, radius); };
    });
    await guest.evaluate(() => {
      const { coop } = window.holdStill;
      coop._sendPose = () => {};
      for (let i = 0; i < 10; i++) {
        coop.net.pose({
          x: 9, z: 5, yaw: 1e300, pitch: 99, eye: 50, stamina: 50, inventory: ['bottle', 'battery', 'adrenaline'], fuses: 3,
          selected: 99, downed: true, escaped: true, locker: true, living: false,
        });
        coop.net.pose({ x: NaN, z: '7', yaw: null, selected: '__proto__' });
        coop.net.pose({ x: 1e9, z: -1e9 });
        coop.net.action('noise', { x: 5, z: 5, radius: 9999 });
        coop.net.action('noise', { radius: -4 });
        coop.net.action('noise', { radius: 'loud' });
      }
    });
    await wait(500);
    const seen = await remoteOn(host);
    check('spoof: carried and downed/escaped claims are ignored',
      seen.inventory.every((slot) => slot === null) && seen.fuses === 0 && !seen.downed && !seen.escaped && seen.locker === -1, seen);
    check('spoof: jumping across the map is refused', Math.hypot(seen.x - start.x, seen.z - start.z) < 6, seen);
    const look = await host.evaluate(() => { const [r] = window.holdStill.coop.remotes.values(); return { pitch: r.pitch, eye: r.eye, stamina: r.stamina, selected: r.selected, held: r.hand.kind, pockets: r.inventory.length }; });
    check('spoof: view values are clamped', look.pitch <= 1.45 && look.eye <= 1.65 && look.stamina <= 4, look);
    // Slot 3 is the flashlight pocket. A claimed index past that clamps there, and a claimed bottle never appears in the hand.
    check('spoof: the selected pocket is a real one, and claiming items does not put them in their hand',
      look.selected === look.pockets && look.held === 'flashlight', look);
    const heard = await host.evaluate(() => window.heard);
    check('spoof: noise is capped, throttled and heard where the player is', heard.length >= 1 && heard.length <= 6
      && heard.every((n) => n.radius > 0 && n.radius <= 35 * 1.55 && Math.hypot(n.x - seen.x, n.z - seen.z) < 6), heard);
    await guest.evaluate(() => { delete window.holdStill.coop._sendPose; });
  },

  async revives({ host, guest }) {
    await startRound(host, guest);
    const start = await START(host);
    const guestId = await guest.evaluate(() => window.holdStill.coop.playerId);
    const hold = (page, on) => page.evaluate((down) => window.holdStill.input.keys[down ? 'add' : 'delete']('KeyE'), on);
    const isDowned = (page) => page.evaluate(() => window.holdStill.coop.downed);
    /** Seconds from now until the player on `page` is up, or null if that takes more than `limit`. */
    const timeUntilUp = async (page, limit) => {
      const from = Date.now();
      return await until(page, () => !window.holdStill.coop.downed, null, limit) ? (Date.now() - from) / 1000 : null;
    };

    await place(host, host, start);
    await place(host, guest, { x: start.x + 1, z: start.z });
    await host.evaluate(() => window.holdStill.game.monster.onCatch('chase'));
    await finishDownedSave(host);
    await until(guest, () => [...window.holdStill.coop.remotes.values()][0].downed);
    check('downed host: the host is down and the round goes on',
      await isDowned(host) && await guest.evaluate(() => window.holdStill.game.mode) === 'playing');

    const before = await guest.evaluate(() => ({ seconds: window.holdStill.game.seconds, x: window.holdStill.game.monster.x }));
    await host.evaluate(() => { window.holdStill.game.monster.x += 3; });
    await wait(1500);
    const after = await guest.evaluate(() => ({ seconds: window.holdStill.game.seconds, x: window.holdStill.game.monster.x }));
    check('downed host: the world keeps moving for the guest', after.seconds - before.seconds > 1 && Math.abs(after.x - before.x - 3) < 0.5, { before, after });

    await place(host, guest, { x: start.x + 3.2, z: start.z });
    await guest.evaluate((id) => {
      // A modified client that claims to be reviving from too far away.
      const { coop } = window.holdStill;
      window.fake = setInterval(() => { for (let i = 0; i < 2; i++) coop.net.pose({ isStill: true, revivingId: id }); }, 50);
    }, await host.evaluate(() => window.holdStill.coop.playerId));
    check('revive: refused from more than 2.4 m', await timeUntilUp(host, 4500) === null);
    await guest.evaluate(() => clearInterval(window.fake));

    await place(host, guest, { x: start.x + 1, z: start.z });
    await hold(guest, true);
    await until(host, () => window.holdStill.coop.revives.size > 0);
    await wait(2000);
    await place(host, guest, { x: start.x + 3.2, z: start.z });
    await until(host, () => window.holdStill.coop.revives.size === 0, null, 4000);
    await place(host, guest, { x: start.x + 1, z: start.z });
    const restarted = await timeUntilUp(host, 8000);
    check('revive: walking off starts it again', restarted !== null && restarted > 2.6 && restarted < 4.2, restarted);
    await hold(guest, false);

    await host.evaluate((id) => window.holdStill.coop.downRemote(id, 'chase'), guestId);
    await finishDownedSave(host);
    await until(guest, () => window.holdStill.coop.downed);
    await place(host, guest, { x: start.x + 1, z: start.z });
    const alive = await guest.evaluate(() => window.holdStill.game.seconds);
    await wait(600);
    check('downed guest: still gets the world', await guest.evaluate(() => window.holdStill.game.seconds) > alive);
    await hold(host, true);
    const byHost = await timeUntilUp(guest, 6000);
    await hold(host, false);
    check('revive: takes about 3.2 s for the host', byHost !== null && byHost > 2.9 && byHost < 4.2, byHost);

    await host.evaluate(() => {
      window.holdStill.coop.downCounts.clear();
      window.holdStill.game.monster.onCatch('chase');
    });
    await finishDownedSave(host);
    await until(guest, () => [...window.holdStill.coop.remotes.values()][0].downed);
    await hold(guest, true);
    const byGuest = await timeUntilUp(host, 6000);
    await hold(guest, false);
    check('revive: takes about 3.2 s for a guest', byGuest !== null && byGuest > 2.9 && byGuest < 4.2, byGuest);
  },

  async outcomes({ host, guest }) {
    const exit = await host.evaluate(() => { const { x, z } = window.holdStill.game.level.find('X')[0]; return { x, z }; });
    const ends = () => Promise.all([host, guest].map((page) => page.evaluate(() => ({
      mode: window.holdStill.game.mode, title: window.holdStill.ui.root.querySelector('.page-results h2')?.textContent, ends: window.ends.length,
      shown: window.holdStill.ui.screen === 'results',
    }))));
    for (const [label, first, second] of [['host first', host, guest], ['guest first', guest, host]]) {
      await startRound(host, guest);
      await host.evaluate(() => window.holdStill.game.world.restorePower());
      await until(guest, () => window.holdStill.game.level.exitOpen);
      await place(host, first, exit);
      const out = await until(first, () => window.holdStill.coop.escaped);
      const waiting = (await ends()).every((e) => e.mode === 'playing');
      check(`win, ${label}: the first one out waits for the other`, out && waiting);
      await place(host, second, exit);
      await wait(3500); // the solo escape used to raise a second end screen after about this long
      const done = await ends();
      check(`win, ${label}: both see one winning end screen`,
        done.every((e) => e.mode === 'over' && e.shown && e.ends === 1 && e.title === 'You got out'), done);
    }

    await startRound(host, guest);
    await host.evaluate(() => {
      const { game, coop } = window.holdStill;
      const save = () => {
        if (!coop.grab) return;
        coop.grab.t = (coop.grab.contact ?? 0) + 0.05;
        coop._applyKillSave('downed');
      };
      game.monster.onCatch('chase');
      save();
      game.monster.onCatchRemote([...coop.remotes.keys()][0], 'chase');
      save();
    });
    await until(host, () => window.holdStill.game.mode === 'over', null, 25000);
    await until(guest, () => window.holdStill.game.mode === 'over', null, 25000);
    const wiped = await ends();
    check('wipe: both see the losing end screen', wiped.every((e) => e.mode === 'over' && e.ends === 1 && e.title === 'No one made it'), wiped);
  },

  async reconnecting({ host, guest }) {
    await startRound(host, guest);
    const id = await guest.evaluate(() => window.holdStill.coop.playerId);
    await guest.evaluate(() => window.holdStill.coop.net.ws.close());
    await until(guest, () => !window.holdStill.coop.net.connected);
    await until(guest, () => window.holdStill.coop.net.connected);
    const from = await guest.evaluate(() => window.holdStill.game.seconds);
    await wait(500);
    const now = await guest.evaluate(() => ({ id: window.holdStill.coop.playerId, seconds: window.holdStill.game.seconds, mode: window.holdStill.game.mode }));
    check('reconnect: a dropped guest carries on in the same round', now.id === id && now.mode === 'playing' && now.seconds > from, now);

    await host.evaluate(() => window.holdStill.coop.net.ws.close());
    await wait(1500);
    const later = await guest.evaluate(() => window.holdStill.game.seconds);
    await wait(500);
    check('reconnect: a dropped host does too', await guest.evaluate(() => window.holdStill.game.seconds) > later);

    // The published host asks for this before it cuts a connection.
    const swapped = await guest.evaluate(() => {
      const { net } = window.holdStill.coop;
      const old = net.ws;
      let drops = 0;
      net.on('reconnecting', () => { drops++; });
      old.onmessage({ data: '{"type":"renew"}' });
      return new Promise((resolve) => { setTimeout(() => resolve(net.ws !== old && net.connected && drops === 0), 800); });
    });
    check('reconnect: moving to a fresh connection goes unnoticed', swapped);
  },

  async reloadRejoin() {
    const { page: host, code } = await hostRoom();
    const guest = await joinRoom(code);
    await startRound(host, guest);
    const guestId = await guest.evaluate(() => window.holdStill.coop.playerId);
    await guest.evaluate(() => {
      const { coop } = window.holdStill;
      const token = coop.net.session?.token;
      if (!token) throw new Error('missing session token');
      sessionStorage.setItem('holdStill.session', JSON.stringify({
        code: coop.code, token, name: coop.localName, at: Date.now(), ttl: 60000,
      }));
    });
    await guest.reload();
    await ready(guest);
    const reloaded = await until(guest, () => window.holdStill.ui.screen === 'hud' && window.holdStill.game.mode === 'playing', null, 150000);
    const back = await guest.evaluate(() => ({
      id: window.holdStill.coop.playerId,
      mode: window.holdStill.game.mode,
      screen: window.holdStill.ui.screen,
      err: window.holdStill.ui.root.querySelector('.form-error')?.textContent,
    }));
    check('reload: a full page reload rejoins within the grace window', reloaded && back.id === guestId && back.mode === 'playing', back);
    await Promise.all([host, guest].map((page) => page.context().close()));
  },

  async presence({ host, guest }) {
    await startRound(host, guest);
    const start = await START(host);
    await place(host, guest, start);
    for (const [yaw, pitch] of [[0, 0], [Math.PI / 2, 0.4], [2.5, -0.5]]) {
      await guest.evaluate((aim) => {
        const { player } = window.holdStill.game;
        Object.assign(player, aim);
        if (!player.flashlightOn) player.toggleFlashlight();
      }, { yaw, pitch });
      await wait(900);
      const beam = await host.evaluate(() => {
        const [r] = window.holdStill.coop.remotes.values();
        r.root.updateMatrixWorld(true);
        const from = r.light.getWorldPosition(r.light.position.clone());
        const to = r.lightTarget.getWorldPosition(from.clone()).sub(from).normalize();
        return { off: Math.hypot(from.x - r.x, from.z - r.z), x: to.x, y: to.y, z: to.z, on: r.light.intensity > 0 };
      });
      const wanted = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
      const miss = Math.hypot(beam.x - wanted.x, beam.y - wanted.y, beam.z - wanted.z);
      check(`beam: a teammate's flashlight points where they look (yaw ${yaw.toFixed(1)}, pitch ${pitch})`, beam.on && beam.off < 0.3 && miss < 0.1, { beam, wanted });
    }

    await guest.evaluate(() => {
      const { monster } = window.holdStill.game;
      window.steps = [];
      monster.stepSound = (weight) => { window.steps.push(weight); };
    });
    const walk = async (speed) => {
      await guest.evaluate(() => { window.steps.length = 0; });
      await host.evaluate((pace) => {
        const { monster } = window.holdStill.game;
        const from = performance.now();
        const { x } = monster;
        monster.speed = pace;
        monster.updateParty = () => { monster.x = x + Math.min(3, (performance.now() - from) / 1000) * pace; };
      }, speed);
      await wait(3600);
      return guest.evaluate(() => [...window.steps]);
    };
    const walking = await walk(2);
    const running = await walk(5);
    check('footsteps: a guest hears it walk and run', walking.length >= 2 && walking.every((w) => w === 0.6)
      && running.length >= 2 && running.every((w) => w === 1), { walking, running });
    const still = await guest.evaluate(() => { window.steps.length = 0; return new Promise((resolve) => { setTimeout(() => resolve(window.steps.length), 1000); }); });
    check('footsteps: and hears nothing when it stands still', still === 0, still);

    // As in a hidden tab: no frames, so only the game's own fallback can move the round on.
    const setHidden = (hidden) => host.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await host.evaluate(() => { clearInterval(window.stepper); });
    await wait(300);
    const clock = () => guest.evaluate(() => window.holdStill.coop.latestState.seconds); // as sent by the host
    const frozen = await clock();
    await wait(800);
    const stopped = await clock() - frozen;
    await setHidden(true);
    await wait(300);
    const from = await clock();
    await wait(2000);
    const ran = await clock() - from;
    await setHidden(false);
    check('hidden host: the round goes on for the guest', stopped < 0.1 && ran > 1.6 && ran < 2.4, { stopped, ran });
    await host.evaluate(() => {
      const { game, input } = window.holdStill;
      let last = performance.now();
      window.stepper = setInterval(() => { const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt > 0) game.update(dt, input.keys); }, 30);
    });
  },

  async getaway() {
    const round = await missionRound('getaway');
    const { host, guest } = round;
    for (const thing of ['o.fuelThings[0]', 'o.fuelThings[1]', 'o.keysThing']) await guestPress(round, thing);
    const carried = [(await selfOn(guest)).inventory, (await remoteOn(host)).inventory];
    check('getaway: a guest can carry both cans and the keys', carried.every((slots) => [...slots].sort().join() === 'carkeys,fuel,fuel'), carried);
    for (let i = 0; i < 3; i++) await guestPress(round, 'o.vehicleThing');
    check('getaway: and put them in the car', await missionIs(host, 'o.fuelLoaded === 2 && o.keysLoaded') && await missionIs(guest, 'o.fuelLoaded === 2 && o.keysLoaded'));

    await place(host, guest, await mission(guest, '({ x: o.vehicleThing.x, z: o.vehicleThing.z })'));
    await guest.evaluate(() => window.holdStill.input.keys.add('KeyE'));
    const cranking = await missionIs(host, 'o.startHold.progress > 0.2') && await missionIs(guest, 'o.startHold.progress > 0.2');
    await guest.evaluate(() => window.holdStill.input.keys.delete('KeyE'));
    check('getaway: a guest holding [E] turns the engine over, on both screens', cranking);
    check('getaway: letting go starts it again from nothing', await missionIs(host, 'o.startHold.progress === 0 && !o.vehicleStarted'));
    const started = await holdUntil(round, guest, 'o.vehicleThing', 'o.vehicleStarted', 9000);
    check('getaway: holding it all the way opens the exit for everyone', started && await missionIs(guest, 'o.exitUnlocked && game.level.exitOpen'));
    const exit = await mission(host, "(({ x, z }) => ({ x, z }))(game.level.find('X')[0])");
    await place(host, guest, exit);
    await place(host, host, exit);
    const [ok, seen] = await bothSee(round, 'You got away');
    check('getaway: both players see its own ending', ok, seen);
    await round.close();
  },

  async evidence() {
    const round = await missionRound('evidence');
    const { host, guest } = round;
    await guestPress(round, 'o.cameraThing');
    check('evidence: a guest can take the camera', (await selfOn(guest)).inventory.includes('camera') && await missionIs(guest, 'o.hudState().hasCamera'));
    for (let i = 0; i < 5; i++) {
      await place(host, guest, await mission(guest, `({ x: o.anomalies[${i}].x, z: o.anomalies[${i}].z })`));
      await guest.evaluate(() => { const { game } = window.holdStill; game.player.inventory.select(game.player.inventory.slots.indexOf('camera')); game.act('use'); });
      await wait(1100);
    }
    const photos = [await mission(host, 'o.hudState().photos'), await mission(guest, 'o.hudState().photos')];
    check('evidence: the guest photographs all five, and keeps the camera', photos.join() === '5,5' && (await remoteOn(host)).inventory.includes('camera'), photos);
    check('evidence: what was photographed stays in view for the guest', await mission(guest, 'o.anomalies.every((a) => a.object.visible)'));
    await guestPress(round, "o.interactables().find((t) => t.kind === 'lockedExit')");
    check('evidence: the guest unlocks the exit', await missionIs(host, 'o.exitUnlocked') && await missionIs(guest, 'o.exitUnlocked'));

    // The one carrying the camera leaves for good.
    await guest.context().close();
    await host.evaluate(() => { const { coop } = window.holdStill; for (const remote of coop.remotes.values()) remote.inventory.fill(null); });
    check('evidence: a camera that left with its owner turns up again', await missionIs(host, '!o.cameraThing.taken', 8000));
    await host.context().close();
  },

  async beacons() {
    const round = await missionRound('beacons');
    const { host, guest } = round;
    const lit = [];
    for (let i = 0; i < 3; i++) lit.push(await holdUntil(round, i === 1 ? host : guest, `o.beaconThings[${i}]`, `o.beaconThings[${i}].taken`, 7000));
    check('beacons: host and guest light the fires between them', lit.every(Boolean) && await missionIs(guest, 'o.waitStarted && o.beaconThings.every((b) => b.taken)'), lit);
    await place(host, guest, await mission(guest, '({ x: o.extractThing.x, z: o.extractThing.z })'));
    check('beacons: a guest who reaches extraction is out, and the host plays on', await missionIs(guest, 'coop.escaped') && await mission(host, "game.mode === 'playing' && !coop.escaped"));
    await host.evaluate(() => { window.holdStill.game.objectives.waitLeft = 0.3; });
    const [ok, seen] = await bothSee(round, 'The helicopter came');
    check('beacons: the helicopter takes everyone else', ok, seen);
    await round.close();
  },

  async lockdown() {
    const round = await missionRound('lockdown');
    const { host, guest } = round;
    for (const panel of [0, 1]) {
      await guestPress(round, `o.things[${panel * 3}]`);
      const order = await mission(host, `o.breakers[${panel}].order`);
      check(`lockdown: panel ${panel + 1} reads the same for both`, await missionIs(guest, `o.breakers[${panel}].revealed && o.breakers[${panel}].order.join() === '${order.join()}'`), order);
      for (const number of order) await guestPress(round, `o.things[${panel * 3 + number}]`);
      check(`lockdown: the guest sets panel ${panel + 1}`, await missionIs(host, `o.breakers[${panel}].solved`) && await missionIs(guest, `o.breakers[${panel}].solved`));
    }
    const open = await holdUntil(round, guest, 'o.blastThing', 'o.doorOpen', 11000);
    check('lockdown: the guest forces the door for everyone', open && await missionIs(guest, 'o.doorOpen && game.level.exitOpen'));
    await round.close();
  },

  async supply() {
    const round = await missionRound('supply');
    const { host, guest } = round;
    const guestId = await mission(guest, 'coop.playerId');
    await guestPress(round, 'o.medicineThings[0]');
    await guestPress(round, 'o.medicineThings[1]');
    check('supply: a guest carries one medicine at a time', (await remoteOn(host)).inventory.filter((kind) => kind === 'medicine').length === 1
      && await mission(guest, '!o.medicineThings[1].taken'));
    await guestPress(round, 'o.dropThing');
    check('supply: delivering it saves a checkpoint for both', await missionIs(host, 'o.delivered === 1 && o.checkpoint') && await missionIs(guest, 'o.delivered === 1 && o.checkpoint'));
    await host.evaluate((id) => window.holdStill.coop.downRemote(id, 'chase'), guestId);
    check('supply: nobody can be caught in the safe room', !(await remoteOn(host)).downed);

    const away = await mission(host, '({ x: o.medicineThings[2].x, z: o.medicineThings[2].z })');
    await place(host, guest, away);
    await place(host, host, away);
    const catchBoth = () => host.evaluate((id) => {
      const { coop, game } = window.holdStill;
      const save = () => {
        if (!coop.grab) return;
        coop.grab.t = (coop.grab.contact ?? 0) + 0.05;
        coop._applyKillSave('downed');
      };
      coop.downRemote(id, 'chase');
      save();
      game.caught('chase');
      save();
    }, guestId);
    await catchBoth();
    const inside = 'o.protects(game.player) && !coop.downed && !o.checkpoint';
    const woke = await until(guest, () => {
      const { game, coop } = window.holdStill;
      return game.objectives.protects(game.player) && !coop.downed && !game.objectives.checkpoint;
    }, null, 4000);
    check('supply: with the whole team down, everyone wakes in the safe room', woke && await missionIs(host, inside),
      [await selfOn(host), await selfOn(guest)]);
    await wait(200);
    check('supply: and the host agrees where the guest is', await mission(host, 'o.protects([...coop.remotes.values()][0].at)'));
    await place(host, guest, away);
    await place(host, host, away);
    await catchBoth();
    const ends = [await endOn(host), await endOn(guest)];
    check('supply: the second time is the end', ends.every((end) => end && !end.escaped), ends);
    await round.close();
  },

  async dawn() {
    const round = await missionRound('dawn');
    const { host, guest } = round;
    await host.evaluate(() => { window.holdStill.game.objectives.dawnElapsed = 200; });
    check('dawn: the guest sees the same clock', await missionIs(guest, 'Math.abs(o.dawnElapsed - 200) < 3'), await mission(guest, 'o.dawnElapsed'));
    await host.evaluate((id) => window.holdStill.coop.downRemote(id, 'chase'), await mission(guest, 'coop.playerId'));
    await finishDownedSave(host);
    await host.evaluate(() => { const { objectives: o } = window.holdStill.game; o.dawnElapsed = o.dawnDuration - 0.3; });
    const [ok, seen] = await bothSee(round, 'Sunrise');
    check('dawn: one survivor at sunrise wins it for both', ok, seen);
    check('dawn: the end screen shows the sunrise', await guest.evaluate(() => !!window.holdStill.ui.root.querySelector('.page-results.sunrise')));
    await round.close();
  },

  async cries() {
    // What makes each monster cry out, using its own code on the host, and the sound the guest should get for it.
    const cases = {
      watcher: [
        ['screams at a sound close by', 'alert', (m) => { m.state = 'patrol'; m.goal = null; m.hear(m.x, m.z, 30); }],
        ['growls at a sound far away', 'growl', (m, far) => { m.state = 'patrol'; m.goal = null; m.hear(far.x, far.z, 500); }],
        ['shrieks when deafened', 'hurt', (m) => { m.stun(); }],
      ],
      hollow: [
        ['sniffs and growls at a sound', 'growl', (m, far) => { m.state = 'patrol'; m.goal = null; m.hear(far.x, far.z, 500); }],
        ['calls out at the squeal', 'hollowCall', (m) => { m.stun(); }],
      ],
      still: [['locks up with a crack', 'stoneLock', (m) => { m.stun(); }]],
      crawler: [
        ['shrieks in a snare', 'hurt', (m) => { m.state = 'prowl'; m.snare(5); }],
        ['bangs back into the vents', 'grateBurst', (m) => { m.state = 'prowl'; m.stun(); }],
      ],
    };
    for (const [monster, triggers] of Object.entries(cases)) {
      const room = await hostRoom(`&monster=${monster}&wildcard=off`);
      const guest = await joinRoom(room.code);
      await startRound(room.page, guest);
      for (const page of [room.page, guest]) {
        await page.evaluate(() => {
          const { monster } = window.holdStill.game;
          monster.update = () => {};
          monster.x = 10;
          monster.z = 10;
        });
      }
      for (const page of [room.page, guest]) {
        await page.evaluate(() => {
          const { audio } = window.holdStill.game;
          window.cries = [];
          for (const kind of ['alert', 'growl', 'hurt']) audio[kind] = (at) => { window.cries.push({ kind, x: at.x, z: at.z }); };
          // The other cries are made of these. Everything here with a place comes from the monster, which isn't walking.
          for (const part of ['burst', 'tone']) audio[part] = ({ at, freq, from }) => { if (at) window.cries.push({ kind: part, x: at.x, z: at.z, freq, from }); };
        });
      }
      const parts = { hollowCall: 'tone', stoneLock: 'burst', grateBurst: 'burst' };
      for (const [what, sound, trigger] of triggers) {
        for (const page of [room.page, guest]) await page.evaluate(() => { window.cries.length = 0; });
        const far = await room.page.evaluate(() => { const { x, z } = window.holdStill.game.level.find('X')[0]; return { x, z }; });
        await room.page.evaluate(`(${trigger})(window.holdStill.game.monster, ${JSON.stringify(far)})`);
        await room.page.evaluate(() => {
          const { coop, game } = window.holdStill;
          if (coop.isHost) coop.net.state(coop.buildSnapshot());
        });
        await wait(600);
        const [here, there] = await Promise.all([room.page, guest].map((page) => page.evaluate(() => window.cries)));
        const primary = parts[sound] ?? sound;
        const ofKind = (list, kind) => list.filter((c) => c.kind === kind);
        const hereK = ofKind(here, primary);
        const thereK = ofKind(there, primary);
        const at = await room.page.evaluate(() => { const { x, z } = window.holdStill.game.monster; return { x, z }; });
        const near = (c) => Math.hypot(c.x - at.x, c.z - at.z) < 8;
        const hereOnce = hereK.filter(near);
        const thereOnce = thereK.filter(near);
        check(`cries: ${monster} ${what}, once, for the host and the guest`, hereOnce.length > 0 && thereOnce.length > 0, { here, there, at, primary });
      }
      if (monster === 'watcher') {
        await guest.evaluate(() => { window.cries.length = 0; });
        await room.page.evaluate(() => {
          const { coop } = window.holdStill;
          coop.net.state({ ...coop.buildSnapshot(), cries: [{ kind: 'constructor' }, { kind: 'caught' }, null, ...Array(50).fill({ kind: 'growl', strength: 1e9 })] });
        });
        await wait(400);
        const odd = await guest.evaluate(() => window.cries);
        check('cries: a hostile host cannot play unknown or endless ones', odd.length <= 8 && odd.every((c) => c.kind === 'growl'), odd);
      }
      await Promise.all([room.page, guest].map((page) => page.context().close()));
    }
  },

  async sounds() {
    const room = await hostRoom('&wildcard=hush');
    const guest = await joinRoom(room.code);
    await startRound(room.page, guest);
    const start = await START(room.page);
    await place(room.page, guest, start);
    for (const page of [room.page, guest]) {
      await page.evaluate(() => {
        const { audio } = window.holdStill.game;
        window.sounds = [];
        for (const name of ['squeal', 'lockerDoor']) audio[name] = (at) => window.sounds.push({ name, at: at ? { x: at.x, z: at.z } : null });
        audio.footstep = (volume, at) => window.sounds.push({ name: 'footstep', at: at ?? null, volume });
        audio.burst = audio.tone = ({ at }) => { if (at) window.sounds.push({ name: 'part', at: { x: at.x, z: at.z } }); };
      });
    }
    const heard = (page, name) => page.evaluate((what) => window.sounds.filter((s) => s.name === what), name);
    const by = (spot) => (sound) => sound.at && Math.hypot(sound.at.x - spot.x, sound.at.z - spot.z) < 3;

    await wait(300);
    check('sounds: a teammate standing still makes none', (await Promise.all([room.page, guest].flatMap((page) => ['footstep', 'squeal', 'lockerDoor'].map((name) => heard(page, name))))).every((list) => list.length === 0));

    for (const [who, from, to] of [['host', room.page, guest], ['guest', guest, room.page]]) {
      await to.evaluate(() => { window.sounds.length = 0; });
      await from.evaluate(() => window.holdStill.game.fireBurst());
      await wait(500);
      const squeals = await heard(to, 'squeal');
      check(`sounds: the ${who}'s squeal is heard once, from where they are`, squeals.length === 1 && squeals.every(by(start)), squeals);

      await from.evaluate(() => window.holdStill.input.keys.add('KeyW'));
      await wait(1500);
      await from.evaluate(() => window.holdStill.input.keys.delete('KeyW'));
      const at = await from.evaluate(() => ({ x: window.holdStill.game.player.x, z: window.holdStill.game.player.z }));
      const steps = (await heard(to, 'footstep')).filter((s) => s.at);
      check(`sounds: the ${who}'s footsteps are heard, from where they are`, steps.length > 0 && by(at)(steps.at(-1)), { steps, at });
    }

    await guest.evaluate(() => { window.sounds.length = 0; });
    const locker = await room.page.evaluate(() => { const { game } = window.holdStill; game.hide(game.level.lockers[0]); return { x: game.level.lockers[0].x, z: game.level.lockers[0].z }; });
    await wait(500);
    const doors = await heard(guest, 'lockerDoor');
    check("sounds: the guest hears the host's locker, once", doors.length === 1 && doors.every(by(locker)), doors);

    // A wildcard's cry goes out from where the host has it, which is not where the main monster is.
    await guest.evaluate(() => { window.sounds.length = 0; });
    const wildcard = await room.page.evaluate(() => {
      const { game } = window.holdStill;
      const { x, z } = game.level.find('X')[0];
      Object.assign(game.wildcards[0], { x, z });
      game.wildcards[0].overload({ x, z });
      return { x, z };
    });
    await wait(400);
    const cries = await heard(guest, 'part');
    check('sounds: the guest hears a wildcard, from where it is', cries.some(by(wildcard)), cries);
    await Promise.all([room.page, guest].map((page) => page.context().close()));
  },

  async radio() {
    const room = await hostRoom('&mode=radio');
    const guest = await joinRoom(room.code);
    const pages = [room.page, guest];
    await startRound(room.page, guest);
    // The wail and the monster's growl are the same sound, so the monster is kept from answering.
    await room.page.evaluate(() => { window.holdStill.game.monster.hear = () => {}; });
    for (const page of pages) {
      await page.evaluate(() => {
        window.wails = [];
        window.holdStill.game.audio.growl = ({ x, z }) => { window.wails.push({ x, z }); };
      });
    }
    const spot = (what) => room.page.evaluate((name) => { const { x, z } = window.holdStill.game.objectives[name]; return { x, z }; }, what);
    /** Sets off one wail, and checks that both players heard it from `at`, and once. */
    const wail = async (label, at) => {
      for (const page of pages) await page.evaluate(() => { window.wails.length = 0; });
      await room.page.evaluate(() => { window.holdStill.game.objectives.nextCry = 0; });
      await wait(700);
      const heard = await Promise.all(pages.map((page) => page.evaluate(() => window.wails)));
      check(`radio: ${label}`, heard.every((list) => list.length === 1 && Math.hypot(list[0].x - at.x, list[0].z - at.z) < 1), { heard, at });
    };
    const use = (page, name) => page.evaluate((what) => {
      const { game } = window.holdStill;
      game.target = game.objectives[what];
      game.act('interact');
    }, name);

    const radio = await spot('radioThing');
    await place(room.page, guest, radio);
    await use(guest, 'radioThing');
    await until(guest, () => window.holdStill.game.objectives.carryingRadio);
    await wail('both hear it wail in the hands of the guest carrying it', radio);

    const start = await START(room.page);
    await place(room.page, room.page, start);
    await room.page.evaluate(() => { window.holdStill.game.objectives.carrier = { id: window.holdStill.coop.playerId }; });
    await wait(300);
    await wail('both hear it when the host carries it', start);

    await room.page.evaluate((id) => { window.holdStill.game.objectives.carrier = { id }; }, await guest.evaluate(() => window.holdStill.coop.playerId));
    const cradle = await spot('cradleThing');
    await place(room.page, guest, await room.page.evaluate(({ x, z }) => { const c = window.holdStill.game.level.nearestFloor(x, z); return { x: c.x, z: c.z }; }, cradle));
    await use(guest, 'cradleThing');
    const placed = await until(guest, () => window.holdStill.game.objectives.radioPlaced);
    check('radio: the guest can put it in the cradle', placed);
    await wait(1200);
    await wail('both hear it from the cradle', cradle);
    await Promise.all(pages.map((page) => page.context().close()));
  },

  async text() {
    const room = await hostRoom('', '<b>H</b>');
    const evil = '<img src=x onerror=window.pwned=1>';
    const guest = await joinRoom(room.code, '<img src=x onerror=');
    await guest.fill('#hs-lobby-chat', evil);
    await guest.press('#hs-lobby-chat', 'Enter');
    await until(room.page, (t) => window.holdStill.ui.root.querySelector('.lobby-chat-log').textContent.includes(t), evil);
    // A server that let a longer name through must not matter either.
    await room.page.evaluate((name) => {
      const { coop } = window.holdStill;
      coop.net.emit('chat', { name, text: name });
      coop.net.emit('error', { message: name });
    }, evil);
    await startRound(room.page, guest);
    const start = await START(room.page);
    await place(room.page, room.page, start);
    await place(room.page, guest, start);
    await room.page.evaluate(() => { const { coop } = window.holdStill; coop.downRemote([...coop.remotes.keys()][0], 'chase'); });
    await finishDownedSave(room.page);
    await wait(500);
    const prompt = await room.page.textContent('[data-h="prompt"]');
    check('xss: the revive prompt shows the name as text', prompt.includes('<img src=x'), prompt);
    for (const [who, page] of [['host', room.page], ['guest', guest]]) {
      const found = await page.evaluate(() => ({
        pwned: window.pwned,
        tags: window.holdStill.ui.root.querySelectorAll('.hud-view img, .hud-view b b, .toasts img, .toasts b').length,
      }));
      check(`xss: names and chat stay text for the ${who}`, !found.pwned && found.tags === 0, found);
    }

    // A modified host can put anything in the world it sends. The real host is silenced first, so this is what is shown.
    const odd = '"><img src=x onerror=window.pwned=1>';
    await room.page.evaluate((bad) => {
      const { coop, game } = window.holdStill;
      const snapshot = coop.buildSnapshot();
      for (const player of snapshot.players) Object.assign(player, { inventory: [bad, 'constructor', { bad }], fuses: bad, locker: bad, name: bad });
      Object.assign(snapshot, { installed: bad, seconds: bad, events: [{ text: bad, seconds: 5 }, null] });
      snapshot.objectives = { taken: [true, true, true, true], code: [bad, bad, bad], survivor: bad };
      window.realState = coop.net.state;
      coop.net.state = () => {};
      for (const state of [{}, { players: [null], monster: null }, snapshot]) coop.net.send('state', { state });
      game.hud.say('', 0);
    }, odd);
    await wait(600);
    const hostile = await guest.evaluate((bad) => {
      const { game } = window.holdStill;
      // The keycard panel is not up in this mission, so its text is checked directly.
      const { codeText } = Object.assign(Object.create(Object.getPrototypeOf(game.objectives)), { code: [bad], notes: [{ taken: true }] });
      return { pwned: window.pwned, images: window.holdStill.ui.root.querySelectorAll('.hud-view img').length, slots: game.player.inventory.slots, codeText };
    }, odd);
    check('xss: a hostile host cannot put markup or unknown items on a guest\'s screen',
      !hostile.pwned && hostile.images === 0 && hostile.slots.every((slot) => slot === null) && !hostile.codeText.includes('<'), hostile);
    await guest.evaluate((bad) => {
      window.holdStill.game.player.inventory.slots[0] = bad;
    }, odd);
    await wait(200); // the next frame draws it
    check('xss: the inventory bar never prints an unknown item', await guest.evaluate(() => window.holdStill.ui.root.querySelectorAll('.hud-view img').length) === 0);
    await room.page.evaluate(() => { window.holdStill.coop.net.state = window.realState; });

    await room.page.keyboard.press('Enter');
    const focused = await room.page.evaluate(() => window.holdStill.ui.root.activeElement?.id);
    await room.page.keyboard.type('we');
    const keys = await room.page.evaluate(() => window.holdStill.input.keys.size);
    await room.page.keyboard.press('Escape');
    check('chat: Enter opens the text ping, and typing does not move the player', focused === 'hs-chat-game' && keys === 0, { focused, keys });
    await Promise.all([room.page, guest].map((page) => page.context().close()));
  },

  async wraithPossess() {
    const { page: host, code } = await hostRoom('&monster=wraith&wildcard=off');
    const guest = await joinRoom(code);
    await startRound(host, guest);
    const start = await START(host);
    await place(host, host, start);
    await place(host, guest, await FLOOR_AWAY(host, start, 4));
    const guestId = await guest.evaluate(() => window.holdStill.coop.playerId);
    await host.evaluate((id) => {
      const { coop, game } = window.holdStill;
      coop.downRemote(id, 'claim', game.monster);
      if (coop.grabs.has(id)) coop._markDead(id, 'claim', game.monster);
      if (!coop.possess) return;
      coop.possess.phase = 'hunt';
      coop.possess.t = 0;
      const victim = coop.remotes.get(id);
      if (victim) victim._possessedClip = 'Possessed Walk';
      game.monster.possessHidden = true;
    }, guestId);
    const before = await host.evaluate((id) => {
      const r = window.holdStill.coop.remotes.get(id);
      r.update(0.016);
      return { x: r.x, z: r.z, tx: r.at.x, tz: r.at.z, lie: r.body.rotation.x, y: r.root.position.y, clip: r._possessedClip, downed: r.downed };
    }, guestId);
    for (let i = 0; i < 90; i++) {
      await host.evaluate(() => window.holdStill.game.update(0.05, new Set()));
    }
    const after = await host.evaluate((id) => {
      const r = window.holdStill.coop.remotes.get(id);
      r.update(0.016);
      const hostP = window.holdStill.game.player;
      return {
        x: r.x, z: r.z, tx: r.at.x, tz: r.at.z, lie: r.body.rotation.x, y: r.root.position.y,
        clip: r._possessedClip, downed: r.downed, visible: r.root.visible,
        dist: Math.hypot(r.x - hostP.x, r.z - hostP.z),
        targetDist: Math.hypot(r.at.x - hostP.x, r.at.z - hostP.z),
      };
    }, guestId);
    check('wraith possess: the risen body walks toward the living survivor',
      after.downed && /^Possessed (Walk|Attack)$/.test(after.clip)
      && after.lie === 0 && after.visible
      && after.dist < 5.2 && after.targetDist < 5.2
      && Math.hypot(after.x - before.x, after.z - before.z) > 0.8, { before, after });
    await Promise.all([host, guest].map((page) => page.context().close()));
  },

  async wildcardSync() {
    const room = await hostRoom('&wildcard=hush');
    const guest = await joinRoom(room.code);
    await startRound(room.page, guest);
    await wait(400);
    const readGuest = () => guest.evaluate(() => {
      const wild = window.holdStill.game.wildcards[0];
      if (!wild) return null;
      return {
        x: wild.x,
        z: wild.z,
        banished: wild.banished,
        progress: wild.banishProgress,
        visible: wild.model?.root?.visible !== false,
      };
    });
    const a = await readGuest();
    await room.page.evaluate(() => {
      const { game, coop } = window.holdStill;
      const wild = game.wildcards[0];
      const spot = game.level.nearestFloor(wild.x + 6, wild.z - 4);
      wild.x = spot.x;
      wild.z = spot.z;
      wild.banishProgress = 0.4;
      coop.net.state(coop.buildSnapshot());
    });
    await wait(200);
    const b = await readGuest();
    check('wildcard sync: the guest sees it move', a && b && Math.hypot(b.x - a.x, b.z - a.z) > 3, { a, b });
    check('wildcard sync: the guest sees banish progress', b && b.progress > 0.3, b);
    await room.page.evaluate(() => {
      const { game, coop } = window.holdStill;
      game.banishWildcard('hush');
      coop.net.state(coop.buildSnapshot());
    });
    await wait(200);
    const c = await readGuest();
    check('wildcard sync: the guest sees it banished', c && c.banished && c.visible === false, c);
    await Promise.all([room.page, guest].map((page) => page.context().close()));
  },

  /** The last survivor's death is played out for everyone, by whichever creature did it, with the victim's half in time. */
  async teamKills() {
    const strays = ['caller', 'reflection', 'illusioner', 'kappa'];
    const cases = ['watcher', 'inquisitor', 'wraith', 'mourner', 'cold', 'sleeper', 'rot', 'wendigo', ...strays].map((kind) => ({ kind, last: 'guest' }));
    cases.push({ kind: 'inquisitor', last: 'host' }, { kind: 'caller', last: 'host' }, { kind: 'kappa', last: 'host' }, { kind: 'wraith', last: 'guest', gore: false });
    for (const { kind, last, gore = true } of cases) {
      const { page: host, code } = await hostRoom(strays.includes(kind) ? `&monster=watcher&wildcard=${kind}` : `&monster=${kind}&wildcard=off`);
      const guest = await joinRoom(code);
      await startRound(host, guest);
      for (const page of [host, guest]) await page.evaluate((on) => { window.holdStill.ui.settings.values.gore = on; }, gore);
      await host.evaluate(([what, whoLast]) => {
        const { game, coop } = window.holdStill;
        delete game.monster.updateParty;
        const threat = game.monster.kind === what ? game.monster : game.wildcards.find((m) => m.kind === what);
        const [guestId] = [...coop.remotes.keys()];
        const { x, z } = game.level.find('S')[0];
        Object.assign(threat, { x: x + 0.6, z });
        if (what === 'reflection') { // out of its glass
          threat.visible = threat.model.root.visible = true;
          threat.enter('chase');
        }
        const takes = [() => threat.onCatch('chase'), () => threat.onCatchRemote(guestId, 'chase')];
        if (whoLast === 'host') takes.reverse();
        for (const take of takes) take();
      }, [kind, last]);
      const watching = last === 'guest' ? host : guest; // the one who can see the victim's body
      const look = (page) => page.evaluate((what) => {
        const { game, coop } = window.holdStill;
        const threat = [game.monster, ...game.wildcards].find((m) => m.kind === what);
        const [mate] = coop.remotes.values();
        const { model } = threat;
        return {
          clip: model._current?.getClip().name, time: model._current?.time, shown: model.root.visible, at: performance.now(),
          victim: mate.avatar?._clipName, victimTime: mate.avatar?._current?.time, upright: mate.body.rotation.x === 0,
          reach: mate.avatar.mesh.getObjectByName('Hips').getWorldPosition(mate.root.position.clone()).distanceTo(model.root.position), props: coop._remoteGoreFx?._spawned.length ?? 0,
        };
      }, kind);
      await until(watching, (what) => {
        const { game } = window.holdStill;
        return [game.monster, ...game.wildcards].find((m) => m.kind === what).model._current?.time > 0.5;
      }, kind);
      const before = [await look(host), await look(guest)];
      await wait(2500);
      const after = [await look(host), await look(guest)];
      const label = `team kill, ${kind} takes the ${last} last${gore ? '' : ', gore off'}`;
      const right = gore ? /^Gore Kill/ : /^Kill/;
      check(`${label}: it plays its own kill on both screens`, after.every((seen) => right.test(seen.clip ?? '') && seen.shown), after);
      const rates = after.map((seen, i) => (seen.time - before[i].time) / ((seen.at - before[i].at) / 1000));
      check(`${label}: at normal speed`, rates.every((rate) => rate > 0.8 && rate < 1.15), rates);
      const seen = after[watching === host ? 0 : 1];
      check(`${label}: the victim's half plays with it`, (gore ? /^Surv Gore/ : /^Coop /).test(seen.victim ?? '')
        && seen.upright && seen.reach > 0.6 && seen.reach < 2 && Math.abs(seen.victimTime - seen.time) < 0.3, seen);
      if (gore) check(`${label}: with its gore props`, await until(watching, () => window.holdStill.coop._remoteGoreFx?._spawned.length > 0));
      check(`${label}: and then the round ends`, await until(host, () => window.holdStill.game.mode === 'over', null, 12000)
        && await until(guest, () => window.holdStill.game.mode === 'over'));
      await Promise.all([host, guest].map((page) => page.context().close()));
    }
  },

  async lobby() {
    const room = await hostRoom('&map=school');
    await room.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const guest = await joinRoom(room.code); // starts on another map, and only clicks Join once
    const joined = await until(guest, () => window.holdStill?.coop?.players?.length === 2
      && window.holdStill.ui.screen === 'lobby', null, 30000);
    const hostSees = await until(room.page, () => window.holdStill.coop.players.length === 2
      && window.holdStill.ui.screen === 'lobby', null, 30000);
    check('map switch: a joiner lands in the lobby by themselves', joined && guest.url().includes('map=school'), guest.url());
    check('map switch: and appears once in it', hostSees && await room.page.evaluate(() => window.holdStill.coop.players.length) === 2);
    const repaints = await room.page.evaluate(async () => {
      const { coop } = window.holdStill;
      const { onLobby } = coop;
      let count = 0;
      coop.onLobby = (msg) => { count++; onLobby(msg); };
      coop.net.send('setSettings', { settings: coop.settings });
      await new Promise((resolve) => setTimeout(resolve, 1500));
      coop.onLobby = onLobby;
      return count;
    });
    check('lobby: settles after a change, and does not keep re-sending itself', repaints >= 1 && repaints <= 3, repaints);

    for (const name of ['WWWWWWWWWWWWWWWWWW', 'MMMMMMMMMMMMMMMMMM']) {
      await room.page.evaluate(([code, who]) => new Promise((resolve) => {
        const ws = new WebSocket(`ws://${location.host}/ws`);
        (window.extras ??= []).push(ws);
        ws.onopen = () => ws.send(JSON.stringify({ type: 'join', code, name: who }));
        ws.onmessage = (e) => { if (JSON.parse(e.data).type === 'lobby') resolve(); };
      }), [room.code, name]);
    }
    await until(room.page, () => window.holdStill.ui.root.querySelectorAll('.player-slot:not(.vacant)').length === 4);
    for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [1024, 768]]) {
      await room.page.setViewportSize({ width, height });
      const hit = await room.page.evaluate(() => ['[data-action="start-coop"]', '[data-action="leave-lobby"]', '[data-action="copy-invite"]', '#hs-lobby-mission'].filter((selector) => {
        const { root } = window.holdStill.ui;
        const button = root.querySelector(selector);
        const r = button.getBoundingClientRect();
        return [0.05, 0.5, 0.95].some((f) => !button.contains(root.elementFromPoint(r.left + r.width * f, r.top + r.height / 2)));
      }));
      check(`layout: every lobby button is in view and uncovered at ${width}x${height}`, hit.length === 0, hit);
      if (process.env.SHOTS) await room.page.screenshot({ path: `${process.env.SHOTS}/lobby-${width}.png` });
    }
    await room.page.click('[data-action="copy-invite"]');
    await until(room.page, () => !!window.holdStill.ui.root.querySelector('.toast'));
    const toast = await room.page.evaluate(() => { const { textContent, className } = window.holdStill.ui.root.querySelector('.toast'); return { textContent, className }; });
    check('toast: "Invite link copied" is a notice, not an error', toast.textContent === 'Invite link copied' && !/danger/.test(toast.className), toast);
    await Promise.all([room.page, guest].map((page) => page.context().close()));
  },
};

try {
  for (let i = 0; i < 100 && !(await fetch(`${BASE}/health`).then((r) => r.ok, () => false)); i++) await wait(100);
  browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  let pair = null;
  for (const [name, run] of Object.entries(tests)) {
    if (ONLY && name !== ONLY) continue;
    if (run.length > 0 && !pair) {
      const { page: host, code } = await hostRoom();
      pair = { host, guest: await joinRoom(code) };
    }
    try {
      await run(pair);
    } catch (error) {
      check(`${name}: ran to the end`, false, String(error));
    }
    // Every round here ends in the lobby or on the end screen, so the next one can start.
    if (run.length > 0) {
      await pair.host.evaluate(() => { const { game, coop } = window.holdStill; if (game.mode === 'playing') coop._finish({ escaped: false, title: '-', note: '-' }); });
      await until(pair.guest, () => window.holdStill.game.mode === 'over');
    }
  }
  check('no page errors', errors.length === 0, errors.slice(0, 5));
} finally {
  await browser?.close();
  stopServer();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nAll co-op rules hold.');
process.exit(failures.length ? 1 : 0);
