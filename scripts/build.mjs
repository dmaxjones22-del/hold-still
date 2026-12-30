// Copies the public files into dist/, the only folder the host serves.
import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { PUBLIC_DIRS, PUBLIC_FILES } from '../server/public-files.mjs';

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
for (const name of [...PUBLIC_FILES, ...PUBLIC_DIRS]) {
  if (existsSync(name)) await cp(name, `dist/${name}`, { recursive: true });
}
// Source assets the game never loads.
for (const source of ['dist/assets/models/blend', 'dist/assets/items']) {
  if (existsSync(source)) await rm(source, { recursive: true, force: true });
}
console.log('build: dist ready');
