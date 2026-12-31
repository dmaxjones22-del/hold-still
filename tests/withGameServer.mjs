// Shared local game server for Playwright suites. Picks a free port unless the env names one.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

export function envPort(...names) {
  for (const name of names) {
    const n = Number(process.env[name]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

export async function startGameServer({ port, extraEnv = {} } = {}) {
  const p = port ?? await freePort();
  const child = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, DATABASE_URL: '', ...extraEnv, PORT: String(p) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const base = `http://127.0.0.1:${p}`;
  for (let i = 0; i < 120; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) {
      return { port: p, base, child, stop() { child.kill('SIGTERM'); } };
    }
    await new Promise((done) => setTimeout(done, 80));
  }
  child.kill('SIGTERM');
  throw new Error(`game server did not start on ${p}`);
}
