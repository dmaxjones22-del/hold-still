import { maxedProfileEnabled } from './progression/config.js';
import catalog from './data/cosmeticsCatalog.js';

const SLOT_FROM_JSON = { pack: 'backpack', charm: 'charm' };

export const COSMETIC_SLOTS = [
  'head', 'hair', 'face', 'hat', 'glasses', 'jacket', 'pants', 'shoes', 'gloves',
  'backpack', 'neck', 'cloak', 'chest', 'shoulder', 'arm', 'flashlight',
];
export const COLOR_SLOTS = ['head', 'hair', 'jacket', 'pants', 'shoes', 'hat', 'backpack', 'gloves', 'face'];
export const SLOT_NAMES = {
  head: 'Face / Head', hair: 'Hair', face: 'Face', hat: 'Hat', glasses: 'Glasses',
  jacket: 'Jacket', pants: 'Pants', shoes: 'Shoes', gloves: 'Gloves',
  backpack: 'Pack', neck: 'Neck', cloak: 'Cloak', chest: 'Chest', shoulder: 'Shoulder', arm: 'Arm',
  flashlight: 'Flashlight',
};

function hexTint(presets) {
  const first = presets && Object.values(presets)[0];
  if (typeof first === 'string' && /^#[0-9a-fA-F]{6}$/.test(first)) return parseInt(first.slice(1), 16);
  return undefined;
}

function mapSlot(slot) {
  return SLOT_FROM_JSON[slot] ?? slot;
}

function fromJsonItem(item) {
  const slot = mapSlot(item.slot);
  return {
    id: item.id,
    slot,
    name: item.name,
    file: item.file,
    skinned: !!item.skinned,
    bone: item.bone,
    colorable: item.colorable !== false && !!item.presets,
    hides: item.hides ?? [],
    presets: item.presets,
    materials: item.materials,
    blocks: item.blocks ?? [],
    blocks_slots: (item.blocks_slots ?? []).map(mapSlot),
    use_hair: item.use_hair,
    use_instead_when_hat_worn: item.use_instead_when_hat_worn,
    push_belt_charms_out: item.push_belt_charms_out,
    tint: hexTint(item.presets),
    signature: item.id.startsWith('signature_'),
    unlock: item.id.startsWith('signature_')
      ? { type: 'conquer', piece: item.id }
      : { type: 'free' },
  };
}

const LEGACY = {
  hair_none: 'hair_close_crop',
  hair_tail: 'hair_tied_back',
  pack_small: 'pack_daypack',
  shoes_boot: 'boots_work',
  shoes_dark: 'boots_dark',
  shoes_worn: 'boots_worn',
};

const JACKET_DYE = {
  jacket_navy: { name: 'Navy', tint: 0x778da8, variant: 'survivor' },
  jacket_grey: { name: 'Grey', tint: 0x95948e, variant: 'survivor-grey' },
  jacket_olive: { name: 'Olive', tint: 0x747d56, variant: 'survivor-olive' },
  jacket_rust: { name: 'Rust', tint: 0xbd7146, variant: 'survivor-rust' },
};
const PANTS_DYE = {
  pants_dark: { name: 'Dark canvas', tint: 0x616674 },
  pants_khaki: { name: 'Khaki', tint: 0xb39a6d },
  pants_black: { name: 'Black', tint: 0x3f4045 },
};

const OLD_UNLOCKS = {
  hair_none: { type: 'free' },
  hair_close_crop: { type: 'free' },
  hair_short: { type: 'free' },
  hair_bun: { type: 'marks', marks: 60, level: 5 },
  hair_tied_back: { type: 'level', level: 10 },
  hair_tail: { type: 'level', level: 10 },
  jacket_navy: { type: 'free' },
  jacket_grey: { type: 'free' },
  jacket_olive: { type: 'marks', marks: 70, level: 3 },
  jacket_rust: { type: 'level', level: 6 },
  pants_dark: { type: 'free' },
  pants_khaki: { type: 'free' },
  pants_black: { type: 'marks', marks: 50, level: 4 },
  shoes_boot: { type: 'free' },
  boots_work: { type: 'free' },
  shoes_dark: { type: 'free' },
  boots_dark: { type: 'free' },
  shoes_worn: { type: 'challenge', id: 'escapeWatcher' },
  boots_worn: { type: 'challenge', id: 'escapeWatcher' },
  hat_cap: { type: 'marks', marks: 80, level: 5 },
  hat_beanie: { type: 'level', level: 12 },
  glasses_round: { type: 'marks', marks: 90, level: 7 },
  pack_small: { type: 'level', level: 9 },
  pack_daypack: { type: 'level', level: 9 },
  pack_duffel: { type: 'challenge', id: 'escapeCharm' },
};

export const COSMETICS = {
  head_fair: { id: 'head_fair', slot: 'head', name: 'Fair', unlock: { type: 'free' }, tint: 0xc9a07a },
  head_tan: { id: 'head_tan', slot: 'head', name: 'Tan', unlock: { type: 'level', level: 4 }, tint: 0xa07248 },
  head_deep: { id: 'head_deep', slot: 'head', name: 'Deep', unlock: { type: 'level', level: 8 }, tint: 0x5c3a24 },
  hat_none: { id: 'hat_none', slot: 'hat', name: 'No hat', unlock: { type: 'free' } },
  glasses_none: { id: 'glasses_none', slot: 'glasses', name: 'No glasses', unlock: { type: 'free' } },
  pack_none: { id: 'pack_none', slot: 'backpack', name: 'No pack', unlock: { type: 'free' } },
  face_none: { id: 'face_none', slot: 'face', name: 'No mask', unlock: { type: 'free' } },
  gloves_none: { id: 'gloves_none', slot: 'gloves', name: 'No gloves', unlock: { type: 'free' } },
  neck_none: { id: 'neck_none', slot: 'neck', name: 'Nothing', unlock: { type: 'free' } },
  cloak_none: { id: 'cloak_none', slot: 'cloak', name: 'No cloak', unlock: { type: 'free' } },
  chest_none: { id: 'chest_none', slot: 'chest', name: 'Nothing', unlock: { type: 'free' } },
  shoulder_none: { id: 'shoulder_none', slot: 'shoulder', name: 'Nothing', unlock: { type: 'free' } },
  arm_none: { id: 'arm_none', slot: 'arm', name: 'Nothing', unlock: { type: 'free' } },
  flashlight_standard: { id: 'flashlight_standard', slot: 'flashlight', name: 'Standard torch', unlock: { type: 'free' }, beamColor: 0xffefd2 },
};

for (const item of catalog.items) {
  if (item.slot === 'charm') continue;
  const spec = fromJsonItem(item);
  if (OLD_UNLOCKS[spec.id]) spec.unlock = OLD_UNLOCKS[spec.id];
  else if (item.id === 'hair_curls_under_hat') spec.unlock = { type: 'free' };
  else if (!spec.signature) spec.unlock = { type: 'marks', marks: 80, level: 6 };
  COSMETICS[spec.id] = spec;
}

function placeholderCosmetic(id, slot, name, baseId) {
  const base = COSMETICS[baseId];
  if (!base) return;
  COSMETICS[id] = {
    ...base,
    id,
    slot,
    name: `${name} (placeholder)`,
    placeholder: true,
    unlock: { type: 'gauntlet' },
  };
}

placeholderCosmetic('gauntlet_mask_ward', 'face', 'Ward Mask', 'face_dust_mask');
placeholderCosmetic('gauntlet_jacket_night', 'jacket', 'Nightwatch Jacket', 'jacket_survivor');
placeholderCosmetic('gauntlet_lens_ember', 'glasses', 'Ember Lens', 'glasses_round');
placeholderCosmetic('unbrokenMask', 'face', 'Unbroken half mask', 'face_gas_mask');
placeholderCosmetic('unbrokenCoat', 'jacket', 'Unbroken field coat', 'jacket_survivor');
placeholderCosmetic('unbrokenGloves', 'gloves', 'Unbroken gloves', 'gloves_fingerless');
placeholderCosmetic('unbrokenTrousers', 'pants', 'Unbroken trousers', 'pants_work');
placeholderCosmetic('unbrokenBoots', 'shoes', 'Unbroken boots', 'boots_work');
COSMETICS.unbrokenTorch = {
  id: 'unbrokenTorch',
  slot: 'flashlight',
  name: 'Unbroken lantern torch (placeholder)',
  placeholder: true,
  expectedFile: 'flashlight/unbroken_torch.glb',
  beamColor: 0xffc56a,
  unlock: { type: 'gauntlet' },
};
placeholderCosmetic('firstLightJacket', 'jacket', 'First Light', 'jacket_survivor');
COSMETICS.firstLightJacket.unlock = { type: 'campaign' };
COSMETICS.oldReliable = {
  id: 'oldReliable',
  slot: 'flashlight',
  name: 'Old Reliable (placeholder)',
  placeholder: true,
  expectedFile: 'flashlight/old_reliable.glb',
  beamColor: 0xffe2b8,
  unlock: { type: 'campaign' },
};
placeholderCosmetic('weekly_depth_pin', 'neck', 'Week Depth Pin', 'neck_none');
placeholderCosmetic('weekly_depth_wrap', 'arm', 'Week Depth Wrap', 'arm_none');
placeholderCosmetic('weekly_depth_cap', 'hat', 'Week Depth Cap', 'hat_beanie');
placeholderCosmetic('weekly_depth_scarf', 'neck', 'Week Depth Scarf', 'neck_none');

for (const [id, dye] of Object.entries(JACKET_DYE)) {
  const base = COSMETICS.jacket_survivor;
  COSMETICS[id] = {
    ...base, id, name: dye.name, tint: dye.tint, variant: dye.variant,
    unlock: OLD_UNLOCKS[id],
  };
}
for (const [id, dye] of Object.entries(PANTS_DYE)) {
  const base = COSMETICS.pants_work;
  COSMETICS[id] = { ...base, id, name: dye.name, tint: dye.tint, unlock: OLD_UNLOCKS[id] };
}
for (const [legacy, modern] of Object.entries(LEGACY)) {
  if (COSMETICS[legacy]) continue;
  const src = COSMETICS[modern];
  if (!src) continue;
  COSMETICS[legacy] = { ...src, id: legacy, unlock: OLD_UNLOCKS[legacy] ?? src.unlock };
}

export const CHARM_MODELS = {
  duskCloak: { file: 'charms/charm_dusk_cloak.glb', skinned: true, overPack: 'charms/charm_dusk_cloak_over_pack.glb', bone: 'Chest' },
  rabbitsFoot: { file: 'charms/charm_rabbits_foot.glb', skinned: false, bone: 'Hips', belt: true },
  owlFeather: { file: 'charms/charm_owl_feather.glb', skinned: false, bone: 'Chest' },
  driedLavender: { file: 'charms/charm_dried_lavender.glb', skinned: false, bone: 'Hips', belt: true },
  crackedLens: { file: 'charms/charm_cracked_lens.glb', skinned: false, bone: 'Chest' },
  emberStone: { file: 'charms/charm_ember_stone.glb', skinned: false, bone: 'Hips', belt: true },
  leadCoin: { file: 'charms/charm_lead_coin.glb', skinned: false, bone: 'Hips', belt: true },
  veiledLocket: { file: 'charms/charm_veiled_locket.glb', skinned: false, bone: 'Neck1' },
  lastBreath: { file: 'charms/charm_last_breath.glb', skinned: false, bone: 'Chest' },
};

export const TROPHY_CHAINS = catalog.trophy_chains;
export const TROPHY_DEFS = Object.fromEntries((catalog.trophies ?? []).map((t) => [t.id, t]));

export const COSMETIC_IDS = Object.keys(COSMETICS);
export const COSMETIC_ID_SET = new Set(COSMETIC_IDS);

export const DEFAULT_COSMETICS = {
  head: 'head_fair',
  hair: 'hair_short',
  face: 'face_none',
  hat: 'hat_none',
  glasses: 'glasses_none',
  jacket: 'jacket_navy',
  pants: 'pants_dark',
  shoes: 'shoes_boot',
  gloves: 'gloves_none',
  backpack: 'pack_none',
  neck: 'neck_none',
  cloak: 'cloak_none',
  chest: 'chest_none',
  shoulder: 'shoulder_none',
  arm: 'arm_none',
  flashlight: 'flashlight_standard',
};

export function cosmeticsForSlot(slot) {
  return COSMETIC_IDS.filter((id) => COSMETICS[id].slot === slot && id !== 'hair_curls_under_hat').map((id) => COSMETICS[id]);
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
  if (unlockAll || spec.unlock?.type === 'free') return { ok: true, cost: 0 };
  const owned = profile?.unlockedCosmetics ?? [];
  if (owned.includes(id)) return { ok: true, cost: 0, owned: true };
  const u = spec.unlock ?? {};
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
  if (u.type === 'gauntlet') {
    return { ok: false, reason: 'gauntlet' };
  }
  if (u.type === 'campaign') {
    return { ok: false, reason: 'campaign' };
  }
  if (u.type === 'conquer') {
    const trophy = Object.values(TROPHY_DEFS).find((t) => t.unlocks === id);
    const kind = trophy ? trophyKind(trophy) : null;
    const n = kind ? (profile?.cleanEscapes?.[kind] ?? 0) : 0;
    if (n >= 10) return { ok: true, cost: 0 };
    return { ok: false, reason: 'conquer', need: trophy?.monster ?? id, progress: n, of: 10 };
  }
  return { ok: false, reason: 'locked' };
}

function trophyKind(def) {
  return TROPHY_KIND[def.id] ?? def.id.replace(/^trophy_/, '');
}

/** Game monster ids for each trophy. */
export const TROPHY_KIND = {
  trophy_watcher: 'watcher', trophy_still_one: 'still', trophy_hollow: 'hollow', trophy_crawler: 'crawler',
  trophy_mimic: 'mimic', trophy_tally: 'twins', trophy_moth: 'moth', trophy_lullaby: 'lullaby',
  trophy_taxidermist: 'taxidermist', trophy_grinner: 'grinner', trophy_mourner: 'mourner', trophy_cold_one: 'lantern',
  trophy_wraith: 'wraith', trophy_inquisitor: 'inquisitor', trophy_sleeper: 'sleeper', trophy_rot: 'rot',
  trophy_wendigo: 'wendigo', trophy_black_shuck: 'understudy', trophy_gashadokuro: 'gashadokuro', trophy_echo: 'echo',
  trophy_hunger: 'hunger', trophy_faceless: 'faceless', trophy_tenant: 'warden', trophy_collector: 'collector',
  trophy_hostess: 'hostess', trophy_hush: 'hush', trophy_second_shadow: 'shadow', trophy_puppeteer: 'puppeteer',
  trophy_swarm: 'swarm', trophy_caller: 'caller', trophy_reflection: 'reflection', trophy_illusioner: 'illusioner',
  trophy_krasue: 'krasue', trophy_la_llorona: 'llorona', trophy_kuchisake_onna: 'kuchisake', trophy_domovoi: 'domovoi',
  trophy_hungry_ghost: 'hungryghost', trophy_banshee: 'banshee', trophy_jorogumo: 'jorogumo', trophy_kappa: 'kappa',
};

export const KIND_TO_TROPHY = Object.fromEntries(Object.entries(TROPHY_KIND).map(([id, k]) => [k, id]));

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
  return resolveBlocks(out);
}

function resolveBlocks(look) {
  const worn = COSMETIC_SLOTS.map((s) => COSMETICS[look[s]]).filter(Boolean);
  for (const spec of worn) {
    for (const slot of spec.blocks_slots ?? []) {
      if (look[slot] && look[slot] !== DEFAULT_COSMETICS[slot]) look[slot] = DEFAULT_COSMETICS[slot];
    }
    for (const id of spec.blocks ?? []) {
      const other = COSMETICS[id];
      if (other && look[other.slot] === id) look[other.slot] = DEFAULT_COSMETICS[other.slot];
    }
  }
  return look;
}

export function cosmeticConflicts(look, nextId) {
  const spec = COSMETICS[nextId];
  if (!spec) return [];
  const hits = [];
  for (const slot of spec.blocks_slots ?? []) {
    if (look[slot] && look[slot] !== DEFAULT_COSMETICS[slot]) hits.push(look[slot]);
  }
  for (const id of spec.blocks ?? []) {
    const other = COSMETICS[id];
    if (other && look[other.slot] === id) hits.push(id);
  }
  return hits;
}

export function cleanUnlockedCosmetics(list) {
  const out = [];
  const seen = new Set();
  for (const id of Array.isArray(list) ? list : []) {
    if (!COSMETIC_ID_SET.has(id) || seen.has(id) || isFreeCosmetic(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 200) break;
  }
  return out;
}

export function clampEquippedCosmetics(profile, equipped) {
  const next = cleanEquippedCosmetics(equipped);
  const snap = { ...profile, level: profile?.level ?? 1 };
  for (const slot of COSMETIC_SLOTS) {
    const id = next[slot];
    const check = cosmeticUnlockOk(snap, id, { unlockAll: maxedProfileEnabled() });
    if (!check.ok && !isFreeCosmetic(id)) next[slot] = DEFAULT_COSMETICS[slot];
  }
  return next;
}

export function defaultColorForSlot(equipped, slot) {
  const look = cleanEquippedCosmetics(equipped);
  const spec = COSMETICS[look[slot]];
  if (spec?.tint != null) return spec.tint;
  const first = spec?.presets ? Object.values(spec.presets)[0] : null;
  const parsed = parseColor(first);
  return parsed != null ? parsed : 0x888888;
}

function parseColor(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 0xffffff) return Math.floor(value);
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) return parseInt(value.trim().slice(1), 16);
  return null;
}

export function colorToHex(n) {
  return '#' + (Number(n) >>> 0).toString(16).padStart(6, '0').slice(-6);
}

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

export { catalog as COSMETICS_CATALOG };
