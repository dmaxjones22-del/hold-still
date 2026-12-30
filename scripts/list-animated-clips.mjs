import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { readdir } from 'node:fs/promises';
import path from 'node:path';

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../assets/models/animated');
const loader = new GLTFLoader();
const files = (await readdir(dir)).filter((f) => f.endsWith('.glb')).sort();
for (const file of files) {
  const buf = await import('node:fs/promises').then((fs) => fs.readFile(path.join(dir, file)));
  const gltf = await loader.parseAsync(buf.buffer, file);
  const names = (gltf.animations ?? []).map((c) => c.name);
  console.log(file, names.length);
  for (const n of names) console.log('  ', JSON.stringify(n));
}