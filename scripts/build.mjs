// Copies the public files into dist/, the only folder the host serves.
import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { PUBLIC_DIRS, PUBLIC_FILES } from '../server/public-files.mjs';

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
for (const name of [...PUBLIC_FILES, ...PUBLIC_DIRS]) {
  if (existsSync(name)) await cp(name, `dist/${name}`, { recursive: true });
}
// The game's old address, which invite links still use.
await cp('index.html', 'dist/play/index.html');
const blend = 'dist/assets/models/blend';
if (existsSync(blend)) await rm(blend, { recursive: true, force: true });
console.log('build: dist ready');
