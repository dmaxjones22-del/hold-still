// Co-op server on its own, for a host that keeps a Node process running: WebSocket rooms and /health, no site.
// Rooms relay poses and snapshots; animation clip fields are sanitised in rooms.mjs so old and new clients can mix.
import { createGameServer } from './app.mjs';
import { openAccountStore } from './accounts.mjs';

const PORT = Number(process.env.PORT) || 8082;
/** Sites whose pages may connect. */
const allowedOrigins = (process.env.ALLOWED_ORIGINS
  || 'https://hold-still-site-inf2.onrender.com,https://hold-still-58cb.apps.grok.bot')
  .split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean);

const accountStore = await openAccountStore();
await accountStore.ready?.();

const { server } = createGameServer({
  serveFiles: false,
  allowedOrigins,
  trustProxy: process.env.TRUST_PROXY === '1',
  clientIpHeader: process.env.CLIENT_IP_HEADER?.trim().toLowerCase(),
  accountStore,
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Hold Still co-op server on port ${PORT}, for ${allowedOrigins.join(', ')}`);
});