import assert from 'node:assert/strict';
import { register } from 'node:module';
import { describe, it } from 'node:test';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (name, context, next) => name === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(name, context);`,
));

const { applyRunRewards } = await import('../src/progression/apply.js');
const { ProfileStore } = await import('../src/progression/profile.js');
const { createRunStats } = await import('../src/progression/runStats.js');
const { isCleanEscape, taintCleanEscape } = await import('../src/trophies.js');
const { readResult, readSnapshot } = await import('../src/net/snapshot.js');

describe('co-op host-authoritative tainted escape', () => {
  it('snapshots and end-of-round results carry the host teamTainted flag', () => {
    const snap = readSnapshot({ teamTainted: true, extra: 'drop' });
    assert.equal(snap.teamTainted, true);
    assert.equal(readSnapshot({ teamTainted: 'yes' }).teamTainted, false);
    assert.equal(readResult({ escaped: true, teamTainted: true }).teamTainted, true);
    assert.equal(readResult({ escaped: true, teamTainted: 1 }).teamTainted, false);
  });

  it('guest does not award a Beaten trophy when the host reports a tainted team escape', () => {
    const guest = { runStats: createRunStats(), monster: { kind: 'wendigo' }, wildcardIds: [], player: {}, seconds: 40 };
    assert.equal(isCleanEscape(guest, true), true);
    assert.equal(isCleanEscape(guest, true, { escaped: true, teamTainted: true }), false);

    const store = new ProfileStore();
    store.useMemory();
    applyRunRewards(store, guest, { escaped: true, seconds: 40, coop: true, teamTainted: true });
    assert.equal(store.stored().cleanEscapes?.wendigo, undefined);
  });

  it('guest applies the host snapshot taint before rewards', () => {
    const game = { runStats: createRunStats() };
    if (readSnapshot({ teamTainted: true }).teamTainted) taintCleanEscape(game);
    assert.equal(game.runStats.teamTainted, true);
    assert.equal(isCleanEscape(game, true), false);
  });
});
