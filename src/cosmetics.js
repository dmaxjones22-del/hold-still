import { maxedProfileEnabled } from './progression/config.js';

/** Data-driven survivor cosmetics. Max can add GLB `part` paths later; placeholders use `mesh` ids. */

export const COSMETIC_SLOTS = ['head', 'hair', 'jacket', 'pants', 'shoes', 'hat', 'glasses', 'backpack'];
/** Clothing slots that take an independent color picker (not glasses). */
export const COLOR_SLOTS = ['head', 'hair', 'jacket', 'pants', 'shoes', 'hat', 'backpack'];

export const COSMETICS = {
  head_fair: { id: 'head_fair', slot: 'head', name: 'Fair', unlock: { type: 'free' }, tint: 0xc9a07a },
  head_tan: { id: 'head_tan', slot: 'head', name: 'Tan', unlock: { type: 'level', level: 4 }, tint: 0xa07248 },
  head_deep: { id: 'head_deep', slot: 'head', name: 'Deep', unlock: { type: 'level', level: 8 }, tint: 0x5c3a24 },

  hair_none: { id: 'hair_none', slot: 'hair', name: 'Close crop', unlock: { type: 'free' }, mesh: 'none' },
  hair_short: { id: 'hair_short', slot: 'hair', name: 'Short', unlock: { type: 'free' }, mesh: 'hair_short', color: 0x2a221c },
  hair_bun: { id: 'hair_bun', slot: 'hair', name: 'Bun', unlock: { type: 'marks', marks: 60, level: 5 }, mesh: 'hair_bun', color: 0x1a1410 },
  hair_tail: { id: 'hair_tail', slot: 'hair', name: 'Tied back', unlock: { type: 'level', level: 10 }, mesh: 'hair_tail', color: 0x3a2a18 },

  jacket_navy: { id: 'jacket_navy', slot: 'jacket', name: 'Navy', unlock: { type: 'free' }, variant: 'survivor' },
  jacket_grey: { id: 'jacket_grey', slot: 'jacket', name: 'Grey', unlock: { type: 'free' }, variant: 'survivor-grey' },
  jacket_olive: { id: 'jacket_olive', slot: 'jacket', name: 'Olive', unlock: { type: 'marks', marks: 70, level: 3 }, variant: 'survivor-olive' },
  jacket_rust: { id: 'jacket_rust', slot: 'jacket', name: 'Rust', unlock: { type: 'level', level: 6 }, variant: 'survivor-rust' },

  pants_dark: { id: 'pants_dark', slot: 'pants', name: 'Dark canvas', unlock: { type: 'free' }, tint: 0x2a3036 },
  pants_khaki: { id: 'pants_khaki', slot: 'pants', name: 'Khaki', unlock: { type: 'free' }, tint: 0x8a7a58 },
  pants_black: { id: 'pants_black', slot: 'pants', name: 'Black', unlock: { type: 'marks', marks: 50, level: 4 }, tint: 0x141416 },

  shoes_boot: { id: 'shoes_boot', slot: 'shoes', name: 'Work boots', unlock: { type: 'free' }, tint: 0x3a2a20 },
  shoes_dark: { id: 'shoes_dark', slot: 'shoes', name: 'Dark boots', unlock: { type: 'free' }, tint: 0x1a1a1c },
  shoes_worn: { id: 'shoes_worn', slot: 'shoes', name: 'Worn', unlock: { type: 'challenge', id: 'escapeWatcher' }, tint: 0x6a5038 },

  hat_none: { id: 'hat_none', slot: 'hat', name: 'No hat', unlock: { type: 'free' }, mesh: 'none' },
  hat_cap: { id: 'hat_cap', slot: 'hat', name: 'Cap', unlock: { type: 'marks', marks: 80, level: 5 }, mesh: 'hat_cap', color: 0x2a3540 },
  hat_beanie: { id: 'hat_beanie', slot: 'hat', name: 'Beanie', unlock: { type: 'level', level: 12 }, mesh: 'hat_beanie', color: 0x4a3028 },

  glasses_none: { id: 'glasses_none', slot: 'glasses', name: 'No glasses', unlock: { type: 'free' }, mesh: 'none' },
  glasses_round: { id: 'glasses_round', slot: 'glasses', name: 'Round glasses', unlock: { type: 'marks', marks: 90, level: 7 }, mesh: 'glasses_round' },

  pack_none: { id: 'pack_none', slot: 'backpack', name: 'No pack', unlock: { type: 'free' }, mesh: 'none' },
  pack_small: { id: 'pack_small', slot: 'backpack', name: 'Day pack', unlock: { type: 'level', level: 9 }, mesh: 'pack_small', color: 0x3a4038 },
  pack_duffel: { id: 'pack_duffel', slot: 'backpack', name: 'Duffel', unlock: { type: 'challenge', id: 'escapeCharm' }, mesh: 'pack_duffel', color: 0x4a3a28 },
};

export const COSMETIC_IDS = Object.keys(COSMETICS);
export const COSMETIC_ID_SET = new Set(COSMETIC_IDS);

export const DEFAULT_COSMETICS = {
  head: 'head_fair',
  hair: 'hair_short',
  jacket: 'jacket_navy',
  pants: 'pants_dark',
  shoes: 'shoes_boot',
  hat: 'hat_none',
  glasses: 'glasses_none',
  backpack: 'pack_none',
};

export function cosmeticsForSlot(slot) {
  return COSMETIC_IDS.filter((id) => COSMETICS[id].slot === slot).map((id) => COSMETICS[id]);
}

export function isFreeCosmetic(id) {
  return COSMETICS[id]?.unlock?.type === 'free';
}

export function jacketVariantKey(equipped) {
  const id = equipped?.jacket ?? DEFAULT_COSMETICS.jacket;
  return COSMETICS[id]?.variant ?? 'survivor';
}

const JACKET_ORDER = ['survivor', 'survivor-grey', 'survivor-olive', 'survivor-rust'];

export function jacketVariantIndex(equipped) {
  const i = JACKET_ORDER.indexOf(jacketVariantKey(equipped));
  return i < 0 ? 0 : i;
}

export function cosmeticUnlockOk(profile, id, { unlockAll = false } = {}) {
  const spec = COSMETICS[id];
  if (!spec) return { ok: false, reason: 'unknown' };
  if (unlockAll || spec.unlock.type === 'free') return { ok: true, cost: 0 };
  const owned = profile?.unlockedCosmetics ?? [];
  if (owned.includes(id)) return { ok: true, cost: 0, owned: true };
  const u = spec.unlock;
  const level = profile?.level ?? 1;
  if (u.type === 'level') {
    if (level < u.level) return { ok: false, reason: 'level', need: u.level };
    return { ok: true, cost: 0 };
  }
  if (u.type === 'challenge') {
    if (!(profile?.completedChallenges ?? []).includes(u.id)) return { ok: false, reason: 'challenge', need: u.id };
    return { ok: true, cost: 0 };
  }
  if (u.type === 'marks') {
    if (level < (u.level ?? 1)) return { ok: false, reason: 'level', need: u.level };
    if ((profile?.marks ?? 0) < u.marks) return { ok: false, reason: 'marks', need: u.marks };
    return { ok: true, cost: u.marks };
  }
  return { ok: false, reason: 'locked' };
}

export function cleanCosmeticId(id) {
  return typeof id === 'string' && COSMETIC_ID_SET.has(id) ? id : null;
}

export function cleanEquippedCosmetics(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = { ...DEFAULT_COSMETICS };
  for (const slot of COSMETIC_SLOTS) {
    const id = cleanCosmeticId(src[slot]);
    if (id && COSMETICS[id].slot === slot) out[slot] = id;
  }
  return out;
}

export function cleanUnlockedCosmetics(list) {
  const out = [];
  const seen = new Set();
  for (const id of Array.isArray(list) ? list : []) {
    if (!COSMETIC_ID_SET.has(id) || seen.has(id) || isFreeCosmetic(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 64) break;
  }
  return out;
}

/** Drop equipped items the profile cannot wear. */
export function clampEquippedCosmetics(profile, equipped) {
  const next = cleanEquippedCosmetics(equipped);
  const level = profile?.level ?? 1;
  const snap = { ...profile, level };
  for (const slot of COSMETIC_SLOTS) {
    const id = next[slot];
    // TEST_MAXED_PROFILE unlocks every cosmetic at read time, so keep what the player equipped.
    const check = cosmeticUnlockOk(snap, id, { unlockAll: maxedProfileEnabled() });
    if (!check.ok && !isFreeCosmetic(id)) next[slot] = DEFAULT_COSMETICS[slot];
  }
  return next;
}

export function defaultColorForSlot(equipped, slot) {
  const look = cleanEquippedCosmetics(equipped);
  const spec = COSMETICS[look[slot]];
  if (spec?.tint != null) return spec.tint;
  if (spec?.color != null) return spec.color;
  return 0x888888;
}

function parseColor(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 0xffffff) {
    return Math.floor(value);
  }
  if (typeof value === 'string') {
    const hex = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) return parseInt(hex.slice(1), 16);
  }
  return null;
}

export function colorToHex(n) {
  return '#' + (Number(n) >>> 0).toString(16).padStart(6, '0').slice(-6);
}

/** Independent dyes. Missing slots fall back to the equipped clothing item's tint. */
export function cleanAppearanceColors(raw, equipped) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const slot of COLOR_SLOTS) {
    const parsed = parseColor(src[slot]);
    out[slot] = parsed != null ? parsed : defaultColorForSlot(equipped, slot);
  }
  return out;
}

export function mergeCosmetics(a, b) {
  const unlocked = [...new Set([
    ...cleanUnlockedCosmetics(a?.unlockedCosmetics),
    ...cleanUnlockedCosmetics(b?.unlockedCosmetics),
  ])];
  const equipped = a?.equippedCosmetics && Object.keys(a.equippedCosmetics).length
    ? cleanEquippedCosmetics(a.equippedCosmetics)
    : cleanEquippedCosmetics(b?.equippedCosmetics);
  return { unlockedCosmetics: unlocked, equippedCosmetics: equipped };
}
