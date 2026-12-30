import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProfileStore } from '../src/progression/profile.js';
import { applySignedInSession, guestHasProgress, signOut } from '../src/progression/accountSession.js';
import { totalXpForLevel } from '../src/progression/config.js';

describe('account session', () => {
  it('applySignedInSession uses remoteProfile without merge', async () => {
    const store = new ProfileStore();
    store.useMemory();
    store.pushToCloud = async () => {};
    store.save({ ...store.get(), xp: 50, marks: 10, stats: { ...store.get().stats, runs: 1 } });
    const remote = {
      ...store.get(),
      xp: 198,
      marks: 76,
      stats: { ...store.get().stats, runs: 5 },
    };

    await applySignedInSession(store, null, {
      token: 'tok',
      username: 'player_a',
      remoteProfile: remote,
      mergeGuest: false,
    });
    assert.equal(store.get().xp, 198);
    assert.equal(store.get().marks, 76);
    assert.equal(store.signedIn, true);
  });

  it('merge keeps higher cloud XP and stash', async () => {
    const store = new ProfileStore();
    store.useMemory();
    store.pushToCloud = async () => {};
    const cloudXp = totalXpForLevel(5);
    store.save({
      ...store.get(),
      xp: totalXpForLevel(3),
      marks: 62,
      stash: { flare: 0 },
      stats: { ...store.get().stats, runs: 1 },
    });
    const remote = {
      ...store.get(),
      xp: cloudXp,
      marks: 250,
      stash: { flare: 3 },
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
  });

  it('signOut clears local progress so guest merge is not offered', () => {
    const store = new ProfileStore();
    store.useMemory();
    store.setAccount({ token: 't', username: 'd' });
    store.save({ ...store.get(), xp: 150, marks: 62, stats: { ...store.get().stats, runs: 1 } });
    const ui = { equippedLoadout: ['flare'] };
    signOut(store, ui);
    assert.equal(store.signedIn, false);
    assert.equal(store.get().xp, 0);
    assert.equal(guestHasProgress(store), false);
    assert.deepEqual(ui.equippedLoadout, []);
  });
});