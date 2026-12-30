// Sign-in and cloud profile sync against the co-op server REST API.

import { wsUrl } from './server.js';

export const AUTH_TOKEN_KEY = 'holdStill.auth.token';
export const AUTH_USER_KEY = 'holdStill.auth.username';

export function authApiBase() {
  if (typeof window === 'undefined') return '';
  // Same server as co-op: ?server= override, the configured host when published, this site on localhost.
  const url = new URL(wsUrl());
  return (url.protocol === 'wss:' ? 'https://' : 'http://') + url.host;
}

export function readStoredAuth() {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    const username = localStorage.getItem(AUTH_USER_KEY);
    if (!token) return null;
    return { token, username: username || '' };
  } catch {
    return null;
  }
}

export function storeAuth({ token, username }) {
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    localStorage.setItem(AUTH_USER_KEY, username);
  } catch { /* private browsing */ }
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  } catch { /* ignore */ }
}

export async function authFetch(path, { method = 'GET', token, body } = {}) {
  const base = authApiBase();
  if (!base) throw Object.assign(new Error('No co-op server configured'), { code: 'no_server' });
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.error || res.statusText || 'Request failed'), { status: res.status, data });
  }
  return data;
}

export async function registerAccount(username, password) {
  return authFetch('/api/auth/register', { method: 'POST', body: { username, password } });
}

export async function loginAccount(username, password) {
  return authFetch('/api/auth/login', { method: 'POST', body: { username, password } });
}

export async function fetchCloudProfile(token) {
  return authFetch('/api/profile', { method: 'GET', token });
}

export async function saveCloudProfile(token, profile) {
  return authFetch('/api/profile', { method: 'PUT', token, body: { profile } });
}