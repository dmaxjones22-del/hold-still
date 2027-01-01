import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cleanJournal, emptyJournal, mergeJournal, renderJournalLines, unlockJournal, journalProgress,
} from '../src/journal.js';
import { migrateProfile, mergeProfiles } from '../src/progression/profile.js';

describe('monster journal', () => {
  it('starts locked and unlocks a page when the monster is met', () => {
    const locked = renderJournalLines('watcher', emptyJournal().watcher);
    assert.equal(locked.locked, true);
    const met = unlockJournal(emptyJournal(), { monsterId: 'watcher' });
    const page = renderJournalLines('watcher', met.watcher);
    assert.equal(page.locked, false);
    assert.equal(page.name, 'The Watcher');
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
      journal: unlockJournal(emptyJournal(), { monsterId: 'watcher', tell: true }),
    });
    assert.equal(local.journal.watcher.met, true);
    assert.deepEqual(local.journal.watcher.tells, ['tell']);
    const remote = migrateProfile({
      journal: unlockJournal(emptyJournal(), { monsterId: 'watcher', death: 'chase' }),
    });
    const merged = mergeProfiles(local, remote);
    assert.equal(merged.journal.watcher.met, true);
    assert.ok(merged.journal.watcher.tells.includes('tell'));
    assert.ok(merged.journal.watcher.deaths.includes('chase'));
    const progress = journalProgress(merged.journal);
    assert.equal(progress.met, 1);
  });

  it('strips unknown journal keys', () => {
    const clean = cleanJournal({ nope: { met: true }, watcher: { met: true, deaths: ['chase', 'hack'] } });
    assert.equal(clean.nope, undefined);
    assert.deepEqual(clean.watcher.deaths, ['chase']);
    const merged = mergeJournal({ watcher: { met: true } }, { hollow: { met: true, tells: ['tell'] } });
    assert.equal(merged.watcher.met, true);
    assert.equal(merged.hollow.met, true);
  });
});
