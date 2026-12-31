// Takes a delivery folder from the animator into assets/models/animated.
// Usage: node scripts/import-animator.mjs <folder>
// GLBs replace the ones the game already uses. Mapping rows are added or updated by clip name, and no other row is touched.
// Folklore files/rows are skipped (separate PR). New files listed in ALSO_COPY are created if missing.
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) {
  console.error('Usage: node scripts/import-animator.mjs <folder>');
  process.exit(1);
}
const target = fileURLToPath(new URL('../assets/models/animated/', import.meta.url));
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

const FOLKLORE_GLB = new Set([
  'banshee.glb', 'black-shuck.glb', 'black-shuck-half-seen.glb', 'domovoi.glb', 'gashadokuro.glb',
  'hungry-ghost.glb', 'jorogumo.glb', 'kappa.glb', 'krasue.glb', 'krasue-body.glb',
  'kuchisake-onna.glb', 'la-llorona.glb', 'la-llorona-angry.glb',
  'wendigo-stage-1.glb', 'wendigo-stage-2.glb', 'wendigo-stage-3.glb',
]);
const FOLKLORE_CHAR = new Set([
  'Wendigo', 'Black Shuck', 'Gashadokuro', 'La Llorona', 'Kuchisake-onna', 'Domovoi',
  'Hungry Ghost', 'Banshee', 'Krasue', 'Jorogumo', 'Kappa',
]);
const ALSO_COPY = new Set(['rot.glb', 'coop/survivor-possessed.glb']);

function mergeRows(rows, incoming, keyOf) {
  for (const row of incoming) {
    const at = rows.findIndex((old) => keyOf(old) === keyOf(row));
    if (at < 0) rows.push(row);
    else rows[at] = row;
  }
}

for (const folder of ['', 'coop']) {
  if (!existsSync(join(source, folder))) continue;
  for (const name of (await readdir(join(source, folder))).filter((file) => file.endsWith('.glb'))) {
    if (FOLKLORE_GLB.has(name)) {
      console.log(`skipped folklore ${join(folder, name)}`);
      continue;
    }
    const file = join(folder, name);
    const dest = join(target, file);
    if (!existsSync(dest) && !ALSO_COPY.has(file.replace(/\\/g, '/'))) {
      console.log(`skipped ${file}: the game has no file of that name`);
      continue;
    }
    await copyFile(join(source, file), dest);
    console.log(`copied ${file}`);
  }
}

const paired = join('coop', 'mapping.json');
if (existsSync(join(source, paired))) {
  const rows = await readJson(join(target, paired));
  const incoming = (await readJson(join(source, paired))).filter((row) => !FOLKLORE_CHAR.has(row.character));
  mergeRows(rows, incoming, (row) => `${row.character}|${row.clip}`);
  await writeFile(join(target, paired), `${JSON.stringify(rows, null, 1)}\n`);
  console.log(`${paired}: ${rows.length} rows`);
}

const gore = join('coop', 'gore_mapping.json');
if (existsSync(join(source, gore))) {
  const catalog = await readJson(join(target, gore));
  const keyOf = (row) => `${row.monster}|${row.monster_clip}`;
  const { kills } = await readJson(join(source, gore));
  const incoming = kills.filter((row) => !FOLKLORE_CHAR.has(row.monster));
  for (const row of incoming) {
    const clash = catalog.kills.find((old) => old.index === row.index && keyOf(old) !== keyOf(row));
    if (clash) throw new Error(`gore row ${row.index} is already ${keyOf(clash)}, not ${keyOf(row)}`);
  }
  mergeRows(catalog.kills, incoming, keyOf);
  await writeFile(join(target, gore), `${JSON.stringify(catalog, null, 1)}\n`);
  console.log(`${gore}: ${catalog.kills.length} rows`);
}

void basename;
