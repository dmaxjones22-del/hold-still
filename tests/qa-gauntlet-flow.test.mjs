import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import {
  lobbyNeedsGauntletParty, mapForLaunch, selectionForMode, shouldBindGauntlet,
} from '../src/playFlow.js';
import {
  canResumeGauntlet, currentGauntletLevel, markGauntletCheckpoint,
  persistableGauntletSave, startGauntletRun, clearGauntletLevel,
} from '../src/gauntlet/run.js';
import { weeklyRunPlan, weekNumber } from '../src/weekly/week.js';
import { fetchCampaignBoard, fetchWeeklyBoard, submitWeeklyScore } from '../src/weekly/client.js';
import { scorePayload } from '../src/weekly/leaderboard.js';
import { DEFAULT_MAP } from '../src/maps.js';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function startGameServer() {
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.mjs'], {
    env: {
      ...process.env,
      DATABASE_URL: '',
      PORT: String(port),
      SESSION_SECRET: 'test-session-secret-hold-still',
      ACCOUNT_STORE_PATH: `/tmp/hold-still-qa-${port}.json`,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) {
      return { base, stop() { child.kill('SIGTERM'); } };
    }
    await new Promise((done) => setTimeout(done, 50));
  }
  child.kill('SIGTERM');
  throw new Error('game server did not start');
}

describe('G1 generated maps load instead of Hospital Basement', () => {
  it('uses the generated Gauntlet night map, not the default basement, unless that night is original', () => {
    const run = startGauntletRun({ seed: 42, players: 1 });
    const level = currentGauntletLevel(run);
    const launchMap = mapForLaunch({ selection: { map: DEFAULT_MAP }, gauntletLevel: level });
    assert.equal(launchMap, level.mapId);
    if (level.mapId !== DEFAULT_MAP) assert.notEqual(launchMap, DEFAULT_MAP);
  });

  it('uses the weekly plan map for Challenges night 1', () => {
    const plan = weeklyRunPlan(weekNumber());
    const level = plan.levels[0];
    assert.equal(mapForLaunch({ selection: { map: DEFAULT_MAP }, gauntletLevel: level }), level.mapId);
  });

  it('Continue after a save uses the next night map from the save', () => {
    let run = startGauntletRun({ seed: 7, players: 1 });
    run = markGauntletCheckpoint(clearGauntletLevel(run, { escaped: true }));
    const saved = persistableGauntletSave(run);
    assert.equal(canResumeGauntlet(saved), true);
    const next = currentGauntletLevel(saved);
    assert.equal(mapForLaunch({ gauntletLevel: next }), next.mapId);
    assert.equal(next.level, 2);
  });
});

describe('G3 a Gauntlet save does not hijack normal Play', () => {
  it('Free Play and Campaign selections do not bind a Gauntlet run', () => {
    const saved = persistableGauntletSave(markGauntletCheckpoint(clearGauntletLevel(startGauntletRun({ seed: 3 }), { escaped: true })));
    assert.equal(canResumeGauntlet(saved), true);
    assert.equal(shouldBindGauntlet(selectionForMode('freeplay')), false);
    assert.equal(shouldBindGauntlet(selectionForMode('campaign', { campaignChapter: 1 })), false);
    assert.equal(shouldBindGauntlet(selectionForMode('gauntlet')), true);
    assert.equal(shouldBindGauntlet({ playMode: '', gauntlet: false, weekly: false }), false);
  });
});

describe('G5 a saved co-op Gauntlet party does not lock normal lobbies', () => {
  it('only Gauntlet and Challenges lobbies need the saved party', () => {
    assert.equal(lobbyNeedsGauntletParty(selectionForMode('freeplay'), { playMode: 'freeplay' }), false);
    assert.equal(lobbyNeedsGauntletParty(selectionForMode('campaign', { campaignChapter: 1 }), { playMode: 'campaign' }), false);
    assert.equal(lobbyNeedsGauntletParty(selectionForMode('gauntlet'), { playMode: 'gauntlet' }), true);
    assert.equal(lobbyNeedsGauntletParty(selectionForMode('challenges'), { playMode: 'challenges' }), true);
    assert.equal(lobbyNeedsGauntletParty({}, {}), false);
  });
});

describe('G6 weekly leaderboard client fetches and submits scores', () => {
  it('loads the weekly board and submits a signed-in score', async () => {
    const server = await startGameServer();
    try {
      const empty = await fetchWeeklyBoard('solo', weekNumber(), server.base);
      assert.ok(Array.isArray(empty.rows));

      const register = await fetch(`${server.base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'weeklyqa', password: 'password123' }),
      });
      assert.equal(register.status, 201);
      const { token } = await register.json();
      const submitted = await submitWeeklyScore(scorePayload({
        week: weekNumber(), board: 'solo', players: 1, depth: 4, cleanEscapes: 1, activeMs: 120000, seed: 9,
      }), { token, base: server.base });
      assert.equal(submitted.ok, true);

      const board = await fetchWeeklyBoard('solo', weekNumber(), server.base);
      assert.ok(board.rows.some((row) => row.username === 'weeklyqa' && row.depth === 4));

      const campaign = await fetchCampaignBoard('solo', server.base);
      assert.ok(Array.isArray(campaign.rows));
    } finally {
      server.stop();
    }
  });
});
