// Entry point on the published host, which serves dist/ itself and runs this for /ws and /health.
import { createGameServer } from '../server/app.mjs';

// The host cuts a WebSocket when its function reaches its time limit (300 s by default), so clients are asked
// to move to a fresh connection before that.
const { server } = createGameServer({ trustProxy: true, serveFiles: false, renewMs: 240_000 });

export default server;
