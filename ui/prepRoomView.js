/**
 * Placeholder Prep Room layout. Systems live in src/cosmetics.js, src/prepRoom.js,
 * src/cosmeticView.js, and HoldStillUI. A designer can replace this module's
 * markup without changing those APIs — see docs/prep-room.md.
 */
import { PERKS, CHARMS, ico, esc, clock } from './catalog.js';
import { COSMETIC_SLOTS, COSMETICS, cosmeticsForSlot } from '../src/cosmetics.js';
import { CHALLENGE_LIST } from '../src/progression/challenges.js';
import { SHOP_ITEMS } from '../src/progression/config.js';
import { perkUnlockSpec } from '../src/progression/purchases.js';

const btn = (action, label, cls = '', extra = '') =>
  '<button type="button" class="btn ' + cls + '" data-action="' + action + '" ' + extra + '>' + label + '</button>';

function panelNav(active) {
  const tabs = [
    ['look', 'Appearance'],
    ['perks', 'Perks'],
    ['charms', 'Charms'],
    ['stash', 'Loadout'],
    ['challenges', 'Challenges'],
  ];
  return '<nav class="prep-panels" aria-label="Prep Room panels">' +
    tabs.map(([id, label]) =>
      '<button type="button" class="' + (active === id ? 'active' : '') + '" data-prep-panel="' + id + '">' + esc(label) + '</button>',
    ).join('') + '</nav>';
}

function lookPanel(vm) {
  const { equipped, unlocks, snap } = vm;
  return COSMETIC_SLOTS.map((slot) => {
    const options = cosmeticsForSlot(slot).map((c) => {
      const on = equipped[slot] === c.id;
      const u = unlocks[c.id] ?? { ok: false };
      const locked = !u.ok && !u.owned;
      const buy = !u.owned && c.unlock?.type === 'marks' && u.ok;
      return '<label class="prep-opt ' + (on ? 'on' : '') + (locked ? ' locked' : '') + '">' +
        '<input type="radio" name="cos-' + slot + '" data-cosmetic="' + esc(c.id) + '" ' +
        (on ? 'checked' : '') + (locked && !buy ? ' disabled' : '') + '>' +
        '<span>' + esc(c.name) +
        (c.unlock?.type === 'free' ? '' : locked ? ' (locked)' : buy ? ' · ' + c.unlock.marks + ' Marks' : '') +
        '</span></label>';
    }).join('');
    return '<fieldset class="prep-slot"><legend>' + esc(slot) + '</legend>' + options + '</fieldset>';
  }).join('') +
    '<p class="muted">Lv ' + snap.level + ' · ' + snap.marks + ' Marks. Placeholder meshes until custom GLB parts land.</p>';
}

function perkPanel(vm) {
  return '<div class="choice-list perk-grid">' + PERKS.map((p) => {
    const owned = vm.unlockedPerks.has(p.id);
    const on = vm.soloPerks.includes(p.id);
    const spec = perkUnlockSpec(p.id);
    return '<article class="choice-card perk-card ' + (on ? 'chosen' : '') + (owned ? '' : ' locked') + '">' +
      '<button type="button" data-perk="' + p.id + '" ' + (owned ? '' : 'disabled') + ' aria-pressed="' + on + '">' +
      '<b>' + esc(p.name) + '</b><small>+ ' + esc(p.upside) + ' · − ' + esc(p.downside) + '</small></button>' +
      (owned ? '' : '<button type="button" class="btn small" data-buy-perk="' + p.id + '">Unlock · ' +
        (spec?.marks ?? '—') + ' · Lv ' + (spec?.level ?? '—') + '</button>') +
      '</article>';
  }).join('') + '</div>';
}

function charmPanel(vm) {
  return '<p class="muted">' + vm.charmSlots + ' slot' + (vm.charmSlots === 1 ? '' : 's') +
    ' (second at level 15). Owned charms only.</p><div class="choice-list perk-grid">' +
    CHARMS.map((c) => {
      const have = vm.ownedCharms.has(c.id);
      const on = vm.equippedCharms.includes(c.id);
      return '<button type="button" class="choice-card perk-card ' + (on ? 'chosen' : '') + (have ? '' : ' locked') +
        '" data-charm="' + c.id + '" ' + (have ? '' : 'disabled') + ' aria-pressed="' + on + '"><b>' +
        esc(c.name) + '</b><small>' + esc(c.blurb) + '</small></button>';
    }).join('') + '</div>';
}

function stashPanel(vm) {
  const shop = Object.entries(SHOP_ITEMS).map(([id, spec]) => {
    const count = vm.snap.stash?.[id] ?? 0;
    const label = vm.itemLabel(id);
    return '<div class="shop-row"><span>' + ico(id) + ' <b>' + esc(label) + '</b> ×' + count +
      '</span><button type="button" class="btn small" data-buy-item="' + esc(id) + '">Buy · ' + spec.marks + '</button></div>';
  }).join('');
  return shop + vm.loadoutHtml;
}

function challengePanel(vm) {
  const done = new Set(vm.snap.completedChallenges ?? []);
  return '<div class="item-guide">' + CHALLENGE_LIST.map((ch) =>
    '<div class="shop-row"><span><b>' + esc(ch.label) + '</b></span>' +
    (done.has(ch.id) ? '<span class="badge">Done</span>' : '<span>+' + ch.marks + '</span>') + '</div>',
  ).join('') + '</div>';
}

/** @param {PrepRoomViewModel} vm */
export function renderPrepRoom(vm) {
  const panel = vm.panel === 'look' ? lookPanel(vm)
    : vm.panel === 'perks' ? perkPanel(vm)
    : vm.panel === 'charms' ? charmPanel(vm)
    : vm.panel === 'stash' ? stashPanel(vm)
    : challengePanel(vm);
  const xp = vm.snap.xpToNext > 0
    ? vm.snap.xpIntoLevel + ' / ' + vm.snap.xpToNext + ' XP'
    : 'Max level';
  return '<div class="content prep-placeholder" data-prep-root>' +
    '<div class="page-heading"><div><div class="eyebrow">Safehouse</div><h2>Prep Room</h2></div>' +
    btn('back', 'Back', 'ghost') + '</div>' +
    '<div class="prep-layout">' +
    '<div class="prep-stage-wrap"><div data-prep-stage class="prep-stage" role="img" aria-label="Survivor preview"></div>' +
    '<p class="muted">Drag to rotate. Preview runs only while this screen is open.</p></div>' +
    '<div class="prep-side">' +
    '<p class="prep-meta">Lv ' + vm.snap.level + ' · ' + vm.snap.marks + ' Marks · ' + xp + '</p>' +
    panelNav(vm.panel) +
    '<div class="prep-body" data-prep-body>' + panel + '</div>' +
    '<p><button type="button" class="text-link" data-action="profile">Open shop (legacy)</button> · ' +
    '<button type="button" class="text-link" data-action="credits">Profile</button></p>' +
    '</div></div></div>';
}

export function renderLobbyPreviewSlot() {
  return '<div class="lobby-preview-wrap"><div data-lobby-stage class="lobby-stage" role="img" aria-label="Team survivors"></div></div>';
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

export function renderProfilePage(vm) {
  const signed = vm.signedIn;
  const st = vm.snap.stats ?? {};
  const auth = signed
    ? '<div class="panel"><p>Signed in as <b>' + esc(signed) + '</b></p>' +
      btn('auth-logout', 'Sign out', 'ghost') + '</div>'
    : vm.authHtml;
  const charms = (vm.snap.unlockedCharms ?? []).length
    ? (vm.snap.unlockedCharms ?? []).map((id) => esc(CHARMS.find((c) => c.id === id)?.name ?? id)).join(', ')
    : 'None yet';
  const done = new Set(vm.snap.completedChallenges ?? []);
  const chals = CHALLENGE_LIST.map((ch) =>
    '<li>' + esc(ch.label) + ' — ' + (done.has(ch.id) ? 'done' : 'open') + '</li>',
  ).join('');
  return '<div class="content profile-placeholder">' +
    '<div class="page-heading"><div><div class="eyebrow">Account</div><h2>Profile</h2></div>' +
    btn('back', 'Back', 'ghost') + '</div>' +
    '<label class="field"><span>Player name</span><input id="hs-profile-name" maxlength="18" value="' + esc(vm.playerName) + '"></label>' +
    auth +
    '<dl class="summary stats-grid"><div><dt>Level</dt><dd>Lv ' + vm.snap.level + '</dd></div>' +
    '<div><dt>XP</dt><dd>' + vm.snap.xp + '</dd></div><div><dt>Marks</dt><dd>' + vm.snap.marks + '</dd></div>' +
    '<div><dt>Runs</dt><dd>' + (st.runs ?? 0) + '</dd></div><div><dt>Escapes</dt><dd>' + (st.escapes ?? 0) + '</dd></div>' +
    '<div><dt>Deaths</dt><dd>' + (st.deaths ?? 0) + '</dd></div><div><dt>Best escape</dt><dd>' +
    (typeof st.bestEscapeSeconds === 'number' ? clock(st.bestEscapeSeconds) : '—') + '</dd></div></dl>' +
    '<section><h3>Owned charms</h3><p>' + charms + '</p></section>' +
    '<section><h3>Challenges</h3><ul>' + chals + '</ul></section>' +
    '<section class="credits-content"><h3>Credits</h3>' + vm.creditsHtml + '</section>' +
    '</div>';
}

export { COSMETICS };
