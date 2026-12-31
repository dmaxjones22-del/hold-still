// Item-received notices: a compact in-run toast, and a larger reveal for rewards.
import { CHARMS, ITEMS, PERKS, ico, esc } from './catalog.js';
import { COSMETICS } from '../src/cosmetics.js';
import { CHARMS as CHARM_SPECS, charmLabel } from '../src/charms.js';

const FALLBACK_ICON = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 7.5v9L12 21l7.5-4.5v-9z"/><path d="M12 12 4.5 7.5M12 12l7.5-4.5M12 12v9"/></svg>';

const EXTRA = {
  fuse: { name: 'Fuse', type: 'Mission', description: 'Fit it in the generator to restore power.' },
  keycard: { name: 'Keycard', type: 'Mission', description: 'The exit reader needs this card.' },
  note: { name: 'Code note', type: 'Mission', description: 'One digit of the exit code.' },
  radio: { name: 'Crying Radio', type: 'Mission', description: 'Carry it to the relay cradle.' },
  medicine: { name: 'Medicine', type: 'Mission', description: 'Deliver it to the safe room.' },
  camera: { name: 'Camera', type: 'Mission', description: 'Photograph the anomalies, then get out.' },
  fuel: { name: 'Fuel can', type: 'Mission', description: 'Pour it into the getaway vehicle.' },
  carkeys: { name: 'Car keys', type: 'Mission', description: 'Needed to start the vehicle.' },
  xp: { name: 'Experience', type: 'Reward', description: 'Progress toward the next level.' },
  marks: { name: 'Marks', type: 'Reward', description: 'Spend these in the Prep Room.' },
  level: { name: 'Level up', type: 'Unlock', description: 'New unlocks are available.' },
  gauntlet_conqueror: { name: 'Gauntlet Conqueror', type: 'Badge', description: 'You escaped every night of the Gauntlet.' },
};

const EXTRA_ICONS = {
  fuse: ico('fuse'),
  keycard: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M7 10h4M7 14h6"/></svg>',
  note: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M9 12h6M9 16h4"/></svg>',
  radio: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="8" width="16" height="11" rx="1.5"/><path d="M8 8 16 4M9 13h.1M12 13h6"/></svg>',
  medicine: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="8" y="3" width="8" height="18" rx="1.5"/><path d="M12 8v6M9 11h6"/></svg>',
  camera: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="7" width="18" height="12" rx="1.5"/><circle cx="12" cy="13" r="3.2"/><path d="M8 7 9.5 4h5L16 7"/></svg>',
  fuel: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 5h9l3 3v12H6z"/><path d="M9 5V3h4v2M15 10h3v6"/></svg>',
  carkeys: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="12" r="3.2"/><path d="M11 12h9l-2 2.4M17 12v3"/></svg>',
  xp: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3v18M5 8h14M7 16h10"/></svg>',
  marks: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v10M9 10h6M9 14h6"/></svg>',
  level: ico('check'),
  charm: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3c3 4 6 6 6 10a6 6 0 1 1-12 0c0-4 3-6 6-10z"/></svg>',
  perk: ico('solo'),
  cosmetic: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5 20v-1.4A7 7 0 0 1 19 18.6V20"/></svg>',
  trophy: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 5M16 6h3a3 3 0 0 1-3 5M10 15h4v3H10zM8 20h8"/></svg>',
  badge: ico('warn'),
};

const TOAST_MS = 2600;
const TOAST_MAX = 3;
const SUMMARY_AFTER = 3;

const asIcon = (markup) => {
  if (!markup) return FALLBACK_ICON;
  if (markup.includes('class="icon"') || markup.includes("class='icon'")) return markup;
  return markup.replace('<svg', '<svg class="icon"');
};

export function resolveReceivedItem(ui, raw = {}) {
  const id = String(raw.id ?? '');
  const catalogItem = ui?.catalog?.items?.[id] ?? ITEMS[id];
  const perk = PERKS.find((p) => p.id === id);
  const charm = CHARMS.find((c) => c.id === id) ?? CHARM_SPECS[id];
  const cosmetic = COSMETICS[id];
  const extra = EXTRA[id];
  const type = raw.rarity || raw.type || extra?.type
    || (catalogItem ? (['medicine', 'camera', 'fuel', 'carkeys'].includes(id) ? 'Mission' : 'Carryable') : null)
    || (perk ? 'Perk' : null)
    || (charm ? 'Charm' : null)
    || (cosmetic ? 'Cosmetic' : null)
    || 'Item';
  const name = raw.name || catalogItem?.label || perk?.name || charm?.name || cosmetic?.name || extra?.name || id || 'Unknown item';
  const description = raw.description || catalogItem?.description || perk?.upside || charm?.blurb || extra?.description || '';
  const qty = Math.max(1, Math.floor(Number(raw.qty) || 1));
  let icon = raw.icon;
  if (typeof icon === 'string' && icon.includes('<svg')) icon = asIcon(icon);
  else if (catalogItem?.icon) icon = asIcon(catalogItem.icon);
  else if (catalogItem) icon = ico(id);
  else if (EXTRA_ICONS[id]) icon = EXTRA_ICONS[id];
  else if (charm) icon = EXTRA_ICONS.charm;
  else if (perk) icon = EXTRA_ICONS.perk;
  else if (cosmetic) icon = EXTRA_ICONS.cosmetic;
  else if (typeof icon === 'string' && icon) icon = ico(icon);
  else icon = FALLBACK_ICON;
  return { id, name, icon, rarity: type, type, qty, description };
}

export function rewardsFromProgression(ui, progression) {
  if (!progression?.payout) return [];
  const items = [];
  const { payout, levelMeta, unlocks, charmsKept, challenges, summary } = progression;
  if (payout.xp > 0) {
    items.push(resolveReceivedItem(ui, {
      id: 'xp', name: 'Experience', qty: payout.xp, type: 'Reward',
      description: 'Earned from this run.',
    }));
  }
  if (payout.marks > 0) {
    items.push(resolveReceivedItem(ui, {
      id: 'marks', name: 'Marks', qty: payout.marks, type: 'Reward',
      description: 'Spend these in the Prep Room.',
    }));
  }
  for (const id of charmsKept ?? []) {
    items.push(resolveReceivedItem(ui, {
      id, name: charmLabel(id), type: 'Charm',
      description: CHARM_SPECS[id]?.blurb || 'Kept after escaping.',
    }));
  }
  for (const challenge of challenges ?? []) {
    items.push(resolveReceivedItem(ui, {
      id: challenge.id, name: challenge.label ?? challenge.id, type: 'Challenge',
      description: challenge.marks ? `Challenge complete · +${challenge.marks} Marks` : 'Challenge complete.',
      qty: challenge.marks || 1,
    }));
  }
  if (levelMeta?.leveledUp) {
    const unlockText = (unlocks ?? []).flatMap((u) => u.items).join(' · ');
    items.push(resolveReceivedItem(ui, {
      id: 'level', name: `Level ${levelMeta.afterLevel}`, type: 'Unlock',
      description: unlockText || `Reached level ${levelMeta.afterLevel}.`,
    }));
  }
  for (const line of payout.lines ?? []) {
    if (line.key === 'trophy-beaten' || line.key === 'trophy-conquered') {
      items.push(resolveReceivedItem(ui, {
        id: line.key, name: line.label, type: 'Trophy', icon: EXTRA_ICONS.trophy,
        description: line.key === 'trophy-conquered' ? 'Ten clean escapes.' : 'A clean escape.',
      }));
    }
  }
  if (summary?.firstClearChapter) {
    items.push(resolveReceivedItem(ui, {
      id: 'chapter', name: 'Chapter cleared', type: 'Campaign',
      description: 'First clear of this campaign chapter.',
    }));
  }
  if (summary?.gauntlet?.conqueror) {
    const badge = summary.gauntlet.conqueror;
    items.push(resolveReceivedItem(ui, {
      id: badge.badgeId || 'gauntlet_conqueror',
      name: badge.title || 'Gauntlet Conqueror',
      type: 'Badge',
      description: 'You finished the Gauntlet.',
    }));
  }
  return items;
}

export class ItemReceived {
  constructor(ui, layer) {
    this.ui = ui;
    this.layer = layer;
    this.toasts = [];
    this.toastQueue = [];
    this.revealQueue = [];
    this.revealOpen = false;
    this.summary = false;
    this.revealShown = 0;
    this.revealTotal = 0;
    this.lastFocus = null;
    this.layer.innerHTML =
      '<div class="item-received-stack" aria-live="polite"></div>' +
      '<div class="item-received-reveal-root" hidden></div>';
    this.stack = this.layer.querySelector('.item-received-stack');
    this.revealRoot = this.layer.querySelector('.item-received-reveal-root');
    this.layer.addEventListener('click', (e) => this.onClick(e));
  }

  get open() { return this.revealOpen; }

  show(raw, options = {}) {
    const item = resolveReceivedItem(this.ui, raw);
    const mode = options.mode === 'reveal' ? 'reveal' : 'toast';
    if (mode === 'reveal') this.enqueueReveal([item], options);
    else this.enqueueToast(item);
    return item;
  }

  showMany(list, options = {}) {
    const items = (list ?? []).map((entry) => resolveReceivedItem(this.ui, entry));
    if (!items.length) return items;
    const mode = options.mode === 'toast' ? 'toast' : 'reveal';
    if (mode === 'toast') {
      for (const item of items) this.enqueueToast(item);
    } else this.enqueueReveal(items, options);
    return items;
  }

  enqueueToast(item) {
    const same = this.toasts.find((t) => t.item.id === item.id && t.item.name === item.name);
    if (same) {
      same.item.qty += item.qty;
      this.paintToast(same);
      this.armToast(same);
      return;
    }
    if (this.toasts.length >= TOAST_MAX) {
      this.toastQueue.push(item);
      return;
    }
    this.mountToast(item);
  }

  mountToast(item) {
    const el = document.createElement('article');
    el.className = 'item-received item-received-toast is-enter';
    el.dataset.id = item.id;
    el.dataset.rarity = item.rarity;
    el.setAttribute('role', 'status');
    const record = { item, el, timer: 0 };
    this.toasts.push(record);
    this.stack.append(el);
    this.paintToast(record);
    this.armToast(record);
  }

  paintToast(record) {
    const { item, el } = record;
    el.innerHTML =
      '<span class="item-received-icon">' + item.icon + '</span>' +
      '<span class="item-received-copy">' +
        '<span class="item-received-kicker">Taken</span>' +
        '<b class="item-received-name">' + esc(item.name) + '</b>' +
      '</span>' +
      (item.qty > 1 ? '<span class="item-received-qty">×' + item.qty + '</span>' : '');
  }

  armToast(record) {
    clearTimeout(record.timer);
    if (this.ui.options.freezeTimers) return;
    record.timer = setTimeout(() => this.hideToast(record), TOAST_MS);
  }

  hideToast(record) {
    clearTimeout(record.timer);
    record.el.classList.remove('is-enter');
    record.el.classList.add('is-exit');
    const done = () => {
      record.el.remove();
      this.toasts = this.toasts.filter((t) => t !== record);
      const next = this.toastQueue.shift();
      if (next) this.mountToast(next);
    };
    if (this.reduced()) done();
    else setTimeout(done, 180);
  }

  enqueueReveal(items, options = {}) {
    const starting = !this.revealOpen;
    this.revealQueue.push(...items);
    if (starting) {
      this.revealShown = 0;
      this.revealTotal = this.revealQueue.length;
    } else this.revealTotal += items.length;
    this.summary = options.summary ?? this.revealTotal > SUMMARY_AFTER;
    if (!this.revealOpen) this.openReveal();
    else this.paintReveal();
  }

  openReveal() {
    if (!this.revealQueue.length) return;
    this.revealOpen = true;
    this.lastFocus = this.ui.root.activeElement;
    this.revealRoot.hidden = false;
    this.layer.classList.add('is-revealing');
    this.paintReveal();
    this.revealRoot.querySelector('[data-item-received-continue]')?.focus({ preventScroll: true });
  }

  paintReveal() {
    const items = this.revealQueue;
    const summary = this.summary && items.length > 1;
    const current = items[0];
    const index = this.revealShown + 1;
    const total = this.revealTotal || items.length;
    const body = summary
      ? '<div class="item-received-summary">' + items.map((item) =>
          '<div class="item-received-summary-row" data-id="' + esc(item.id) + '">' +
            '<span class="item-received-icon">' + item.icon + '</span>' +
            '<span class="item-received-copy"><b class="item-received-name">' + esc(item.name) + '</b>' +
            '<small>' + esc(item.rarity) + (item.description ? ' · ' + esc(item.description) : '') + '</small></span>' +
            '<span class="item-received-qty">×' + item.qty + '</span>' +
          '</div>').join('') + '</div>'
      : '<div class="item-received-hero">' +
          '<span class="item-received-icon">' + current.icon + '</span>' +
          '<span class="item-received-kicker">' + esc(current.rarity) + '</span>' +
          '<h2 class="item-received-name">' + esc(current.name) + '</h2>' +
          '<span class="item-received-qty">×' + current.qty + '</span>' +
          (current.description ? '<p class="item-received-desc">' + esc(current.description) + '</p>' : '') +
        '</div>';
    this.revealRoot.innerHTML =
      '<div class="item-received-backdrop"></div>' +
      '<article class="item-received item-received-reveal is-enter' + (summary ? ' is-summary' : '') + '" role="dialog" aria-modal="true" aria-labelledby="hs-item-received-title" data-rarity="' + esc(current?.rarity ?? '') + '">' +
        '<div class="item-received-kicker item-received-reveal-kicker">' + (summary ? 'Rewards' : 'Received') +
          (!summary && total > 1 ? ' · ' + index + ' of ' + total : '') + '</div>' +
        '<div id="hs-item-received-title" class="sr-only">' + esc(summary ? 'Rewards received' : current.name) + '</div>' +
        body +
        '<div class="item-received-actions">' +
          '<button type="button" class="btn primary" data-item-received-continue data-autofocus>' +
            (summary || total <= 1 ? 'Continue' : 'Next') +
          '</button>' +
        '</div>' +
      '</article>';
  }

  dismiss() {
    if (!this.revealOpen) return false;
    if (!this.summary && this.revealQueue.length > 1) {
      this.revealQueue.shift();
      this.revealShown += 1;
      this.paintReveal();
      this.revealRoot.querySelector('[data-item-received-continue]')?.focus({ preventScroll: true });
      return true;
    }
    this.revealQueue = [];
    this.closeReveal();
    return true;
  }

  dismissAll() {
    this.revealQueue = [];
    if (this.revealOpen) this.closeReveal();
  }

  closeReveal() {
    this.revealOpen = false;
    this.summary = false;
    this.revealRoot.hidden = true;
    this.revealRoot.replaceChildren();
    this.layer.classList.remove('is-revealing');
    if (this.ui.screen !== 'hud') this.lastFocus?.focus?.({ preventScroll: true });
  }

  clearToasts() {
    for (const record of this.toasts) {
      clearTimeout(record.timer);
      record.el.remove();
    }
    this.toasts = [];
    this.toastQueue = [];
  }

  onClick(e) {
    const btn = e.composedPath()[0]?.closest?.('[data-item-received-continue]');
    if (btn) this.dismiss();
  }

  onKey(e) {
    if (!this.revealOpen) return false;
    if (['Enter', 'Space', 'Escape', 'NumpadEnter'].includes(e.code)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) this.dismiss();
      return true;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      this.revealRoot.querySelector('[data-item-received-continue]')?.focus({ preventScroll: true });
      return true;
    }
    return false;
  }

  reduced() {
    return this.ui.settings.values.reducedMotion
      || this.ui.hs?.dataset.motion === 'reduced'
      || matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  }

  destroy() {
    this.clearToasts();
    this.revealQueue = [];
    this.closeReveal();
  }
}
