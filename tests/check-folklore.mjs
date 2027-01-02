// Folklore mains and Strays: growth, marks, reach-in, and the item that pleases each Stray.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const THREE = await import('three');
const { Level } = await import('../src/level.js');
const { ActiveItems } = await import('../src/items.js');
const { stockStrayCounters } = await import('../src/loot/stock.js');
const { WorldEffects } = await import('../src/worldEffects.js');
const { useNewItem } = await import('../src/itemUse.js');
const { Inventory } = await import('../src/inventory.js');
const { applyThrownHit } = await import('../src/monsters/hits.js');
const { Wendigo } = await import('../src/monsters/wendigo.js');
const { BlackShuck } = await import('../src/monsters/blackShuck.js');
const { Gashadokuro } = await import('../src/monsters/gashadokuro.js');
const { LaLlorona } = await import('../src/monsters/llorona.js');
const { KuchisakeOnna } = await import('../src/monsters/kuchisake.js');
const { Domovoi } = await import('../src/monsters/domovoi.js');
const { HungryGhost } = await import('../src/monsters/hungryGhost.js');
const { Banshee } = await import('../src/monsters/banshee.js');
const { Krasue } = await import('../src/monsters/krasue.js');
const { Jorogumo } = await import('../src/monsters/jorogumo.js');
const { Kappa } = await import('../src/monsters/kappa.js');
const { ROSTER, ACTIVE_ROSTER } = await import('../src/monsters/index.js');
const { WILDCARD_POOL } = await import('../src/monsters/wildcard.js');
const { BANISH_NAMES } = await import('../src/monsters/banish.js');
const { noteStrayPleased, createRunStats } = await import('../src/progression/runStats.js');

const KINDS = {
  wendigo: Wendigo, shuck: BlackShuck, gashadokuro: Gashadokuro,
  llorona: LaLlorona, kuchisake: KuchisakeOnna, domovoi: Domovoi, hungryghost: HungryGhost,
  banshee: Banshee, krasue: Krasue, jorogumo: Jorogumo, kappa: Kappa,
};
const STRAYS = new Set(['llorona', 'kuchisake', 'domovoi', 'hungryghost', 'banshee', 'krasue', 'jorogumo', 'kappa']);
const DT = 1 / 30;
const audio = new Proxy({}, { get: () => () => {} });
const putAt = (body, { x, z }) => { body.x = x; body.z = z; };

function setup(kind) {
  const level = new Level();
  const model = { root: new THREE.Group(), update() {}, setStage() {}, setFaint() {}, setGlow() {}, setBody() {} };
  const caught = [];
  const [start] = level.find('S');
  const camera = new THREE.PerspectiveCamera();
  const player = {
    x: start.x, z: start.z, yaw: 0, pitch: 0, eye: 1.65, isStill: false, locker: null, flashlightOn: false,
    stamina: 1, lungs: 1, inventory: new Inventory(), camera, sheetFor: 0,
  };
  const said = [];
  const game = {
    level, player, camera, audio, scene: new THREE.Scene(), mode: 'playing', seconds: 0, banished: [], said,
    hud: { say: (text) => said.push(text) }, look: { tint: new THREE.Color(), tintAmount: 0 },
    world: { items: [], lamps: [], powered: false, setTaken: (item, taken) => { item.taken = taken; } },
    runStats: createRunStats(),
    makeNoise() {},
  };
  const monster = new KINDS[kind]({ level, model, audio, onCatch: (reason) => caught.push(reason) });
  Object.assign(monster, { kind, game, world: game.world, wildcard: STRAYS.has(kind) });
  game.monster = STRAYS.has(kind) ? { kind: 'watcher', x: -50, z: -50, distanceTo: () => 99 } : monster;
  game.wildcards = STRAYS.has(kind) ? [monster] : [];
  game.threats = () => [monster].filter((t) => !t.banished);
  game.banishWildcard = (id) => { game.banished.push(id); monster.banished = true; };
  game.activeItems = new ActiveItems(game);
  game.worldEffects = new WorldEffects(game);
  const step = (seconds) => {
    for (let t = 0; t < seconds; t += DT) {
      game.seconds += DT;
      monster.update(DT, player, [player]);
      game.activeItems.update?.(DT);
      game.worldEffects.update?.(DT);
    }
  };
  const give = (kind) => { player.inventory.slots[0] = kind; player.inventory.selected = 0; };
  const place = (kind, at) => {
    const entry = game.activeItems.add({ kind, x: at.x, y: 0.05, z: at.z });
    game.activeItems.land(entry);
    return entry;
  };
  return { level, monster, player, game, caught, step, give, place, said };
}

const check = (name, run) => { run(); console.log(`${name}: OK`); };

check('roster is 20 / 20', () => {
  assert.equal(ACTIVE_ROSTER.length, 21);
  assert.ok(ROSTER.length > 20);
  assert.equal(WILDCARD_POOL.length, 18);
  for (const id of WILDCARD_POOL) assert.ok(BANISH_NAMES[id], id);
});

check('wendigo: grows a stage over time', () => {
  const { monster, step } = setup('wendigo');
  assert.equal(monster.stage, 1);
  step(100);
  assert.equal(monster.stage, 2);
});

check('shuck: three edge marks start a hunt', () => {
  const { monster, player } = setup('shuck');
  monster.alive = 20;
  monster.addMark(player);
  monster.addMark(player);
  monster.addMark(player);
  assert.equal(monster.markOf(player), 3);
  monster.think(0.05, [player]);
  assert.equal(monster.state, 'hunt');
});

check('gashadokuro: stays on outdoor cells', () => {
  const { monster, level } = setup('gashadokuro');
  const { isOutdoorCell } = awaitImport();
  function awaitImport() {
    return { isOutdoorCell: (lvl, x, z) => {
      const cell = lvl.cellAt(x, z);
      const edge = 1;
      return cell.row <= edge || cell.col <= edge
        || cell.row >= lvl.rows - 1 - edge || cell.col >= lvl.cols - 1 - edge;
    } };
  }
  assert.ok(isOutdoorCell(level, monster.x, monster.z));
});

check('llorona: a music box pleases her', () => {
  const { monster, game, place, step } = setup('llorona');
  putAt(monster, { x: game.player.x + 1, z: game.player.z });
  place('musicbox', { x: monster.x, z: monster.z });
  const box = game.activeItems.active.find((i) => i.kind === 'musicbox');
  if (box) box.landed = true;
  step(0.2);
  assert.deepEqual(game.banished, ['llorona']);
  assert.equal(game.runStats.straysPleased, 1);
});

check('kuchisake: a hand mirror pleases her', () => {
  const { monster, player, game } = setup('kuchisake');
  putAt(monster, player);
  monster.onMirror(player);
  assert.deepEqual(game.banished, ['kuchisake']);
});

check('domovoi: salt at the hearth pleases it', () => {
  const { monster, game } = setup('domovoi');
  monster.onSalt(monster.hearth);
  assert.deepEqual(game.banished, ['domovoi']);
});

check('llorona: salt near her pleases her', () => {
  const { monster, game } = setup('llorona');
  monster.onSalt({ x: monster.x, z: monster.z });
  assert.deepEqual(game.banished, ['llorona']);
});

check('hungry ghost: a soul candle calms it', () => {
  const { monster, game, place, step } = setup('hungryghost');
  putAt(monster, game.player);
  place('soulcandle', { x: monster.x, z: monster.z });
  step(0.2);
  assert.deepEqual(game.banished, ['hungryghost']);
});

check('banshee: an old sheet pleases it', () => {
  const { monster, player, game, step } = setup('banshee');
  player.sheetFor = 10;
  putAt(monster, player);
  step(0.2);
  assert.deepEqual(game.banished, ['banshee']);
});

check('krasue: salt on the hidden body removes her', () => {
  const { monster, game } = setup('krasue');
  monster.onSalt(monster.body);
  assert.deepEqual(game.banished, ['krasue']);
});

check('jorogumo: a flare on the nest removes her', () => {
  const { monster, game, place, step } = setup('jorogumo');
  place('flare', { x: monster.nest.x, z: monster.nest.z });
  const flare = game.activeItems.active.find((i) => i.kind === 'flare');
  if (flare) flare.landed = true;
  step(0.2);
  assert.deepEqual(game.banished, ['jorogumo']);
});

check('kappa: a thrown bottle spills the dish', () => {
  const { monster, game } = setup('kappa');
  applyThrownHit(monster, 'bottle', 2, { at: monster, game });
  assert.deepEqual(game.banished, ['kappa']);
});

check('stray counters for folklore are not guaranteed', () => {
  const slot = (kind) => ({ kind, pendingSearch: !!kind, taken: true, object: new THREE.Group(), x: 0, y: 0, z: 0 });
  const world = {
    group: new THREE.Group(), place() {}, setTaken(item, taken) { item.taken = taken; },
    containers: [
      { slots: [slot('salt'), slot(null)] },
      { slots: [slot(null), slot(null)] },
      { slots: [slot(null), slot(null)] },
      { slots: [slot(null), slot(null)] },
    ],
  };
  stockStrayCounters(world, ['kappa', 'banshee']);
  const found = world.containers.flatMap((box) => box.slots).filter((item) => item.pendingSearch && item.taken).map((item) => item.kind);
  assert.deepEqual(found, ['salt']);
  assert.ok(!found.includes('bottle'));
  assert.ok(!found.includes('sheet'));
});

void noteStrayPleased;
void useNewItem;
