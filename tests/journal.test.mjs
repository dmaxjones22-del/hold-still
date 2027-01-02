import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cleanJournal, emptyJournal, mergeJournal, renderJournalLines, unlockJournal, journalProgress,
} from '../src/journal.js';
import { migrateProfile, mergeProfiles } from '../src/progression/profile.js';

describe('monster journal', () => {
  it('starts locked and unlocks a page when the monster is met', () => {
    const locked = renderJournalLines('hollow', emptyJournal().hollow);
    assert.equal(locked.locked, true);
    const met = unlockJournal(emptyJournal(), { monsterId: 'hollow' });
    const page = renderJournalLines('hollow', met.hollow);
    assert.equal(page.locked, false);
    assert.equal(page.name, 'The Hollow');
    assert.ok(page.lines.some((line) => /Tell: still unknown/.test(line)));
  });

  it('unlocks tell and death lines separately', () => {
    let journal = unlockJournal(emptyJournal(), { monsterId: 'hollow', tell: true });
    journal = unlockJournal(journal, { monsterId: 'hollow', death: 'moved' });
    const page = renderJournalLines('hollow', journal.hollow);
    assert.ok(page.lines.some((line) => /^Tell: /.test(line) && !/unknown/.test(line)));
    assert.ok(page.lines.some((line) => /Caught:/.test(line) && /moved/i.test(line)));
  });

  it('persists through profile migrate and unions on merge', () => {
    const local = migrateProfile({
      journal: unlockJournal(emptyJournal(), { monsterId: 'hollow', tell: true }),
    });
    assert.equal(local.journal.hollow.met, true);
    assert.deepEqual(local.journal.hollow.tells, ['tell']);
    const remote = migrateProfile({
      journal: unlockJournal(emptyJournal(), { monsterId: 'hollow', death: 'chase' }),
    });
    const merged = mergeProfiles(local, remote);
    assert.equal(merged.journal.hollow.met, true);
    assert.ok(merged.journal.hollow.tells.includes('tell'));
    assert.ok(merged.journal.hollow.deaths.includes('chase'));
    const progress = journalProgress(merged.journal);
    assert.equal(progress.met, 1);
  });

  it('keeps Anesthetist sleep deaths and strips unknown reasons', () => {
    const clean = cleanJournal({ anesthetist: { met: true, deaths: ['sleep', 'chase', 'hack'] } });
    assert.deepEqual(clean.anesthetist.deaths, ['sleep', 'chase']);
    const unlocked = unlockJournal(emptyJournal(), { monsterId: 'anesthetist', tell: true, death: 'sleep' });
    const page = renderJournalLines('anesthetist', unlocked.anesthetist);
    assert.ok(page.lines.some((line) => /Tell: /.test(line) && /haze/i.test(line)));
    assert.ok(page.lines.some((line) => /snor/i.test(line)));
  });

  it('strips unknown journal keys', () => {
    const clean = cleanJournal({ nope: { met: true }, hollow: { met: true, deaths: ['chase', 'hack'] } });
    assert.equal(clean.nope, undefined);
    assert.deepEqual(clean.hollow.deaths, ['chase']);
    const merged = mergeJournal({ hollow: { met: true } }, { still: { met: true, tells: ['tell'] } });
    assert.equal(merged.hollow.met, true);
    assert.equal(merged.still.met, true);
  });
});
