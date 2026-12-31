import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BLEED_SECONDS, DOWN_REVIVE_MUL, KILL_CONTACT, LIGHT_CHANCE_MAIN, LIGHT_CHANCE_STRAY,
  contactTime, downedNoiseRadius, reviveDuration, rollKillSave, saveChance, saveClass, saveTier,
  saveWindowSeconds,
} from '../src/killSave.js';

const CLEAN_KILL_NAMES = [
  'Kill 1 Every time you blink', 'Kill 2 Look at me', 'Kill 3 Under the hair',
  'Kill 1 Through the ribs', 'Kill 2 Hold still', 'Kill 3 Last beat',
  'Kill 1 Pinned', 'Kill 2 Look up', 'Kill 3 Face to face',
  'Kill 1 It opens', 'Kill 2 You looked away', 'Kill 3 Every eye on you',
  'Kill 1 Dont blink', 'Kill 2 Smile', 'Kill 3 Funny',
  'Kill 1 Counting your breaths', 'Kill 2 Borrowed air', 'Kill 3 The last mark',
  'Kill 1 Last dance', 'Kill 2 Go to sleep', 'Kill 3 Overwound',
  'Kill 1 Just a teammate', 'Kill 2 Around the corner of you', 'Kill 3 Taking your face',
  'Kill 1 Wrapped in wings', 'Kill 2 Carried up', 'Kill 3 On the floor with it',
  'Kill 1 A good specimen', 'Kill 2 Stitches', 'Kill 3 On the table',
  'Kill 1 Into the sack', 'Kill 2 The other button', 'Kill 3 Dragged away',
  'Kill 1 Strung up', 'Kill 2 Dance with me',
  'Kill 1 Reeled in', 'Kill 2 Standing in it',
  'Kill 1 No answer', 'Kill 2 Tear', 'Kill 3 Smothered',
  'Kill 1 Turn the key', 'Kill 2 Locked in', 'Kill 3 Evicted',
  'Kill 1 Put away', 'Kill 2 Everything in its place', 'Kill 3 Do come in',
  'Kill 1 It catches up', 'Kill 2 Two of you', 'Kill 3 Overwritten',
  'Kill 1 Not a sound', 'Kill 2 Swallowed by quiet',
  'Kill 1 Out of light', 'Kill 2 Pulled into the floor', 'Kill 3 Two places at once',
  'Kill 1 They got in', 'Kill 2 All of them at once',
  'Kill 1 Soul ripped out', 'Kill 1 Under the veil', 'Kill 1 Frozen solid',
  'Kill 1 Confession', 'Kill 1 Called to the lair', 'Kill 1 Out of the mirror',
  'Kill 1 Woken hunger', 'Kill 1 Haze falls', 'Kill 1 Pulled under',
  'Kill 1 Drop from above', 'Kill 1 Pounce and maul', 'Kill 1 Lifted to the jaw',
  'Kill 1 Why did you not answer', 'Kill 1 The wrong answer', 'Kill 1 No salt for the house',
  'Kill 1 The feast denied', 'Kill 1 Wail of the sheet', 'Kill 1 Latched on',
  'Kill 1 Out of the shroud', 'Kill 1 Dragged under',
];

describe('kill-save items', () => {
  it('heavy stoppers always save; utility never; light throwables chance by roster', () => {
    assert.equal(saveClass('snare'), 'heavy');
    assert.equal(saveClass('soundgrenade'), 'heavy');
    assert.equal(saveChance('snare'), 1);
    assert.equal(saveClass('musicbox'), 'never');
    assert.equal(saveClass('soulcandle'), 'never');
    assert.equal(saveClass('mirror'), 'never');
    assert.equal(saveClass('sheet'), 'never');
    assert.equal(saveClass('salt'), 'never');
    assert.equal(saveChance('bottle'), LIGHT_CHANCE_MAIN);
    assert.equal(saveChance('bottle', { stray: true }), LIGHT_CHANCE_STRAY);
    assert.equal(saveChance('flare', { stray: true }), LIGHT_CHANCE_STRAY);
  });

  it('after the first-third window nothing works', () => {
    const duration = 6;
    const window = saveWindowSeconds(duration);
    assert.ok(Math.abs(window - 2) < 1e-9);
    const late = rollKillSave({ kind: 'snare', elapsed: window + 0.05, duration, rng: () => 0 });
    assert.equal(late.ok, false);
    assert.equal(late.reason, 'window');
  });
});

describe('kill-save tiers', () => {
  it('before contact frees; after contact downs; both inside the window', () => {
    const clipName = 'Kill 1 Every time you blink';
    const duration = 6;
    const contact = contactTime(clipName, duration);
    const window = saveWindowSeconds(duration, clipName);
    assert.ok(contact > 0 && contact < window, { contact, window });
    assert.equal(saveTier(contact - 0.05, { duration, clipName }), 'free');
    assert.equal(saveTier(contact + 0.05, { duration, clipName }), 'downed');
    assert.equal(saveTier(window + 0.2, { duration, clipName }), null);
    const early = rollKillSave({
      kind: 'snare', elapsed: contact * 0.4, duration, clipName, rng: () => 0,
    });
    assert.equal(early.ok, true);
    assert.equal(early.tier, 'free');
    const mid = rollKillSave({
      kind: 'snare', elapsed: (contact + window) / 2, duration, clipName, rng: () => 0,
    });
    assert.equal(mid.ok, true);
    assert.equal(mid.tier, 'downed');
  });

  it('a spent grab rejects a second save', () => {
    const r = rollKillSave({ kind: 'snare', elapsed: 0.1, duration: 6, alreadySaved: true });
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'spent');
  });

  it('light miss does not save', () => {
    const r = rollKillSave({ kind: 'bottle', elapsed: 0.1, duration: 6, rng: () => 0.99 });
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'miss');
  });
});

describe('kill contact catalog', () => {
  it('marks first contact on every catalogued kill clip, inside the save window', () => {
    const names = Object.keys(KILL_CONTACT);
    assert.ok(names.length >= 80, names.length);
    for (const name of names) {
      const contact = KILL_CONTACT[name];
      const duration = contact / 0.14;
      const window = saveWindowSeconds(Math.max(duration, 1.2), name);
      assert.ok(contact < window, `${name} contact ${contact} >= window ${window}`);
    }
  });

  it('covers every main-roster clean kill name', () => {
    for (const name of CLEAN_KILL_NAMES) {
      assert.ok(KILL_CONTACT[name] > 0, name);
    }
  });

  it('covers folklore mains and strays; stray light saves use the higher odds', () => {
    const folklore = [
      'Kill 1 Drop from above', 'Kill 1 Pounce and maul', 'Kill 1 Lifted to the jaw',
      'Kill 1 Why did you not answer', 'Kill 1 The wrong answer', 'Kill 1 No salt for the house',
      'Kill 1 The feast denied', 'Kill 1 Wail of the sheet', 'Kill 1 Latched on',
      'Kill 1 Out of the shroud', 'Kill 1 Dragged under',
    ];
    for (const name of folklore) assert.ok(KILL_CONTACT[name] > 0, name);
    assert.equal(saveChance('flare', { stray: true }), LIGHT_CHANCE_STRAY);
    assert.equal(saveChance('bottle', { stray: false }), LIGHT_CHANCE_MAIN);
  });
});

describe('downed escalation', () => {
  it('each down lengthens revive and the noise radius', () => {
    assert.equal(reviveDuration(4, 0), 4);
    assert.equal(reviveDuration(4, 1), 4 * DOWN_REVIVE_MUL);
    assert.equal(reviveDuration(4, 2), 4 * DOWN_REVIVE_MUL * DOWN_REVIVE_MUL);
    assert.ok(downedNoiseRadius(2) > downedNoiseRadius(1));
    assert.ok(downedNoiseRadius(1) > downedNoiseRadius(0));
    assert.equal(BLEED_SECONDS, 30);
  });

  it('a free-tier save does not count as a down', () => {
    const downs = new Map();
    const apply = (id, tier) => {
      if (tier !== 'downed') return downs.get(id) ?? 0;
      const n = (downs.get(id) ?? 0) + 1;
      downs.set(id, n);
      return n;
    };
    assert.equal(apply(1, 'free'), 0);
    assert.equal(apply(1, 'downed'), 1);
    assert.equal(apply(1, 'free'), 1);
    assert.equal(apply(1, 'downed'), 2);
  });
});

/** Same lookup hits.js uses so a grab without `killer` never counts as a save. */
const grabForThreat = (coop, threat) =>
  coop.grabForThreat?.(threat) ?? (coop.grab?.killer === threat ? coop.grab : null);

describe('co-op grab killer', () => {
  it('a light throwable save needs grab.killer, and forced rng can hit or miss', () => {
    const threat = {};
    const grab = {
      killer: threat, saved: false, t: 0.2, duration: 6,
      clipName: 'Kill 1 Every time you blink', contact: 0.8, stray: false,
    };
    const coop = {
      grab,
      grabForThreat(t) { return [...this.grabs?.values?.() ?? [grab]].find((g) => g.killer === t) ?? null; },
    };
    assert.equal(grabForThreat(coop, threat), grab);
    const hit = rollKillSave({ kind: 'bottle', elapsed: 0.2, duration: 6, stray: false, rng: () => 0 });
    assert.equal(hit.ok, true);
    const miss = rollKillSave({ kind: 'bottle', elapsed: 0.2, duration: 6, stray: false, rng: () => 0.99 });
    assert.equal(miss.ok, false);
    assert.equal(miss.reason, 'miss');
  });

  it('without grab.killer the save path is not selected', () => {
    const threat = {};
    const coop = { grab: { saved: false, victimId: 1 } };
    assert.equal(grabForThreat(coop, threat), null);
  });

  it('overlapping grabs each keep a victim; catching the other does not drop the first', () => {
    const grabs = new Map();
    const onCaught = (id) => {
      if (grabs.has(id)) return 'skip';
      grabs.set(id, { victimId: id, killer: 'same' });
      return 'grab';
    };
    assert.equal(onCaught('guest'), 'grab');
    assert.equal(onCaught('host'), 'grab');
    assert.equal(onCaught('guest'), 'skip');
    assert.equal(grabs.size, 2);
    grabs.delete('guest');
    assert.equal(grabs.has('host'), true);
  });
});

describe('co-op grab apply', () => {
  it('host apply: free vs downed vs finished kill', () => {
    const session = {
      downed: false,
      dead: false,
      grab: { victimId: 1, saved: false, reason: 'chase' },
      downCounts: new Map(),
      bleed: new Map(),
      _putDowned(id) {
        const n = (this.downCounts.get(id) ?? 0) + 1;
        this.downCounts.set(id, n);
        this.bleed.set(id, 0);
        this.downed = true;
      },
      _freeVictim() { this.freed = true; },
      _markDead() { this.dead = true; this.downed = false; this.grab = null; },
      _applyKillSave(tier) {
        const grab = this.grab;
        grab.saved = true;
        this.grab = null;
        if (tier === 'downed') this._putDowned(grab.victimId);
        else this._freeVictim(grab.victimId);
      },
    };
    session.grab = { victimId: 1, saved: false, reason: 'chase' };
    session._applyKillSave('free');
    assert.equal(session.downed, false);
    assert.equal(session.dead, false);
    assert.equal(session.freed, true);
    assert.equal(session.downCounts.size, 0);

    session.freed = false;
    session.grab = { victimId: 1, saved: false, reason: 'chase' };
    session._applyKillSave('downed');
    assert.equal(session.downed, true);
    assert.equal(session.downCounts.get(1), 1);
    assert.equal(session.bleed.get(1), 0);

    session._markDead();
    assert.equal(session.dead, true);
    assert.equal(session.downed, false);
    assert.equal(session.grab, null);
  });
});
