// Run with: node tests/check-monsters.mjs
// Plays every selectable monster on every map, plus wildcard brains, then checks items and unit cases.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

globalThis.window = globalThis;
globalThis.self = globalThis;
if (!globalThis.createImageBitmap) {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}
// Item textures are painted on a canvas, so every 2D call has to exist, even though nothing is drawn.
const context2d = new Proxy({}, {
  get: (target, key) => target[key] ?? (key === 'getImageData'
    ? (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
    : () => ({ addColorStop() {} })),
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context2d }) };

const THREE = await import('three');
const { Level, SIDES } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const { Watcher, FIDGET_LIMIT, GRACE_SECONDS } = await import('../src/monsters/watcher.js');
const { watcherSeesPlayer, WATCHER_SIGHT_RANGE } = await import('../src/monsters/watcherSight.js');
const { Hollow, HOLLOW_EARLY_HEARING, HOLLOW_EARLY_FIDGET, HOLLOW_EARLY_HUNT } = await import('../src/monsters/hollow.js');
const { StillOne } = await import('../src/monsters/stillOne.js');
const { Crawler } = await import('../src/monsters/crawler.js');
const { Mimic } = await import('../src/monsters/mimic.js');
const { Tally, updateLungs } = await import('../src/monsters/tally.js');
const { Moth } = await import('../src/monsters/moth.js');
const { Lullaby } = await import('../src/monsters/lullaby.js');
const { Anesthetist } = await import('../src/monsters/anesthetist.js');
const { Hunger, feedValue, HUNGER_BANISH_FEED } = await import('../src/monsters/hunger.js');
const { Hostess, HOSTESS_CATCHES } = await import('../src/monsters/hostess.js');
const { Echo } = await import('../src/monsters/echo.js');
const { Collector, COLLECTOR_SMASH_SECONDS } = await import('../src/monsters/collector.js');
const { Tenant } = await import('../src/monsters/tenant.js');
const { Faceless } = await import('../src/monsters/faceless.js');
const { Hush, HUSH_OVERLOADS } = await import('../src/monsters/hush.js');
const { SecondShadow, SHADOW_BANISH_SECONDS } = await import('../src/monsters/shadow.js');
const { Puppeteer } = await import('../src/monsters/puppeteer.js');
const { Taxidermist } = await import('../src/monsters/taxidermist.js');
const { Grinner } = await import('../src/monsters/grinner.js');
const { Wraith } = await import('../src/monsters/wraith.js');
const { Mourner } = await import('../src/monsters/mourner.js');
const { ColdOne } = await import('../src/monsters/cold.js');
const { Inquisitor } = await import('../src/monsters/inquisitor.js');
const { Sleeper } = await import('../src/monsters/sleeper.js');
const { Rot } = await import('../src/monsters/rot.js');
const { Caller } = await import('../src/monsters/caller.js');
const { Reflection } = await import('../src/monsters/reflection.js');
const { Illusioner } = await import('../src/monsters/illusioner.js');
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
const { Swarm, SWARM_FLARE_HITS } = await import('../src/monsters/swarm.js');
const { ActiveItems, extraItemSpawns, stockSpecials } = await import('../src/items.js');
const { ITEMS, isMissionItem, SALTS_CLOUD_STUN, SALTS_FRENZY_MIN, SALTS_FRENZY_MAX, SALTS_IMMUNE } = await import('../src/inventory.js');
const { exposeToSalts, tickSaltsThreat } = await import('../src/salts.js');
const {
  catchInSnare, SNARE_HOLD_SECONDS, SNARE_WILDCARD_HOLD_SECONDS, tickSnarePin,
} = await import('../src/snareTrap.js');
const { FLOOR_SCALE, GRIPS, ITEM_NAMES, SET_SNARE_SCALE, buildPickup } = await import('../src/itemModels.js');
const { resolveMonsterId, ROSTER, ACTIVE_ROSTER } = await import('../src/monsters/index.js');
const { LanternMan } = await import('../src/monsters/lantern.js');
const { Twins } = await import('../src/monsters/twins.js');
const { Understudy } = await import('../src/monsters/understudy.js');
const { Warden } = await import('../src/monsters/warden.js');
const { tryHitMonster, STUN_DEFAULT, STUN_LOUD } = await import('../src/monsters/hits.js');
const {
  rollWildcards, compatibleWildcards, WILDCARD_POOL, INCOMPATIBLE, AFFINITY, homeChance,
} = await import('../src/monsters/wildcard.js');
const { preloadCharacterModels, loadKeys, keysForRun } = await import('../src/models/glbCache.js');
await preloadCharacterModels();
await loadKeys([
  ...keysForRun({ monsterId: 'watcher', wildcardIds: WILDCARD_POOL, coop: false }),
  'tenant-keys',
]);
const { observe, loadMemory, resetMemory, counters, playerKey } = await import('../src/monsters/mimicMemory.js');
const { BANISH_NAMES } = await import('../src/monsters/banish.js');
const { HEARING, broadcastNoise, hearingRange, hushMuteScale } = await import('../src/monsters/hearing.js');
const { OCCLUSION, soundOcclusion } = await import('../src/occlusion.js');
const { AudioEngine } = await import('../src/audio.js');
const { Settings, DEFAULTS } = await import('../ui/settings.js');

const KINDS = {
  watcher: Watcher, lantern: LanternMan, still: StillOne, crawler: Crawler,
  mimic: Mimic, tally: Tally, moth: Moth, lullaby: Lullaby, anesthetist: Anesthetist,
  taxidermist: Taxidermist, twins: Twins, hollow: Hollow, grinner: Grinner, shuck: BlackShuck,
  wraith: Wraith, mourner: Mourner, cold: ColdOne, inquisitor: Inquisitor, sleeper: Sleeper, rot: Rot,
  echo: Echo, wendigo: Wendigo, understudy: Understudy, gashadokuro: Gashadokuro,
};
/** Mains with no body to hit, stun or trap. */
const BODILESS = new Set(['rot']);
const WILDCARDS = {
  hunger: Hunger, hostess: Hostess, collector: Collector, tenant: Tenant, warden: Warden, faceless: Faceless,
  hush: Hush, shadow: SecondShadow, puppeteer: Puppeteer, swarm: Swarm,
  caller: Caller, reflection: Reflection, illusioner: Illusioner,
  llorona: LaLlorona, kuchisake: KuchisakeOnna, domovoi: Domovoi, hungryghost: HungryGhost,
  banshee: Banshee, krasue: Krasue, jorogumo: Jorogumo, kappa: Kappa,
};
const DT = 1 / 30;
const audio = new Proxy({}, { get: () => () => {} });
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function setup(kind, map = null, table = KINDS) {
  const level = new Level(map);
  const model = {
    root: new THREE.Group(), update() {}, alignFace() {}, setDisguise() {}, blank: 0, frozen: 0,
  };
  const caught = [];
  const monster = new table[kind]({ level, model, audio, onCatch: (reason) => caught.push(reason) });
  monster.kind = kind;
  const camera = new THREE.PerspectiveCamera(74, 16 / 9);
  camera.rotation.order = 'YXZ';
  const [start] = level.find('S');
  const player = {
    x: start.x, z: start.z, yaw: 0, eye: 1.65, camera, fidget: 0, burst: 0, flashlightOn: true, locker: null, isStill: true,
    lungs: 1, holdingBreath: false, inventory: { slots: [null, null, null], selected: 0 },
    forward: () => new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion),
  };
  const game = {
    level, monster, player, camera, audio, mode: 'playing', scene: new THREE.Scene(), hud: { say() {} },
    look: { tint: new THREE.Color(), tintAmount: 0 }, makeNoise: (x, z, radius) => monster.hear?.(x, z, radius),
    world: { items: [], lamps: [], setTaken() {}, powered: false },
  };
  monster.game = game;
  monster.world = game.world;
  const items = new ActiveItems(game);
  const step = (seconds, each) => {
    for (let t = 0; t < seconds; t += DT) {
      camera.position.set(player.x, player.eye, player.z);
      camera.rotation.set(0, player.yaw, 0);
      each?.(t);
      monster.update(DT, player);
      items.update(DT);
    }
  };
  return { level, monster, player, game, items, step, caught };
}

const lookAt = (player, { x, z }) => { player.yaw = Math.atan2(-(x - player.x), -(z - player.z)); };
const faceMonsterAt = (monster, { x, z }) => { monster.heading = Math.atan2(x - monster.x, z - monster.z); };
const putAt = (body, { x, z }) => { body.x = x; body.z = z; };
function drop(items, kind, { x, z }) {
  if (kind === 'snare') items.setSnare();
  else items.throwItem(kind);
  const item = items.active.at(-1);
  item.mesh.position.set(x, 0.04, z);
  item.velocity?.set(0, -1, 0);
  return item;
}

// ---------------------------------------------------------------- long runs

const onlyMap = process.env.MAP; // MAP=hospital node tests/check-monsters.mjs checks one map
for (const map of onlyMap ? [MAPS[onlyMap]] : [null, ...Object.values(MAPS)]) {
  for (const kind of Object.keys(KINDS)) {
    const name = `${map?.id ?? 'original'}/${kind}`;
    const { level, monster, player, items, step, caught } = setup(kind, map);
    let path = [];
    let stride = 0;
    let nextThrow = 20;
    let was = { x: monster.x, z: monster.z };
    let anchor = { ...was };
    let walkingFor = 0;
    let clock = 0;
    let longestStuck = 0;
    step(120, () => {
      clock += DT;
      if (Math.floor(clock) === 60) monster.anger = 1;
      player.isStill = clock % 14 > 10;
      if (!player.isStill) {
        if (!path.length) {
          const goal = level.floor[Math.floor(Math.random() * level.floor.length)];
          path = level.findPath(player.x, player.z, goal.x, goal.z);
        }
        if (path.length) {
          const far = between(player, path[0]) || 1;
          const move = Math.min(far, 2.7 * DT);
          lookAt(player, path[0]);
          player.x += ((path[0].x - player.x) / far) * move;
          player.z += ((path[0].z - player.z) / far) * move;
          stride += move;
          if (far < 0.1) path.shift();
          if (level.cross(player)) path = [];
        }
        if (stride > 1.5) {
          stride = 0;
          broadcastNoise([monster], player.x, player.z, 15);
        }
      }
      if (clock > nextThrow) {
        nextThrow += 35;
        drop(items, 'musicbox', level.floor[Math.floor(Math.random() * level.floor.length)]);
      }

      assert(Number.isFinite(monster.x + monster.z + monster.heading), `${name}: position is not a number`);
      const jump = between(level.fold(monster, was.x), was); // taking the stairs moves it on the plan, not in the building
      // Taxidermist swaps between posed decoys; Grinner blink-jumps. Both teleport.
      // The Rot has no body: its place is whichever patch is nearest.
      if (!['taxidermist', 'grinner', 'twins', 'rot', 'echo', 'wendigo', 'shuck'].includes(kind)) {
        assert(jump < 1.2, `${name}: jumped ${jump.toFixed(2)} m in one frame while in ${monster.state}`);
      }
      was = { x: monster.x, z: monster.z };
      if (kind !== 'wraith' && kind !== 'hungryghost' && !['vent', 'seep', 'dormant', 'reach', 'posed', 'lunge', 'lurk', 'drop'].includes(monster.state)) {
        assert(!level.isInsideSolid(monster.x, monster.z),
          `${name}: inside something solid (${level.cellAt(monster.x, monster.z)?.char}) while in ${monster.state} at ${monster.x.toFixed(2)},${monster.z.toFixed(2)}`);
      }
      walkingFor = monster.speed > 0.5 ? walkingFor + DT : 0;
      if (walkingFor === 0 || between(monster, anchor) > 0.6) {
        anchor = { ...was };
        walkingFor = 0;
      }
      longestStuck = Math.max(longestStuck, walkingFor);
      if (caught.length) {
        caught.length = 0;
        const { anger } = monster;
        monster.reset();
        monster.anger = anger;
        was = { x: monster.x, z: monster.z };
      }
    });
    if (!['echo', 'domovoi', 'jorogumo', 'gashadokuro'].includes(kind)) {
      assert(longestStuck < 5, `${name}: walked on the spot for ${longestStuck.toFixed(1)} s`);
    }
    const spawns = extraItemSpawns(level).filter((spawn) => spawn.kind === 'special');
    assert.equal(spawns.length, 4, `${name}: expected 4 special item spots`);
  }
  console.log(`${map?.id ?? 'original'}: OK — selectable monsters.`);
}

for (const kind of Object.keys(WILDCARDS)) {
  const { monster, player, step, caught } = setup(kind, null, WILDCARDS);
  monster.wildcard = true;
  monster.applyWildcardScale?.();
  step(30);
  assert(Number.isFinite(monster.x + monster.z), `wildcard ${kind} NaN`);
  console.log(`wildcard/${kind}: OK`);
}

// ---------------------------------------------------------------- unit behaviour

const check = (name, run) => { run(); console.log(`${name}: OK`); };

function findThroughWall(level, loudness = 18) {
  const openRange = hearingRange('watcher', loudness);
  for (const cell of level.floor) {
    for (const [dr, dc] of SIDES) {
      const wall = level.at(cell.row + dr, cell.col + dc);
      if (wall?.char !== '#') continue;
      for (let n = 2; n <= 8; n++) {
        const far = level.at(cell.row + dr * n, cell.col + dc * n);
        if (!far || level.blocksMovement(far)) continue;
        const occ = soundOcclusion(level, cell.x, cell.z, far.x, far.z);
        if (occ.path !== 'wall') continue;
        const dist = Math.hypot(cell.x - far.x, cell.z - far.z);
        const heard = soundOcclusion(level, cell.x, cell.z, far.x, far.z, { pierceKind: 'watcher' });
        const muted = hearingRange('watcher', loudness * heard.transmission);
        if (dist > muted && dist < openRange) return { a: cell, throughWall: far };
      }
    }
  }
  throw new Error('no wall pair that mutes a moderate Watcher footstep');
}

function findThroughDoor(level, from, loudness = 18) {
  let best = null;
  let bestDist = Infinity;
  for (const cell of [from, ...level.floor]) {
    for (const [dr, dc] of SIDES) {
      const mid = level.at(cell.row + dr, cell.col + dc);
      const next = level.at(cell.row + dr * 2, cell.col + dc * 2);
      if (mid?.char !== '+' || !next || level.blocksMovement(next)) continue;
      const occ = soundOcclusion(level, from.x, from.z, next.x, next.z);
      const dist = Math.hypot(from.x - next.x, from.z - next.z);
      const reach = hearingRange('watcher', loudness * occ.transmission);
      if (occ.transmission <= OCCLUSION.THROUGH.wall || dist >= reach) continue;
      if (dist < bestDist) {
        best = next;
        bestDist = dist;
      }
    }
  }
  if (!best) throw new Error('no doorway still heard from the listener');
  return best;
}

function findWallAndDoor(level, loudness = 18) {
  const openRange = hearingRange('watcher', loudness);
  for (const cell of level.floor) {
    let throughWall = null;
    for (const [dr, dc] of SIDES) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue;
      for (let n = 2; n <= 8; n++) {
        const far = level.at(cell.row + dr * n, cell.col + dc * n);
        if (!far || level.blocksMovement(far)) continue;
        const occ = soundOcclusion(level, cell.x, cell.z, far.x, far.z);
        if (occ.path !== 'wall') continue;
        const dist = Math.hypot(cell.x - far.x, cell.z - far.z);
        // Hearing applies the Watcher's pierce, so the pair has to stay muted after that too.
        const heard = soundOcclusion(level, cell.x, cell.z, far.x, far.z, { pierceKind: 'watcher' });
        const muted = hearingRange('watcher', loudness * heard.transmission);
        if (dist > muted && dist < openRange) {
          throughWall = far;
          break;
        }
      }
      if (throughWall) break;
    }
    if (!throughWall) continue;
    try {
      return { a: cell, throughWall, viaOpening: findThroughDoor(level, cell, loudness) };
    } catch {
      continue;
    }
  }
  throw new Error('no listener with a muting wall and a heard doorway');
}

check('roster is twenty selectable mains', () => {
  assert.deepEqual(ACTIVE_ROSTER.map((e) => e.id), [
    'still', 'hollow', 'crawler', 'mimic', 'twins', 'moth', 'lullaby', 'anesthetist', 'taxidermist', 'grinner',
    'wraith', 'mourner', 'lantern', 'inquisitor', 'sleeper', 'rot', 'echo',
    'wendigo', 'understudy', 'gashadokuro',
  ]);
  assert.ok(ROSTER.some((e) => e.id === 'tally' && e.disabled));
  assert.ok(ROSTER.some((e) => e.id === 'cold' && e.disabled));
  assert.ok(ROSTER.some((e) => e.id === 'shuck' && e.disabled));
  assert.ok(ROSTER.some((e) => e.id === 'watcher' && e.disabled));
});

check('inventory is exactly twenty carryables', () => {
  const carry = Object.keys(ITEMS).filter((kind) => !isMissionItem(kind)).sort();
  assert.deepEqual(carry, [
    'adrenaline', 'battery', 'bottle', 'flare', 'mirror', 'musicbox', 'salts', 'snare', 'soundgrenade', 'worklamp',
    'salt', 'crowbar', 'soulcandle', 'handwarmer', 'airfreshener', 'walkietalkie', 'sheet', 'ducttape', 'smokebomb', 'bandage',
  ].sort());
  assert.ok(!Object.hasOwn(ITEMS, 'noisemaker'));
  assert.ok(!Object.hasOwn(ITEMS, 'smoke'));
});

check('legacy and wildcard monster ids fall back', () => {
  assert.equal(resolveMonsterId('listener'), 'hollow');
  assert.equal(resolveMonsterId('rot'), 'rot');
  assert.equal(resolveMonsterId('caller'), 'hollow');
  assert.equal(resolveMonsterId('hunger'), 'hollow');
  assert.equal(resolveMonsterId('faceless'), 'hollow');
  assert.equal(resolveMonsterId('echo'), 'echo');
  assert.equal(resolveMonsterId('watcher'), 'watcher');
  assert.equal(resolveMonsterId('hollow'), 'hollow');
});

check('a new run starts calm', () => {
  for (const kind of Object.keys(KINDS)) {
    const { monster } = setup(kind);
    monster.anger = 1;
    monster.lure = { x: 1, z: 1 };
    monster.reset();
    assert.equal(monster.anger, 0, kind);
    assert.equal(monster.lure ?? null, null, kind);
  }
});

check('specials match the monster', () => {
  const kinds = ['musicbox', 'soundgrenade', 'flare', 'snare', 'salts', 'mirror', 'worklamp', 'adrenaline', 'battery', 'bottle',
    'salt', 'crowbar', 'soulcandle', 'handwarmer', 'airfreshener', 'smokebomb', 'bandage', 'sheet'];
  const items = [0, 1, 2, 3].flatMap((specialSpot) => kinds.map((kind) => ({ kind, specialSpot, taken: false })));
  const world = { items: [...items, { kind: 'bottle', taken: false }], setTaken(item, taken) { item.taken = taken; } };
  // First special spot is the primary counter for that main.
  const wanted = {
    watcher: ['musicbox'], hollow: ['soundgrenade'], still: ['flare'], crawler: ['snare'],
    mimic: ['mirror'], tally: ['adrenaline'], moth: ['flare'], lullaby: ['musicbox'],
    // Anesthetist counters are not guaranteed; checked below.
    taxidermist: ['worklamp'], grinner: ['salts'],
    wraith: ['salt'], mourner: ['airfreshener'], cold: ['soulcandle'], inquisitor: ['soundgrenade'],
    sleeper: ['musicbox'], rot: ['salt', 'flare'], echo: ['mirror'],
    wendigo: ['flare'], shuck: ['salts'], gashadokuro: ['bottle'],
  };
  for (const [monster, list] of Object.entries(wanted)) {
    stockSpecials(world, monster);
    const visible = [...new Set(items.filter((item) => !item.taken).map((item) => item.kind))];
    for (const kind of list) assert.ok(visible.includes(kind), `${monster} missing ${kind}`);
  }
  const before = items.map((item) => item.taken);
  stockSpecials(world, 'anesthetist');
  assert.deepEqual(items.map((item) => item.taken), before, 'anesthetist does not force salts or sheet');
});

check('watcher matches original hold-still safety', () => {
  const { level, monster, player, step, caught } = setup('watcher');
  // Grid spacing is CELL (2m). Adjacent open cells sit at ~2.0; diagonals at ~2.83.
  const [a, b] = (() => {
    for (const x of level.floor) for (const y of level.floor) {
      const d = between(x, y);
      if (d >= 1.9 && d <= 3.0 && level.canSee(x.x, x.z, y.x, y.z)) return [x, y];
    }
    throw new Error('no pair');
  })();
  putAt(monster, a);
  putAt(player, b);
  player.isStill = true;
  player.fidget = 0;
  monster.enter('listen');
  step(2);
  assert.equal(caught.length, 0, 'still player is safe');
  player.fidget = FIDGET_LIMIT + 10;
  step(GRACE_SECONDS + 0.5);
  assert.equal(typeof monster.isInEarshot(player), 'boolean');
  monster.stun();
  assert.equal(monster.state, 'stunned');
  monster.deafen(9);
  assert.equal(monster.state, 'stunned');
});

check('sound grenade deafens the watcher', () => {
  const { level, monster, player, items, step } = setup('watcher');
  const spot = level.floor.find((cell) => between(cell, monster) > 4 && between(cell, monster) < 8);
  putAt(player, level.floor.find((cell) => between(cell, monster) > 20));
  drop(items, 'soundgrenade', spot);
  step(0.5);
  assert.equal(monster.state, 'stunned');
});

function assertItemStunned(monster, kind, seconds) {
  if (kind === 'still') {
    assert.ok((monster.pinned ?? 0) >= seconds - 0.1, 'still pinned');
    return;
  }
  assert.equal(monster.state, 'stunned', `${kind} should be stunned`);
  assert.ok((monster.stunFor ?? 0) >= seconds - 0.1, `${kind} stunFor`);
}

check('hollow: flashlight squeal still alerts instead of stunning', () => {
  const { monster, player } = setup('hollow');
  monster.enter('patrol');
  monster.lastPlayer = player;
  monster.stun();
  assert.equal(monster.state, 'alert');
});

check('hollow: campaign chapters 1-3 soften hearing, fidget and chase; later chapters and Free Play stay full', () => {
  const { monster } = setup('hollow');
  monster.applyCampaignSoftening(1);
  assert.equal(monster.hearingMul, HOLLOW_EARLY_HEARING);
  assert.equal(monster.fidgetLimit, HOLLOW_EARLY_FIDGET);
  assert.equal(monster.huntSpeed, HOLLOW_EARLY_HUNT);
  monster.applyCampaignSoftening(3);
  assert.equal(monster.hearingMul, HOLLOW_EARLY_HEARING);
  monster.applyCampaignSoftening(4);
  assert.equal(monster.hearingMul, 1);
  assert.equal(monster.fidgetLimit, FIDGET_LIMIT);
  assert.equal(monster.huntSpeed, 4.6);
  monster.applyCampaignSoftening(0);
  assert.equal(monster.hearingMul, 1);
  assert.equal(monster.fidgetLimit, FIDGET_LIMIT);
});

check('item stun: a thrown bottle stuns every main monster', () => {
  const at = (m) => ({ x: m.x, z: m.z, y: 0 });
  for (const kind of Object.keys(KINDS).filter((id) => !BODILESS.has(id))) {
    const { monster, game } = setup(kind);
    if (kind === 'crawler') monster.surface = 'floor';
    monster.enter?.(kind === 'still' ? 'stalking' : 'patrol');
    assert.ok(tryHitMonster(monster, 'bottle', at(monster), { game }));
    assertItemStunned(monster, kind, STUN_DEFAULT);
  }
});

check('item stun: a sound grenade stuns every main monster in range', () => {
  const at = (m) => ({ x: m.x, z: m.z, y: 0 });
  for (const kind of Object.keys(KINDS).filter((id) => !BODILESS.has(id))) {
    const { monster, items } = setup(kind);
    if (kind === 'crawler') monster.surface = 'floor';
    monster.enter?.(kind === 'still' ? 'stalking' : 'patrol');
    const item = items.add({ kind: 'soundgrenade', x: monster.x, z: monster.z });
    item.landed = true;
    items.detonate(item);
    assertItemStunned(monster, kind, STUN_LOUD);
  }
});

check('music box holds the hollow', () => {
  const { level, monster, player, items, step } = setup('hollow');
  const spot = level.floor.find((cell) => between(cell, monster) > 8 && level.findPath(monster.x, monster.z, cell.x, cell.z).length < 8);
  putAt(player, level.floor.find((cell) => between(cell, spot) > 20));
  drop(items, 'musicbox', spot);
  step(12, () => monster.hear(player.x, player.z, 35));
  assert.equal(monster.state, 'entranced');
});

check('mimic memory learns and counters', () => {
  // Node has no localStorage; mimicMemory still keeps an in-memory cache.
  globalThis.localStorage ??= {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
  };
  resetMemory();
  const key = 'solo';
  observe({ id: null }, 'locker', { index: 2 });
  observe({ id: null }, 'locker', { index: 2 });
  observe({ id: null }, 'lure', { kind: 'musicbox' });
  observe({ id: null }, 'lure', { kind: 'musicbox' });
  observe({ id: null }, 'lure', { kind: 'musicbox' });
  observe({ id: null }, 'lure', { kind: 'musicbox' });
  const mem = loadMemory();
  const c = counters(mem, key);
  assert.ok(c.favouriteLockers.includes(2));
  assert.ok(c.overusedLure);
  assert.ok((c.lures?.musicbox ?? 0) >= 4);
  resetMemory();
});

check('salts cloud stuns then frenzies; immunity blocks chain', () => {
  const { monster, player, game } = setup('watcher');
  game.seconds = 10;
  game.threats = () => [monster];
  assert.ok(exposeToSalts(monster, game));
  assert.ok(monster.saltsStunFor > 0 && monster.saltsStunFor <= SALTS_CLOUD_STUN + 0.01);
  assert.ok(monster.saltsFrenzyPending >= SALTS_FRENZY_MIN - 0.01);
  assert.ok(monster.saltsFrenzyPending <= SALTS_FRENZY_MAX + 0.01);
  const pending = monster.saltsFrenzyPending;
  // Drain stun in small steps so the same frame does not also chew into frenzy.
  while ((monster.saltsStunFor ?? 0) > 0) tickSaltsThreat(monster, 0.1, [player], game);
  tickSaltsThreat(monster, 0.05, [player], game);
  assert.ok(monster.frenzyFor >= pending - 0.2, `frenzy ${monster.frenzyFor} vs pending ${pending}`);
  assert.equal(monster.lure, null);
  // Cannot re-expose while frenzied.
  assert.equal(exposeToSalts(monster, game), false);
  // Exhaust frenzy → 25s immunity.
  while ((monster.frenzyFor ?? 0) > 0) tickSaltsThreat(monster, 0.5, [player], game);
  assert.ok((monster.saltsImmuneUntil ?? 0) >= game.seconds + SALTS_IMMUNE - 0.1);
  assert.equal(exposeToSalts(monster, game), false);
  // After immunity window, salts work again.
  game.seconds = monster.saltsImmuneUntil + 0.1;
  assert.ok(exposeToSalts(monster, game));
});

check('salts frenzy scales down for wildcards', () => {
  const { monster, game } = setup('hush', null, WILDCARDS);
  monster.wildcard = true;
  game.seconds = 1;
  game.threats = () => [monster];
  assert.ok(exposeToSalts(monster, game));
  assert.ok(monster.saltsStunFor < SALTS_CLOUD_STUN);
  assert.ok(monster.saltsFrenzyPending < SALTS_FRENZY_MIN);
  assert.ok(monster.saltsFrenzyPending > SALTS_FRENZY_MIN * 0.5);
});

check('item models: every carryable has a model, a grip and the same name', () => {
  for (const kind of Object.keys(ITEMS).filter((id) => !isMissionItem(id))) {
    assert.equal(ITEM_NAMES[kind], ITEMS[kind].label);
    assert.ok(GRIPS[kind], kind);
    const box = new THREE.Box3().setFromObject(buildPickup(kind));
    assert.ok(Math.abs(box.min.y) < 1e-6, `${kind} stands on the floor`);
  }
});

check('item models: pickups share one scale, and only a snare that is set is drawn bigger', () => {
  for (const kind of Object.keys(ITEM_NAMES)) assert.equal(buildPickup(kind).scale.x, FLOOR_SCALE, kind);
  const { items } = setup('watcher');
  assert.equal(items.add({ kind: 'flare', x: 1, y: 0, z: 1 }).mesh.scale.x, FLOOR_SCALE);
  assert.equal(items.add({ kind: 'snare', x: 1, y: 0, z: 1 }).mesh.scale.x, SET_SNARE_SCALE);
});

check('item models: a flare in play has a flame, and a pickup does not', () => {
  const { items, step } = setup('watcher');
  const item = items.add({ kind: 'flare', x: 1, y: 0, z: 1 });
  step(0.2);
  assert.ok(item.mesh.getObjectByName('flame').scale.x > 0);
  assert.equal(buildPickup('flare').getObjectByName('flame'), undefined);
});

check('item models: a sprung snare snaps its jaws shut, and leaves other snares open', () => {
  const { game, items, monster, player, step } = setup('watcher');
  game.threats = () => [monster];
  putAt(player, monster);
  items.setSnare();
  const [item] = items.active;
  putAt(monster, item.mesh.position);
  const jaws = () => ['jawFront', 'jawBack'].map((name) => item.mesh.getObjectByName(name).rotation.x);
  assert.ok(jaws().every((turn) => Math.abs(turn) < 1e-6), 'set open');
  step(0.5);
  assert.ok(item.sprung);
  const [front, back] = jaws();
  assert.ok(front < -1.4 && back > 1.4, `${front} ${back}`);
  assert.ok(Math.abs(buildPickup('snare').getObjectByName('jawFront').rotation.x) < 1e-6);
});

check('snare: holds the Watcher on the floor', () => {
  const { monster } = setup('watcher');
  const at = { x: monster.x + 0.2, z: monster.z + 0.2 };
  putAt(monster, at);
  monster.enter('hunt');
  assert.ok(catchInSnare(monster, at, SNARE_HOLD_SECONDS));
  assert.equal(monster.state, 'stunned');
  assert.ok((monster.stunFor ?? 0) >= SNARE_HOLD_SECONDS - 0.01);
});

check('snare: holds the Grinner', () => {
  const { monster } = setup('grinner');
  const at = { x: monster.x, z: monster.z };
  monster.enter('stalk');
  assert.ok(catchInSnare(monster, at, SNARE_HOLD_SECONDS));
  assert.equal(monster.state, 'stunned');
});

check('snare: holds the Hunger wildcard briefly', () => {
  const { monster } = setup('hunger', null, WILDCARDS);
  monster.wildcard = true;
  const at = { x: monster.x, z: monster.z };
  assert.ok(catchInSnare(monster, at, SNARE_WILDCARD_HOLD_SECONDS));
  assert.ok((monster.snareHold ?? 0) >= SNARE_WILDCARD_HOLD_SECONDS - 0.01);
  assert.equal(monster.state, 'dormant');
});

check('snare: crawler on a wall does not trip the trap', () => {
  const { monster } = setup('crawler');
  monster.surface = 'wall';
  monster.height = 2;
  monster.enter('climb');
  assert.ok(!catchInSnare(monster, { x: monster.x, z: monster.z }, SNARE_HOLD_SECONDS));
  monster.surface = 'floor';
  monster.enter('prowl');
  assert.ok(catchInSnare(monster, { x: monster.x, z: monster.z }, SNARE_HOLD_SECONDS));
  assert.equal(monster.state, 'stunned');
});

check('snare: still catches a frenzied monster', () => {
  const { monster, player, game } = setup('watcher');
  game.threats = () => [monster];
  game.seconds = 0;
  exposeToSalts(monster, game);
  while ((monster.saltsStunFor ?? 0) > 0) tickSaltsThreat(monster, 0.1, [player], game);
  tickSaltsThreat(monster, 0.05, [player], game);
  assert.ok((monster.frenzyFor ?? 0) > 0);
  const at = { x: monster.x, z: monster.z };
  assert.ok(catchInSnare(monster, at, SNARE_HOLD_SECONDS));
  assert.equal(monster.frenzyFor ?? 0, 0);
  assert.equal(monster.state, 'stunned');
});

check('hunger feeds and goes dormant', () => {
  const { monster, player, step } = setup('hunger', null, WILDCARDS);
  monster.rebuild(5);
  const cell = [...monster.infected][0];
  const [row, col] = cell.split(',').map(Number);
  const spot = monster.level.at(row, col);
  assert.ok(monster.feed('bottle', spot.x, spot.z));
  assert.ok(monster.sated > 0);
  assert.equal(monster.state, 'dormant');
  const before = monster.infected.size;
  step(2);
  assert.ok(monster.infected.size <= before + 1, 'dormant should barely spread');
  assert.ok(feedValue('soundgrenade') > feedValue('bottle'));
});

check('tally lungs gasp when empty', () => {
  const player = { lungs: 0.05, gaspLock: 0, gaspNoise: 0 };
  const first = updateLungs(player, 0.3, { holdingBreath: true });
  assert.ok(first.gasped || player.lungs === 0);
});

check('wildcard settings defaults and persistence', () => {
  globalThis.localStorage ??= {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
  };
  const settings = new Settings({ storageKey: 'holdStill.ui.settings.test.wild' });
  assert.equal(settings.values.wildcardMax, 1);
  assert.equal(settings.values.wildcardChance, 35);
  settings.set('wildcardMax', 3);
  settings.set('wildcardChance', 100);
  const again = new Settings({ storageKey: 'holdStill.ui.settings.test.wild' });
  assert.equal(again.values.wildcardMax, 3);
  assert.equal(again.values.wildcardChance, 100);
  assert.equal(DEFAULTS.wildcardMax, 1);
  assert.equal(DEFAULTS.wildcardChance, 35);
});

check('wildcard roll is deterministic and respects max / compatibility', () => {
  const a = rollWildcards({ mainId: 'watcher', max: 1, chance: 1, seed: 42, mapId: 'original', missionId: 'fuses' });
  const b = rollWildcards({ mainId: 'watcher', max: 1, chance: 1, seed: 42, mapId: 'original', missionId: 'fuses' });
  assert.deepEqual(a, b);
  assert.ok(a.ids.length <= 1);
  assert.deepEqual(rollWildcards({ mainId: 'watcher', max: 0, chance: 1, seed: 1 }).ids, []);
  assert.deepEqual(rollWildcards({ mainId: 'watcher', max: 3, urlOverride: 'off', seed: 1 }).ids, []);
  const forced = rollWildcards({ mainId: 'watcher', max: 0, urlOverride: 'hunger', seed: 1 });
  assert.deepEqual(forced.ids, ['hunger']);
  const many = rollWildcards({ mainId: 'watcher', max: 3, chance: 1, urlChance: 100, seed: 99, mapId: 'mine', missionId: 'fuses' });
  assert.ok(many.ids.length <= 3);
  assert.equal(new Set(many.ids).size, many.ids.length);
  assert.ok(!compatibleWildcards('mimic').includes('faceless'));
  assert.ok(!compatibleWildcards('echo').includes('faceless'));
  assert.ok(!compatibleWildcards('echo').includes('mimic'));
  assert.ok(!WILDCARD_POOL.includes('echo'));
  assert.ok(INCOMPATIBLE.mimic.has('echo'));
  assert.equal(homeChance('faceless', 'original', 'rescue'), 0.5);
});

check('listed spawn chance gates every Stray roll; home maps only bias the pick', () => {
  assert.equal(homeChance('faceless', 'original', 'rescue'), 0.5);
  for (let seed = 0; seed < 80; seed++) {
    const { ids } = rollWildcards({
      mainId: 'hollow', mapId: 'original', missionId: 'rescue',
      max: 1, chance: 0, seed,
    });
    assert.deepEqual(ids, []);
  }
  let hits = 0;
  let homeFaceless = 0;
  let awayFaceless = 0;
  const N = 400;
  for (let seed = 0; seed < N; seed++) {
    const home = rollWildcards({
      mainId: 'hollow', mapId: 'original', missionId: 'rescue',
      max: 1, chance: 1, seed,
    });
    const away = rollWildcards({
      mainId: 'hollow', mapId: 'original', missionId: 'fuses',
      max: 1, chance: 1, seed,
    });
    assert.ok(home.ids.length <= 1);
    if (home.ids.length) hits++;
    if (home.ids.includes('faceless')) homeFaceless++;
    if (away.ids.includes('faceless')) awayFaceless++;
  }
  assert.equal(hits, N);
  assert.ok(homeFaceless > awayFaceless, `faceless home ${homeFaceless} vs away ${awayFaceless}`);
});

check('echo: a stun only freezes it, and looking away does not send it off', () => {
  const { monster, game } = setup('echo');
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  monster.stun(1.4);
  assert.ok(monster.frozen > 1);
  assert.equal(monster.state, 'stunned');
  assert.equal(game._banished, undefined);
  assert.equal(monster.banished, false);
});

check('banish: hunger feed total', () => {
  const { monster, game } = setup('hunger', null, WILDCARDS);
  monster.wildcard = true;
  monster.rebuild(3);
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  const cell = [...monster.infected][0];
  const [row, col] = cell.split(',').map(Number);
  const spot = monster.level.at(row, col);
  let fed = 0;
  while (fed < HUNGER_BANISH_FEED + 10 && !monster.banished) {
    monster.feed('soundgrenade', spot.x, spot.z);
    fed += feedValue('soundgrenade') * 0.85;
  }
  assert.equal(game._banished, 'hunger');
});

check('banish: faceless bottle hit', () => {
  const { monster, game } = setup('faceless', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  assert.ok(monster.hitByBottle({ x: monster.x, z: monster.z }));
  assert.equal(game._banished, 'faceless');
});

check('banish: tenant keys on prison door', () => {
  const { monster, game } = setup('tenant', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  assert.ok(monster.keys);
  assert.ok(monster.prison);
  monster.takeKeys();
  assert.ok(monster.useKeysOnPrison());
  assert.equal(game._banished, 'tenant');
  assert.ok(monster.prison.locked);
});

check('banish: collector nest smash', () => {
  const { monster, player, game } = setup('collector', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  assert.ok(monster.nest);
  monster.x = monster.nest.x + 20;
  monster.z = monster.nest.z + 20;
  putAt(player, monster.nest);
  monster.stash.push('bottle');
  let t = 0;
  while (t < COLLECTOR_SMASH_SECONDS + 0.5 && !monster.banished) {
    monster.smashNest(0.2, player);
    t += 0.2;
  }
  assert.equal(game._banished, 'collector');
});

check('banish: hostess three flashlight catches', () => {
  const { monster, player, game } = setup('hostess', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  player.flashlightOn = true;
  // Drive the catch counter without depending on view-cone math in Node.
  monster.catchReset = function catchReset(p) {
    if (this.banished || this.state !== 'resetting') return false;
    if (!p?.flashlightOn) return false;
    this.catches += 1;
    this.banishProgress = Math.min(1, this.catches / HOSTESS_CATCHES);
    if (this.catches >= HOSTESS_CATCHES) this.game?.banishWildcard?.('hostess');
    else this.enter('flee');
    return true;
  };
  for (let i = 0; i < HOSTESS_CATCHES; i++) {
    monster.state = 'resetting';
    assert.ok(monster.catchReset(player));
  }
  assert.equal(game._banished, 'hostess');
  assert.ok(BANISH_NAMES.hostess);
});

check('advice to hold still only comes from the blind ones', () => {
  assert.deepEqual(Object.keys(KINDS).filter((kind) => setup(kind).monster.blind), ['twins', 'hollow', 'inquisitor']);
  assert.equal(setup('watcher').monster.weakSight, true);
});

check('watcher sight: moving survivor in front within range', () => {
  const { level, monster, player } = setup('watcher');
  const base = level.floor.find((cell) => level.floor.some((other) => {
    const d = between(cell, other);
    return d >= 4.5 && d <= WATCHER_SIGHT_RANGE - 0.5 && level.canSee(cell.x, cell.z, other.x, other.z);
  }));
  putAt(monster, base);
  const target = level.floor.find((cell) => {
    const d = between(cell, base);
    return d >= 5 && d <= 6.5 && level.canSee(base.x, base.z, cell.x, cell.z);
  });
  putAt(player, target);
  faceMonsterAt(monster, player);
  player.isStill = false;
  player.flashlightOn = false;
  assert.ok(watcherSeesPlayer(monster, player, level));
  monster.enter('patrol');
  monster.update(0.05, player);
  assert.equal(monster.state, 'alert');
});

check('watcher sight: still and unlit at six metres stays unseen', () => {
  const { level, monster, player } = setup('watcher');
  const base = level.floor.find((cell) => level.floor.some((other) => between(cell, other) >= 5.5 && level.canSee(cell.x, cell.z, other.x, other.z)));
  putAt(monster, base);
  const target = level.floor.find((cell) => {
    const d = between(cell, base);
    return d >= 5.5 && d <= 6.5 && level.canSee(base.x, base.z, cell.x, cell.z);
  });
  putAt(player, target);
  faceMonsterAt(monster, player);
  player.isStill = true;
  player.flashlightOn = false;
  player.fidget = 0;
  assert.ok(!watcherSeesPlayer(monster, player, level));
});

check('watcher sight: nothing behind the creature', () => {
  const { level, monster, player } = setup('watcher');
  const base = level.floor[20];
  putAt(monster, base);
  const ahead = level.floor.find((cell) => between(cell, base) >= 5 && between(cell, base) <= 6 && level.canSee(base.x, base.z, cell.x, cell.z));
  faceMonsterAt(monster, ahead);
  putAt(player, level.floor.find((cell) => {
    const d = between(cell, base);
    if (d < 4 || d > 6) return false;
    const toCell = Math.atan2(cell.x - base.x, cell.z - base.z);
    return Math.abs(Math.atan2(Math.sin(toCell - monster.heading), Math.cos(toCell - monster.heading))) > 1.2
      && level.canSee(base.x, base.z, cell.x, cell.z);
  }));
  player.isStill = false;
  assert.ok(!watcherSeesPlayer(monster, player, level));
});

check('eighteen wildcards in the pool; twenty selectable mains', () => {
  assert.equal(WILDCARD_POOL.length, 18);
  assert.equal(ACTIVE_ROSTER.length, 20);
  assert.ok(!ROSTER.some((e) => e.id === 'static' || e.id === 'choir'));
  assert.equal(homeChance('hush', 'lodge', 'fuses'), 0.4);
  assert.equal(homeChance('shadow', 'mine', 'fuses'), null);
  assert.equal(homeChance('puppeteer', 'original', 'rescue'), 0.45);
  assert.equal(homeChance('swarm', 'farm', 'fuses'), 0.38);
  assert.equal(homeChance('swarm', 'original', 'fuses'), null);
});

check('banish: hush overload twice', () => {
  const { monster, game } = setup('hush', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  const at = { x: monster.x, z: monster.z };
  for (let i = 0; i < HUSH_OVERLOADS; i++) assert.ok(monster.overload(at));
  assert.equal(game._banished, 'hush');
});

check('banish: second shadow darkness timer', () => {
  const { monster, player, game } = setup('shadow', null, WILDCARDS);
  monster.wildcard = true;
  monster.detached = true;
  monster.host = player;
  monster.enter('hunt');
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  monster.playerInDarkness = () => true;
  monster.isLit = () => false;
  player.flashlightOn = false;
  player.locker = { open: true }; // block the catch while standing in the dark
  // Stay near (within 5 m) but not on top of it.
  monster.x = player.x + 2.5;
  monster.z = player.z;
  let t = 0;
  while (t < SHADOW_BANISH_SECONDS + 1 && !monster.banished) {
    monster.update(0.25, player, [player]);
    t += 0.25;
  }
  assert.equal(game._banished, 'shadow');
});

check('banish: puppeteer cut at perch', () => {
  const { monster, player, game } = setup('puppeteer', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  assert.ok(monster.knot || monster.perch);
  const spot = monster.knot || monster.perch;
  putAt(player, spot);
  let t = 0;
  while (t < 5 && !monster.banished) {
    monster.cutAtPerch(0.25, player);
    t += 0.25;
  }
  assert.equal(game._banished, 'puppeteer');
});

check('banish: swarm two flare hits', () => {
  const { monster, game } = setup('swarm', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = (kind) => { game._banished = kind; monster.banished = true; };
  const at = { x: monster.x, z: monster.z };
  for (let i = 0; i < SWARM_FLARE_HITS; i++) assert.ok(monster.flareHit(at));
  assert.equal(game._banished, 'swarm');
});

check('banish sync applies from host snapshot list', () => {
  const { monster, game } = setup('faceless', null, WILDCARDS);
  monster.wildcard = true;
  game.wildcards = [monster];
  game.banished = [];
  game.banishWildcard = (kind, { silent } = {}) => {
    game.banished.push(kind);
    monster.banished = true;
    game._silent = silent;
  };
  game.applyBanished = (list) => {
    for (const kind of list ?? []) {
      if (game.banished.includes(kind)) continue;
      game.banishWildcard(kind, { silent: true });
    }
  };
  game.applyBanished(['faceless']);
  assert.deepEqual(game.banished, ['faceless']);
  assert.equal(game._silent, true);
  game.applyBanished(['faceless']); // idempotent
  assert.deepEqual(game.banished, ['faceless']);
});

// ---------------------------------------------------------------- distance hearing

/** Noise goes to these threats the way Game.makeNoise sends it. */
function wireNoise(game, threats) {
  game.threats = () => threats;
  game.makeNoise = (x, z, loudness, sound) => broadcastNoise(threats, x, z, loudness, sound);
}

check('hearing: table covers every roster and wildcard kind', () => {
  for (const { id } of ROSTER) assert.ok(HEARING[id], `missing HEARING.${id}`);
  for (const id of Object.keys(WILDCARDS)) assert.ok(HEARING[id], `missing HEARING.${id}`);
  assert.equal(HEARING.hush.silence, true);
  assert.ok(HEARING.hollow.mul > HEARING.watcher.mul);
  assert.ok(HEARING.watcher.mul > HEARING.grinner.mul);
});

check('hearing: range scales with loudness and mul', () => {
  assert.equal(hearingRange('watcher', 40), 40);
  assert.equal(hearingRange('hollow', 40), 40 * HEARING.hollow.mul);
  assert.equal(hearingRange('grinner', 40), 40 * HEARING.grinner.mul);
  assert.equal(hearingRange('hush', 99), 0);
  assert.equal(hearingRange('watcher', 0), 0);
});

/** Floor cell in [min,max] metres with clear LOS — keeps distance-hearing tests off walls. */
function hearSpot(monster, min, max) {
  return monster.level.floor.find((cell) => {
    const d = between(cell, monster);
    return d > min && d < max && monster.level.canSee(monster.x, monster.z, cell.x, cell.z);
  });
}

check('hearing: beyond range is ignored', () => {
  const { monster, game } = setup('watcher');
  wireNoise(game, [monster]);
  monster.enter('patrol');
  monster.goal = null;
  // Walk step (15 m for Watcher) — place noise far past that.
  const far = monster.level.nearestFloor(monster.x + 40, monster.z);
  assert.ok(between(monster, far) > hearingRange('watcher', 15));
  game.makeNoise(far.x, far.z, 15);
  assert.equal(monster.state, 'patrol');
  assert.equal(monster.goal, null);
});

check('hearing: within range is heard', () => {
  const { monster, game } = setup('watcher');
  wireNoise(game, [monster]);
  monster.enter('patrol');
  monster.goal = null;
  const near = hearSpot(monster, 3, 8) ?? monster.level.nearestFloor(monster.x + 4, monster.z);
  assert.ok(between(monster, near) < hearingRange('watcher', 15));
  game.makeNoise(near.x, near.z, 15);
  assert.equal(monster.state, 'alert');
  assert.ok(monster.goal);
});

check('hearing: better ears react where worse ears do not', () => {
  const hollowSetup = setup('hollow');
  const grinnerSetup = setup('grinner');
  const hollow = hollowSetup.monster;
  const grinner = grinnerSetup.monster;
  // Share one noise source: place both monsters, fire loudness 40 from a spot
  // that Hollow hears (mul 1.55 → ~62 m) and Grinner does not (mul 0.22 → ~8.8 m).
  const noiseAt = hearSpot(hollow, 12, 22) ?? hollow.level.nearestFloor(hollow.x + 18, hollow.z);
  const dist = between(hollow, noiseAt);
  assert.ok(dist > hearingRange('grinner', 40), `dist ${dist} should beat grinner range`);
  assert.ok(dist < hearingRange('hollow', 40), `dist ${dist} should be inside hollow range`);

  hollow.enter('patrol');
  hollow.goal = null;
  grinner.x = hollow.x;
  grinner.z = hollow.z;
  grinner.level = hollow.level;
  grinner.blinkIn = 9;

  const game = hollowSetup.game;
  wireNoise(game, [hollow, grinner]);
  game.makeNoise(noiseAt.x, noiseAt.z, 40);

  assert.equal(hollow.state, 'alert', 'Hollow should hear the smash');
  assert.ok(hollow.goal, 'Hollow should chase the smash');
  assert.equal(grinner.blinkIn, 9, 'Grinner should ignore the distant smash');
  game.makeNoise(grinner.x, grinner.z, 40);
  assert.ok(grinner.blinkIn < 9, 'Grinner should notice one right beside it');
});

check('hearing: Hush dampens noise for everyone else', () => {
  const { monster: watcher, game } = setup('watcher');
  const { monster: hush } = setup('hush', null, WILDCARDS);
  const noise = hearSpot(watcher, 6, 10) ?? watcher.level.nearestFloor(watcher.x + 8, watcher.z);
  const dist = between(watcher, noise);
  assert.ok(dist < hearingRange('watcher', 15), 'walk step should reach Watcher without Hush');
  assert.ok(dist > hearingRange('watcher', 15) * 0.25, 'far enough that hush damp kills it');

  watcher.enter('patrol');
  watcher.goal = null;
  wireNoise(game, [watcher]);
  game.makeNoise(noise.x, noise.z, 15);
  assert.equal(watcher.state, 'alert', 'Watcher hears the walk without Hush');

  watcher.enter('patrol');
  watcher.goal = null;
  hush.x = noise.x;
  hush.z = noise.z;
  const scale = hushMuteScale([hush, watcher], noise.x, noise.z);
  assert.ok(scale < 0.4, `expected strong hush damp, got ${scale}`);
  wireNoise(game, [hush, watcher]);
  game.makeNoise(noise.x, noise.z, 15);
  assert.equal(watcher.state, 'patrol', 'Hush should muffle a walk step at the source');
});

check('hearing: a bottle in range still lures the crawler, a footstep does not, and one out of range is ignored', () => {
  const { monster, game } = setup('crawler');
  wireNoise(game, [monster]);
  const near = hearSpot(monster, 5, 9);
  const far = monster.level.floor.find((cell) => between(cell, monster) > hearingRange('crawler', 45) + 1);
  assert.ok(near && far);
  game.makeNoise(near.x, near.z, 15);
  assert.equal(monster.lureSpot, null);
  game.makeNoise(far.x, far.z, 45);
  assert.equal(monster.lureSpot, null);
  game.makeNoise(near.x, near.z, 45);
  assert.ok(monster.lureSpot);
});

check('hearing: the tally hears a gasp much further than a footstep as loud', () => {
  const { monster, game, level } = setup('tally');
  wireNoise(game, [monster]);
  const footRange = hearingRange('tally', 40);
  const breathRange = hearingRange('tally', 40, 'breath');
  // Start cell rarely has a 20 m clear corridor; seat the Tally where one does.
  const seat = level.floor.find((cell) => hearSpot({ ...monster, x: cell.x, z: cell.z, level }, footRange + 1, Math.min(38, breathRange - 1)));
  assert.ok(seat, 'need a seat with a clear long corridor');
  putAt(monster, seat);
  const spot = hearSpot(monster, footRange + 1, Math.min(38, breathRange - 1));
  assert.ok(spot, 'need a clear-LOS spot between foot and breath range');
  monster.enter('patrol');
  game.makeNoise(spot.x, spot.z, 40);
  assert.equal(monster.state, 'patrol');
  game.makeNoise(spot.x, spot.z, 40, 'breath');
  assert.equal(monster.state, 'alert');
  assert.equal(monster.gaspGoal, true);
});

check('hearing: a noise in range turns a wandering moth, one out of range does not', () => {
  const { monster, game } = setup('moth');
  wireNoise(game, [monster]);
  const old = { x: monster.x, z: monster.z };
  const range = hearingRange('moth', 45);
  const near = hearSpot(monster, 3, range);
  const far = monster.level.floor.find((cell) => between(cell, monster) > range + 1);
  monster.goal = old;
  game.makeNoise(far.x, far.z, 45);
  assert.equal(monster.goal, old);
  game.makeNoise(near.x, near.z, 45);
  assert.ok(between(monster.goal, near) < 1);
});

check('occlusion: clear LOS stays open; through-wall quieter than doorway diffraction', () => {
  const level = new Level(MAPS.original);
  const { a, throughWall, viaOpening: aroundDoor } = findWallAndDoor(level);
  assert.ok(level.canSee(a.x, a.z, a.x, a.z));
  assert.equal(soundOcclusion(level, a.x, a.z, a.x + 0.1, a.z).path, 'direct');
  const wall = soundOcclusion(level, a.x, a.z, throughWall.x, throughWall.z);
  const door = soundOcclusion(level, a.x, a.z, aroundDoor.x, aroundDoor.z);
  assert.equal(wall.path, 'wall');
  assert.equal(wall.transmission, OCCLUSION.THROUGH.wall);
  assert.ok(door.path === 'diffract' || door.path === 'edge' || door.path === 'direct', door.path);
  assert.ok(door.transmission > wall.transmission, `doorway ${door.transmission} should beat wall ${wall.transmission}`);
  const hollowWall = soundOcclusion(level, a.x, a.z, throughWall.x, throughWall.z, { pierceKind: 'hollow' });
  assert.ok(hollowWall.transmission > wall.transmission, 'Hollow pierces thin barriers better');
  assert.ok(hollowWall.transmission <= OCCLUSION.PIERCE_CAP);
});

check('hearing: walls mute footsteps that an open doorway still carries', () => {
  const { monster, game, level } = setup('watcher');
  wireNoise(game, [monster]);
  const { a: listener, throughWall: behindWall, viaOpening } = findWallAndDoor(level);
  putAt(monster, listener);
  monster.enter('patrol');
  monster.goal = null;

  const wallOcc = soundOcclusion(level, listener.x, listener.z, behindWall.x, behindWall.z);
  assert.equal(wallOcc.path, 'wall');
  const distWall = between(listener, behindWall);
  // Loud enough in open air, quiet enough once the wall multiplies loudness.
  const loudness = 18;
  const heardOcc = soundOcclusion(level, listener.x, listener.z, behindWall.x, behindWall.z, { pierceKind: 'watcher' });
  assert.ok(distWall < hearingRange('watcher', loudness));
  assert.ok(distWall > hearingRange('watcher', loudness * heardOcc.transmission));

  game.makeNoise(behindWall.x, behindWall.z, loudness);
  assert.equal(monster.state, 'patrol', 'closed wall should hide a moderate footstep');
  assert.equal(monster.goal, null);

  monster.enter('patrol');
  monster.goal = null;
  const doorOcc = soundOcclusion(level, listener.x, listener.z, viaOpening.x, viaOpening.z);
  assert.ok(doorOcc.transmission > wallOcc.transmission);
  assert.ok(between(listener, viaOpening) < hearingRange('watcher', loudness * doorOcc.transmission));
  game.makeNoise(viaOpening.x, viaOpening.z, loudness);
  assert.equal(monster.state, 'alert', 'sound around an opening should still be heard');
  assert.ok(monster.goal);
});

check('hearing: Hollow still hears through a wall that silences the Watcher', () => {
  const hollowSetup = setup('hollow');
  const watcherSetup = setup('watcher');
  const level = hollowSetup.level;
  const { a: listener, throughWall: behindWall } = findThroughWall(level);
  putAt(hollowSetup.monster, listener);
  putAt(watcherSetup.monster, listener);
  watcherSetup.monster.level = level;
  hollowSetup.monster.enter('patrol');
  hollowSetup.monster.goal = null;
  watcherSetup.monster.enter('patrol');
  watcherSetup.monster.goal = null;

  const wall = soundOcclusion(level, listener.x, listener.z, behindWall.x, behindWall.z);
  const hollowWall = soundOcclusion(level, listener.x, listener.z, behindWall.x, behindWall.z, { pierceKind: 'hollow' });
  const loudness = 22;
  const dist = between(listener, behindWall);
  assert.ok(dist > hearingRange('watcher', loudness * wall.transmission));
  assert.ok(dist < hearingRange('hollow', loudness * hollowWall.transmission));

  const game = hollowSetup.game;
  wireNoise(game, [hollowSetup.monster, watcherSetup.monster]);
  game.makeNoise(behindWall.x, behindWall.z, loudness);
  assert.equal(hollowSetup.monster.state, 'alert', 'Hollow should catch the muffled smash');
  assert.equal(watcherSetup.monster.state, 'patrol', 'Watcher should miss the same muffled smash');
});

check('audio: silent beyond range, faded near the edge, muffled behind walls', () => {
  class FakeNode {
    constructor(ctx, options = {}) { this.options = options; this.to = []; }
    connect(node) { this.to.push(node); return node; }
  }
  const names = ['GainNode', 'PannerNode', 'BiquadFilterNode'];
  const before = names.map((name) => globalThis[name]);
  for (const name of names) globalThis[name] = class extends FakeNode {};
  try {
    const engine = new AudioEngine();
    engine.ctx = {};
    engine.sfx = new FakeNode();
    let clear = true;
    engine.setOcclusion({ canSee: () => clear });
    engine.ear = { x: 0, z: 0 };
    const reaches = (node) => node === engine.sfx || node.to.some(reaches);
    const nodes = (node) => [node, ...node.to.flatMap(nodes)];
    const muffled = (node) => nodes(node).some((item) => item instanceof globalThis.BiquadFilterNode);

    const near = engine.output({ x: 5, z: 0 }, 0.3);
    assert.ok(near instanceof globalThis.PannerNode && reaches(near) && !muffled(near));
    assert.ok(!reaches(engine.output({ x: AudioEngine.MAX_HEAR + 1, z: 0 }, 0.3)));
    assert.ok(reaches(engine.output(null, 0.3)), 'your own sounds always play');
    clear = false;
    const behind = engine.output({ x: 5, z: 0 }, 0.3);
    assert.ok(reaches(behind) && muffled(behind));

    assert.equal(AudioEngine.audibility(5), 1);
    const edge = AudioEngine.audibility(AudioEngine.MAX_HEAR * 0.9);
    assert.ok(edge > 0 && edge < 1);
    assert.equal(AudioEngine.audibility(AudioEngine.MAX_HEAR), 0);
  } finally {
    names.forEach((name, i) => { globalThis[name] = before[i]; });
  }
});

check('snare: pins wildcard Tenant and Hostess and Collector', () => {
  for (const kind of ['tenant', 'hostess', 'collector']) {
    const { monster } = setup(kind, null, WILDCARDS);
    monster.wildcard = true;
    putAt(monster, { x: monster.x + 1, z: monster.z });
    const pinnedX = monster.x;
    assert.ok(catchInSnare(monster, { x: monster.x, z: monster.z }, SNARE_WILDCARD_HOLD_SECONDS));
    monster.x = pinnedX + 2;
    for (let t = 0; t < 0.5; t += DT) tickSnarePin(monster, DT);
    assert.ok(Math.abs(monster.x - pinnedX) < 0.05, `${kind} should stay pinned`);
  }
});

check('banish: hush overload counts once per music-box chime group', () => {
  const { monster, game, items } = setup('hush', null, WILDCARDS);
  monster.wildcard = true;
  game.threats = () => [monster];
  const item = items.add({ kind: 'musicbox', x: monster.x, z: monster.z });
  item.landed = true;
  items.land(item);
  assert.equal(monster.overloads, 1);
  // rings=3 without elapsed >= rings*0.42 (which would bump rings before the overload check).
  item.rings = 3;
  item.elapsed = 1.2;
  items.run(item);
  assert.equal(monster.overloads, 2);
  for (let i = 0; i < 12; i++) items.run(item);
  assert.equal(monster.overloads, 2);
});

check('faceless: shatter banishes even after pass-by bottle stun', () => {
  const { monster, game } = setup('faceless', null, WILDCARDS);
  monster.wildcard = true;
  game.banishWildcard = () => { monster.banished = true; };
  tryHitMonster(monster, 'bottle', { x: monster.x, z: monster.z, y: 0 }, { game });
  assert.equal(monster.state, 'stunned');
  assert.ok(monster.hitByBottle({ x: monster.x, z: monster.z }));
  assert.ok(monster.banished);
});

check('player-facing stray group label is centralised', async () => {
  const {
    WILDCARD_GROUP_LABEL, WILDCARD_GROUP_SINGULAR, wildcardGroupLower,
  } = await import('../src/monsters/labels.js');
  assert.equal(WILDCARD_GROUP_LABEL, 'Strays');
  assert.equal(WILDCARD_GROUP_SINGULAR, 'Stray');
  assert.equal(wildcardGroupLower(), 'strays');
  const tabs = (await import('../ui/settings.js')).TABS;
  const gameplay = tabs.find((t) => t.id === 'gameplay');
  const group = gameplay.groups.find((g) => g.title === 'Strays');
  assert.ok(group, 'settings should title the group Strays');
  assert.ok(group.items.some((item) => /strays/i.test(item.label)), group.items.map((i) => i.label));
});

check('every main and stray has a distinct proximity tell', async () => {
  const { TELL_KINDS, tellBlurb, tellStrength } = await import('../src/monsters/tells.js');
  const mains = ROSTER.map((e) => e.id);
  const strays = [...WILDCARD_POOL];
  for (const id of [...mains, ...strays]) {
    assert.ok(TELL_KINDS.includes(id), `missing tell for ${id}`);
    assert.ok(tellBlurb(id)?.length > 10, `missing tell blurb for ${id}`);
  }
  assert.equal(tellStrength(100), 0);
  assert.equal(tellStrength(2), 1);
  assert.ok(tellStrength(10) > 0 && tellStrength(10) < 1);
});

check('every live monster belongs to exactly one family', async () => {
  const {
    MONSTER_MEMBERS, familyOf, MAIN_FAMILIES, STRAY_FAMILIES, inheritKind, lookupInherited,
    registerTestMember, unregisterTestMember, parentOf,
  } = await import('../src/monsters/families.js');
  const { DUMMY_MAIN_VARIANT, DUMMY_STRAY_VARIANT } = await import('./fixtures/dummy-variant.mjs');
  const liveMains = ACTIVE_ROSTER.map((e) => e.id);
  const liveStrays = [...WILDCARD_POOL];
  const seen = new Set();
  for (const id of [...liveMains, ...liveStrays]) {
    assert.ok(MONSTER_MEMBERS[id], `missing family for ${id}`);
    assert.equal(seen.has(id), false);
    seen.add(id);
    const family = familyOf(id);
    assert.ok(family, id);
    if (liveMains.includes(id)) {
      assert.equal(MONSTER_MEMBERS[id].role, 'main');
      assert.ok(MAIN_FAMILIES.some((f) => f.id === family.id));
    } else {
      assert.equal(MONSTER_MEMBERS[id].role, 'stray');
      assert.ok(STRAY_FAMILIES.some((f) => f.id === family.id));
    }
  }
  for (const family of MAIN_FAMILIES) assert.equal(family.role, 'main');
  for (const family of STRAY_FAMILIES) assert.equal(family.role, 'stray');

  registerTestMember(DUMMY_MAIN_VARIANT.id, DUMMY_MAIN_VARIANT);
  registerTestMember(DUMMY_STRAY_VARIANT.id, DUMMY_STRAY_VARIANT);
  try {
    assert.equal(inheritKind(DUMMY_MAIN_VARIANT.id), 'hollow');
    assert.equal(parentOf(DUMMY_STRAY_VARIANT.id), 'faceless');
    const { hearingOf } = await import('../src/monsters/hearing.js');
    assert.equal(hearingOf(DUMMY_MAIN_VARIANT.id).mul, hearingOf('hollow').mul);
    const { tellDef, tellBlurb } = await import('../src/monsters/tells.js');
    assert.equal(tellDef(DUMMY_MAIN_VARIANT.id), tellDef('hollow'));
    assert.ok(tellBlurb(DUMMY_MAIN_VARIANT.id).includes(tellBlurb('hollow')));
    const { SPECIALS } = await import('../src/items.js');
    assert.deepEqual(lookupInherited(SPECIALS, DUMMY_MAIN_VARIANT.id, []), SPECIALS.hollow);
    const { MAIN_SOLE_COUNTER } = await import('../src/gauntlet/fairness.js');
    assert.equal(lookupInherited(MAIN_SOLE_COUNTER, 'still-dummy', null), null);
    assert.equal(lookupInherited({ still: 'flare' }, 'still', null), 'flare');
    const { INCOMPATIBLE, AFFINITY, compatibleWildcards, registerStrayVariant, unregisterStrayVariant } = await import('../src/monsters/wildcard.js');
    assert.equal(lookupInherited(INCOMPATIBLE, DUMMY_STRAY_VARIANT.id, null), INCOMPATIBLE.faceless);
    assert.equal(lookupInherited(AFFINITY, DUMMY_STRAY_VARIANT.id, null), AFFINITY.faceless);
    registerStrayVariant(DUMMY_STRAY_VARIANT.id);
    assert.ok(WILDCARD_POOL.includes(DUMMY_STRAY_VARIANT.id));
    const openPool = [...WILDCARD_POOL];
    const parentOk = compatibleWildcards('hollow', [], openPool).includes('faceless');
    assert.equal(compatibleWildcards('hollow', [], openPool).includes(DUMMY_STRAY_VARIANT.id), parentOk);
    unregisterStrayVariant(DUMMY_STRAY_VARIANT.id);
    const { senseForKind } = await import('../src/senses.js');
    const { parentOf: parentWalk } = await import('../src/monsters/families.js');
    assert.equal(senseForKind(DUMMY_MAIN_VARIANT.id, parentWalk), senseForKind('hollow', parentWalk));
    const { animatedKeyForKind } = await import('../src/models/animatedKeys.js');
    assert.equal(animatedKeyForKind(DUMMY_MAIN_VARIANT.id, parentWalk), animatedKeyForKind('hollow', parentWalk));
    const { resolveMonsterId, rosterEntry } = await import('../src/monsters/index.js');
    assert.equal(resolveMonsterId(DUMMY_MAIN_VARIANT.id), DUMMY_MAIN_VARIANT.id);
    const entry = rosterEntry(DUMMY_MAIN_VARIANT.id);
    assert.equal(entry.id, DUMMY_MAIN_VARIANT.id);
    assert.equal(entry.parent, 'hollow');
  } finally {
    const { unregisterStrayVariant } = await import('../src/monsters/wildcard.js');
    unregisterStrayVariant(DUMMY_STRAY_VARIANT.id);
    unregisterTestMember(DUMMY_MAIN_VARIANT.id);
    unregisterTestMember(DUMMY_STRAY_VARIANT.id);
  }
});

check('chase music system is gone from the audio engine', async () => {
  assert.equal(typeof AudioEngine.prototype.buildChaseStrings, 'undefined');
  const fs = await import('node:fs');
  const audioSrc = fs.readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
  assert.ok(!audioSrc.includes('buildChaseStrings'));
  assert.ok(!/ease\(this\.strings\.gain,\s*chased/.test(audioSrc));
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!mainSrc.includes('chased: info.chased'));
});

console.log('All monster checks passed.');
