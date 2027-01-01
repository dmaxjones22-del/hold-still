// Gore kill catalog from assets/models/animated/coop/gore_mapping.json
import { KIND_TO_CHARACTER } from './coopPairedKills.js';
import { inheritKind } from '../monsters/families.js';
import { registerSurvivorClipNames } from '../net/animSync.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');

/** @type {{ fps: number, kills: object[] } | null} */
let catalog = null;
/** @type {Map<string, object[]>} monster display name → kill rows */
const byMonster = new Map();

function assetUrl() {
  return isBrowser
    ? '/assets/models/animated/coop/gore_mapping.json'
    : new URL('../../assets/models/animated/coop/gore_mapping.json', import.meta.url);
}

export async function loadGoreMapping() {
  if (catalog) return catalog;
  let raw;
  if (isBrowser) {
    const res = await fetch(assetUrl());
    raw = await res.json();
  } else {
    const { readFile } = await import('node:fs/promises');
    raw = JSON.parse(await readFile(assetUrl(), 'utf8'));
  }
  catalog = raw;
  byMonster.clear();
  for (const row of raw.kills ?? []) {
    const list = byMonster.get(row.monster) ?? [];
    list.push(row);
    byMonster.set(row.monster, list);
  }
  for (const list of byMonster.values()) {
    list.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  }
  registerSurvivorClipNames((raw.kills ?? []).map((row) => row.survivor_clip));
  return catalog;
}

export function isGoreMappingLoaded() {
  return Boolean(catalog?.kills?.length);
}

export function goreKillsForKind(kind, monsterFile = null) {
  if (!catalog) return [];
  const name = KIND_TO_CHARACTER[kind] ?? KIND_TO_CHARACTER[inheritKind(kind)] ?? kind;
  const rows = byMonster.get(name) ?? [];
  if (!monsterFile) return rows;
  const file = monsterFile.endsWith('.glb') ? monsterFile : `${monsterFile}.glb`;
  const matched = rows.filter((row) => !row.monster_file || row.monster_file === file);
  return matched.length ? matched : rows;
}

/** Map authoring file path to repo kebab-case GLB under animated/gore-props/. */
export function gorePropAssetPath(authoringFile) {
  const base = String(authoringFile ?? '').split('/').pop().replace(/\.glb$/i, '');
  const kebab = base.replace(/_/g, '-').toLowerCase();
  return `animated/gore-props/${kebab}.glb`;
}

/** Blender Z-up metres → Three.js Y-up (glTF convention). */
export function blenderToThree([x = 0, y = 0, z = 0]) {
  return [x, z, -y];
}

export function blenderToThreeQuaternion([qx = 0, qy = 0, qz = 0, qw = 1]) {
  const q = { x: qx, y: qy, z: qz, w: qw };
  // Rotate -90° about X: Blender Z-up → Y-up
  const sx = Math.sin(-Math.PI / 4);
  const cx = Math.cos(-Math.PI / 4);
  const r = { x: sx, y: 0, z: 0, w: cx };
  return [
    r.w * q.x + r.x * q.w + r.y * q.z - r.z * q.y,
    r.w * q.y - r.x * q.z + r.y * q.w + r.z * q.x,
    r.w * q.z + r.x * q.y - r.y * q.x + r.z * q.w,
    r.w * q.w - r.x * q.x - r.y * q.y - r.z * q.z,
  ];
}