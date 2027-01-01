// REST auth and profile sync for signed-in players.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { SlidingWindow } from './limits.mjs';
import { cleanUsername, hashPassword, verifyPassword } from './accounts.mjs';
import { mergeProfiles, migrateProfile } from '../src/progression/profile.js';
import { grantWeeklyDepthCosmetic, sanitizeGauntletRewards } from '../src/gauntlet/rewards.js';
import { leaderboardTitles, sanitizeCampaignRewards } from '../src/campaign/rewards.js';
import { rankWeeklyEntries } from '../src/weekly/leaderboard.js';
import { scoreStoreFromAccounts } from './scores.mjs';
import { weekNumber, weeklyRunPlan, modifiersForWeek } from '../src/weekly/week.js';
import { awardTop10 } from '../src/weekly/leaderboard.js';

const TOKEN_MS = 30 * 24 * 60 * 60 * 1000;
const loginLimits = new SlidingWindow(12, 60_000);
const registerLimits = new SlidingWindow(8, 60_000);

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 32_768) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, body, corsOrigin = null) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (corsOrigin) headers['Access-Control-Allow-Origin'] = corsOrigin;
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
  return true;
}

function sessionSecret() {
  const s = process.env.SESSION_SECRET?.trim();
  if (!s) return null;
  return s;
}

export function createSessionToken(accountId, secret = sessionSecret()) {
  if (!secret) throw new Error('SESSION_SECRET is not set');
  const exp = Date.now() + TOKEN_MS;
  const payload = `${accountId}.${exp}`;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, secret = sessionSecret()) {
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const accountId = Number(parts[0]);
  const exp = Number(parts[1]);
  if (!Number.isFinite(accountId) || !Number.isFinite(exp) || exp < Date.now()) return null;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const got = parts[2];
  if (expected.length !== got.length) return null;
  try {
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(got))) return null;
  } catch {
    return null;
  }
  return accountId;
}

function bearerToken(req) {
  const h = req.headers.authorization;
  if (typeof h !== 'string' || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

function corsOrigin(req, allowedOrigins) {
  const origin = req.headers.origin;
  if (!origin) return null;
  if (!allowedOrigins || allowedOrigins.includes(origin)) return origin;
  try {
    if (new URL(origin).host === req.headers.host) return origin;
  } catch { /* ignore */ }
  return null;
}

export function createAuthHandler({ accountStore, allowedOrigins = null, getClientIp = (req) => req.socket?.remoteAddress || 'unknown', scoreStore = null }) {
  const scores = scoreStore ?? scoreStoreFromAccounts(accountStore);
  async function withLeaderboardTitles(rows) {
    const out = [];
    for (const row of rows ?? []) {
      const user = row?.accountId != null ? await accountStore.findById(row.accountId) : null;
      const profile = user ? migrateProfile(user.profile) : null;
      out.push({ ...row, titles: profile ? leaderboardTitles(profile) : [] });
    }
    return out;
  }
  return async function handleAuth(req, res, pathname) {
    if (!pathname.startsWith('/api/')) return false;
    const origin = corsOrigin(req, allowedOrigins);
    if (req.method === 'OPTIONS') {
      if (!origin) {
        res.writeHead(403);
        res.end();
        return true;
      }
      res.writeHead(204, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '600',
      });
      res.end();
      return true;
    }

    if (!origin && allowedOrigins?.length) {
      return sendJson(res, 403, { error: 'origin not allowed' });
    }

    if (!sessionSecret() && pathname.startsWith('/api/auth')) {
      return sendJson(res, 503, { error: 'Accounts are not configured' }, origin);
    }

    try {
      if (pathname === '/api/auth/register' && req.method === 'POST') {
        const ip = getClientIp(req) || 'unknown';
        if (registerLimits.blocked(ip)) return sendJson(res, 429, { error: 'Too many attempts' }, origin);
        registerLimits.add(ip);
        const body = await readJson(req);
        const username = cleanUsername(body.username);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!username) return sendJson(res, 400, { error: 'Invalid username' }, origin);
        if (password.length < 8 || password.length > 128) return sendJson(res, 400, { error: 'Invalid password' }, origin);
        const created = await accountStore.createUser(username, hashPassword(password));
        if (!created.ok) return sendJson(res, 409, { error: 'Username taken' }, origin);
        const token = createSessionToken(created.id);
        return sendJson(res, 201, { token, username: created.username, accountId: created.id }, origin);
      }

      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const ip = getClientIp(req) || 'unknown';
        if (loginLimits.blocked(ip)) return sendJson(res, 429, { error: 'Too many attempts' }, origin);
        loginLimits.add(ip);
        const body = await readJson(req);
        const username = cleanUsername(body.username);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!username || !password) return sendJson(res, 400, { error: 'Invalid credentials' }, origin);
        const user = await accountStore.findByUsername(username);
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return sendJson(res, 401, { error: 'Invalid credentials' }, origin);
        }
        loginLimits.undo(ip);
        const token = createSessionToken(user.id);
        return sendJson(res, 200, { token, username: user.username, accountId: user.id }, origin);
      }

      if (pathname === '/api/profile') {
        const token = bearerToken(req);
        const accountId = verifySessionToken(token);
        if (!accountId) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const user = await accountStore.findById(accountId);
        if (!user) return sendJson(res, 401, { error: 'Unauthorized' }, origin);

        if (req.method === 'GET') {
          const profile = migrateProfile(user.profile);
          return sendJson(res, 200, { username: user.username, profile }, origin);
        }
        if (req.method === 'PUT') {
          const body = await readJson(req);
          const existing = migrateProfile(user.profile);
          let profile = migrateProfile(body.profile ?? body);
          // Never let a buggy or stale client wipe a better cloud save (XP only goes up).
          if (profile.xp < existing.xp) profile = mergeProfiles(existing, profile);
          profile = sanitizeGauntletRewards(profile, existing);
          profile = sanitizeCampaignRewards(profile, existing);
          const ok = await accountStore.saveProfile(accountId, profile);
          if (!ok) return sendJson(res, 500, { error: 'Could not save' }, origin);
          return sendJson(res, 200, { username: user.username, profile }, origin);
        }
      }

      if (pathname === '/api/weekly' && req.method === 'GET') {
        const week = weekNumber();
        const plan = weeklyRunPlan(week);
        return sendJson(res, 200, {
          week,
          seed: plan.seed,
          modifiers: modifiersForWeek(week),
          levels: plan.levels.length,
        }, origin);
      }

      if (pathname === '/api/weekly/board' && req.method === 'GET') {
        const url = new URL(req.url || '/', 'http://localhost');
        const week = Math.max(1, Number(url.searchParams.get('week')) || weekNumber());
        const board = url.searchParams.get('board') || 'solo';
        const rows = await withLeaderboardTitles(await scores.listWeekly(week, board));
        return sendJson(res, 200, { week, board, rows, top10: awardTop10(week, rows) }, origin);
      }

      if (pathname === '/api/weekly/score' && req.method === 'POST') {
        const token = bearerToken(req);
        const accountId = verifySessionToken(token);
        if (!accountId) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const user = await accountStore.findById(accountId);
        if (!user) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const body = await readJson(req);
        const result = await scores.submitWeekly({
          ...body,
          accountId,
          username: user.username,
          week: body.week || weekNumber(),
        });
        const rows = await scores.listWeekly(result.kept.week, result.kept.board);
        const ranked = rankWeeklyEntries(rows);
        if (ranked[0] && Number(ranked[0].accountId) === Number(accountId)) {
          const profile = migrateProfile(user.profile);
          grantWeeklyDepthCosmetic(profile, result.kept.week);
          await accountStore.saveProfile(accountId, profile);
        }
        return sendJson(res, 200, { ...result, top10: awardTop10(result.kept.week, rows) }, origin);
      }

      if (pathname === '/api/gauntlet/board' && req.method === 'GET') {
        const url = new URL(req.url || '/', 'http://localhost');
        const board = url.searchParams.get('board') || 'solo';
        const rows = await withLeaderboardTitles(await scores.listGauntlet(board));
        return sendJson(res, 200, { board, rows }, origin);
      }

      if (pathname === '/api/campaign/board' && req.method === 'GET') {
        const url = new URL(req.url || '/', 'http://localhost');
        const board = url.searchParams.get('board') || 'solo';
        const rows = await scores.listCampaign(board);
        return sendJson(res, 200, { board, rows }, origin);
      }

      if (pathname === '/api/campaign/score' && req.method === 'POST') {
        const token = bearerToken(req);
        const accountId = verifySessionToken(token);
        if (!accountId) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const user = await accountStore.findById(accountId);
        if (!user) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const body = await readJson(req);
        const result = await scores.submitCampaignScore({
          ...body,
          accountId,
          username: user.username,
        });
        return sendJson(res, 200, result, origin);
      }

      if (pathname === '/api/gauntlet/depth' && req.method === 'POST') {
        const token = bearerToken(req);
        const accountId = verifySessionToken(token);
        if (!accountId) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const user = await accountStore.findById(accountId);
        if (!user) return sendJson(res, 401, { error: 'Unauthorized' }, origin);
        const body = await readJson(req);
        const result = await scores.submitGauntletDepth({
          accountId,
          username: user.username,
          board: body.board,
          players: body.players,
          depth: body.depth,
        });
        return sendJson(res, 200, result, origin);
      }

      return sendJson(res, 404, { error: 'Not found' }, origin);
    } catch (error) {
      if (error.message === 'too large' || error.message === 'bad json') {
        return sendJson(res, 400, { error: 'Bad request' }, origin);
      }
      throw error;
    }
  };
}