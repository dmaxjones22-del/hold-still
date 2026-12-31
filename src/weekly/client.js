// Browser client for weekly / gauntlet leaderboards. The HTTP routes already exist on the co-op server.
import { authApiBase, authFetch, readStoredAuth } from '../net/accountAuth.js';
import { weekNumber } from './week.js';

export async function fetchWeeklyBoard(board = 'solo', week = weekNumber(), base = authApiBase()) {
  if (!base) return { week, board, rows: [] };
  const q = new URLSearchParams({ board, week: String(week) });
  const res = await fetch(`${base}/api/weekly/board?${q}`, { cache: 'no-store' });
  if (!res.ok) return { week, board, rows: [] };
  return res.json();
}

export async function fetchGauntletBoard(board = 'solo') {
  const base = authApiBase();
  if (!base) return { board, rows: [] };
  const q = new URLSearchParams({ board });
  const res = await fetch(`${base}/api/gauntlet/board?${q}`, { cache: 'no-store' });
  if (!res.ok) return { board, rows: [] };
  return res.json();
}

export async function submitWeeklyScore(payload, { token = readStoredAuth()?.token, base } = {}) {
  if (!token) return null;
  if (base) {
    const res = await fetch(`${base}/api/weekly/score`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status, data });
    return data;
  }
  return authFetch('/api/weekly/score', { method: 'POST', token, body: payload });
}

export async function submitGauntletDepth(payload) {
  const auth = readStoredAuth();
  if (!auth?.token) return null;
  return authFetch('/api/gauntlet/depth', { method: 'POST', token: auth.token, body: payload });
}

export async function fetchCampaignBoard(board = 'solo') {
  const base = authApiBase();
  if (!base) return { board, rows: [] };
  const q = new URLSearchParams({ board });
  const res = await fetch(`${base}/api/campaign/board?${q}`, { cache: 'no-store' });
  if (!res.ok) return { board, rows: [] };
  return res.json();
}

export async function submitCampaignScore(payload) {
  const auth = readStoredAuth();
  if (!auth?.token) return null;
  return authFetch('/api/campaign/score', { method: 'POST', token: auth.token, body: payload });
}
