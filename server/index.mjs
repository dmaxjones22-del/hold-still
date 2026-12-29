// Hold Still co-op server for local play or any host that keeps a Node process running: static files + WebSocket rooms.
import { createGameServer } from './app.mjs';

const PORT = Number(process.env.PORT) || 8081;
const { server } = createGameServer({ trustProxy: process.env.TRUST_PROXY === '1' });

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Hold Still co-op at http://localhost:${PORT}/  (WebSocket on same port)`);
});
