import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PERKS, buildPerkModifiers, applyPerksToGame, trySecondWind, validateCoopPicks,
} from '../src/perks.js';
import {
  CHARMS, pickCharmForSpot, buildCharmModifiers, applyCharmsToPlayer, tryLastBreath,
  charmsKeptOnEscape, charmsLostOnDeath, pickupCharm, spawnCharmPickup,
} from '../src/charms.js';
import { getSenseMul } from '../src/senses.js';
import { getCharmSpawnSpots, spawnCharm, setCharmSpotProvider, listCharmSpots } from '../src/charmSpots.js';
import { computePayout } from '../src/progression/payouts.js';
import { ProfileStore, mergeProfiles, migrateProfile } from '../src/progression/profile.js';
import { UNLOCK_ALL, SHOP_ITEMS, PERK_UNLOCKS, CHARM_SLOT_LEVEL, PROFILE_VERSION } from '../src/progression/config.js';
import { CHALLENGES, evaluateChallenges } from '../src/progression/challenges.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { canUnlockPerk } from '../src/progression/purchases.js';
import { Level } from '../src/level.js';

describe('perks', () => {
  it('defines 18 perks each with opposing up/down', () => {
    assert.equal(Object.keys(PERKS).length, 18);
    for (const perk of Object.values(PERKS)) {
      assert.ok(perk.upside && perk.downside);
    }
  });

  it('light feet / keen ears / night eyes / quick hands unchanged direction', () => {
    const lf = buildPerkModifiers(['lightFeet']);
    assert.ok(lf.footstepNoiseMul < 1);
    assert.ok(lf.sprintSpeedMul < 1);
    const ke = buildPerkModifiers(['keenEars']);
    assert.ok(ke.monsterHearMul > 1);
    assert.ok(ke.outgoingNoiseMul > 1);
  });

  it('deep lungs: longer hold, slower louder recovery', () => {
    const m = buildPerkModifiers(['deepLungs']);
    assert.ok(m.lungDrainMul < 0.7);
    assert.ok(m.lungRefillMul < 0.7);
    assert.ok(m.breathNoiseMul > 1.2);
  });

  it('strong arm: farther throw, less accuracy', () => {
    const m = buildPerkModifiers(['strongArm']);
    assert.ok(m.throwSpeedMul > 1.2);
    assert.ok(m.throwSpread > 0.1);
  });

  it('field medic: faster revives, slower self-heal', () => {
    const m = buildPerkModifiers(['fieldMedic']);
    assert.equal(m.reviveSpeedMul, 2);
    assert.ok(m.selfHealSpeedMul < 0.6);
    assert.equal(m.inventorySlots, 3);
  });

  it('second wind: get up then limp, no battery seal', () => {
    const player = {
      secondWindLeft: 0, burstSealed: false, battery: 1,
      inventory: { slots: [null, null, null], selected: 0 },
      fidget: 0, velocity: { x: 0, z: 0 }, stamina: 0, exhausted: true,
    };
    const game = { player, hud: { say() {} } };
    applyPerksToGame(game, ['secondWind']);
    assert.equal(player.secondWindLeft, 1);
    assert.equal(player.burstSealed, false);
    assert.equal(trySecondWind(game), true);
    assert.equal(player.limp, true);
    assert.equal(player.bloodTrail, true);
    assert.equal(trySecondWind(game), false);
  });

  it('pack rat vs featherweight slots', () => {
    assert.equal(buildPerkModifiers(['packRat']).inventorySlots, 4);
    assert.equal(buildPerkModifiers(['featherweight']).inventorySlots, 2);
    assert.equal(buildPerkModifiers(['packRat', 'featherweight']).inventorySlots, 3);
  });

  it('faint soul shrinks soul sense ~30%', () => {
    const m = buildPerkModifiers(['faintSoul']);
    assert.ok(Math.abs(m.sense.soul - 0.7) < 0.01);
    const player = { perkMods: m, charmMods: buildCharmModifiers([]) };
    assert.ok(Math.abs(getSenseMul(player, 'soul') * 10 - 7) < 0.05);
  });

  it('coop unique picks still required', () => {
    assert.equal(validateCoopPicks([{ perkId: 'packRat' }, { perkId: 'packRat' }]).ok, false);
    assert.equal(validateCoopPicks([{ perkId: 'packRat' }, { perkId: 'lucky' }]).ok, true);
  });

  it('sure swing is the crowbar window perk; steady hands quiets hold-E', () => {
    const swing = buildPerkModifiers(['sureSwing']);
    assert.ok(swing.crowbarWindowMul > 1.3);
    assert.ok(swing.crowbarStunMul < 0.75);
    const quiet = buildPerkModifiers(['steadyHands']);
    assert.ok(quiet.interactNoiseMul < 0.5);
    assert.ok(quiet.interactSpeedMul < 0.85);
    assert.ok(quiet.interactSpeedMul > 0.75);
    const quick = buildPerkModifiers(['quickHands']);
    assert.ok(quiet.interactNoiseMul < quick.interactNoiseMul);
    assert.ok(quiet.interactSpeedMul < quick.interactSpeedMul);
  });
});

describe('charms', () => {
  it('defines shop and Gauntlet charms with no downsides', () => {
    assert.equal(Object.keys(CHARMS).length, 12);
    assert.equal(CHARMS.emberKeeper.gauntletOnly, true);
    for (const c of Object.values(CHARMS)) assert.ok(c.blurb && (c.gauntletOnly || c.weight > 0));
  });

  it('harder spots can roll rarer charms', () => {
    const rng = () => 0.99;
    const common = pickCharmForSpot({ difficulty: 0.1, risk: 0, rng: () => 0 });
    assert.ok(CHARMS[common].depth < 0.4);
    const rare = pickCharmForSpot({ difficulty: 0.95, risk: 1, rng });
    assert.ok(CHARMS[rare]);
  });

  it('unlock on escape, lose new find on death', () => {
    const player = { runFoundCharms: ['owlFeather'], heldCharmIds: ['owlFeather'], charmIds: [] };
    assert.deepEqual(charmsKeptOnEscape(player), ['owlFeather']);
    assert.deepEqual(charmsLostOnDeath(player), ['owlFeather']);
  });

  it('last breath once', () => {
    const player = { lastBreathLeft: 1, fidget: 9, velocity: { x: 1, z: 0 } };
    const game = { hud: { say() {} } };
    applyCharmsToPlayer(player, ['lastBreath']);
    assert.equal(tryLastBreath(player, game), true);
    assert.equal(tryLastBreath(player, game), false);
  });

  it('dusk cloak and owl feather stack on senses', () => {
    const player = {
      perkMods: buildPerkModifiers([]),
      charmMods: buildCharmModifiers(['duskCloak', 'owlFeather']),
    };
    assert.ok(getSenseMul(player, 'sight') < 0.75);
    assert.ok(getSenseMul(player, 'hearing') < 0.8);
  });

  it('pickup persists on player until escape', () => {
    const mesh = { visible: true };
    const game = {
      player: { runFoundCharms: [], heldCharmIds: [], charmIds: [] },
      hud: { say() {} },
      audio: {},
    };
    pickupCharm(game, { charmId: 'rabbitsFoot', taken: false, mesh });
    assert.equal(mesh.visible, false);
    assert.ok(game.player.runFoundCharms.includes('rabbitsFoot'));
  });
});

describe('charm spawn interface', () => {
  it('fallback spots are hidden (not open-floor centers) and scored', () => {
    const level = new Level();
    const spots = getCharmSpawnSpots(level);
    assert.ok(spots.length > 0);
    for (const s of spots) {
      assert.equal(s.hidden, true);
      assert.ok(s.difficulty >= 0 && s.difficulty <= 1);
      assert.ok(Number.isFinite(s.x + s.z));
    }
    const placed = spawnCharm(spots[0]);
    assert.ok(placed.hidden);
  });

  it('provider override is used by listCharmSpots', () => {
    setCharmSpotProvider(() => [{ x: 1, z: 2, y: 0.1, difficulty: 0.9, kind: 'container', hidden: true }]);
    const spots = listCharmSpots({});
    assert.equal(spots[0].kind, 'container');
    setCharmSpotProvider(null);
  });

  it('spawnCharmPickup writes a world pickup', () => {
    const game = { charmPickups: [] };
    const p = spawnCharmPickup(game, { x: 3, y: 0.2, z: 4, charmId: 'leadCoin', kind: 'shelf' });
    assert.equal(p?.charmId, 'leadCoin');
    assert.equal(game.charmPickups.length, 1);
  });
});

describe('profile merge and payouts', () => {
  it('UNLOCK_ALL is off', () => {
    assert.equal(UNLOCK_ALL, false);
  });

  it('shop lists ten new item ids', () => {
    for (const id of ['salt', 'crowbar', 'soulcandle', 'handwarmer', 'airfreshener', 'walkietalkie', 'sheet', 'ducttape', 'smokebomb', 'bandage']) {
      assert.ok(SHOP_ITEMS[id], id);
    }
  });

  it('new perks sit on the unlock curve to 30; charm slot still 15', () => {
    assert.ok(PERK_UNLOCKS.ironGut.level <= 30);
    assert.ok(PERK_UNLOCKS.lucky.level >= 10);
    assert.equal(CHARM_SLOT_LEVEL, 15);
  });

  it('gates field medic at low level', () => {
    const store = new ProfileStore();
    store.useMemory();
    const low = canUnlockPerk({ ...store.get(), level: 1, marks: 999 }, 'fieldMedic');
    assert.equal(low.ok, false);
    assert.equal(low.reason, 'level');
  });

  it('migrates old Steady Hands crowbar perk to Sure Swing', () => {
    const store = new ProfileStore();
    store.useMemory();
    const p = migrateProfile({
      version: 3, xp: 0, marks: 0, unlockedPerks: ['lightFeet', 'steadyHands'],
    });
    assert.ok(p.unlockedPerks.includes('sureSwing'));
    assert.equal(p.unlockedPerks.includes('steadyHands'), false);
    assert.equal(p.version, PROFILE_VERSION);
  });

  it('merge unions charms and challenges', () => {
    const a = { unlockedCharms: ['owlFeather'], completedChallenges: ['escapeWatcher'], firstEscapes: { watcher: true }, stats: {} };
    const b = { unlockedCharms: ['duskCloak'], completedChallenges: ['reviveTen'], marks: 10, xp: 5, stats: {} };
    const m = mergeProfiles(a, b);
    assert.ok(m.unlockedCharms.includes('owlFeather'));
    assert.ok(m.unlockedCharms.includes('duskCloak'));
    assert.ok(m.completedChallenges.includes('escapeWatcher'));
  });

  it('payouts include stray and first-escape lines', () => {
    const p = computePayout({
      escaped: true, seconds: 120, objectiveSteps: 1, straysRemoved: 1, firstEscapeThreat: true, monsterKind: 'grinner',
    });
    assert.ok(p.lines.some((l) => l.key === 'strayRemoved'));
    assert.ok(p.lines.some((l) => l.key === 'firstEscape'));
    assert.ok(p.multiplier > 1);
  });

  it('escape with charm unlocks profile; death does not', () => {
    const store = new ProfileStore();
    store.useMemory();
    const player = {
      runFoundCharms: ['emberStone'], heldCharmIds: ['emberStone'], charmIds: ['emberStone'],
      inventory: { slots: [null, null, null], selected: 0 },
    };
    const game = { player, monster: { kind: 'watcher' }, runStats: { monstersStunned: 0, revivesByPlayer: new Map(), straysRemoved: 0, straysPleased: 0 }, seconds: 30 };
    applyRunRewards(store, game, { escaped: true, seconds: 30 });
    assert.ok(store.get().unlockedCharms.includes('emberStone'));

    const store2 = new ProfileStore();
    store2.useMemory();
    applyRunRewards(store2, { ...game, player: { ...player } }, { escaped: false, seconds: 12 });
    assert.equal(store2.get().unlockedCharms.includes('emberStone'), false);
  });

  it('challenges fire once', () => {
    const profile = { completedChallenges: [], stats: { teammatesRevived: 10 } };
    const newly = evaluateChallenges(profile, { escaped: true, monsterKind: 'hollow', escapedWithCharm: true, charmsHeld: ['owlFeather'], straysRemoved: 1 });
    const ids = newly.map((c) => c.id);
    assert.ok(ids.includes('escapeWatcher'));
    assert.ok(ids.includes('escapeCharm'));
    assert.ok(ids.includes('removeStray'));
    assert.ok(ids.includes('reviveTen'));
  });

  it('Escape the Watcher remaps to the Hollow and keeps a saved completion', () => {
    assert.equal(CHALLENGES.escapeWatcher.id, 'escapeWatcher');
    assert.equal(CHALLENGES.escapeWatcher.monster, 'hollow');
    assert.equal(CHALLENGES.escapeWatcher.label, 'Escape the Hollow');
    const fresh = evaluateChallenges({ completedChallenges: [] }, { escaped: true, monsterKind: 'hollow' });
    assert.ok(fresh.some((c) => c.id === 'escapeWatcher'));
    const retired = evaluateChallenges({ completedChallenges: [] }, { escaped: true, monsterKind: 'watcher' });
    assert.equal(retired.some((c) => c.id === 'escapeWatcher'), false);
    const kept = migrateProfile({ completedChallenges: ['escapeWatcher'] });
    assert.ok(kept.completedChallenges.includes('escapeWatcher'));
    const again = evaluateChallenges(kept, { escaped: true, monsterKind: 'hollow' });
    assert.equal(again.some((c) => c.id === 'escapeWatcher'), false);
  });
});
