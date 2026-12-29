// Co-op server on its own, for a host that keeps a Node process running: WebSocket rooms and /health, no site.
import { createGameServer } from './app.mjs';

const PORT = Number(process.env.PORT) || 8082;
/** Sites whose pages may connect. */
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://hold-still-58cb.apps.grok.bot')
  .split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean);

const { server } = createGameServer({
  serveFiles: false,
  allowedOrigins,
  trustProxy: process.env.TRUST_PROXY === '1',
  clientIpHeader: process.env.CLIENT_IP_HEADER?.trim().toLowerCase(),
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Hold Still co-op server on port ${PORT}, for ${allowedOrigins.join(', ')}`);
});
