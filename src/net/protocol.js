// Shared message helpers for Hold Still co-op.
import { serverOverride } from './server.js';

export const MAX_PLAYERS = 4;
export const SNAPSHOT_HZ = 15;
export const POSE_HZ = 20;
export const REVIVE_SECONDS = 3.2;
/** How far a helper may be from the person they are reviving, in metres. */
export const REVIVE_RANGE = 2.4;

const SESSION_KEY = 'holdStill.session';
/** A saved session is only for the reload that switches maps, so it goes stale quickly. */
const SESSION_MS = 60_000;

export function roomLink(code) {
  // Always point invites at the game route so the marketing site can sit at /.
  const url = new URL('/play/', location.origin);
  url.searchParams.set('room', code);
  const server = serverOverride();
  if (server) url.searchParams.set('server', server); // the room is only there
  return url.toString();
}

export function parseRoomFromUrl() {
  return new URLSearchParams(location.search).get('room')?.toUpperCase() || null;
}

/** Remembers a place in a room across the page reload that loads the host's map. */
export function saveSession(session) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, at: Date.now() })); } catch { /* storage can be blocked */ }
}

/** Returns the saved session for this room once, or null. */
export function takeSession(code) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    sessionStorage.removeItem(SESSION_KEY);
    return saved?.code === code && Date.now() - saved.at < SESSION_MS ? saved : null;
  } catch {
    return null;
  }
}
