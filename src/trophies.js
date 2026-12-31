import { KIND_TO_TROPHY, TROPHY_CHAINS, TROPHY_DEFS, TROPHY_KIND } from './cosmetics.js';
import { parseWeeklyTrophyId } from './weekly/leaderboard.js';

export const CHAIN_PLACES = {
  neck: { cap: 7, chainId: 'trophy_chain_neck' },
  arm: { cap: 8, chainId: 'trophy_chain_arm' },
  waist: { cap: 40, chainId: 'trophy_chain_waist', row2Id: 'trophy_chain_waist_row2' },
};

export function emptyHungTrophies() {
  return {
    neck: Array(CHAIN_PLACES.neck.cap).fill(''),
    arm: Array(CHAIN_PLACES.arm.cap).fill(''),
    waist: Array(CHAIN_PLACES.waist.cap).fill(''),
  };
}

export function cleanHungTrophies(raw) {
  const base = emptyHungTrophies();
  if (!raw || typeof raw !== 'object') return base;
  const hung = new Set();
  for (const place of Object.keys(CHAIN_PLACES)) {
    const cap = CHAIN_PLACES[place].cap;
    const src = Array.isArray(raw[place]) ? raw[place] : [];
    base[place] = Array.from({ length: cap }, (_, i) => {
      const id = typeof src[i] === 'string' ? src[i] : '';
      if ((!TROPHY_DEFS[id] && !parseWeeklyTrophyId(id)) || hung.has(id)) return '';
      hung.add(id);
      return id;
    });
  }
  return base;
}

export function trophyProgress(profile, trophyId) {
  if (parseWeeklyTrophyId(trophyId)) {
    const owned = (profile?.weeklyTrophies ?? []).includes(trophyId);
    return { n: owned ? 1 : 0, beaten: owned, conquered: owned };
  }
  const kind = TROPHY_KIND[trophyId];
  const n = kind ? Math.max(0, Number(profile?.cleanEscapes?.[kind]) || 0) : 0;
  return { n, beaten: n >= 1, conquered: n >= 10 };
}

export function ownedTrophyIds(profile) {
  const weekly = (profile?.weeklyTrophies ?? []).filter((id) => parseWeeklyTrophyId(id));
  return [...Object.keys(TROPHY_DEFS).filter((id) => trophyProgress(profile, id).beaten), ...weekly];
}

export function trophyFileFor(profile, trophyId) {
  const weekly = parseWeeklyTrophyId(trophyId);
  if (weekly) {
    const any = Object.values(TROPHY_DEFS)[0];
    return any?.beaten ?? any?.conquered ?? null;
  }
  const def = TROPHY_DEFS[trophyId];
  if (!def) return null;
  return trophyProgress(profile, trophyId).conquered ? def.conquered : def.beaten;
}

export function chainOccupied(hung, place) {
  return (hung?.[place] ?? []).some(Boolean);
}

export function hangTrophy(hung, place, index, trophyId) {
  const next = cleanHungTrophies(hung);
  const cap = CHAIN_PLACES[place]?.cap ?? 0;
  if (index < 0 || index >= cap) return next;
  for (const p of Object.keys(CHAIN_PLACES)) {
    next[p] = next[p].map((id) => (id === trophyId ? '' : id));
  }
  const known = trophyId && (TROPHY_DEFS[trophyId] || parseWeeklyTrophyId(trophyId));
  next[place][index] = known ? trophyId : '';
  return next;
}

export function unhangAt(hung, place, index) {
  return hangTrophy(hung, place, index, '');
}

export function mergeHungTrophies(a, b) {
  const left = cleanHungTrophies(a);
  if (Object.values(left).some((row) => row.some(Boolean))) return left;
  return cleanHungTrophies(b);
}

export function mergeCleanEscapes(a, b) {
  const out = {};
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const k of keys) {
    out[k] = Math.max(Number(a?.[k]) || 0, Number(b?.[k]) || 0);
  }
  return out;
}

export function matchThreatKinds(game) {
  const kinds = new Set();
  if (game?.monster?.kind) kinds.add(game.monster.kind);
  for (const id of game?.wildcardIds ?? []) if (id) kinds.add(id);
  for (const w of game?.wildcards ?? []) if (w?.kind) kinds.add(w.kind);
  return [...kinds].filter((k) => KIND_TO_TROPHY[k]);
}

export function taintCleanEscape(game) {
  if (!game?.runStats) return;
  game.runStats.teamTainted = true;
}

export function isCleanEscape(game, escaped, result) {
  if (result && typeof result.teamTainted === 'boolean') {
    return !!escaped && !result.teamTainted;
  }
  return !!escaped && !game?.runStats?.teamTainted;
}

export function applyCleanEscapes(profile, kinds) {
  const cleanEscapes = { ...(profile.cleanEscapes ?? {}) };
  const lines = [];
  const unlocked = [...(profile.unlockedCosmetics ?? [])];
  for (const kind of kinds) {
    const trophyId = KIND_TO_TROPHY[kind];
    if (!trophyId) continue;
    const before = Number(cleanEscapes[kind]) || 0;
    const after = before + 1;
    cleanEscapes[kind] = after;
    const def = TROPHY_DEFS[trophyId];
    const name = def?.monster ?? kind;
    lines.push({
      key: 'clean-escape',
      label: `${name}: Clean escapes: ${after}` + (after >= 10 ? ' (conquered)' : ''),
      xp: 0,
      marks: 0,
    });
    if (before === 0) lines.push({ key: 'trophy-beaten', label: `Beaten trophy: ${name}`, xp: 0, marks: 0 });
    if (before < 10 && after >= 10) {
      lines.push({ key: 'trophy-conquered', label: `Conquered trophy: ${name}`, xp: 0, marks: 0 });
      if (def?.unlocks && !unlocked.includes(def.unlocks)) unlocked.push(def.unlocks);
    }
  }
  return { cleanEscapes, unlockedCosmetics: unlocked, lines };
}

export function maxedCleanEscapes() {
  const out = {};
  for (const kind of Object.keys(KIND_TO_TROPHY)) out[kind] = 10;
  return out;
}

export { TROPHY_CHAINS };
