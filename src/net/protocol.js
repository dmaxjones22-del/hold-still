// Shared message helpers for Hold Still co-op.

export const MAX_PLAYERS = 4;
export const SNAPSHOT_HZ = 15;
export const POSE_HZ = 20;
export const REVIVE_SECONDS = 3.2;
export const DOWNED_BLEEDOUT = 90;

export function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

export function roomLink(code) {
  // Always point invites at the game route so the marketing site can sit at /.
  const url = new URL('/play/', location.origin);
  url.searchParams.set('room', code);
  return url.toString();
}

export function parseRoomFromUrl() {
  return new URLSearchParams(location.search).get('room')?.toUpperCase() || null;
}
