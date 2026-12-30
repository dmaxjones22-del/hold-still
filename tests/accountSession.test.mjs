import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProfileStore, mergeProfiles } from '../src/progression/profile.js';
import {
  applySignedInSession, guestHasProgress, loginAndLoad, registerAndLoad, restoreSignedInSession, signOut,
} from '../src/progression/accountSession.js';
import { totalXpForLevel } from '../src/progression/config.js';

function memoryStore(overrides = {}) {
  const store = new ProfileStore();
  store.useMemory();
  store.pushToCloud = async () => {};
  if (Object.keys(overrides).length) store.save({ ...store.get(), ...overrides });
  return store;
}

function emptyStats(extra = {}) {
  return {
    runs: 0, escapes: 0, deaths: 0, monstersStunned: 0, teammatesRevived: 0, bestEscapeSeconds: null, ...extra,
  };
}

describe('account session', () => {
  it('sign-in with existing cloud save keeps cloud XP (no wipe)', async () => {
    const store = memoryStore({ xp: 0, marks: 0, stats: emptyStats() });
    const remote = {
      ...store.get(),
      xp: 198,
      marks: 76,
      stats: emptyStats({ runs: 5, escapes: 2 }),
    };
    const pushed = [];
    store.pushToCloud = async () => { pushed.push({ ...store.get() }); };

    await applySignedInSession(store, null, {
      token: 'tok',
      username: 'player_a',
      remoteProfile: remote,
      mergeGuest: false,
    });
    assert.equal(store.get().xp, 198);
    assert.equal(store.get().marks, 76);
    assert.equal(store.get().stats.runs, 5);
    assert.equal(store.signedIn, true);
    assert.equal(pushed[0].xp, 198);
  });

  it('refuses to apply a missing remote profile (would wipe cloud)', async () => {
    const store = memoryStore({ xp: 50, marks: 10 });
    await assert.rejects(
      () => applySignedInSession(store, null, {
        token: 'tok',
        username: 'player_a',
        remoteProfile: undefined,
        mergeGuest: false,
      }),
      /Could not load account profile/,
    );
    assert.equal(store.get().xp, 50);
    assert.equal(store.signedIn, false);
  });

  it('merge keeps higher cloud XP and stash when account is better', async () => {
    const store = memoryStore({
      xp: totalXpForLevel(3),
      marks: 62,
      stash: { flare: 0 },
      stats: emptyStats({ runs: 1, deaths: 1 }),
    });
    const cloudXp = totalXpForLevel(5);
    const remote = {
      ...store.get(),
      xp: cloudXp,
      marks: 250,
      stash: { flare: 3 },
      stats: emptyStats({ runs: 3 }),
    };
    await applySignedInSession(store, null, {
      token: 'tok',
      username: 'player_c',
      remoteProfile: remote,
      mergeGuest: true,
    });
    assert.equal(store.get().xp, cloudXp);
    assert.equal(store.get().marks, 250);
    assert.equal(store.get().stash.flare, 3);
    assert.equal(store.get().stats.runs, 3);
  });

  it('merge keeps higher guest XP and stash when guest is better', async () => {
    const guestXp = totalXpForLevel(6);
    const store = memoryStore({
      xp: guestXp,
      marks: 400,
      stash: { battery: 2, flare: 1 },
      stats: emptyStats({ runs: 4, escapes: 2, deaths: 2, monstersStunned: 1, bestEscapeSeconds: 90 }),
    });
    const remote = {
      ...store.get(),
      xp: totalXpForLevel(2),
      marks: 40,
      stash: { flare: 0 },
      stats: emptyStats({ runs: 1, deaths: 1 }),
    };
    await applySignedInSession(store, null, {
      token: 'tok',
      username: 'player_g',
      remoteProfile: remote,
      mergeGuest: true,
    });
    assert.equal(store.get().xp, guestXp);
    assert.equal(store.get().marks, 400);
    assert.equal(store.get().stash.battery, 2);
    assert.equal(store.get().stash.flare, 1);
    assert.equal(store.get().stats.runs, 4);
    assert.equal(store.get().stats.bestEscapeSeconds, 90);
  });

  it('cancel merge uses account profile only (does not keep guest)', async () => {
    const store = memoryStore({
      xp: 500,
      marks: 200,
      stash: { flare: 5 },
      stats: emptyStats({ runs: 3, escapes: 1, deaths: 2 }),
    });
    const remote = {
      ...store.get(),
      xp: 50,
      marks: 10,
      stash: {},
      stats: emptyStats({ runs: 1, deaths: 1 }),
    };
    await applySignedInSession(store, null, {
      token: 'tok',
      username: 'player_x',
      remoteProfile: remote,
      mergeGuest: false,
    });
    assert.equal(store.get().xp, 50);
    assert.equal(store.get().marks, 10);
    assert.equal(store.get().stash.flare, undefined);
  });

  it('signOut clears local progress so guest merge is not offered', () => {
    const store = memoryStore({ xp: 150, marks: 62, stats: emptyStats({ runs: 1, deaths: 1 }) });
    store.setAccount({ token: 't', username: 'd' });
    const ui = { equippedLoadout: ['flare'] };
    signOut(store, ui);
    assert.equal(store.signedIn, false);
    assert.equal(store.get().xp, 0);
    assert.equal(guestHasProgress(store), false);
    assert.deepEqual(ui.equippedLoadout, []);
  });

  it('loginAndLoad does not apply session when profile fetch fails', async () => {
    const store = memoryStore({ xp: 77, marks: 12 });
    const auth = {
      loginAccount: async () => ({ token: 'tok', username: 'a' }),
      fetchCloudProfile: async () => {
        throw Object.assign(new Error('network down'), { status: 0 });
      },
    };
    await assert.rejects(() => loginAndLoad(store, 'a', 'password123', auth), /network down/);
    assert.equal(store.get().xp, 77);
    assert.equal(store.signedIn, false);
  });

  it('loginAndLoad rejects a response with no profile payload', async () => {
    const store = memoryStore({ xp: 77 });
    const auth = {
      loginAccount: async () => ({ token: 'tok', username: 'a' }),
      fetchCloudProfile: async () => ({ username: 'a' }),
    };
    await assert.rejects(() => loginAndLoad(store, 'a', 'password123', auth), /Could not load account profile/);
    assert.equal(store.get().xp, 77);
  });

  it('registerAndLoad rejects when profile fetch fails offline', async () => {
    const store = memoryStore({ xp: 33 });
    const auth = {
      registerAccount: async () => ({ token: 'tok', username: 'new' }),
      fetchCloudProfile: async () => {
        throw new Error('Failed to fetch');
      },
    };
    await assert.rejects(() => registerAndLoad(store, 'new', 'password123', auth), /Failed to fetch/);
    assert.equal(store.get().xp, 33);
    assert.equal(store.signedIn, false);
  });

  it('restoreSignedInSession re-merges when local XP is ahead of a stale cloud copy', async () => {
    const store = memoryStore({
      xp: totalXpForLevel(4),
      marks: 180,
      stash: { flare: 2 },
      stats: emptyStats({ runs: 2, escapes: 1, deaths: 1, bestEscapeSeconds: 120 }),
    });
    const auth = {
      readStoredAuth: () => ({ token: 'tok', username: 'a' }),
      fetchCloudProfile: async () => ({
        username: 'a',
        profile: {
          ...store.get(),
          xp: totalXpForLevel(2),
          marks: 40,
          stash: {},
          stats: emptyStats({ runs: 1, deaths: 1 }),
        },
      }),
      clearStoredAuth: () => {},
    };
    const pushed = [];
    store.pushToCloud = async () => { pushed.push(store.get().xp); };
    const ok = await restoreSignedInSession(store, null, auth);
    assert.equal(ok, true);
    assert.equal(store.get().xp, totalXpForLevel(4));
    assert.equal(store.get().marks, 180);
    assert.equal(store.get().stash.flare, 2);
    assert.equal(pushed[0], totalXpForLevel(4));
  });

  it('restoreSignedInSession leaves local alone when cloud fetch fails', async () => {
    const store = memoryStore({ xp: 90, marks: 20 });
    let cleared = 0;
    const auth = {
      readStoredAuth: () => ({ token: 'tok', username: 'a' }),
      fetchCloudProfile: async () => {
        throw new Error('offline');
      },
      clearStoredAuth: () => { cleared += 1; },
    };
    const ok = await restoreSignedInSession(store, null, auth);
    assert.equal(ok, false);
    assert.equal(store.signedIn, false);
    assert.equal(store.get().xp, 90);
    assert.equal(cleared, 1);
  });
});

describe('mergeProfiles', () => {
  it('takes the max of XP, Marks, stash, and run stats', () => {
    const a = {
      xp: 300, marks: 10, unlockedPerks: ['lightFeet'], stash: { flare: 2 }, equippedLoadout: ['flare'],
      stats: emptyStats({ runs: 2, escapes: 1, deaths: 1, monstersStunned: 3, bestEscapeSeconds: 80 }),
    };
    const b = {
      xp: 100, marks: 50, unlockedPerks: ['keenEars'], stash: { flare: 1, battery: 1 }, equippedLoadout: [],
      stats: emptyStats({ runs: 5, deaths: 5, monstersStunned: 1, teammatesRevived: 2, bestEscapeSeconds: 200 }),
    };
    const m = mergeProfiles(a, b);
    assert.equal(m.xp, 300);
    assert.equal(m.marks, 50);
    assert.equal(m.stash.flare, 2);
    assert.equal(m.stash.battery, 1);
    assert.equal(m.stats.runs, 5);
    assert.equal(m.stats.escapes, 1);
    assert.equal(m.stats.bestEscapeSeconds, 80);
    assert.ok(m.unlockedPerks.includes('lightFeet'));
    assert.ok(m.unlockedPerks.includes('keenEars'));
  });
});
