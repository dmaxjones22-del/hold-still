import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { ITEMS, isMissionItem } = await import('../src/inventory.js');
const { extraItemSpawns } = await import('../src/items.js');
const { Level } = await import('../src/level.js');
const { MAPS } = await import('../src/maps.js');
const {
  CONTAINER_TYPES, CONTEXT_RULES, DISPLAY_SURFACES, LOOT_ITEM_IDS,
  isLootKind, lootModifiers, rollContainerLoot, seededRandom,
} = await import('../src/loot/table.js');
const { planContainers } = await import('../src/loot/place.js');
const { getCharmSpawnSpots, spawnCharm } = await import('../src/loot/hidden.js');
const { readSnapshot } = await import('../src/net/snapshot.js');

const registered = new Set(Object.keys(ITEMS).filter((id) => !isMissionItem(id)));

describe('loot table', () => {
  it('names all 20 design ids and skips unregistered kinds', () => {
    assert.equal(LOOT_ITEM_IDS.length, 20);
    const loot = rollContainerLoot('medicineCabinet', () => 0.01, { registered });
    for (const kind of loot) assert.ok(registered.has(kind), kind);
    const future = rollContainerLoot('toolbox', () => 0.01, { registered: new Set(['battery']) });
    assert.ok(future.every((k) => k === 'battery'));
  });

  it('contextual types can roll the items Max named (when registered)', () => {
    for (const rule of CONTEXT_RULES) {
      const pool = new Set();
      for (const type of rule.types) {
        const spec = CONTAINER_TYPES[type];
        for (const kind of Object.keys(spec.weights)) pool.add(kind);
      }
      for (const kind of rule.kinds) assert.ok(pool.has(kind), `${kind} missing from ${rule.types}`);
    }
  });

  it('does not put the shelved hand warmer in containers', () => {
    assert.equal(isLootKind('handwarmer'), false);
    for (const type of Object.keys(CONTAINER_TYPES)) {
      const rand = seededRandom(type.length * 97 + 3);
      for (let i = 0; i < 80; i++) {
        const loot = rollContainerLoot(type, rand, { registered });
        assert.ok(!loot.includes('handwarmer'), type);
      }
    }
  });

  it('containers can roll empty', () => {
    const empty = rollContainerLoot('crate', () => 0, { registered });
    assert.deepEqual(empty, []);
  });

  it('lucky and rabbit foot raise loot multipliers', () => {
    const base = lootModifiers({});
    const lucky = lootModifiers({ lootQualityMul: 1.28, containerSpawnMul: 0.72 });
    const foot = lootModifiers({}, ['rabbitsFoot']);
    const both = lootModifiers({ lootQualityMul: 1.28 }, { lootQualityMul: 1.12 });
    assert.equal(base.qualityMul, 1);
    assert.ok(lucky.qualityMul > 1.2);
    assert.ok(lucky.containerSpawnMul < 0.8);
    assert.ok(foot.qualityMul > 1.1);
    assert.ok(both.qualityMul > 1.4);
  });
});

describe('placement', () => {
  it('does not scatter unmarked items on empty floor cells', () => {
    for (const map of [null, ...Object.values(MAPS)]) {
      const level = new Level(map);
      const spawns = extraItemSpawns(level);
      for (const spawn of spawns) {
        if (spawn.kind === 'special') {
          assert.equal(spawn.inContainer, true);
          continue;
        }
        assert.equal(spawn.onFurniture, true);
        const marker = ITEMS[spawn.kind]?.marker;
        assert.ok(marker, spawn.kind);
        assert.equal(spawn.cell.char, marker);
      }
      const floorFills = spawns.filter((s) => !s.onFurniture && !s.inContainer);
      assert.equal(floorFills.length, 0, map?.id ?? 'original');
    }
  });

  it('places searchable containers on every map against walls', () => {
    for (const map of [null, ...Object.values(MAPS)]) {
      const level = new Level(map);
      const boxes = planContainers(level);
      assert.ok(boxes.length >= 8, map?.id ?? 'original');
      for (const box of boxes) {
        assert.ok(CONTAINER_TYPES[box.type], box.type);
        const cell = box.cell;
        const wall = [[-1, 0], [1, 0], [0, -1], [0, 1]]
          .some(([dr, dc]) => level.at(cell.row + dr, cell.col + dc)?.char === '#');
        assert.ok(wall, 'container not against a wall');
      }
    }
  });

  it('display surfaces never include floor', () => {
    for (const surface of Object.values(DISPLAY_SURFACES)) {
      assert.notEqual(surface, 'floor');
    }
  });
});

describe('charm hidden spots', () => {
  it('returns scored spots and a stub spawnCharm', () => {
    const level = new Level(null);
    const spots = getCharmSpawnSpots(level, planContainers(level));
    assert.ok(spots.length > 4);
    assert.ok(spots.every((s) => s.hidden && s.difficulty > 0 && s.difficulty <= 1.2));
    const kinds = new Set(spots.map((s) => s.kind));
    assert.ok(kinds.has('deadEnd') || kinds.has('darkCorner') || kinds.has('nearMonster'));
    const stub = spawnCharm(spots[0]);
    assert.equal(stub.hidden, true);
    assert.ok(Number.isFinite(stub.x + stub.z));
  });
});

describe('co-op container snapshot', () => {
  it('readSnapshot keeps opened state and contents', () => {
    const state = readSnapshot({
      seconds: 3,
      taken: [1, 4],
      containers: [
        { i: 0, open: true, searched: true, loot: ['bandage', 'salts'], taken: [false, true] },
        { i: 2, open: false, searched: false, loot: [null], taken: [true] },
      ],
      monster: { x: 1, z: 2, state: 'patrol' },
      players: [],
    });
    assert.equal(state.containers.length, 2);
    assert.equal(state.containers[0].open, true);
    assert.equal(state.containers[0].searched, true);
    assert.deepEqual(state.containers[0].loot, ['bandage', 'salts']);
    assert.deepEqual(state.containers[0].taken, [false, true]);
    assert.equal(state.containers[1].open, false);
  });

  it('same seed stocks the same loot', () => {
    const a = rollContainerLoot('toolbox', seededRandom(42), { registered });
    const b = rollContainerLoot('toolbox', seededRandom(42), { registered });
    assert.deepEqual(a, b);
  });
});
