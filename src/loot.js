import { ITEMS as GAME_ITEMS } from './inventory.js';

const QUALITY_TABLE = [
  { kind: 'bottle', w: 24 },
  { kind: 'battery', w: 22 },
  { kind: 'ducttape', w: 18 },
  { kind: 'salts', w: 16 },
  { kind: 'adrenaline', w: 14 },
  { kind: 'bandage', w: 14 },
  { kind: 'airfreshener', w: 10 },
  { kind: 'flare', w: 12 },
  { kind: 'handwarmer', w: 10 },
  { kind: 'snare', w: 9 },
  { kind: 'sheet', w: 8 },
  { kind: 'salt', w: 8 },
  { kind: 'soundgrenade', w: 7 },
  { kind: 'crowbar', w: 6 },
  { kind: 'mirror', w: 6 },
  { kind: 'smokebomb', w: 5 },
  { kind: 'soulcandle', w: 4 },
  { kind: 'walkietalkie', w: 3 },
  { kind: 'musicbox', w: 5 },
  { kind: 'worklamp', w: 5 },
];

export function knownItem(kind) {
  return Boolean(kind && GAME_ITEMS[kind]);
}

export function lootQualityMul(player) {
  const perk = player?.perkMods?.lootQualityMul ?? 1;
  const charm = player?.charmMods?.lootQualityMul ?? 1;
  return perk * charm;
}

export function containerSpawnMul(player) {
  return player?.perkMods?.containerSpawnMul ?? 1;
}

/** Weighted roll; higher qualityMul shifts toward rarer rows. Unknown kinds are skipped. */
export function rollLootKind({ qualityMul = 1, rng = Math.random } = {}) {
  const rows = QUALITY_TABLE
    .map((row, i) => ({
      ...row,
      w: row.w * (1 + (i / QUALITY_TABLE.length) * (qualityMul - 1) * 2.2),
    }))
    .filter((row) => row.kind !== 'handwarmer' && (knownItem(row.kind) || row.kind === 'bottle' || row.kind === 'battery'));
  const total = rows.reduce((s, r) => s + r.w, 0);
  let n = rng() * total;
  for (const row of rows) {
    n -= row.w;
    if (n <= 0) return row.kind;
  }
  return rows[0]?.kind ?? 'bottle';
}

export function scaledContainerCount(base, mul) {
  const n = Math.max(0, Math.round(base * mul));
  return n;
}
