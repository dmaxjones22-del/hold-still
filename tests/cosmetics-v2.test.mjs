import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COSMETICS, DEFAULT_COSMETICS, cleanEquippedCosmetics, clampEquippedCosmetics,
  cosmeticUnlockOk, cosmeticConflicts,
} from '../src/cosmetics.js';
import {
  applyCleanEscapes, hangTrophy, unhangAt, cleanHungTrophies, isCleanEscape, taintCleanEscape,
  matchThreatKinds, trophyProgress, emptyHungTrophies,
} from '../src/trophies.js';
import { ProfileStore, applyMaxedProfile } from '../src/progression/profile.js';
import { applyRunRewards } from '../src/progression/apply.js';
import { createRunStats } from '../src/progression/runStats.js';
import { totalXpForLevel } from '../src/progression/config.js';

describe('cosmetics v2 rules', () => {
  it('gas mask empties glasses via blocks_slots', () => {
    const gas = COSMETICS.face_gas_mask;
    assert.ok(gas);
    const next = cleanEquippedCosmetics({ glasses: 'glasses_round', [gas.slot]: gas.id });
    assert.equal(next.glasses, DEFAULT_COSMETICS.glasses);
    assert.ok(cosmeticConflicts({ glasses: 'glasses_round' }, gas.id).length);
  });

  it('signature pieces stay locked until 10 clean escapes', () => {
    const id = Object.keys(COSMETICS).find((k) => COSMETICS[k].unlock?.type === 'conquer');
    assert.ok(id);
    assert.equal(cosmeticUnlockOk({ cleanEscapes: {} }, id).ok, false);
    assert.equal(cosmeticUnlockOk({ cleanEscapes: { watcher: 9 } }, 'signature_watcher_stare').ok, false);
    assert.equal(cosmeticUnlockOk({ cleanEscapes: { watcher: 10 } }, 'signature_watcher_stare').ok, true);
  });
});

describe('clean escape trophies', () => {
  it('a grab taints the team so an escape does not count', () => {
    const game = { runStats: createRunStats(), monster: { kind: 'watcher' }, wildcardIds: [] };
    assert.equal(isCleanEscape(game, true), true);
    taintCleanEscape(game);
    assert.equal(isCleanEscape(game, true), false);
  });

  it('down taint is the same flag', () => {
    const game = { runStats: createRunStats() };
    game.runStats.teamTainted = true;
    assert.equal(isCleanEscape(game, true), false);
  });

  it('first clean escape is beaten; tenth is conquered and unlocks the signature', () => {
    let profile = { cleanEscapes: {}, unlockedCosmetics: [] };
    const first = applyCleanEscapes(profile, ['watcher']);
    assert.equal(first.cleanEscapes.watcher, 1);
    assert.ok(first.lines.some((l) => l.key === 'trophy-beaten'));
    assert.ok(!first.unlockedCosmetics.includes('signature_watcher_stare'));
    profile = first;
    profile.cleanEscapes.watcher = 9;
    const tenth = applyCleanEscapes(profile, ['watcher']);
    assert.equal(tenth.cleanEscapes.watcher, 10);
    assert.ok(tenth.lines.some((l) => l.key === 'trophy-conquered'));
    assert.ok(tenth.unlockedCosmetics.includes('signature_watcher_stare'));
    assert.equal(trophyProgress(tenth, 'trophy_watcher').conquered, true);
    const fourteenth = applyCleanEscapes({ cleanEscapes: { watcher: 13 }, unlockedCosmetics: ['signature_watcher_stare'] }, ['watcher']);
    assert.equal(fourteenth.cleanEscapes.watcher, 14);
    assert.ok(fourteenth.lines.some((l) => l.label.includes('Clean escapes: 14')));
    assert.ok(!fourteenth.lines.some((l) => l.key === 'trophy-conquered' || l.key === 'trophy-beaten'));
  });

  it('awards every present main and stray kind', () => {
    const game = { monster: { kind: 'watcher' }, wildcardIds: ['hunger', 'kappa'], wildcards: [] };
    assert.deepEqual(matchThreatKinds(game).sort(), ['hunger', 'kappa', 'watcher'].sort());
  });

  it('maps folklore kinds to trophies and signature unlocks', () => {
    const folk = { monster: { kind: 'understudy' }, wildcardIds: ['hungryghost', 'llorona', 'kappa', 'wendigo'] };
    const kinds = matchThreatKinds(folk).sort();
    assert.deepEqual(kinds, ['hungryghost', 'kappa', 'llorona', 'understudy', 'wendigo'].sort());
    const tenth = applyCleanEscapes({ cleanEscapes: { wendigo: 9, understudy: 9, hungryghost: 9, llorona: 9, kappa: 9 }, unlockedCosmetics: [] }, kinds);
    assert.equal(tenth.cleanEscapes.wendigo, 10);
    assert.equal(tenth.cleanEscapes.understudy, 10);
    assert.equal(tenth.cleanEscapes.hungryghost, 10);
    assert.ok(tenth.unlockedCosmetics.includes('signature_wendigo_skull'));
    assert.ok(tenth.unlockedCosmetics.includes('signature_black_shuck_pelt'));
    assert.ok(tenth.unlockedCosmetics.includes('signature_hungry_ghost_bowl'));
    assert.ok(tenth.unlockedCosmetics.includes('signature_la_llorona_veil'));
    assert.ok(tenth.unlockedCosmetics.includes('signature_kappa_shell'));
    assert.equal(cosmeticUnlockOk(tenth, 'signature_wendigo_skull').ok, true);
  });

  it('applyRunRewards writes clean escapes only when the team was not tainted', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.save({ ...store.get(), xp: totalXpForLevel(3) });
    const game = {
      runStats: createRunStats(),
      monster: { kind: 'watcher' },
      wildcardIds: ['hunger'],
      player: {},
      seconds: 30,
    };
    const clean = applyRunRewards(store, game, { escaped: true, seconds: 30 });
    assert.ok(clean.payout.lines.some((l) => /Clean escapes: 1|Beaten trophy/.test(l.label)));
    assert.equal(store.stored().cleanEscapes.watcher, 1);
    assert.equal(store.stored().cleanEscapes.hunger, 1);

    const store2 = new ProfileStore();
    store2.useMemory();
    const dirty = { runStats: { ...createRunStats(), teamTainted: true }, monster: { kind: 'watcher' }, wildcardIds: [], player: {}, seconds: 10 };
    applyRunRewards(store2, dirty, { escaped: true, seconds: 10 });
    assert.equal(store2.stored().cleanEscapes.watcher, undefined);
  });

  it('guest clean-escape trophy follows the host teamTainted verdict', () => {
    const store = new ProfileStore();
    store.useMemory();
    const guestGame = {
      runStats: createRunStats(),
      monster: { kind: 'wendigo' },
      wildcardIds: [],
      player: {},
      seconds: 40,
    };
    applyRunRewards(store, guestGame, { escaped: true, seconds: 40, coop: true, teamTainted: true });
    assert.equal(store.stored().cleanEscapes.wendigo, undefined);

    const store2 = new ProfileStore();
    store2.useMemory();
    const hostSaidClean = {
      runStats: { ...createRunStats(), teamTainted: true },
      monster: { kind: 'wendigo' },
      wildcardIds: [],
      player: {},
      seconds: 40,
    };
    applyRunRewards(store2, hostSaidClean, { escaped: true, seconds: 40, coop: true, teamTainted: false });
    assert.equal(store2.stored().cleanEscapes.wendigo, 1);
  });
});

describe('hung trophies persist and sync', () => {
  it('hangs, unhangs, and round-trips through JSON for co-op', () => {
    let hung = emptyHungTrophies();
    hung = hangTrophy(hung, 'neck', 0, 'trophy_watcher');
    hung = hangTrophy(hung, 'arm', 2, 'trophy_hunger');
    assert.equal(hung.neck[0], 'trophy_watcher');
    hung = unhangAt(hung, 'neck', 0);
    assert.equal(hung.neck[0], '');
    hung = hangTrophy(hung, 'waist', 21, 'trophy_watcher');
    const again = cleanHungTrophies(JSON.parse(JSON.stringify(hung)));
    assert.equal(again.waist[21], 'trophy_watcher');
    const store = new ProfileStore();
    store.useMemory();
    store.setHungTrophies(again);
    assert.equal(store.get().hungTrophies.waist[21], 'trophy_watcher');
    store.save({ ...store.stored(), cleanEscapes: { watcher: 14 } }, { asStored: true });
    assert.equal(store.stored().cleanEscapes.watcher, 14);
  });

  it('TEST_MAXED_PROFILE overlay grants conquered trophies and signatures', () => {
    const p = applyMaxedProfile({});
    assert.equal(p.cleanEscapes.watcher, 10);
    assert.equal(cosmeticUnlockOk(p, 'signature_watcher_stare').ok, true);
    assert.equal(clampEquippedCosmetics(p, { ...DEFAULT_COSMETICS, cloak: COSMETICS.signature_wraith_shroud ? 'signature_wraith_shroud' : DEFAULT_COSMETICS.cloak }).cloak !== undefined, true);
  });
});
