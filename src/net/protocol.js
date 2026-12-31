// Shared message helpers for Hold Still co-op.
import { serverOverride } from './server.js';

export const MAX_PLAYERS = 4;
export const SNAPSHOT_HZ = 15;
export const POSE_HZ = 20;
export const REVIVE_SECONDS = 3.2;
/** How far a helper may be from the person they are reviving, in metres. */
export const REVIVE_RANGE = 2.4;

const SESSION_KEY = 'holdStill.session';
/** Matches the server's lobby disconnect grace — reload rejoin within this window. */
export const RECONNECT_MS = 15_000;
/** In-round reloads may load assets longer; server keeps the slot for a minute. */
export const PLAYING_RECONNECT_MS = 60_000;
/** Map-switch reload can take longer while assets load. */
const MAP_SWITCH_MS = 60_000;

export function roomLink(code) {
  const url = new URL('/play/', location.origin);
  url.searchParams.set('room', code);
  const here = new URLSearchParams(location.search);
  const map = here.get('map');
  const seed = here.get('seed');
  if (map) url.searchParams.set('map', map);
  if (seed) url.searchParams.set('seed', seed);
  const server = serverOverride();
  if (server) url.searchParams.set('server', server); // the room is only there
  return url.toString();
}

export function parseRoomFromUrl() {
  return new URLSearchParams(location.search).get('room')?.toUpperCase() || null;
}

/** Remembers a place in a room across reload (map switch or disconnect grace rejoin). */
export function saveSession(session, { mapSwitch = false, inRound = false } = {}) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      ...session,
      at: Date.now(),
      ttl: mapSwitch ? MAP_SWITCH_MS : (inRound ? PLAYING_RECONNECT_MS : RECONNECT_MS),
    }));
  } catch { /* storage can be blocked */ }
}

export function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

/** Returns the saved session once if it matches `code` (or any code when `code` is null) and is still fresh. */
export function takeSession(code) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    if (!saved?.code || !saved?.token) return null;
    const ttl = saved.ttl ?? RECONNECT_MS;
    const codeOk = !code || saved.code === code;
    if (!codeOk || Date.now() - saved.at >= ttl) return null;
    sessionStorage.removeItem(SESSION_KEY);
    return saved;
  } catch {
    return null;
  }
}
