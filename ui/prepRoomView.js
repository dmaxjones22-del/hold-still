/**
 * Prep Room layout. Systems contract: docs/prep-room.md.
 * Install as ui/prepRoomView.js together with ui/prepRoom.css.
 * Systems remain in src/cosmetics.js, src/prepRoom.js, src/cosmeticView.js and HoldStillUI.
 */
import { PERKS, CHARMS, ico, esc, clock } from './catalog.js';
import { COSMETIC_SLOTS, COSMETICS, COLOR_SLOTS, SLOT_NAMES as COS_SLOT_NAMES, cosmeticsForSlot, colorToHex, defaultColorForSlot, TROPHY_DEFS, unbrokenWinLevel, cleanEquippedCosmetics } from '../src/cosmetics.js';
import { CHAIN_PLACES, cleanHungTrophies, ownedTrophyIds, trophyProgress } from '../src/trophies.js';
import { CHALLENGE_LIST } from '../src/progression/challenges.js';
import { SHOP_ITEMS, LEVEL_UNLOCKS, MAX_LEVEL, PERK_SLOT_UNLOCK_LEVELS } from '../src/progression/config.js';
import { perkUnlockSpec, loadoutSlotCount } from '../src/progression/purchases.js';

// Load inside the game's shadow root without requiring a change to ui/index.js.
function loadStyles() {
  if (typeof document === 'undefined') return '';
  const href = new URL('./prepRoom.css', import.meta.url).href;
  const root = document.getElementById('hold-still-ui')?.shadowRoot ?? globalThis.holdStillUI?.root;
  if (root) {
    if (!root.querySelector('link[data-hpr-style]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.setAttribute('data-hpr-style', '');
      root.append(link);
    }
    return '';
  }
  return '<link rel="stylesheet" data-hpr-style href="' + esc(href) + '">';
}

const btn = (action, label, cls = '', extra = '') =>
  '<button type="button" class="btn ' + cls + '" data-action="' + action + '" ' + extra + '>' + label + '</button>';

const TABS = [
  ['perks', 'Perks'],
  ['charms', 'Charms'],
  ['stash', 'Item Loadout'],
  ['challenges', 'Progress'],
  ['look', 'Appearance'],
  ['trophies', 'Trophies'],
];
const SLOT_NAMES = { ...COS_SLOT_NAMES };
const JACKET_COLORS = { jacket_navy: '#778da8', jacket_grey: '#95948e', jacket_olive: '#747d56', jacket_rust: '#bd7146' };

// Presentation-only icons. Replace these stand-ins with final artwork.
const PATHS = {
  perks: '<path d="M12 3l8 9-8 9-8-9z"/><path d="M12 8v8M8 12h8"/>',
  unknown: '<path d="M8 3c0 5 8 5 8 0h3c0 7-7 9-7 9s-7-2-7-9z"/><circle cx="12" cy="17" r="5"/>',
  rabbitsFoot: '<path d="M14 3c3 0 4 3 2 6l-3 5c2 4-1 7-5 7-4 0-5-4-2-7l3-3 1-5c0-2 2-3 4-3z"/><path d="M8 17l3 1"/>',
  owlFeather: '<path d="M20 3C10 3 5 9 6 17c8 2 14-5 14-14z"/><path d="M4 21L16 8M8 13h6M11 9l1 7"/>',
  driedLavender: '<path d="M12 21v-7M12 15L7 5M12 15l5-10M12 14V3"/><path d="M5 6l4-2M6 10l3-2M15 4l4 2M15 8l3 2M10 5h4M10 9h4M9 17h6"/>',
  crackedLens: '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M10 3l-2 6 4 2-3 6"/>',
  emberStone: '<path d="M7 4l10-1 4 9-5 9-10-2-3-8z"/><path d="M12 8c3 4 4 5 2 8-2 2-5 0-4-3z"/>',
  leadCoin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 9v6"/>',
  veiledLocket: '<path d="M6 2l6 8 6-8"/><path d="M12 10l6 5-6 7-6-7z"/><circle cx="12" cy="15" r="1.5"/>',
  duskCloak: '<path d="M9 3h6l2 5 4 13-5-2-4 2-4-2-5 2 4-13z"/><path d="M9 3c0 6 6 6 6 0"/>',
  lastBreath: '<path d="M9 3h6v4l3 4v8l-2 2H8l-2-2v-8l3-4z"/><path d="M10 15c0-4 5-2 3-5"/>',
  item: '<path d="M4 8l8-4 8 4v10l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v10"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="1"/><path d="M8 10V7a4 4 0 018 0v3"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-3c0-4 3-6 8-6s8 2 8 6v3"/>',
};
function glyph(name) {
  return '<svg class="hpr-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATHS[name] ?? PATHS.perks) + '</svg>';
}

// Neutral presentation order; never sort charms by hidden spawn data.
const UNKNOWN_INDEX = CHARMS.map((_, i) => i);
function orderedCharms(owned) {
  const found = CHARMS.filter(c => owned.has(c.id)).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return { found, missing: UNKNOWN_INDEX.length - found.length };
}
const asSet = value => value instanceof Set ? value : new Set(value ?? []);
const hex = n => '#' + Number(n).toString(16).padStart(6, '0');

function panelNav(active) {
  return '<nav class="prep-panels hpr-nav" aria-label="Prep Room panels">' +
    '<button type="button" data-prep-panel="overview" class="' + (active === 'overview' ? 'active' : '') + '" aria-pressed="' + (active === 'overview') + '">Overview</button>' +
    TABS.map(([id, label]) =>
      '<button type="button" data-prep-panel="' + id + '" class="' + (active === id ? 'active' : '') + '" aria-pressed="' + (active === id) + '">' + label + '</button>',
    ).join('') + '</nav>';
}

function xpBar(s) {
  
  const pct = s.level >= MAX_LEVEL ? 100 : s.xpToNext > 0 ? Math.max(0, Math.min(100, (s.xpIntoLevel / s.xpToNext) * 100)) : 0;
  const label = s.level >= MAX_LEVEL ? 'Max level' : (s.xpIntoLevel ?? 0) + ' / ' + (s.xpToNext ?? 0) + ' XP';
  return '<div class="hpr-xp"><div class="hpr-bar" role="progressbar" aria-label="Experience" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><i style="width:' + Math.round(pct) + '%"></i></div><small>' + esc(label) + '</small></div>';
}

function head(index, title, meta = '', close = false) {
  return '<div class="hpr-head"><h3><span class="hpr-num">' + index + '</span>' + esc(title) + '</h3><div class="hpr-head-end">' +
    (meta ? '<span class="hpr-meta">' + esc(meta) + '</span>' : '') +
    (close ? '<button type="button" class="hpr-close" data-prep-panel="overview" aria-label="Close ' + esc(title) + '">×</button>' : '') +
    '</div></div>';
}

function cosmeticColor(c) {
  if (JACKET_COLORS[c.id]) return JACKET_COLORS[c.id];
  if (c.tint != null) return hex(c.tint);
  if (c.color != null) return hex(c.color);
  return '';
}

function cosmeticStatus(c, u) {
  if (u.owned || (u.ok && c.unlock?.type !== 'marks')) return c.unlock?.type === 'free' ? 'Free' : 'Unlocked';
  const unlock = c.unlock ?? {};
  if (unlock.type === 'marks') return unlock.marks + ' Marks' + (unlock.level > 1 ? ' · Lv ' + unlock.level : '');
  if (unlock.type === 'level') return 'Level ' + unlock.level;
  if (unlock.type === 'challenge') return CHALLENGE_LIST.find(ch => ch.id === unlock.id)?.label ?? 'Challenge';
  if (unlock.type === 'conquer') {
    const n = u.progress ?? 0;
    return n >= 10 ? 'Conquered · Clean escapes: ' + n : 'Clean escapes: ' + n + ' / 10 to conquer';
  }
  return 'Free';
}

// Remember only the visible appearance category across re-renders.
let appearanceSlot = 'jacket';
function pixelImg(src, alt, cls) {
  return '<img class="' + cls + '" src="' + src + '" alt="' + esc(alt) + '" style="image-rendering:pixelated">';
}

function campaignHonorHtml(s) {
  const badges = s.campaignRewards?.badges ?? [];
  const title = s.campaignRewards?.title === 'Survivor'
    ? pixelImg('/assets/models/cosmetics/campaign/titles/survivor_profile_2x.png', 'Survivor', 'campaign-title')
    : '';
  const badgeHtml = badges.map((id) => {
    const coop = id === 'campaign_coop';
    const file = coop ? 'campaign_coop_128.png' : 'campaign_128.png';
    return pixelImg('/assets/models/cosmetics/campaign/badges/' + file, coop ? 'Campaign Co-op' : 'Campaign Solo', 'campaign-badge');
  }).join('');
  const gauntlet = s.gauntlet?.title ? '<p class="hpr-note">Title: ' + esc(s.gauntlet.title) + '</p>' : '';
  if (!title && !badgeHtml && !gauntlet) return '';
  return '<div class="campaign-honors">' + title + badgeHtml + '</div>' + gauntlet;
}

function lookPanel(vm) {
  const equipped = vm.equipped ?? {};
  const preview = vm.preview ?? {};
  const dyes = vm.colors ?? {};
  const unlocks = vm.unlocks ?? {};
  const slots = COSMETIC_SLOTS;
  if (!slots.includes(appearanceSlot)) appearanceSlot = slots[0];
  const shown = slot => preview[slot] ?? equipped[slot];
  const cat = slot => '<button type="button" class="hpr-cat ' + (slot === appearanceSlot ? 'active' : '') + '" data-hpr-category="' + slot + '" aria-pressed="' + (slot === appearanceSlot) + '"><span>' +
    esc(SLOT_NAMES[slot] ?? slot) + '</span><small>' + esc(COSMETICS[shown(slot)]?.name ?? '') + '</small></button>';
  // Always rendered (hidden for glasses) so switching category can retarget it without a re-render.
  const pickerSlot = COLOR_SLOTS.includes(appearanceSlot) ? appearanceSlot : 'jacket';
  const picker = '<label class="hpr-color"' + (pickerSlot === appearanceSlot ? '' : ' hidden') + '><span>Color</span><input type="color" data-color-slot="' + pickerSlot + '" value="' +
    esc(colorToHex(dyes[pickerSlot] ?? 0x888888)) + '" aria-label="Color for ' + esc(SLOT_NAMES[pickerSlot] ?? pickerSlot) + '"></label>';
  return '<div class="hpr-cats" aria-label="Appearance categories" role="group">' +
    ['head', 'hair', 'face', 'jacket', 'pants', 'shoes', 'gloves'].filter(s => slots.includes(s)).map(cat).join('') +
    '<div class="hpr-cat-label">Accessories</div>' +
    ['hat', 'glasses', 'backpack', 'neck', 'cloak', 'chest', 'shoulder', 'arm', 'torch'].filter(s => slots.includes(s)).map(cat).join('') + '</div>' +
    '<div class="hpr-looks">' + picker + slots.map(slot => {
      const options = cosmeticsForSlot(slot, { wins: unbrokenWinLevel(vm.snap) }).map(c => {
        const equippedHere = equipped[slot] === c.id;
        const on = shown(slot) === c.id;
        const u = unlocks[c.id] ?? { ok: false };
        const locked = !u.ok && !u.owned;
        const buy = !u.owned && c.unlock?.type === 'marks' && u.ok;
        const color = cosmeticColor(c);
        const state = equippedHere ? 'Equipped' : (on && locked ? 'Preview' : '');
        return '<label class="prep-opt hpr-option ' + (on ? 'on' : '') + (locked ? ' locked' : '') + (buy ? ' buy' : '') + '">' +
          '<input type="radio" name="cos-' + esc(slot) + '" data-cosmetic="' + esc(c.id) + '" ' + (on ? 'checked' : '') + '>' +
          '<span class="hpr-swatch" aria-hidden="true"' + (color ? ' style="background:' + color + '"' : '') + '>' + (color ? '' : glyph('person')) + '</span>' +
          '<span class="hpr-option-text"><b>' + esc(c.name) + '</b><small>' + (locked ? glyph('lock') : '') +
          esc(buy ? 'Buy and equip · ' + cosmeticStatus(c, u) : locked ? 'Preview · ' + cosmeticStatus(c, u) : cosmeticStatus(c, u)) + '</small></span>' +
          (state ? '<span class="hpr-state">' + state + '</span>' : '') + '</label>';
      }).join('');
      return '<fieldset class="prep-slot hpr-fieldset" data-hpr-group="' + slot + '"' + '><legend>' + esc(SLOT_NAMES[slot] ?? slot) + '</legend>' + options + '</fieldset>';
    }).join('') + '</div>';
}

function perkSlots(vm) {
  const active = vm.soloPerks ?? [];
  const unlocks = vm.perkSlotUnlocks ?? PERK_SLOT_UNLOCK_LEVELS;
  const limit = vm.perkLimit ?? 1;
  return '<div class="hpr-slots">' + unlocks.map((need, i) => {
    const open = i < limit;
    const p = open ? PERKS.find(x => x.id === active[i]) : null;
    if (!open) {
      return '<div class="hpr-slot locked">' + glyph('lock') + '<div><span class="hpr-meta">Perk slot ' + (i + 1) + '</span><b>Unlocks at level ' + need + '</b></div></div>';
    }
    const target = vm.slotTarget?.kind === 'perks' && vm.slotTarget.index === i;
    return '<div class="hpr-slot-wrap"><button type="button" class="hpr-slot hpr-slot-btn ' + (p ? 'filled' : '') + (target ? ' target' : '') + '" data-prep-slot="perks:' + i + '" aria-label="' +
      esc((p ? 'Swap ' + p.name + ' in' : 'Choose a perk for') + ' solo perk slot ' + (i + 1)) + '"><span class="hpr-meta">Solo perk ' + (i + 1) + '</span><b>' + esc(p?.name ?? 'Empty') + '</b></button>' +
      (p ? '<button type="button" class="hpr-remove" data-perk-remove="' + esc(p.id) + '" aria-label="Remove ' + esc(p.name) + '">Remove</button>' : '') + '</div>';
  }).join('') + '</div>';
}

function perkPanel(vm) {
  const unlocked = asSet(vm.unlockedPerks);
  const active = vm.soloPerks ?? [];
  const unlocks = vm.perkSlotUnlocks ?? PERK_SLOT_UNLOCK_LEVELS;
  const limit = vm.perkLimit ?? 1;
  const full = active.length >= limit;
  return perkSlots(vm) +
  '<p class="hpr-note">' + slotHint(vm, 'perks', 'perk') + 'Every perk has a downside. In co-op, choose one unique perk for the team in the lobby.</p>' +
  '<div class="hpr-grid hpr-perk-grid">' + PERKS.map(p => {
    const owned = unlocked.has(p.id);
    const on = active.includes(p.id);
    const spec = perkUnlockSpec(p.id);
    // With a slot chosen, a full loadout no longer blocks: the pick replaces that slot.
    const targeted = vm.slotTarget?.kind === 'perks';
    const blocked = owned && !on && full && !targeted;
    return '<article class="hpr-card ' + (on ? 'equipped' : '') + (owned ? '' : ' locked') + (blocked ? ' blocked' : '') + '">' +
      '<button type="button" class="hpr-card-main" data-perk="' + esc(p.id) + '" ' + (owned ? '' : 'disabled') + ' aria-pressed="' + on + '" ' +
      (blocked ? 'aria-disabled="true" title="Remove an equipped perk before choosing another"' : '') + '>' +
      '<span class="hpr-card-title">' + glyph('perks') + '<b>' + esc(p.name) + '</b><span class="hpr-state">' + (on ? '✓ Equipped' : owned ? (targeted && full ? 'Swap in' : 'Equip') : 'Locked') + '</span></span>' +
      '<span class="hpr-up"><span aria-label="Upside">+</span> ' + esc(p.upside) + '</span>' +
      '<span class="hpr-down"><span aria-label="Downside">−</span> ' + esc(p.downside) + '</span></button>' +
      (owned ? '' : '<button type="button" class="hpr-buy" data-buy-perk="' + esc(p.id) + '" ' +
        ((vm.snap.level < (spec?.level ?? 1) || vm.snap.marks < (spec?.marks ?? 0)) ? 'disabled' : '') + '>Unlock · ' +
        esc(spec?.marks ?? '—') + ' Marks · Lv ' + esc(spec?.level ?? '—') + '</button>') +
      '</article>';
  }).join('') + '</div>';
}

function slotHint(vm, kind, noun) {
  const t = vm.slotTarget;
  if (t?.kind === kind) return 'Pick ' + (/^[aeiou]/.test(noun) ? 'an ' : 'a ') + noun + ' for slot ' + (t.index + 1) + '. It replaces whatever is in that slot. ';
  return 'Click a slot to choose or swap its ' + noun + '. ';
}

function charmSlots(vm, interactive = false) {
  const equipped = vm.equippedCharms ?? [];
  const count = vm.charmSlots ?? 1;
  return [0, 1].map(i => {
    const c = CHARMS.find(x => x.id === equipped[i]);
    if (i >= count) return '<div class="hpr-slot locked">' + glyph('lock') + '<div><span class="hpr-meta">Charm slot 2</span><b>Unlocks at level 15</b></div></div>';
    const target = vm.slotTarget?.kind === 'charms' && vm.slotTarget.index === i;
    return '<div class="hpr-slot-wrap"><button type="button" class="hpr-slot hpr-slot-btn ' + (c ? 'filled' : '') + (target ? ' target' : '') + '" data-prep-slot="charms:' + i + '" aria-label="' +
      esc((c ? 'Swap ' + c.name + ' in' : 'Choose a charm for') + ' charm slot ' + (i + 1)) + '">' + (c ? glyph(c.id) : '') +
      '<div><span class="hpr-meta">Charm slot ' + (i + 1) + '</span><b>' + esc(c?.name ?? 'Empty') + '</b></div></button>' +
      (interactive && c ? '<button type="button" class="hpr-remove" data-charm="' + esc(c.id) + '" aria-label="Unequip ' + esc(c.name) + '">Remove</button>' : '') + '</div>';
  }).join('');
}

function charmPanel(vm) {
  const owned = asSet(vm.ownedCharms);
  const equipped = vm.equippedCharms ?? [];
  const { found, missing } = orderedCharms(owned);
  const full = equipped.length >= (vm.charmSlots ?? 1);
  return '<div class="hpr-slots">' + charmSlots(vm, true) + '</div>' +
    '<p class="hpr-note">Passive, with no downside. Find charms hidden in matches and escape to keep them. ' + slotHint(vm, 'charms', 'charm') + '</p>' +
    '<div class="hpr-grid hpr-charm-grid">' + found.map(c => {
      const on = equipped.includes(c.id);
      const targeted = vm.slotTarget?.kind === 'charms';
      const blocked = full && !on && !targeted;
      return '<button type="button" class="hpr-card hpr-charm ' + (on ? 'equipped' : '') + (blocked ? ' blocked' : '') + '" data-charm="' + esc(c.id) + '" aria-pressed="' + on + '"' +
        (blocked ? ' aria-disabled="true" title="Remove an equipped charm before choosing another"' : '') + '>' +
        glyph(c.id) + '<b>' + esc(c.name) + '</b><small>' + esc(c.blurb) + '</small><span class="hpr-state">' + (on ? '✓ Equipped' : blocked ? 'Slots full' : targeted && full ? 'Swap in' : 'Equip') + '</span></button>';
    }).join('') +
    Array.from({ length: missing }, () => '<div class="hpr-card hpr-charm hpr-unknown" aria-label="Unknown charm">' + glyph('unknown') + '<b>Unknown charm</b><small>Hidden in matches</small></div>').join('') +
    '</div>';
}

function loadoutSlots(vm) {
  const s = vm.snap;
  const loadout = vm.equippedLoadout ?? s.equippedLoadout ?? [];
  const count = loadoutSlotCount(s.level);
  const label = id => vm.itemLabel ? vm.itemLabel(id) : id;
  return '<div class="hpr-slots">' + [0, 1].map(i => {
    if (i >= count) return '<div class="hpr-slot locked">' + glyph('lock') + '<div><span class="hpr-meta">Starting slot 2</span><b>Unlocks at level 10</b></div></div>';
    const id = loadout[i];
    const target = vm.slotTarget?.kind === 'stash' && vm.slotTarget.index === i;
    return '<div class="hpr-slot-wrap"><button type="button" class="hpr-slot hpr-slot-btn ' + (id ? 'filled' : '') + (target ? ' target' : '') + '" data-prep-slot="stash:' + i + '" aria-label="' +
      esc((id ? 'Swap ' + label(id) + ' in' : 'Choose an item for') + ' starting slot ' + (i + 1)) + '">' + (id ? '<span class="hpr-item-icon">' + (ico(id) || glyph('item')) + '</span>' : '') +
      '<div><span class="hpr-meta">Starting slot ' + (i + 1) + '</span><b>' + esc(id ? label(id) : 'Empty') + '</b></div></button>' +
      (id ? '<button type="button" class="hpr-remove" data-loadout-remove="' + i + '" aria-label="Remove ' + esc(label(id)) + ' from starting slot ' + (i + 1) + '">Remove</button>' : '') + '</div>';
  }).join('') + '</div>';
}

function stashPanel(vm) {
  const s = vm.snap;
  const stash = s.stash ?? {};
  const equipped = vm.equippedLoadout ?? s.equippedLoadout ?? [];
  return '<div class="hpr-subhead"><h4>Starting loadout</h4></div>' + loadoutSlots(vm) +
    '<p class="hpr-note">Starting items spawn in your inventory when a run starts and are taken from your stash. ' + slotHint(vm, 'stash', 'item') + '</p>' +
    '<div class="hpr-subhead"><h4>Item stash</h4><span class="hpr-meta">' + esc(s.marks ?? 0) + ' Marks</span></div>' +
    '<div class="hpr-grid hpr-stash-grid">' + Object.entries(SHOP_ITEMS).map(([id, spec]) => {
      const count = stash[id] ?? 0;
      const label = vm.itemLabel ? vm.itemLabel(id) : id;
      const low = s.level < spec.level;
      return '<div class="shop-row hpr-item ' + (equipped.includes(id) ? 'equipped ' : '') + (low ? 'locked' : '') + '">' +
        '<span class="hpr-item-icon">' + (ico(id) || glyph('item')) + '</span>' +
        '<div class="hpr-item-text"><b>' + esc(label) + '</b><small>' + esc(count) + ' in stash' + (equipped.includes(id) ? ' · ✓ Equipped' : '') + '</small></div>' +
        '<button type="button" class="hpr-buy hpr-equip" data-loadout-item="' + esc(id) + '" aria-label="' + esc((equipped.includes(id) ? 'Remove ' + label + ' from' : 'Equip ' + label + ' in') + ' starting loadout') + '"' +
        (count > 0 || equipped.includes(id) ? '' : ' disabled') + '>' + (equipped.includes(id) ? 'Remove' : 'Equip') + '</button>' +
        '<button type="button" class="hpr-buy" data-buy-item="' + esc(id) + '" aria-label="' + esc((low ? 'Locked: ' : 'Buy ') + label + (low ? ', level ' + spec.level : ', ' + spec.marks + ' Marks')) + '"' +
        (low || s.marks < spec.marks ? ' disabled' : '') + '>' + (low ? 'Lv ' + spec.level : esc(spec.marks) + ' Marks') + '</button></div>';
    }).join('') + '</div>';
}

function challengeRows(s, limit = 0) {
  const done = new Set(s.completedChallenges ?? []);
  const list = [...CHALLENGE_LIST].sort((a, b) => Number(done.has(a.id)) - Number(done.has(b.id)));
  return (limit ? list.slice(0, limit) : list).map(ch => {
    const complete = done.has(ch.id);
    const progress = ch.need ? Math.min(ch.need, s.stats?.teammatesRevived ?? 0) : null;
    const reward = Object.values(COSMETICS).filter(c => c.unlock?.type === 'challenge' && c.unlock.id === ch.id).map(c => c.name).join(', ');
    return '<div class="hpr-challenge ' + (complete ? 'done' : '') + '"><div><b>' + esc(ch.label) + '</b>' +
      ((progress !== null || reward) ? '<small>' + esc([progress !== null ? progress + ' / ' + ch.need : '', reward ? 'Unlocks ' + reward : ''].filter(Boolean).join(' · ')) + '</small>' : '') +
      '</div><span class="hpr-reward">' + (complete ? '✓ Done' : '+' + esc(ch.marks) + ' Marks') + '</span></div>';
  }).join('');
}

function challengePanel(vm) {
  const s = vm.snap;
  const done = (s.completedChallenges ?? []).length;
  const next = Object.keys(LEVEL_UNLOCKS).map(Number).filter(l => l > s.level).sort((a, b) => a - b).slice(0, 4);
  return '<div class="hpr-progress-top"><div><span class="hpr-meta">Level</span><div class="hpr-big">' + esc(s.level) + '<small> / ' + MAX_LEVEL + '</small></div>' + xpBar(s) + '</div>' +
    '<div><span class="hpr-meta">Currency</span><div class="hpr-big">' + esc(s.marks ?? 0) + '<small> Marks</small></div></div></div>' +
    (next.length ? '<div class="hpr-subhead"><h4>Upcoming unlocks</h4></div><div class="hpr-unlocks">' + next.map(l =>
      '<div><span class="hpr-num">Lv ' + l + '</span><span>' + esc(LEVEL_UNLOCKS[l].join(' · ')) + '</span></div>').join('') + '</div>' : '') +
    '<div class="hpr-subhead"><h4>One-time challenges</h4><span class="hpr-meta">' + done + ' / ' + CHALLENGE_LIST.length + '</span></div>' +
    challengeRows(s);
}

function summaryPanel(id, index, title, meta, body, open = true) {
  return '<section class="hpr-panel hpr-summary hpr-' + id + '" aria-label="' + esc(title) + '">' +
    head(index, title, meta) + '<div class="hpr-summary-body">' + body + '</div>' +
    (open ? '<button type="button" class="hpr-open" data-prep-panel="' + id + '">Open ' + esc(title) + '<span aria-hidden="true">→</span></button>' : '') + '</section>';
}
function line(icon, title, detail = '', cls = '') {
  return '<div class="hpr-line ' + cls + '">' + glyph(icon) + '<div><b>' + esc(title) + '</b>' + (detail ? '<small>' + detail + '</small>' : '') + '</div></div>';
}

function overview(vm) {
  const s = vm.snap;
  const perks = (vm.soloPerks ?? []).map(id => PERKS.find(p => p.id === id)).filter(Boolean);
  const stash = Object.entries(s.stash ?? {}).filter(([, n]) => n > 0);
  const owned = asSet(vm.ownedCharms);
  const done = (s.completedChallenges ?? []).length;
  return '<div class="hpr-overview">' +
    summaryPanel('perks', '01', 'Perks', perks.length + ' / ' + (vm.perkLimit ?? 1),
      '<div class="hpr-slots hpr-slots-stack">' + perkSlots(vm) + '</div>', false) +
    summaryPanel('charms', '02', 'Charms', owned.size + ' / ' + CHARMS.length + ' found', '<div class="hpr-stack">' + charmSlots(vm, true) + '</div>', false) +
    summaryPanel('stash', '03', 'Item Loadout', stash.reduce((n, [, v]) => n + Number(v), 0) + ' in stash',
      loadoutSlots(vm), false) +
    summaryPanel('challenges', '04', 'Progress', done + ' / ' + CHALLENGE_LIST.length + ' challenges',
      '<div class="hpr-level-row"><b>Level ' + esc(s.level) + '</b><span>' + esc(s.marks ?? 0) + ' Marks</span></div>' + xpBar(s) + challengeRows(s, 2)) +
    '</div>';
}

function trophyPanel(vm) {
  const hung = cleanHungTrophies(vm.hungTrophies);
  const owned = ownedTrophyIds(vm.snap);
  const pick = vm.trophyPick ?? '';
  const ownedHtml = owned.map((id) => {
    const def = TROPHY_DEFS[id];
    const p = trophyProgress(vm.snap, id);
    const worn = Object.values(hung).some((row) => row.includes(id));
    return '<button type="button" class="prep-opt hpr-option ' + (pick === id ? 'on' : '') + '" data-trophy-pick="' + esc(id) + '"><b>' +
      esc(def?.monster ?? id) + '</b><small>Clean escapes: ' + p.n +
      (p.conquered ? ' (conquered)' : ' (beaten)') + (worn ? ' · hung' : '') + '</small></button>';
  }).join('') || '<p class="hpr-note">Earn a clean escape to take a beaten trophy.</p>';
  const chain = (place, label) => {
    const cap = CHAIN_PLACES[place].cap;
    const hooks = hung[place].map((id, i) => {
      const empty = !id;
      return '<button type="button" class="hpr-hook' + (empty ? '' : ' filled') + '" data-trophy-hook="' + place + ':' + i + '">' +
        (empty ? (i + 1) : esc(TROPHY_DEFS[id]?.monster ?? id)) + '</button>';
    }).join('');
    return '<fieldset class="prep-slot"><legend>' + esc(label) + ' (' + hung[place].filter(Boolean).length + '/' + cap + ')</legend>' + hooks + '</fieldset>';
  };
  return '<p class="hpr-note">Hang owned trophies on a chain. Empty chains stay hidden on your survivor. Pick a trophy, then a hook.</p>' +
    '<div class="hpr-owned">' + ownedHtml + '</div>' +
    chain('neck', 'Neck') + chain('arm', 'Left arm') + chain('waist', 'Waist');
}

export function renderPrepRoom(vm) {
  // Preserve compatibility with callers that omit panel: the original default was Appearance.
  const known = ['overview', 'look', 'perks', 'charms', 'stash', 'challenges', 'trophies'];
  const active = known.includes(vm.panel) ? vm.panel : 'challenges';
  const s = { ...vm.snap };
  vm = { ...vm, snap: s };
  const isOverview = active === 'overview';
  const content = active === 'look' ? lookPanel(vm)
    : active === 'perks' ? perkPanel(vm)
    : active === 'charms' ? charmPanel(vm)
    : active === 'stash' ? stashPanel(vm)
    : active === 'challenges' ? challengePanel(vm)
    : active === 'trophies' ? trophyPanel(vm) : '';
  const tabIndex = TABS.findIndex(t => t[0] === active);
  const title = TABS[tabIndex]?.[1] ?? '';
  const side = active === 'stash' || active === 'challenges' ? 'right' : 'left';

  let body = '';
  if (active === 'look') {
    // The category rail and option panel are separated visually by CSS grid.
    body = '<div class="hpr-look" data-prep-body>' + content + '</div>';
  } else if (!isOverview) {
    body = '<section class="hpr-panel hpr-active hpr-active-' + side + '" aria-label="' + esc(title) + '">' +
      head(String(tabIndex + 1).padStart(2, '0'), title,
        active === 'perks' ? PERKS.length + ' perks' : active === 'charms' ? asSet(vm.ownedCharms).size + ' / ' + CHARMS.length + ' found' : '', true) +
      '<div class="hpr-body" data-prep-body>' + content + '</div></section>';
  }

  return loadStyles() + '<div class="content hpr" data-prep-root data-hpr-panel="' + active + '">' +
    '<div class="hpr-stage-wrap"><div data-prep-stage class="prep-stage hpr-stage" role="img" aria-label="Survivor preview"></div>' +
    '<p class="hpr-drag">Drag to rotate</p>' +
    (isOverview ? '<button type="button" class="btn hpr-customize" data-prep-panel="look">Customize appearance</button>' : '') + '</div>' +
    '<div class="hpr-top"><div class="hpr-title"><span class="hpr-brand">HOLD STILL</span><h2>Prep Room</h2></div>' +
    '<div class="hpr-top-end"><span class="hpr-meta">Lv ' + esc(s.level) + '</span><span class="hpr-marks">' + esc(s.marks ?? 0) + ' Marks</span>' +
    btn('credits', 'Profile', 'ghost small') + btn('back', 'Back', 'ghost small') + '</div></div>' +
    (isOverview ? overview(vm) : body) +
    '<div class="hpr-bottom">' + panelNav(active) + '<div class="hpr-go">' +
    btn('solo', 'Play solo', 'ghost small') + btn('coop', 'Play co-op', 'primary small') + '</div></div></div>';
}

/**
 * Existing call: renderLobbyPreviewSlot().
 * Optional players: [{ name, ready, isHost, isLocal, connecting, perkName, charmIds }].
 */
export function renderLobbyPreviewSlot(players) {
  const list = Array.isArray(players) ? players.slice(0, 4) : null;
  const rows = list ? '<ul class="hpr-lobby-status">' + list.map(p => {
    const state = p.connecting ? 'Reconnecting' : p.ready ? '✓ Ready' : 'Not ready';
    return '<li class="' + (p.ready && !p.connecting ? 'ready' : 'waiting') + '"><b>' + esc(p.name) + '</b><small>' +
      esc([p.isHost ? 'Host' : '', p.isLocal ? 'You' : '', p.perkName ?? ''].filter(Boolean).join(' · ')) + '</small><span>' + state + '</span></li>';
  }).join('') + Array.from({ length: 4 - list.length }, () => '<li class="empty"><span>Waiting for a survivor…</span></li>').join('') + '</ul>' : '';
  return loadStyles() + '<div class="lobby-preview-wrap hpr-lobby"><div data-lobby-stage class="lobby-stage" role="img" aria-label="Team survivors"></div>' + rows + '</div>';
}

/** Credits block reused at the bottom of Profile. */
export function renderCreditsBlock({ sourceUrl, logoHtml, markHtml }) {
  return '<div class="credits-logo">' + (markHtml ?? '') + (logoHtml ?? '') + '</div>' +
    '<p class="lede">Something down here is blind, and it is listening.</p>' +
    '<div class="credits-grid">' +
    '<div><span class="eyebrow">Game</span><b>Hold Still</b><p>A first-person browser horror game.</p></div>' +
    (sourceUrl ? '<div><span class="eyebrow">Source</span><b><a href="' + esc(sourceUrl) + '" target="_blank" rel="noopener noreferrer">Source on GitHub</a></b><p>Released under the ISC License.</p></div>' : '') +
    '<div><span class="eyebrow">3D engine</span><b>Three.js</b><p>Real-time rendering in the browser.</p></div>' +
    '<div><span class="eyebrow">Networking</span><b>Node.js &amp; ws</b><p>Online co-op for 2–4 survivors.</p></div>' +
    '<div><span class="eyebrow">Sound</span><b>Procedural Web Audio</b><p>Sounds synthesized by the game.</p></div>' +
    '<div><span class="eyebrow">Typography</span><b>Barlow &amp; IBM Plex Mono</b><p>SIL Open Font License.</p></div>' +
    '</div>';
}


function profileBadges(s) {
  const badges = [];
  for (const id of s.completedChapters ?? []) badges.push('Chapter ' + id + ' cleared');
  if (s.gauntlet?.conqueror) badges.push('Gauntlet Conqueror');
  const best = s.gauntlet?.bestDepth ?? {};
  for (const board of ['solo', 'duo', 'squad']) {
    if (best[board]) badges.push(board + ' best night ' + best[board]);
  }
  for (const id of s.weeklyBadges ?? []) badges.push(String(id).replaceAll('_', ' '));
  for (const id of s.weeklyTrophies ?? []) badges.push(String(id).replaceAll('_', ' '));
  return badges;
}

export function renderProfilePage(vm) {
  const signed = vm.signedIn;
  const s = vm.snap ?? {};
  const st = s.stats ?? {};
  const auth = signed
    ? '<div class="hpr-auth"><p><span class="hpr-meta">Signed in as</span><b>' + esc(signed) + '</b></p>' +
      btn('auth-logout', 'Sign out', 'ghost') + '</div>'
    : '<p class="hpr-note">Playing as a guest. Your progress is stored on this device. Sign in to merge guest progress into your account.</p>' + (vm.authHtml ?? '');
  const ownedIds = new Set(s.unlockedCharms ?? []);
  const { found, missing } = orderedCharms(ownedIds);
  const charms = found.map(c => '<span>' + glyph(c.id) + esc(c.name) + '</span>').join('') +
    Array.from({ length: missing }, () => '<span class="hpr-unknown-mini" aria-label="Unknown charm">' + glyph('unknown') + 'Unknown</span>').join('');
  const badges = profileBadges(s);
  const look = cleanEquippedCosmetics(s.equippedCosmetics);
  const worn = COSMETIC_SLOTS.map((slot) => {
    const spec = COSMETICS[look[slot]];
    if (!spec) return '';
    return '<span><b>' + esc(COS_SLOT_NAMES[slot] ?? slot) + '</b> ' + esc(spec.name) + '</span>';
  }).join('');
  const unlockedLooks = (s.unlockedCosmetics ?? []).length;
  const stat = (label, value) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>';
  return loadStyles() + '<div class="content hpr-profile" data-hpr-profile>' +
    '<div class="hpr-profile-head"><div><div class="eyebrow title-kicker"><span></span> Survivor record</div><h2>Profile</h2></div><div class="hpr-top-end">' +
    btn('prep', 'Prep Room', 'ghost') + btn('back', 'Back', 'ghost') + '</div></div>' +
    '<div class="hpr-profile-grid"><div class="hpr-stack">' +
    '<section class="hpr-panel hpr-static">' + head('01', 'Survivor') +
    '<label class="field"><span>Player name</span><input id="hs-profile-name" maxlength="18" value="' + esc(vm.playerName) + '"></label>' +
    '<div class="hpr-level-row"><b>Level ' + esc(s.level ?? 1) + '</b><span class="hpr-marks">' + esc(s.marks ?? 0) + ' Marks</span></div>' +
    campaignHonorHtml(s) +
    (s.xpToNext != null ? xpBar(s) : '<p class="hpr-note">' + esc(s.xp ?? 0) + ' XP</p>') +
    '<p class="hpr-note">' + esc(s.xp ?? 0) + ' total XP</p></section>' +
    '<section class="hpr-panel hpr-static">' + head('02', 'Badges', badges.length ? String(badges.length) : '') +
    (badges.length ? '<div class="hpr-owned hpr-badges">' + badges.map((b) => '<span>' + esc(b) + '</span>').join('') + '</div>'
      : '<p class="hpr-note">No badges yet.</p>') + '</section>' +
    '<section class="hpr-panel hpr-static">' + head('03', 'Cosmetics', unlockedLooks + ' unlocked') +
    '<div class="hpr-owned hpr-cosmetics">' + worn + '</div></section>' +
    '<section class="hpr-panel hpr-static hpr-account">' + head('04', 'Account') + auth + '</section>' +
    '</div><div class="hpr-stack">' +
    '<section class="hpr-panel hpr-static">' + head('05', 'Lifetime stats') + '<dl class="hpr-stats">' +
    stat('Runs', st.runs ?? 0) + stat('Escapes', st.escapes ?? 0) + stat('Deaths', st.deaths ?? 0) +
    stat('Best escape', typeof st.bestEscapeSeconds === 'number' ? clock(st.bestEscapeSeconds) : '—') +
    stat('Teammates revived', st.teammatesRevived ?? 0) + stat('Monsters stunned', st.monstersStunned ?? 0) +
    '</dl></section>' +
    '<section class="hpr-panel hpr-static">' + head('06', 'Owned charms', found.length + ' / ' + CHARMS.length) + '<div class="hpr-owned">' + charms + '</div></section>' +
    '<section class="hpr-panel hpr-static">' + head('07', 'Trophies') + '<div class="hpr-owned">' +
    Object.keys(TROPHY_DEFS).map((id) => {
      const p = trophyProgress(s, id);
      return '<span>' + esc(TROPHY_DEFS[id].monster) + ' · Clean escapes: ' + p.n +
        (p.conquered ? ' (conquered)' : p.beaten ? ' (beaten)' : '') + '</span>';
    }).join('') + '</div></section>' +
    '<section class="hpr-panel hpr-static">' + head('08', 'Challenge progress', (s.completedChallenges ?? []).length + ' / ' + CHALLENGE_LIST.length) +
    '<div class="hpr-challenge-grid">' + challengeRows(s) + '</div></section>' +
    '<section class="hpr-panel hpr-static">' + head('09', 'Photos') + '<p class="hpr-note">Shots from the Evidence camera.</p>' +
    '<button type="button" class="btn ghost" data-action="photos">Open gallery</button></section>' +
    '</div></div>' +
    '<section class="credits-content hpr-credits"><h3>Credits</h3>' + (vm.creditsHtml ?? '') + '</section></div>';
}

// Category buttons do not re-render, so point the colour picker at the new slot.
const COLOR_SLOTS_SET = new Set(COLOR_SLOTS);
function syncColorPicker(root, slot) {
  const label = root.querySelector('.hpr-color');
  if (!label) return;
  const input = label.querySelector('input[data-color-slot]');
  if (!COLOR_SLOTS_SET.has(slot)) { label.hidden = true; return; }
  label.hidden = false;
  if (!input || input.dataset.colorSlot === slot) return;
  input.dataset.colorSlot = slot;
  const ui = globalThis.holdStillUI;
  const dyes = ui?.appearanceColors ?? {};
  const look = ui?.currentPrepLook?.().cosmetics;
  const value = dyes[slot] ?? (look ? defaultColorForSlot(look, slot) : 0x888888);
  input.value = colorToHex(value);
  input.setAttribute('aria-label', 'Color for ' + (SLOT_NAMES[slot] ?? slot));
}

// Presentation-only category navigation. Existing data-* hooks still handle all game actions.
function closestInPath(e, selector) {
  const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
  for (const node of path) {
    if (node && node.nodeType === 1 && node.matches(selector)) return node;
  }
  return null;
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const button = closestInPath(e, '[data-hpr-category]');
    if (!button) return;
    const root = button.closest('[data-prep-root]');
    if (!root) return;
    appearanceSlot = button.getAttribute('data-hpr-category');
    syncColorPicker(root, appearanceSlot);
    globalThis.holdStillUI?._prepStage?.setCamera?.('look');
    root.querySelectorAll('[data-hpr-category]').forEach(b => {
      const on = b === button;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const group = Array.from(root.querySelectorAll('[data-hpr-group]')).find(g => g.getAttribute('data-hpr-group') === appearanceSlot);
    const scroller = root.querySelector('.hpr-looks');
    if (group && scroller) {
      const reduced = root.getRootNode().querySelector?.('[data-motion="reduced"]') ||
        globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const top = group.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const scale = scroller.offsetHeight ? scroller.getBoundingClientRect().height / scroller.offsetHeight : 1;
      scroller.scrollTo({ top: scroller.scrollTop + top / (scale || 1), behavior: reduced ? 'auto' : 'smooth' });
    }
  }, true);

  // Keyboard shortcuts apply only to the Prep Room and do not override typing or dialogs.
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const root = globalThis.holdStillUI?.root ?? document.getElementById('hold-still-ui')?.shadowRoot;
    const prep = root?.querySelector('[data-prep-root].hpr');
    if (!prep || root.querySelector('.modal-layer')?.childElementCount) return;
    const path = e.composedPath();
    if (path.some(n => n && n.nodeType === 1 && (n.matches('input, textarea, select') || n.isContentEditable))) return;
    const target = e.key === '0' ? 'overview' : ({ '1': 'perks', '2': 'charms', '3': 'stash', '4': 'challenges', '5': 'look' })[e.key];
    if (!target) return;
    const button = prep.querySelector('.hpr-nav [data-prep-panel="' + target + '"]');
    if (button) { e.preventDefault(); button.click(); }
  });
}

export { COSMETICS };
