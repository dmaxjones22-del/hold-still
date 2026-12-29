// Which co-op server to use: ?server= in the address, or HOLD_STILL_COOP_URL in site-config.js, or this site itself.

/** How long a sleeping server gets to start. Free hosts stop an idle one, and need about a minute. */
const WAKE_MS = 100_000;
const ATTEMPT_MS = 20_000;
const RETRY_MS = 1500;

const isLocal = (host) => /^(localhost|127(\.\d+){3}|\[::1\])$/.test(host);

/** Turns `example.com`, `https://example.com` or `wss://example.com/ws` into a WebSocket URL, or null. */
function socketUrl(value) {
  const text = value?.trim();
  if (!text) return null;
  let url;
  try {
    url = new URL(text.includes('://') ? text : `https://${text}`);
  } catch {
    return null;
  }
  const secure = { 'https:': true, 'wss:': true, 'http:': false, 'ws:': false }[url.protocol];
  if (secure === undefined) return null;
  // Browsers refuse an insecure socket from a secure page, except to this computer.
  const protocol = secure || (location.protocol === 'https:' && !isLocal(url.hostname)) ? 'wss:' : 'ws:';
  return `${protocol}//${url.host}${url.pathname === '/' ? '/ws' : url.pathname}`;
}

/** The ?server= override as it was given, or null. Links made from this page carry it along. */
export function serverOverride() {
  const given = new URLSearchParams(location.search).get('server');
  return socketUrl(given) ? given : null;
}

/**
 * The co-op server on another site, or null when this site runs its own. The setting is for the published game: a
 * server run on this computer has rooms of its own, and the published one refuses pages from here.
 */
function remoteUrl() {
  return socketUrl(serverOverride()) ?? (isLocal(location.hostname) ? null : socketUrl(window.HOLD_STILL_COOP_URL));
}

export function wsUrl() {
  return remoteUrl() ?? `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
}

/** Waits until a server on another site answers, starting it if it is asleep. False if it never does. */
export async function wakeServer() {
  const remote = remoteUrl();
  if (!remote) return true;
  const health = new URL('/health', remote.replace(/^ws/, 'http')).href;
  const end = Date.now() + WAKE_MS;
  while (Date.now() < end) {
    try {
      const answer = await fetch(health, { cache: 'no-store', signal: AbortSignal.timeout(ATTEMPT_MS) });
      if ((await answer.json()).ok) return true;
    } catch { /* still starting: the host answers for it with a page of its own, or not at all */ }
    await new Promise((resolve) => { setTimeout(resolve, RETRY_MS); });
  }
  return false;
}
