import { maxedProfileEnabled } from './progression/config.js';

/** Data-driven survivor cosmetics. `file` is under assets/models/cosmetics/. Ids stay stable for saves. */

const HAIR_PRESETS = {
  Brown: '#674b36',
  Black: '#3a3431',
  'Dark brown': '#4a342a',
  Auburn: '#9a4a2a',
  Blonde: '#d2a565',
  Grey: '#b4b1ac',
};
const HAT_PRESETS = { Charcoal: '#5a5c62', Forest: '#5d7359', Rust: '#9a4a35', Mustard: '#c0953e' };
const PACK_PRESETS = { Olive: '#7d7a4e', Rust: '#8a4b3a', Slate: '#68727f', Tan: '#b0905f' };
const JACKET_PRESETS = { Navy: '#778da8', Grey: '#95948e', Olive: '#747d56', Rust: '#bd7146' };
const PANTS_PRESETS = { 'Dark canvas': '#616674', Khaki: '#b39a6d', Black: '#3f4045' };

export const COSMETIC_SLOTS = ['head', 'hair', 'jacket', 'pants', 'shoes', 'hat', 'glasses', 'backpack'];
/** Clothing slots that take an independent color picker (not glasses). */
export const COLOR_SLOTS = ['head', 'hair', 'jacket', 'pants', 'shoes', 'hat', 'backpack'];

export const COSMETICS = {
  head_fair: { id: 'head_fair', slot: 'head', name: 'Fair', unlock: { type: 'free' }, tint: 0xc9a07a },
  head_tan: { id: 'head_tan', slot: 'head', name: 'Tan', unlock: { type: 'level', level: 4 }, tint: 0xa07248 },
  head_deep: { id: 'head_deep', slot: 'head', name: 'Deep', unlock: { type: 'level', level: 8 }, tint: 0x5c3a24 },

  hair_none: {
    id: 'hair_none', slot: 'hair', name: 'Close crop', unlock: { type: 'free' },
    file: 'hair/hair_close_crop.glb', skinned: false, bone: 'Head', hides: ['Survivor_Old_Hair'],
    presets: HAIR_PRESETS, tint: 0x674b36,
  },
  hair_short: {
    id: 'hair_short', slot: 'hair', name: 'Short', unlock: { type: 'free' },
    file: 'hair/hair_short.glb', skinned: false, bone: 'Head', hides: ['Survivor_Old_Hair'],
    presets: HAIR_PRESETS, tint: 0x674b36,
  },
  hair_bun: {
    id: 'hair_bun', slot: 'hair', name: 'Bun', unlock: { type: 'marks', marks: 60, level: 5 },
    file: 'hair/hair_bun.glb', skinned: false, bone: 'Head', hides: ['Survivor_Old_Hair'],
    presets: HAIR_PRESETS, tint: 0x674b36,
  },
  hair_tail: {
    id: 'hair_tail', slot: 'hair', name: 'Tied back', unlock: { type: 'level', level: 10 },
    file: 'hair/hair_tied_back.glb', skinned: false, bone: 'Head', hides: ['Survivor_Old_Hair'],
    presets: HAIR_PRESETS, tint: 0x674b36,
  },

  jacket_navy: {
    id: 'jacket_navy', slot: 'jacket', name: 'Navy', unlock: { type: 'free' }, variant: 'survivor',
    file: 'clothes/jacket_survivor.glb', skinned: true, hides: ['Survivor_Old_Jacket'],
    presets: JACKET_PRESETS, tint: 0x778da8,
  },
  jacket_grey: {
    id: 'jacket_grey', slot: 'jacket', name: 'Grey', unlock: { type: 'free' }, variant: 'survivor-grey',
    file: 'clothes/jacket_survivor.glb', skinned: true, hides: ['Survivor_Old_Jacket'],
    presets: JACKET_PRESETS, tint: 0x95948e,
  },
  jacket_olive: {
    id: 'jacket_olive', slot: 'jacket', name: 'Olive', unlock: { type: 'marks', marks: 70, level: 3 }, variant: 'survivor-olive',
    file: 'clothes/jacket_survivor.glb', skinned: true, hides: ['Survivor_Old_Jacket'],
    presets: JACKET_PRESETS, tint: 0x747d56,
  },
  jacket_rust: {
    id: 'jacket_rust', slot: 'jacket', name: 'Rust', unlock: { type: 'level', level: 6 }, variant: 'survivor-rust',
    file: 'clothes/jacket_survivor.glb', skinned: true, hides: ['Survivor_Old_Jacket'],
    presets: JACKET_PRESETS, tint: 0xbd7146,
  },

  pants_dark: {
    id: 'pants_dark', slot: 'pants', name: 'Dark canvas', unlock: { type: 'free' },
    file: 'clothes/pants_work.glb', skinned: true, hides: ['Survivor_Old_Pants'],
    presets: PANTS_PRESETS, tint: 0x616674,
  },
  pants_khaki: {
    id: 'pants_khaki', slot: 'pants', name: 'Khaki', unlock: { type: 'free' },
    file: 'clothes/pants_work.glb', skinned: true, hides: ['Survivor_Old_Pants'],
    presets: PANTS_PRESETS, tint: 0xb39a6d,
  },
  pants_black: {
    id: 'pants_black', slot: 'pants', name: 'Black', unlock: { type: 'marks', marks: 50, level: 4 },
    file: 'clothes/pants_work.glb', skinned: true, hides: ['Survivor_Old_Pants'],
    presets: PANTS_PRESETS, tint: 0x3f4045,
  },

  shoes_boot: {
    id: 'shoes_boot', slot: 'shoes', name: 'Work boots', unlock: { type: 'free' },
    file: 'clothes/boots_work.glb', skinned: true, hides: ['Survivor_Old_Shoes'], tint: 0x9a6b3f,
  },
  shoes_dark: {
    id: 'shoes_dark', slot: 'shoes', name: 'Dark boots', unlock: { type: 'free' },
    file: 'clothes/boots_dark.glb', skinned: true, hides: ['Survivor_Old_Shoes'], tint: 0x4a4a4e,
  },
  shoes_worn: {
    id: 'shoes_worn', slot: 'shoes', name: 'Worn', unlock: { type: 'challenge', id: 'escapeWatcher' },
    file: 'clothes/boots_worn.glb', skinned: true, hides: ['Survivor_Old_Shoes'], tint: 0x8f7a5c,
  },

  hat_none: { id: 'hat_none', slot: 'hat', name: 'No hat', unlock: { type: 'free' } },
  hat_cap: {
    id: 'hat_cap', slot: 'hat', name: 'Cap', unlock: { type: 'marks', marks: 80, level: 5 },
    file: 'hats/hat_cap.glb', skinned: false, bone: 'Head', presets: HAT_PRESETS, tint: 0x5a5c62,
  },
  hat_beanie: {
    id: 'hat_beanie', slot: 'hat', name: 'Beanie', unlock: { type: 'level', level: 12 },
    file: 'hats/hat_beanie.glb', skinned: false, bone: 'Head', presets: HAT_PRESETS, tint: 0x5a5c62,
  },

  glasses_none: { id: 'glasses_none', slot: 'glasses', name: 'No glasses', unlock: { type: 'free' } },
  glasses_round: {
    id: 'glasses_round', slot: 'glasses', name: 'Round glasses', unlock: { type: 'marks', marks: 90, level: 7 },
    file: 'glasses/glasses_round.glb', skinned: false, bone: 'Head', tint: 0x3a3a3c,
  },

  pack_none: { id: 'pack_none', slot: 'backpack', name: 'No pack', unlock: { type: 'free' } },
  pack_small: {
    id: 'pack_small', slot: 'backpack', name: 'Day pack', unlock: { type: 'level', level: 9 },
    file: 'packs/pack_daypack.glb', skinned: false, bone: 'Chest', presets: PACK_PRESETS, tint: 0x7d7a4e,
  },
  pack_duffel: {
    id: 'pack_duffel', slot: 'backpack', name: 'Duffel', unlock: { type: 'challenge', id: 'escapeCharm' },
    file: 'packs/pack_duffel.glb', skinned: false, bone: 'Chest', presets: PACK_PRESETS, tint: 0x7d7a4e,
  },
};

export const CHARM_MODELS = {
  duskCloak: { file: 'charms/charm_dusk_cloak.glb', skinned: true, overPack: 'charms/charm_dusk_cloak_over_pack.glb' },
  rabbitsFoot: { file: 'charms/charm_rabbits_foot.glb', skinned: false, bone: 'Hips' },
  owlFeather: { file: 'charms/charm_owl_feather.glb', skinned: false, bone: 'Chest' },
  driedLavender: { file: 'charms/charm_dried_lavender.glb', skinned: false, bone: 'Hips' },
  crackedLens: { file: 'charms/charm_cracked_lens.glb', skinned: false, bone: 'Chest' },
  emberStone: { file: 'charms/charm_ember_stone.glb', skinned: false, bone: 'Hips' },
  leadCoin: { file: 'charms/charm_lead_coin.glb', skinned: false, bone: 'Hips' },
  veiledLocket: { file: 'charms/charm_veiled_locket.glb', skinned: false, bone: 'Neck1' },
  lastBreath: { file: 'charms/charm_last_breath.glb', skinned: false, bone: 'Chest' },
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
  const first = spec?.presets ? Object.values(spec.presets)[0] : null;
  const parsed = parseColor(first);
  return parsed != null ? parsed : 0x888888;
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
