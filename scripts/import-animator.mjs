// Takes a delivery folder from the animator into assets/models/animated.
// Usage: node scripts/import-animator.mjs <folder>
// GLBs replace the ones the game already uses. Mapping rows are added or updated by clip name, and no other row is touched.
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) {
  console.error('Usage: node scripts/import-animator.mjs <folder>');
  process.exit(1);
}
const target = fileURLToPath(new URL('../assets/models/animated/', import.meta.url));
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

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
    const file = join(folder, name);
    if (!existsSync(join(target, file))) console.log(`skipped ${file}: the game has no file of that name`);
    else {
      await copyFile(join(source, file), join(target, file));
      console.log(`copied ${file}`);
    }
  }
}

const paired = join('coop', 'mapping.json');
if (existsSync(join(source, paired))) {
  const rows = await readJson(join(target, paired));
  mergeRows(rows, await readJson(join(source, paired)), (row) => `${row.character}|${row.clip}`);
  await writeFile(join(target, paired), `${JSON.stringify(rows, null, 1)}\n`);
  console.log(`${paired}: ${rows.length} rows`);
}

const gore = join('coop', 'gore_mapping.json');
if (existsSync(join(source, gore))) {
  const catalog = await readJson(join(target, gore));
  const keyOf = (row) => `${row.monster}|${row.monster_clip}`;
  const { kills } = await readJson(join(source, gore));
  for (const row of kills) {
    const clash = catalog.kills.find((old) => old.index === row.index && keyOf(old) !== keyOf(row));
    if (clash) throw new Error(`gore row ${row.index} is already ${keyOf(clash)}, not ${keyOf(row)}`);
  }
  mergeRows(catalog.kills, kills, keyOf);
  await writeFile(join(target, gore), `${JSON.stringify(catalog, null, 1)}\n`);
  console.log(`${gore}: ${catalog.kills.length} rows`);
}
