import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.location = {
  protocol: 'http:',
  search: '?wildcard=off',
  href: 'http://localhost/play/?wildcard=off',
  origin: 'http://localhost',
};
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}
const canvas2d = new Proxy({}, {
  get: (_, name) => (name === 'getImageData' || name === 'createImageData'
    ? (...args) => { const [w, h] = args.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    : () => ({ addColorStop() {}, width: 1 })),
  set: () => true,
});
globalThis.document = {
  head: { append() {} },
  getElementById: () => null,
  querySelector: () => null,
  createElement: () => ({ width: 0, height: 0, style: {}, dataset: {}, append() {}, getContext: () => canvas2d }),
};
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };

const THREE = await import('three');
const audio = new Proxy({ monsterHearMul: 1 }, {
  get: (target, key) => (key in target ? target[key] : () => {}),
});
const hud = { say() {}, update() {}, reset() {} };

const { Game } = await import('../src/game.js');
const { ACTIVE_ROSTER, WILDCARD_ROSTER } = await import('../src/monsters/index.js');
const { Watcher } = await import('../src/monsters/watcher.js');
const { LanternMan } = await import('../src/monsters/lantern.js');
const { StillOne } = await import('../src/monsters/stillOne.js');
const { Crawler } = await import('../src/monsters/crawler.js');
const { Mimic } = await import('../src/monsters/mimic.js');
const { Tally } = await import('../src/monsters/tally.js');
const { Moth } = await import('../src/monsters/moth.js');
const { Lullaby } = await import('../src/monsters/lullaby.js');
const { Anesthetist } = await import('../src/monsters/anesthetist.js');
const { Taxidermist } = await import('../src/monsters/taxidermist.js');
const { Twins } = await import('../src/monsters/twins.js');
const { Hollow } = await import('../src/monsters/hollow.js');
const { PatientZero } = await import('../src/monsters/patientZero.js');
const { Grinner } = await import('../src/monsters/grinner.js');
const { Wraith } = await import('../src/monsters/wraith.js');
const { Mourner } = await import('../src/monsters/mourner.js');
const { ColdOne } = await import('../src/monsters/cold.js');
const { Inquisitor } = await import('../src/monsters/inquisitor.js');
const { Sleeper } = await import('../src/monsters/sleeper.js');
const { Rot } = await import('../src/monsters/rot.js');
const { Echo } = await import('../src/monsters/echo.js');
const { Wendigo } = await import('../src/monsters/wendigo.js');
const { Understudy } = await import('../src/monsters/understudy.js');
const { Gashadokuro } = await import('../src/monsters/gashadokuro.js');
const { Hunger } = await import('../src/monsters/hunger.js');
const { Faceless } = await import('../src/monsters/faceless.js');
const { Tenant } = await import('../src/monsters/tenant.js');
const { Warden } = await import('../src/monsters/warden.js');
const { Collector } = await import('../src/monsters/collector.js');
const { Hostess } = await import('../src/monsters/hostess.js');
const { Hush } = await import('../src/monsters/hush.js');
const { SecondShadow } = await import('../src/monsters/shadow.js');
const { Puppeteer } = await import('../src/monsters/puppeteer.js');
const { Swarm } = await import('../src/monsters/swarm.js');
const { Caller } = await import('../src/monsters/caller.js');
const { Reflection } = await import('../src/monsters/reflection.js');
const { Illusioner } = await import('../src/monsters/illusioner.js');
const { LaLlorona } = await import('../src/monsters/llorona.js');
const { KuchisakeOnna } = await import('../src/monsters/kuchisake.js');
const { Domovoi } = await import('../src/monsters/domovoi.js');
const { HungryGhost } = await import('../src/monsters/hungryGhost.js');
const { Banshee } = await import('../src/monsters/banshee.js');
const { Krasue } = await import('../src/monsters/krasue.js');
const { Jorogumo } = await import('../src/monsters/jorogumo.js');
const { Kappa } = await import('../src/monsters/kappa.js');
const { BlackShuck } = await import('../src/monsters/blackShuck.js');

const CLASSES = {
  watcher: Watcher, lantern: LanternMan, still: StillOne, crawler: Crawler, mimic: Mimic, tally: Tally,
  moth: Moth, lullaby: Lullaby, anesthetist: Anesthetist, taxidermist: Taxidermist, twins: Twins, hollow: Hollow, patientzero: PatientZero, grinner: Grinner,
  wraith: Wraith, mourner: Mourner, cold: ColdOne, inquisitor: Inquisitor, sleeper: Sleeper, rot: Rot,
  echo: Echo, wendigo: Wendigo, understudy: Understudy, gashadokuro: Gashadokuro, shuck: BlackShuck,
  hunger: Hunger, faceless: Faceless, tenant: Tenant, warden: Warden, collector: Collector, hostess: Hostess,
  hush: Hush, shadow: SecondShadow, puppeteer: Puppeteer, swarm: Swarm, caller: Caller, reflection: Reflection,
  illusioner: Illusioner, llorona: LaLlorona, kuchisake: KuchisakeOnna, domovoi: Domovoi,
  hungryghost: HungryGhost, banshee: Banshee, krasue: Krasue, jorogumo: Jorogumo, kappa: Kappa,
};

const DT = 1 / 20;
const SECONDS = 2.5;
const KEYS = new Set();

function dummyModel() {
  return { root: new THREE.Group(), update() {}, alignFace() {}, setDisguise() {}, blank: 0, frozen: 0 };
}

function makeThreat(game, id) {
  const Cls = CLASSES[id];
  assert.ok(Cls, `class for ${id}`);
  if (id === 'taxidermist') Taxidermist.prototype.spawnDecoys = function spawnDecoys() { this.decoys = []; };
  if (id === 'warden') Warden.prototype.syncKeys = function syncKeys() {};
  if (id === 'tenant') Tenant.prototype.syncKeysPickup = function syncKeysPickup() {};
  const monster = new Cls({
    level: game.level, model: dummyModel(), audio, onCatch() {},
  });
  monster.kind = id;
  monster.game = game;
  monster.world = game.world;
  return monster;
}

function mountMain(game, id) {
  const previous = game.monster;
  if (previous?.model?.root) game.monsterLift.remove(previous.model.root);
  const monster = makeThreat(game, id);
  game.monster = monster;
  game.monsterLift.add(monster.model.root);
  game.wildcards = [];
  game.wildcard = null;
  game.wildcardIds = [];
}

function mountStray(game, id) {
  mountMain(game, 'watcher');
  const stray = makeThreat(game, id);
  stray.wildcard = true;
  game.wildcards = [stray];
  game.wildcard = stray;
  game.wildcardIds = [id];
}

function stubCoop(game, { host = true } = {}) {
  const start = game.level.find('S')[0];
  const mate = {
    id: 2, name: 'Bo', x: start.x + 0.8, z: start.z, downed: false, escaped: false, locker: null, isStill: true,
    flashlightOn: true, battery: 1, fidget: 0, holdingBreath: false,
  };
  game.coop = {
    active: true,
    isHost: host,
    playerId: 1,
    out: false,
    downed: false,
    escaped: false,
    dead: false,
    spectating: null,
    roster: [{ id: 1, name: 'Ada' }, mate],
    livingSurvivors() { return [game.player, mate]; },
    update() {},
    onRunStart() {},
  };
}

function tickPlaying(game, seconds) {
  game.setMode('playing');
  game.installed = 0;
  game.seconds = 0;
  game.loudness = 0;
  game.wildcardRevealed = false;
  game.shownHints = new Set();
  for (let t = 0; t < seconds; t += DT) {
    game.updatePlaying(DT, KEYS);
  }
}

describe('every roster threat can tick updatePlaying', () => {
  it('constructs every main and Stray and ticks solo and co-op without throwing', () => {
    const game = new Game({ audio, hud, onEnd() {} });
    game.wildcardMax = 0;
    game.wildcardChance = 0;
    const mains = ACTIVE_ROSTER.map((e) => e.id);
    const strays = WILDCARD_ROSTER.filter((e) => !e.disabled).map((e) => e.id);
    assert.ok(mains.includes('lantern') && mains.includes('twins') && mains.includes('understudy'));
    assert.ok(strays.includes('warden'));

    for (const id of mains) {
      mountMain(game, id);
      assert.equal(typeof game.monster.isInEarshot, 'function', `${id} isInEarshot`);
      assert.equal(typeof game.monster.isComingFor, 'function', `${id} isComingFor`);
      assert.equal(typeof game.monster.isInEarshot(game.player), 'boolean', `${id} isInEarshot boolean`);
      game.coop = null;
      assert.doesNotThrow(() => tickPlaying(game, SECONDS), `solo ${id}`);
      stubCoop(game, { host: true });
      assert.doesNotThrow(() => tickPlaying(game, SECONDS), `coop host ${id}`);
      stubCoop(game, { host: false });
      assert.doesNotThrow(() => tickPlaying(game, SECONDS), `coop guest ${id}`);
    }

    for (const id of strays) {
      mountStray(game, id);
      const threat = game.wildcard;
      assert.equal(typeof threat.isInEarshot, 'function', `${id} isInEarshot`);
      assert.equal(typeof threat.isComingFor, 'function', `${id} isComingFor`);
      game.coop = null;
      assert.doesNotThrow(() => tickPlaying(game, SECONDS), `solo stray ${id}`);
      stubCoop(game, { host: true });
      assert.doesNotThrow(() => tickPlaying(game, SECONDS), `coop stray ${id}`);
    }
  });
});
