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
  const url = new URL(location.href);
  url.searchParams.set('room', code);
  // Drop solo pickers from the invite so joiners land cleanly in the lobby.
  url.searchParams.delete('map');
  url.searchParams.delete('monster');
  url.searchParams.delete('mode');
  return url.toString();
}

export function parseRoomFromUrl() {
  return new URLSearchParams(location.search).get('room')?.toUpperCase() || null;
}
