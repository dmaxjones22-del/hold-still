import { MAPS, MONSTERS, MISSIONS, ITEMS, PERKS, CHARMS, ico, esc, clamp, clock, find, LOGO_MARK, MAIN_FAMILIES, STRAY_FAMILIES, STRAYS, MONSTER_FAMILY, familyForMonster } from './catalog.js';
import { Settings, TABS, renderSettings, keyLabel, BINDINGS } from './settings.js';
import { GameHud, missionView } from './hud.js';
import fonts from './fonts.js';
import { xpProgress } from '../src/progression/payouts.js';
import {
  canBuyItem, canUnlockPerk, loadoutSlotCount, perkUnlockSpec, purchaseItem, purchasePerk,
} from '../src/progression/purchases.js';
import { SHOP_ITEMS, UNLOCK_ALL, unlockAllEnabled, PERK_SLOT_UNLOCK_LEVELS } from '../src/progression/config.js';
import { itemInPlay } from '../src/inventory.js';
import { isPerkSelectable, selectablePerkIds, charmEquipSlots, perkEquipSlots } from '../src/progression/unlocks.js';
import { CHALLENGE_LIST } from '../src/progression/challenges.js';
import { charmLabel } from '../src/charms.js';
import { canUnlockCosmetic, purchaseCosmetic } from '../src/progression/purchases.js';
import { cleanEquippedCosmetics, cleanAppearanceColors, COSMETICS, equipCosmeticPair } from '../src/cosmetics.js';
import { cleanHungTrophies, hangTrophy, unhangAt } from '../src/trophies.js';
import { createStage, createLobbyLineup } from '../src/prepRoom.js';
import { renderPrepRoom, renderLobbyPreviewSlot, renderCreditsBlock, renderProfilePage } from './prepRoomView.js';
import { CHAPTERS, chapterById, campaignCompletion, isChapterUnlocked, isMonsterUnlocked, isMissionUnlocked, isActOpen, readyActChapters, metMonsterBeforeChapter } from '../src/campaign/progress.js';
import { canResumeGauntlet, currentGauntletLevel, gauntletPartyCheck, isGauntletUnlocked } from '../src/gauntlet/run.js';
import { GAUNTLET_LEVELS, SAFE_ROOM_SECONDS } from '../src/gauntlet/config.js';
import {
  SAFE_ROOM_URGENCY_SECONDS, canRefillBattery, canRestockItem, carriedInventory,
  restockBuyItem, restockOpenForRun, restockRefillBattery, restockSlotCount,
} from '../src/gauntlet/restock.js';
import { weekNumber, modifiersForWeek, WEEKLY_LOADOUT } from '../src/weekly/week.js';
import { dailyPlan } from '../src/daily/day.js';
import { canScoreDaily, dailyAttemptForToday } from '../src/daily/attempt.js';
import { deletePhoto, downloadPhotoPng, getPhoto, listPhotos } from '../src/photos/gallery.js';
import { RunReceived, collectRunReceived, renderItemsReceived } from './itemReceived.js';
import { journalProgress, renderJournalLines } from '../src/journal.js';
import { freePlayStraysFromSettings } from '../src/playFlow.js';

export { Settings, STORAGE_KEY, BINDINGS, DEFAULTS, keyLabel, canonicalKey } from './settings.js';
export { MAPS, MONSTERS, MISSIONS } from './catalog.js';

export const SCREENS = ['menu','play','setup','coop','lobby','loading','hud','pause','settings','howto','profile','auth','results','credits','prep','campaign','briefing','gauntlet','weekly','challenges','mode','daily','photos','saferoom','boards','none'];
const ALIASES = { title:'menu', main:'menu', paused:'pause', end:'results', join:'coop', host:'setup', weekly:'challenges', solo:'freeplay', modes:'play', modepage:'mode' };
const DIFFICULTIES = [['story','Easy'],['standard','Standard'],['hard','Hard']];
const TIPS = [
  'Creeping is slow, but your footsteps carry much less far.',
  'A flashlight burst uses a quarter of your battery.',
  'The Listener is blind. Hold still when it gets close.',
  'Lockers hide one person each.',
  'A bottle breaks where you throw it, and that is where it goes.',
];
const btn = (action, label, cls = '', extra = '') =>
  '<button type="button" class="btn ' + cls + '" data-action="' + action + '" ' + extra + '>' + label + '</button>';

export class HoldStillUI {
  constructor(options = {}) {
    this.options = options;
    this.listeners = new Map();
    this.settings = new Settings(options.storageKey ? { storageKey: options.storageKey } : {});
    this.catalog = { maps: options.maps ?? MAPS, monsters: options.monsters ?? MONSTERS, missions: options.missions ?? MISSIONS, items: options.items ?? ITEMS };
    this.selection = { map:'original', monster:'hollow', mission:'fuses', soloPerks:[], campaignChapter:0, difficulty:'standard', unknown:false, ...(options.selection ?? {}) };
    this.modeKind = 'freeplay';
    this.briefingChapter = 1;
    this.setupMode = 'solo';
    this.joinCode = options.room ?? '';
    this.lobby = { code:'----', invite:'', hostId:null, playerId:null, players:[], settings:{...this.selection} };
    this.result = { escaped:false, title:'It caught you', note:'', seconds:0 };
    this.loading = { progress:0, label:'Going down…', tip:options.freezeTimers ? TIPS[0] : TIPS[Math.floor(Math.random() * TIPS.length)], error:'', failedKeys:[] };
    this.tab = 'graphics';
    this.profileTab = 'perks';
    this.authMode = 'login';
    this.authError = '';
    this.profile = options.profile ?? null;
    this.equippedLoadout = this.profile?.get()?.equippedLoadout ?? [];
    this.equippedCharms = this.profile?.get()?.equippedCharms ?? [];
    this.equippedCosmetics = this.profile?.get()?.equippedCosmetics ?? {};
    this.appearanceColors = this.profile?.get()?.appearanceColors ?? {};
    this.hungTrophies = this.profile?.get()?.hungTrophies ?? {};
    this.trophyPick = '';
    this.previewCosmetics = {};
    this.identifyOpen = false;
    this.openFamily = null;
    this.prepPanel = 'overview';
    this._prepStage = null;
    this._lobbyLineup = null;
    this._prepCanvas = null;
    this._lobbyCanvas = null;
    this.screen = null;
    this.returnTo = 'menu';
    this.settingsReturn = 'menu';
    this.previous = null;
    this.capturing = null;
    this.pending = false;
    this.errorText = '';

    this.host = document.createElement('div');
    this.host.id = 'hold-still-ui';
    (options.parent ?? document.body).append(this.host);
    this.root = this.host.attachShadow({ mode:'open' });

    this.fontStyle = document.createElement('style');
    this.fontStyle.id = 'hold-still-ui-fonts';
    this.fontStyle.textContent = fonts;
    if (!document.getElementById('hold-still-ui-fonts')) document.head.append(this.fontStyle);

    for (const file of ['theme.css','ui.css','itemReceived.css']) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL('./' + file, import.meta.url).href;
      this.root.append(link);
    }
    const hs = document.createElement('div');
    hs.className = 'hs';
    hs.innerHTML = '<div class="view hud-view" hidden></div><div class="view screen-view"></div><div class="modal-layer"></div><div class="toasts" aria-live="polite"></div>';
    this.root.append(hs);
    this.hs = hs;
    this.setInputMode('keys');
    this.hudView = hs.querySelector('.hud-view');
    this.view = hs.querySelector('.screen-view');
    this.modal = hs.querySelector('.modal-layer');
    this.hud = new GameHud(this, this.hudView);
    this.runReceived = new RunReceived();

    // Change and submit events do not cross the shadow root to the host.
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
    this.root.addEventListener('change', (e) => this.onChange(e));
    this.root.addEventListener('submit', (e) => this.onSubmit(e));
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('pointermove', (e) => this.onPointer(e));
    this.root.addEventListener('pointerdown', () => this.setInputMode('mouse'));

    this._key = (e) => this.onKey(e);
    this._mouse = (e) => {
      this.suppressClick = false;
      if (!this.capturing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.suppressClick = true;
      clearTimeout(this.suppressTimer);
      this.suppressTimer = setTimeout(() => { this.suppressClick = false; }, 300);
      this.assignBinding('Mouse' + e.button);
    };
    this._fullscreen = () => {
      const actual = !!document.fullscreenElement;
      if (this.settings.values.fullscreen !== actual && this._wasFullscreen) {
        this.settings.set('fullscreen', actual);
        if (this.screen === 'settings') this.render();
      }
      this._wasFullscreen = actual;
    };
    this._storage = (e) => {
      if (e.key === this.settings.storageKey) {
        this.settings.load();
        this.applySettings();
        if (this.screen === 'settings') this.render();
      }
    };
    window.addEventListener('keydown', this._key, true);
    window.addEventListener('mousedown', this._mouse, true);
    document.addEventListener('fullscreenchange', this._fullscreen);
    window.addEventListener('storage', this._storage);

    this.unsubscribe = this.settings.subscribe((values, changed) => {
      this.applySettings();
      if (changed === 'fullscreen') this.applyFullscreen(values.fullscreen);
      if (changed === 'wildcardOn' || changed === 'wildcardMax' || changed === 'wildcardChance' || changed === 'gameplay' || changed === '*') {
        this.freePlay = { ...(this.freePlay ?? {}), ...freePlayStraysFromSettings(values) };
      }
      this.emit('settings', { values, changed });
      // A setting can be forced back off after the click, for example when mic permission is refused.
      if (this.screen === 'settings' && changed) {
        const sw = this.view.querySelector(`[data-setting="${changed}"][role="switch"]`);
        if (sw) {
          const on = values[changed] === true;
          sw.setAttribute('aria-checked', String(on));
          const text = sw.querySelector('.switch-text');
          if (text) text.textContent = on ? 'On' : 'Off';
        }
      }
      const saved = this.view.querySelector('[data-saved]');
      if (saved) saved.textContent = this.settings.persisted ? 'Changes saved automatically' : 'Storage unavailable — changes last for this session';
    });

    this.applySettings();
    this.show(options.initialScreen ?? 'menu');

    this._restoreFullscreen = (e) => {
      if (this.settings.values.fullscreen && !document.fullscreenElement) {
        if (e.composedPath().some((n) => n instanceof Element && n.id === 'hs-set-fullscreen')) return;
        this.applyFullscreen(true);
      }
    };
    window.addEventListener('click', this._restoreFullscreen, { capture:true, once:true });
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  emit(event, detail = {}) {
    for (const fn of this.listeners.get(event) ?? []) fn(detail);
    for (const fn of this.listeners.get('*') ?? []) fn({ event, detail });
  }

  setHandlers(handlers) {
    for (const [event, fn] of Object.entries(handlers)) this.on(event, fn);
    return this;
  }

  applySettings() {
    const v = this.settings.values;
    this.hs.style.setProperty('--ui-scale', String(v.uiScale / 100));
    this.hs.style.setProperty('--sub', String(v.subtitleSize / 100));
    this.hs.style.setProperty('--hud-opacity', String(v.hudOpacity / 100));
    this.hs.dataset.colorblind = v.colorBlind;
    this.hs.dataset.contrast = String(v.highContrast);
    this.hs.dataset.readable = String(v.readableFont);
    this.hs.dataset.motion = v.reducedMotion ? 'reduced' : 'full';
    this.hs.dataset.crosshair = v.crosshairSize;
    this.hs.dataset.flashing = v.reduceFlashing ? 'reduced' : 'full';
    this.hud.refresh();
  }

  applyFullscreen(on) {
    if (this.options.handleFullscreen === false) return;
    try {
      if (on && !document.fullscreenElement) {
        const p = document.documentElement.requestFullscreen?.();
        if (p) p.catch(() => this.syncFullscreen(false));
        else this.syncFullscreen(false);
      } else if (!on && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch { this.syncFullscreen(false); }
  }

  syncFullscreen(on) {
    if (this.settings.values.fullscreen === on) return;
    this.settings.values.fullscreen = on;
    this.settings.commit('fullscreen-sync');
    if (this.screen === 'settings') this.render();
    this.toast('Fullscreen is not available here.', 'danger');
  }

  get blocksInput() {
    return this.screen !== 'hud' || this.hud.chatOpen || !!this.capturing || this.modal.childElementCount > 0 || !!this.identifyOpen;
  }

  noteRunPickup(item) {
    return this.runReceived.add(this, item);
  }

  collectRunReceived(progression) {
    return collectRunReceived(this, progression);
  }

  show(name, data = {}) {
    if (name === 'host') data = { mode:'host', ...data };
    name = ALIASES[name] ?? name;
    if (name === 'freeplay' || name === 'solo') { this.modeKind = 'freeplay'; name = 'mode'; }
    if (name === 'gauntlet') { this.modeKind = 'gauntlet'; name = 'mode'; }
    if (!SCREENS.includes(name)) throw new Error('Unknown screen: ' + name);
    this.capturing = null;
    this.closeModal();
    if (this.screen === 'hud' && name !== 'hud') this.hud.closeChat({ silent:true });
    const sub = ['settings','howto','profile','auth','credits','prep'];
    if ((sub.includes(name) || name === 'photos') && !sub.includes(this.screen) && this.screen !== 'photos') this.returnTo = this.screen ?? 'menu';
    if (name === 'howto' && this.screen === 'settings') {
      this.settingsReturn = this.returnTo || 'menu';
      this.returnTo = 'settings';
    }
    if (data.tab) this.tab = data.tab;
    if (data.mode) this.setupMode = data.mode;
    if (data.chapter) this.briefingChapter = data.chapter;
    if (data.modeKind) this.modeKind = data.modeKind;
    if (name === 'mode' || name === 'boards' || name === 'challenges') {
      this.boardRows = null;
      this.loadBoards();
    }
    if (name === 'menu') this.pending = false;
    this.previous = this.screen;
    this.screen = name;
    this.errorText = '';
    if (this.previous === 'saferoom' && name !== 'saferoom') this.stopSaferoomClock();
    this.render();
    if (name === 'saferoom') this.startSaferoomClock();
    this.emit('screen', { screen:name, previous:this.previous });
    if (name !== 'hud' && name !== 'none' && name !== 'loading') {
      const target = this.view.querySelector('[data-autofocus]') ?? this.view.querySelector('.content') ?? this.view.querySelector('.page');
      target?.focus({ preventScroll:true });
    } else {
      this.root.activeElement?.blur?.();
    }
  }

  back() {
    if (this.identifyOpen) { this.closeIdentify(); return; }
    if (this.modal.childElementCount) { this.closeModal(); return; }
    switch (this.screen) {
      case 'howto': {
        const dest = this.returnTo || 'menu';
        this.show(dest);
        if (dest === 'settings') this.returnTo = this.settingsReturn || 'menu';
        break;
      }
      case 'settings': case 'credits': case 'profile': case 'auth': case 'prep': this.show(this.returnTo || 'menu'); break;
      case 'play': this.show('menu'); break;
      case 'photos': this.show(this.returnTo === 'credits' || this.returnTo === 'profile' ? this.returnTo : 'credits'); break;
      case 'daily': this.show(this.returnTo === 'weekly' || this.returnTo === 'setup' || this.returnTo === 'mode' || this.returnTo === 'challenges' ? this.returnTo : 'menu'); break;
      case 'setup': this.show(this.setupMode === 'host' ? 'mode' : 'play'); break;
      case 'coop': case 'campaign': case 'challenges': this.show('play'); break;
      case 'mode': this.show(this.modeKind === 'campaign' ? 'campaign' : this.modeKind === 'challenges' ? 'challenges' : 'play'); break;
      case 'boards': this.show(this.previous === 'mode' || this.previous === 'challenges' ? this.previous : 'play'); break;
      case 'briefing': this.show('campaign'); break;
      case 'saferoom': this.emit('gauntlet-save-quit', {}); break;
      case 'pause': this.emit('resume', {}); break;
      case 'lobby': this.confirmLeave(); break;
      default: break;
    }
  }

  setSelection(patch) {
    Object.assign(this.selection, patch);
    if (['menu','play','setup'].includes(this.screen)) this.render();
  }

  setLoading(patch = {}) {
    if (patch.progress != null || patch.label != null) {
      this.loading.error = '';
      this.loading.failedKeys = [];
    }
    Object.assign(this.loading, patch);
    if (this.screen !== 'loading') { this.show('loading'); return; }
    this._paintLoading();
  }

  setLoadingError({ message = 'Could not load character models.', failedKeys = [] } = {}) {
    this.loading.error = message;
    this.loading.failedKeys = failedKeys;
    this.loading.progress = 0;
    this.loading.label = 'Load failed';
    if (this.screen !== 'loading') { this.show('loading'); return; }
    this._paintLoading();
  }

  clearLoadingError() {
    this.loading.error = '';
    this.loading.failedKeys = [];
  }

  _paintLoading() {
    const p = Math.round(clamp(this.loading.progress) * 100);
    const bar = this.view.querySelector('.loading-track');
    if (bar) {
      bar.setAttribute('aria-valuenow', String(p));
      bar.firstElementChild.style.width = p + '%';
      this.view.querySelector('[data-load-pct]').textContent = p + '%';
      this.view.querySelector('[data-load-label]').textContent = this.loading.label;
    }
  }

  setLobby(data) {
    this.lobby = { ...this.lobby, ...data };
    this.pending = false;
    if (this.screen !== 'lobby') { this.show('lobby'); return; }
    const input = this.view.querySelector('#hs-lobby-chat');
    const draft = input?.value ?? '';
    const focusId = this.root.activeElement?.id;
    this.render();
    const next = this.view.querySelector('#hs-lobby-chat');
    if (next) next.value = draft;
    if (focusId) this.root.getElementById(focusId)?.focus({preventScroll:true});
  }

  addChat(msg) {
    this.hud.addChat(msg);
    if (this.screen === 'lobby') {
      const log = this.view.querySelector('.lobby-chat-log');
      if (log) {
        log.innerHTML = this.chatHtml();
        log.scrollTop = log.scrollHeight;
      }
    }
  }

  clearChat() { this.hud.setChat([]); }

  showResults(result) {
    this.result = { ...this.selection, ...result };
    this.show('results');
  }

  toast(text, type = 'info', seconds = 3.5) {
    const box = this.hs.querySelector('.toasts');
    const t = document.createElement('div');
    t.className = 'toast ' + (type === 'danger' ? 'danger' : '');
    t.setAttribute('role', type === 'danger' ? 'alert' : 'status');
    t.innerHTML = ico(type === 'danger' ? 'warn' : 'check') + '<span>' + esc(text) + '</span>';
    this.lastToast = String(text ?? '');
    box.replaceChildren(t);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.remove(), seconds * 1000);
    if (['coop','setup'].includes(this.screen) && type === 'danger') {
      this.pending = false;
      this.errorText = text;
      const err = this.view.querySelector('[data-error]');
      if (err) err.textContent = text;
      for (const b of this.view.querySelectorAll('[data-connect]')) b.disabled = false;
    }
  }

  map(s = this.selection) { return find(this.catalog.maps, s.map); }
  monster(s = this.selection) { return find(this.catalog.monsters, s.monster); }
  mission(s = this.selection) { return find(this.catalog.missions, s.mission); }
  monsterLabel(s = this.selection) {
    const hidden = (s?.unknown || s?.unknownMode) && !s?.identifiedUnknown && !s?.monsterIdentified;
    if (hidden) return { name: '?', description: 'Unknown. Identify it from its tells.' };
    return this.monster(s);
  }

  image(mapId) {
    const src = this.options.mapImages?.[mapId];
    return src ? '<img src="' + esc(src) + '" alt="">' : '<span class="map-art map-art-' + esc(mapId) + '" aria-hidden="true"></span>';
  }

  logo(cls = '') {
    return '<div class="logo ' + cls + '" aria-label="Hold Still"><span>Hold</span> <span>St<i>i</i>ll</span></div>';
  }

  header(label) {
    return '<header class="topbar"><div class="brand">' + LOGO_MARK + '<span>HOLD STILL</span></div><div class="topbar-label">' + esc(label) + '</div></header>';
  }

  footer(right = '') {
    return '<footer class="bottombar"><div><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>Enter</kbd> Select ' +
      (this.screen !== 'menu' ? '<kbd>Esc</kbd> Back' : '') + '</div><div>' + right + '</div></footer>';
  }

  summary(s = this.selection) {
    return '<dl class="summary"><div><dt>Map</dt><dd>' + esc(this.map(s).name) + '</dd></div><div><dt>Monster</dt><dd>' +
      esc(this.monsterLabel(s).name) + '</dd></div><div><dt>Mission</dt><dd>' + esc(this.mission(s).name) + '</dd></div></dl>';
  }

  render() {
    const name = this.screen;
    const overlay = name === 'pause';
    this.hudView.hidden = !(name === 'hud' || overlay);
    this.hudView.classList.toggle('behind', name !== 'hud');
    this.hs.dataset.screen = name;
    this.view.hidden = name === 'hud' || name === 'none';
    if (this.view.hidden) { this.view.replaceChildren(); this.teardownStages(); return; }
    const oldScroll = this.view.querySelector('.settings-content')?.scrollTop ?? 0;
    const same = !!this.view.querySelector('.page-' + name);
    const method = 'render' + name[0].toUpperCase() + name.slice(1);
    this.view.innerHTML = '<section class="page page-' + name + (name === 'results' && this.result.escaped ? ' won' + (this.result.mission === 'dawn' ? ' sunrise' : '') : '') + '" tabindex="-1" aria-label="' + esc(name) + '">' + this[method]() + '</section>';
    if (same) {
      this.view.querySelector('.page').style.animation = 'none';
      const sc = this.view.querySelector('.settings-content');
      if (sc) sc.scrollTop = oldScroll;
    }
    this._rendered = name;
    this.view.querySelector('.content')?.setAttribute('tabindex', '-1'); // it scrolls, so Page Down needs it to take focus
    const log = this.view.querySelector('.lobby-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
    this.syncStages();
    if (name === 'saferoom') this._paintSaferoomClock();
  }

  menuButton(action, label, meta, icon, cls = '', extra = '') {
    return '<button type="button" class="menu-btn ' + cls + '" data-action="' + action + '" ' + extra + '>' +
      '<span class="menu-btn-copy"><span class="menu-btn-label">' + label + '</span>' +
      (meta ? '<span class="menu-btn-meta">' + meta + '</span>' : '') + '</span>' +
      '<span class="menu-btn-mark" aria-hidden="true">' + ico(icon) + '</span></button>';
  }

  renderMenu() {
    const snap = this.profileSnapshot();
    const signed = this.signedInUser();
    return this.header('Stay quiet') +
      '<div class="menu-watch" aria-hidden="true"><span class="menu-watch-ring"></span><span class="menu-watch-iris"></span></div>' +
      '<div class="menu-main"><div class="menu-left">' +
      '<div class="eyebrow title-kicker"><span></span> Something is listening</div>' +
      '<h1 class="main-title">' + this.logo() + '</h1>' +
      '<p class="lede">Hold still. It cannot find what does not move.</p>' +
      '<nav class="menu-actions" aria-label="Main menu">' +
      this.menuButton('play', 'Play', 'Campaign, Gauntlet, Challenges, Free Play', 'play', 'menu-btn-play', 'data-autofocus') +
      this.menuButton('prep', 'Prep Room', 'Look, perks, charms, and loadout', 'prep') +
      this.menuButton('credits', 'Profile', signed ? ('Signed in as ' + esc(signed)) : ('Guest · Lv ' + snap.level + ' · ' + snap.marks + ' Marks'), 'profile') +
      this.menuButton('settings', 'Settings', 'Display, audio, controls, field notes', 'settings') +
      '</nav></div>' +
      '<aside class="menu-run panel">' +
      '<div class="run-image">' + this.image(this.selection.map) + '<span class="image-tag">Last chosen</span></div>' +
      '<div class="run-body"><div class="eyebrow">' + esc(this.mission().name) + '</div><h2>' + esc(this.map().name) + '</h2>' +
      '<dl class="mini-summary"><div><dt>Monster</dt><dd>' + esc(this.monsterLabel().name) + '</dd></div><div><dt>Best time</dt><dd>' +
      esc(this.bestTime(this.selection) ?? '—') + '</dd></div><div><dt>Profile</dt><dd>Lv ' + snap.level + ' · ' + snap.marks + ' Marks</dd></div></dl>' +
      '</div></aside></div>' +
      this.footer('<span class="warning">' + ico('warn') + ' Flashing lights and sudden loud noises. Best with headphones.</span>');
  }

  renderPlay() {
    const modes = [
      ['campaign', 'Campaign', 'Find Nell · pick a chapter', 'book'],
      ['gauntlet', 'Gauntlet', 'Twenty nights · continues a save', 'warn'],
      ['challenges', 'Challenges', 'This week’s shared run', 'credits'],
      ['freeplay', 'Free Play', 'Pick the map, monster, and mission', 'solo'],
    ];
    return this.header('Play') +
      '<div class="content play-shell"><div class="page-heading"><div><div class="eyebrow">Choose a mode</div>' +
      '<h2>Play</h2></div>' + btn('back', ico('back') + ' Back', 'ghost') + '</div>' +
      '<p class="lede small-lede">Four ways in. Start is one click once you are on the mode page.</p>' +
      '<nav class="play-modes mode-choice mode-grid" aria-label="Play modes">' +
      modes.map(([action, label, meta, icon], n) =>
        '<button type="button" class="play-mode mode-choice-btn mode-card" data-action="' + action + '"' + (n === 0 ? ' data-autofocus' : '') + '>' +
        '<span class="play-mode-icon">' + ico(icon) + '</span><span class="play-mode-copy"><b>' + label + '</b><small>' + meta + '</small></span>' +
        ico('arrow') + '</button>').join('') +
      '</nav></div>' +
      this.footer('Campaign and Challenges open a level select. Gauntlet goes straight in.');
  }

  apiBase() {
    const override = new URLSearchParams(location.search).get('server');
    if (override) {
      try { return new URL(override.includes('://') ? override : 'https://' + override).origin; } catch { /* use the page */ }
    }
    if (/^(localhost|127(\.\d+){3}|\[::1\])$/.test(location.hostname)) return location.origin;
    try { return new URL(window.HOLD_STILL_COOP_URL).origin; } catch { return location.origin; }
  }

  loadBoards() {
    const board = this.boardKind ?? 'solo';
    const week = weekNumber();
    const kind = this.screen === 'mode' ? (this.modeKind || 'challenges') : 'challenges';
    const key = kind + ':' + week + ':' + board;
    if (this._boardKey === key && (this._boardLoading || this.boardRows)) return;
    this._boardKey = key;
    this._boardLoading = true;
    const path = kind === 'campaign'
      ? '/api/campaign/board?board=' + encodeURIComponent(board)
      : '/api/weekly/board?week=' + week + '&board=' + encodeURIComponent(board);
    fetch(this.apiBase() + path)
      .then((res) => res.ok ? res.json() : { rows: [] })
      .then((data) => {
        this.boardRows = Array.isArray(data.rows) ? data.rows : [];
        this._boardLoading = false;
        if (this.screen === 'mode' || this.screen === 'boards' || this.screen === 'challenges') this.render();
      })
      .catch(() => { this._boardLoading = false; this.boardRows = []; });
  }

  modePreview() {
    const kind = this.modeKind;
    if (kind === 'campaign') {
      const ch = chapterById(this.briefingChapter) ?? CHAPTERS[0];
      return {
        map: ch.mapId,
        monster: this.catalog.monsters.find((m) => m.id === ch.monster)?.name ?? ch.monster,
        mission: this.catalog.missions.find((m) => m.id === ch.mission)?.name ?? ch.mission,
        note: 'Chapter ' + ch.id + (ch.boss ? ' · Boss' : ''),
      };
    }
    if (kind === 'gauntlet' || kind === 'challenges') {
      const snap = this.profileSnapshot();
      const save = snap.gauntletRun;
      const weekly = kind === 'challenges';
      const resume = canResumeGauntlet(save) && !!save.weekly === weekly;
      const level = resume ? currentGauntletLevel(save) : currentGauntletLevel(this.previewGauntletRun);
      if (level) {
        return {
          map: level.mapId,
          monster: this.catalog.monsters.find((m) => m.id === level.monster)?.name ?? level.monster,
          mission: this.catalog.missions.find((m) => m.id === level.mission)?.name ?? level.mission,
          note: 'Night ' + ((level.level || (save?.index || 0) + 1)) + (resume ? ' · saved run' : ''),
        };
      }
      return {
        map: this.selection.map,
        monster: this.monster().name,
        mission: this.mission().name,
        note: weekly ? 'Week ' + weekNumber() : GAUNTLET_LEVELS + ' nights',
      };
    }
    return {
      map: this.selection.map,
      monster: this.monster().name,
      mission: this.mission().name,
      note: 'Free Play',
    };
  }

  modeBadges(kind) {
    const snap = this.profileSnapshot();
    if (kind === 'campaign') {
      const n = (snap.completedChapters ?? []).length;
      return n ? [n + ' chapter' + (n === 1 ? '' : 's') + ' cleared'] : ['No campaign badges yet'];
    }
    if (kind === 'gauntlet') {
      const depth = snap.gauntlet?.bestDepth?.solo || 0;
      const badges = ['Best depth ' + depth];
      if (snap.gauntlet?.conqueror) badges.push('Gauntlet Conqueror');
      return badges;
    }
    if (kind === 'challenges') {
      const week = weekNumber();
      return ['Week ' + week + ' challenge'];
    }
    return ['No Free Play badges'];
  }

  renderMode() {
    const kind = this.modeKind || 'freeplay';
    const snap = this.profileSnapshot();
    const preview = this.modePreview();
    const map = this.catalog.maps.find((m) => m.id === preview.map) ?? this.map();
    const difficulty = this.selection.difficulty === 'easy' ? 'story' : (this.selection.difficulty || 'standard');
    const titles = { campaign: 'Campaign', gauntlet: 'Gauntlet', challenges: 'Challenges', freeplay: 'Free Play' };
    const resume = kind === 'gauntlet' && canResumeGauntlet(snap.gauntletRun) && !snap.gauntletRun.weekly
      || kind === 'challenges' && canResumeGauntlet(snap.gauntletRun) && snap.gauntletRun.weekly;
    const locked = kind === 'gauntlet' && !isGauntletUnlocked(snap);
    const startAction = kind === 'campaign' ? 'start-campaign' : kind === 'gauntlet' ? (resume ? 'resume-gauntlet' : 'start-gauntlet')
      : kind === 'challenges' ? (resume ? 'resume-gauntlet' : 'start-weekly') : 'start-solo';
    const startLabel = locked ? 'Locked' : resume ? 'Continue' : 'Start';
    const strayMax = Number(this.settings.values.wildcardMax ?? 1);
    const strayChance = Number(this.settings.values.wildcardChance ?? 35);
    const rows = this.boardRows ?? [];
    const showBoards = kind === 'campaign' || kind === 'challenges';
    const freeSetup = kind === 'freeplay' ? this.freePlaySetup() : '';
    const boardLine = (r) => '#' + (r.rank || '') + ' ' + esc(r.username || r.accountId || '') +
      (r.chapters != null ? ' · ' + r.chapters + ' chapters' : r.depth != null ? ' · night ' + r.depth : '');
    const difficultyLabel = (DIFFICULTIES.find(([id]) => id === difficulty) || DIFFICULTIES[1])[1];
    const party = this.lobby?.players ?? [];
    return this.header(titles[kind] || 'Mode') +
      '<div class="content mode-shell modepage-shell"><div class="mode-scroll">' +
      '<div class="page-heading"><div><div class="eyebrow">Lobby</div>' +
      '<h2>' + esc(titles[kind] || 'Mode') + '</h2></div>' + btn('back', ico('back') + ' Back', 'ghost') + '</div>' +
      '<div class="mode-page modepage-grid" data-mode="' + esc(kind) + '">' +
      '<section class="panel mode-preview"><div class="run-image">' + this.image(map.id) + '<span class="image-tag">' + esc(preview.note) + '</span></div>' +
      '<div class="run-body"><div class="eyebrow">Tonight</div><h2>' + esc(map.name) + '</h2>' +
      '<p class="mode-preview-line">' + esc(preview.monster) + ' · ' + esc(preview.mission) + '</p>' +
      '<dl class="mini-summary"><div><dt>Map</dt><dd>' + esc(map.name) + '</dd></div><div><dt>Monster</dt><dd>' + esc(preview.monster) + '</dd></div>' +
      '<div><dt>Mission</dt><dd>' + esc(preview.mission) + '</dd></div></dl></div></section>' +
      '<div class="mode-side">' +
      '<section class="panel mode-panel"><div class="eyebrow">Party</div>' +
      '<div class="mode-party"><label class="field"><span>Your name</span><input id="hs-host-name" maxlength="18" autocomplete="off" value="' + esc(this.settings.values.playerName) + '"></label>' +
      '<div class="row">' + btn('create-room', 'Invite friends', 'ghost') + btn('coop', 'Join with a code', 'ghost') + '</div>' +
      (party.length ? '<ul class="mode-party-list player-slots">' + party.map((p) => '<li class="player-slot"><b>' + esc(p.name) + '</b><span>' + (p.ready ? 'Ready' : 'Not ready') + '</span></li>').join('') + '</ul>' : '<p class="mode-party-empty">Solo · no party yet</p>') +
      '</div></section>' +
      '<section class="panel mode-panel"><div class="eyebrow">Difficulty</div><div class="mode-difficulty" role="group" aria-label="Difficulty">' +
      DIFFICULTIES.map(([id, label]) => '<button type="button" class="btn ' + (difficulty === id ? 'primary' : 'ghost') + '" data-difficulty="' + id + '">' + label + '</button>').join('') +
      '</div></section>' +
      '<section class="panel mode-panel"><div class="eyebrow">Badges</div><ul class="mode-badges">' + this.modeBadges(kind).map((b) => '<li>' + esc(b) + '</li>').join('') + '</ul>' +
      (locked ? '<p class="muted">Gauntlet unlocks after campaign chapter 20.</p>' : '') +
      '</section>' +
      (showBoards ? '<section class="panel mode-panel"><div class="eyebrow">Leaderboard</div><div class="mode-board">' +
        (rows.length ? rows.slice(0, 5).map((r) => '<p>' + boardLine(r) + '</p>').join('') : '<p class="muted">' + (this._boardLoading ? 'Loading scores…' : 'No scores yet.') + '</p>') +
        '</div></section>' : '') +
      '</div></div>' + freeSetup +
      '</div><div class="mode-start setup-bottom panel">' +
      '<p class="mode-start-meta">' + esc(map.name) + ' · ' + esc(difficultyLabel) + '</p>' +
      btn(startAction, startLabel + ' ' + ico('arrow'), 'primary large', locked ? 'disabled' : 'data-autofocus') +
      (kind === 'freeplay' ? btn('daily', 'Daily run') : '') +
      '</div></div>' +
      this.footer(kind === 'freeplay' ? 'Free Play rewards only Marks and XP.' : 'Start uses the defaults on this page.');
  }

  freePlaySetup() {
    const s = this.selection;
    const snap = this.profileSnapshot();
    const stray = this.freePlay ?? {};
    const straysOn = stray.straysOn !== false && this.settings.values.wildcardOn !== false;
    const strayMax = Number(stray.strayMax ?? this.settings.values.wildcardMax ?? 1);
    const strayChance = Number(stray.strayChance ?? this.settings.values.wildcardChance ?? 35);
    const option = (field, entry) => {
      const on = s[field] === entry.id;
      const locked = field === 'monster' ? !isMonsterUnlocked(snap, entry.id) : field === 'mission' ? !isMissionUnlocked(snap, entry.id) : false;
      return '<button type="button" class="choice-card ' + (on ? 'chosen' : '') + (locked ? ' locked' : '') + '" data-pick="' + field + '" data-value="' +
        esc(entry.id) + '" aria-pressed="' + on + '"' + (locked ? ' disabled' : '') + '><span class="choice-text"><b>' + esc(entry.name) + '</b></span></button>';
    };
    const picker = (field, label, current, cards) =>
      '<div class="mode-picker" data-picker="' + field + '">' +
      '<button type="button" class="mode-picker-face" data-picker-toggle="' + field + '" data-pick="' + field + '" data-value="' + esc(current.id) + '">' +
      '<span>' + label + '</span><b>' + esc(current.name) + '</b></button>' +
      '<div class="mode-picker-list choice-list compact-picks" hidden>' + cards + '</div></div>';
    return '<section class="mode-setup panel"><div class="mode-setup-head"><div class="eyebrow">Setup</div>' +
      '<p class="mode-reward">Marks and XP only</p></div>' +
      '<div class="mode-setup-grid">' +
      picker('map', 'Map', this.map(), this.catalog.maps.map((m) => '<button type="button" class="choice-card ' + (m.id === s.map ? 'chosen' : '') + '" data-pick="map" data-value="' + esc(m.id) + '"><span class="choice-text"><b>' + esc(m.name) + '</b></span></button>').join('')) +
      picker('monster', 'Monster', this.monster(), this.catalog.monsters.map((m) => option('monster', m)).join('')) +
      picker('mission', 'Mission', this.mission(), this.catalog.missions.map((m) => option('mission', m)).join('')) +
      '</div>' +
      '<div class="mode-strays stray-controls' + (straysOn ? '' : ' is-off') + '"><div class="row"><span>Strays</span>' +
      '<button type="button" class="btn ' + (straysOn ? 'primary' : 'ghost') + '" data-strays="on">On</button>' +
      '<button type="button" class="btn ' + (straysOn ? 'ghost' : 'primary') + '" data-strays="off">Off</button></div>' +
      '<details class="mode-strays-more"><summary>Custom</summary>' +
      '<label class="field inline-field"><span>Max Strays</span><input id="hs-stray-max" type="range" min="0" max="3" step="1" value="' + strayMax + '" style="--pct:' + (strayMax / 3 * 100) + '%"' + (straysOn ? '' : ' disabled') + '><output>' + strayMax + '</output></label>' +
      '<label class="field inline-field"><span>Spawn chance</span><input id="hs-stray-chance" type="range" min="0" max="100" step="1" value="' + strayChance + '" style="--pct:' + strayChance + '%"' + (straysOn ? '' : ' disabled') + '><output>' + strayChance + '%</output></label>' +
      '</details></div></section>';
  }

  renderChallenges() {
    const week = weekNumber();
    const mods = modifiersForWeek(week);
    return this.header('Challenges') +
      '<div class="content"><div class="page-heading"><div><div class="eyebrow">Level select · week ' + week + '</div>' +
      '<h2>Challenges</h2></div>' + btn('back', ico('back') + ' Back', 'ghost') + '</div>' +
      '<p class="lede small-lede">Same seed and loadout for everyone this week. Pick the challenge, then start from the mode page.</p>' +
      '<div class="level-select challenge-levels">' +
      '<button type="button" class="level-card choice-card chosen" data-action="challenge-level" data-autofocus>' +
      '<span class="choice-text"><b>Week ' + week + ' challenge</b><small>' + mods.map((m) => esc(m.name)).join(' · ') + '</small></span></button>' +
      '<button type="button" class="level-card choice-card" data-action="daily">' +
      '<span class="choice-text"><b>Daily run</b><small>' + esc(dailyPlan().date) + ' · same run for everyone today</small></span></button>' +
      '</div></div>' + this.footer('Top 10 earn a week badge and trophy.');
  }

  bestKey(s) { return [s.map, s.monster, s.mission, s.coop ? 'coop' : 'solo'].join(':'); }

  bestSeconds(s) {
    try {
      const n = JSON.parse(localStorage.getItem('holdStill.ui.records.v1') || '{}')[this.bestKey(s)];
      return typeof n === 'number' ? n : null;
    } catch { return null; }
  }

  bestTime(s) {
    const n = this.bestSeconds(s);
    return n === null ? null : clock(n);
  }

  recordEscape(s) {
    try {
      const data = JSON.parse(localStorage.getItem('holdStill.ui.records.v1') || '{}');
      const key = this.bestKey(s);
      const previous = typeof data[key] === 'number' ? data[key] : null;
      if (previous === null || s.seconds < previous) data[key] = s.seconds;
      localStorage.setItem('holdStill.ui.records.v1', JSON.stringify(data));
      return { best:data[key], isNew:previous === null || s.seconds < previous };
    } catch { return { best:null, isNew:false }; }
  }

  profileSnapshot() {
    const p = this.profile?.get();
    if (!p) return { level: 1, xp: 0, marks: 0, unlockedPerks: [], unlockedCharms: [], stash: {}, stats: {}, completedChapters: [], journal: {} };
    const prog = xpProgress(p.xp);
    return { ...p, level: prog.level, xpIntoLevel: prog.current, xpToNext: prog.needed };
  }

  unlockedPerkSet() {
    return new Set(selectablePerkIds(this.profile?.get?.() ?? this.profileSnapshot()));
  }

  signedInUser() {
    return this.profile?.signedIn ? this.profile.username : '';
  }

  filteredSoloPerks() {
    return this.soloPerkSlots().filter(Boolean);
  }

  /** Slot-indexed solo perks; '' marks an empty slot so later slots keep their place. */
  soloPerkSlots() {
    const ok = this.unlockedPerkSet();
    const slots = perkEquipSlots(this.profileSnapshot().level);
    return (this.selection.soloPerks ?? []).slice(0, slots).map((id) => (id && ok.has(id) ? id : ''));
  }

  buyPerk(perkId) {
    if (!this.profile) return;
    const r = purchasePerk(this.profile, perkId);
    if (!r.ok) this.toast(r.reason === 'marks' ? 'Not enough Marks' : r.reason === 'level' ? 'Level too low' : 'Cannot unlock', 'danger');
    else this.toast('Perk unlocked', 'info');
    this.render();
  }

  setEquippedCosmetics(equipped) {
    const next = cleanEquippedCosmetics(equipped);
    this.equippedCosmetics = next;
    this.profile?.setEquippedCosmetics?.(next);
    if (this.screen === 'lobby') this.emitPickCosmetics();
    this.render();
  }

  emitPickCosmetics() {
    this.emit('pick-cosmetics', {
      cosmetics: this.equippedCosmetics,
      colors: this.appearanceColors,
      hungTrophies: this.hungTrophies,
      cleanEscapes: this.profile?.get()?.cleanEscapes,
    });
  }

  setHungTrophies(hung) {
    this.hungTrophies = cleanHungTrophies(hung);
    this.profile?.setHungTrophies?.(this.hungTrophies);
    if (this.screen === 'lobby') this.emitPickCosmetics();
    this.render();
  }

  setAppearanceColor(slot, value) {
    const next = cleanAppearanceColors({ ...this.appearanceColors, [slot]: value }, this.equippedCosmetics);
    this.appearanceColors = next;
    this.profile?.setAppearanceColors?.(next);
    if (this.screen === 'lobby') this.emitPickCosmetics();
    this.render();
  }

  chooseCosmetic(id) {
    const spec = COSMETICS[id];
    if (!spec) return;
    const snap = this.profileSnapshot();
    const check = canUnlockCosmetic({ ...snap, level: snap.level }, id);
    const locked = !check.ok && !check.owned;
    if (locked) {
      this.previewCosmetics = { ...this.previewCosmetics, [spec.slot]: id };
      this.toast('Preview only — unlock to equip', 'info');
      this.render();
      return;
    }
    if (!check.owned && spec.unlock?.type === 'marks' && check.cost > 0) {
      const r = purchaseCosmetic(this.profile, id);
      if (!r.ok) {
        this.toast('Cannot unlock', 'danger');
        return;
      }
    } else if (!check.owned && spec.unlock?.type !== 'free' && spec.unlock?.type !== 'marks') {
      this.profile?.unlockCosmetic?.(id);
    }
    const preview = { ...this.previewCosmetics };
    delete preview[spec.slot];
    this.previewCosmetics = preview;
    const wins = this.profileSnapshot()?.gauntlet?.unbrokenWin || 0;
    const next = equipCosmeticPair(this.equippedCosmetics, id, wins);
    this.setEquippedCosmetics(next);
  }

  chooseLoadoutItem(id) {
    const snap = this.profileSnapshot();
    const slots = loadoutSlotCount(snap.level);
    const stash = snap.stash ?? {};
    const next = [...(this.equippedLoadout ?? [])].slice(0, slots).map((id) => id || '');
    while (next.length < slots) next.push('');
    const target = this.prepSlotTarget?.kind === 'stash' ? this.prepSlotTarget.index : null;
    if (target != null && target < slots) {
      if (next[target] === id) next[target] = '';
      else if ((stash[id] ?? 0) > 0) {
        const other = next.indexOf(id);
        if (other >= 0) next[other] = next[target] ?? '';
        next[target] = id;
      }
      this.prepSlotTarget = null;
    } else if (next.includes(id)) {
      next.splice(next.indexOf(id), 1);
    } else if ((stash[id] ?? 0) > 0) {
      const empty = next.length < slots ? next.length : 0;
      next[empty] = id;
    }
    this.setEquippedLoadout(next);
  }

  removeLoadoutSlot(index) {
    const next = [...(this.equippedLoadout ?? [])];
    if (index >= 0 && index < next.length) next[index] = '';
    this.setEquippedLoadout(next);
  }

  buyItem(itemId) {
    if (!this.profile) return;
    const r = purchaseItem(this.profile, itemId);
    if (!r.ok) this.toast(r.reason === 'marks' ? 'Not enough Marks' : r.reason === 'level' ? 'Level too low' : 'Cannot buy', 'danger');
    else this.toast('Added to stash', 'info');
    this.render();
  }

  setEquippedLoadout(loadout) {
    const level = this.profile?.level ?? 1;
    const slots = loadoutSlotCount(level);
    // Keep '' holes in memory so an item chosen for slot 2 stays in slot 2; saves and co-op get the compact list.
    const kept = (loadout ?? []).slice(0, slots).map((id) => id || '');
    while (kept.length && !kept[kept.length - 1]) kept.pop();
    const clean = kept.filter(Boolean);
    this.equippedLoadout = kept;
    this.profile?.setEquippedLoadout(clean);
    if (this.screen === 'lobby') this.emit('set-loadout', { loadout: clean });
    this.render();
  }

  resetProgression() {
    this.profile?.reset();
    this.equippedLoadout = [];
    this.equippedCharms = [];
    this.equippedCosmetics = {};
    this.appearanceColors = {};
    this.previewCosmetics = {};
    this.selection.soloPerks = [];
    this.toast('Profile reset', 'info');
    this.render();
  }

  loadoutPicker(section = '05') {
    const snap = this.profileSnapshot();
    const slots = loadoutSlotCount(snap.level);
    const equipped = [...(this.equippedLoadout ?? [])];
    while (equipped.length < slots) equipped.push('');
    const stash = snap.stash ?? {};
    const rows = equipped.slice(0, slots).map((pick, i) => {
      const opts = ['<option value=""' + (!pick ? ' selected' : '') + '>— None —</option>']
        .concat(Object.keys(stash).sort().filter((id) => itemInPlay(id)).map((id) => {
          const label = this.catalog.items[id]?.label ?? id;
          const sel = id === pick ? ' selected' : '';
          return '<option value="' + esc(id) + '"' + sel + '>' + esc(label) + ' (' + stash[id] + ')</option>';
        }));
      return '<label class="field"><span>Loadout slot ' + (i + 1) + '</span><select data-loadout-slot="' + i + '">' + opts.join('') + '</select></label>';
    }).join('');
    const wrong = equipped.filter((id) => id && !stash[id]);
    return '<section class="setup-loadout panel"><h3 class="section-title"><span>' + section + '</span> Starting loadout</h3>' +
      '<p class="map-description">Equip stash items to spawn in your inventory when a run starts (consumed from stash). ' +
      (slots < 2 ? 'Reach <b>level 10</b> for a second starting-item slot.' : 'Two item slots available.') + '</p>' +
      rows +
      (wrong.length ? '<p class="form-error" role="alert">Stash empty for: ' + esc(wrong.join(', ')) + '</p>' : '') +
      '</section>';
  }

  perkCards({ max = 1, active = [], taken = new Set(), disabled = false, section = '04' }) {
    const unlocked = this.unlockedPerkSet();
    const picks = new Set(active);
    return '<section class="setup-perks panel"><h3 class="section-title"><span>' + section + '</span> Survivor perks</h3><p class="map-description">' +
      (max === 1 ? 'Pick <b>one</b> unlocked perk for the team. No duplicate picks — every choice applies to all survivors.' : 'Choose up to <b>' + max + '</b> unlocked perk' + (max === 1 ? '' : 's') + ' for this run. Extra slots unlock at levels 25 and 50.') +
      '</p><div class="choice-list perk-grid">' + PERKS.map((p) => {
        const on = picks.has(p.id);
        const locked = !unlockAllEnabled() && !unlocked.has(p.id);
        const blocked = !on && (taken.has(p.id) || (max > 1 && picks.size >= max));
        const off = disabled || blocked || locked;
        const spec = perkUnlockSpec(p.id);
        const lockNote = locked && spec && !spec.free ? ' · ' + spec.marks + ' Marks · Lv ' + spec.level : (locked ? ' · Locked' : '');
        return '<button type="button" class="choice-card perk-card ' + (on ? 'chosen' : '') + (locked ? ' locked' : '') + '" data-perk="' + p.id + '" ' +
          (off ? 'disabled' : '') + ' aria-pressed="' + on + '"><span class="choice-radio" aria-hidden="true"></span><span class="choice-text"><b>' + esc(p.name) +
          '</b><small>+ ' + esc(p.upside) + ' · − ' + esc(p.downside) + lockNote + '</small></span></button>';
      }).join('') + '</div>' +
      (active.length ? '<p class="muted perk-active">Active: ' + active.map((id) => esc(PERKS.find((p) => p.id === id)?.name ?? id)).join(', ') + '</p>' : '') +
      '</section>';
  }

  charmPicker(section = '05') {
    const snap = this.profileSnapshot();
    const slots = charmEquipSlots(snap.level);
    const owned = new Set(unlockAllEnabled() ? CHARMS.map((c) => c.id) : (snap.unlockedCharms ?? []));
    const equipped = [...(this.equippedCharms ?? [])].filter((id) => owned.has(id)).slice(0, slots);
    while (equipped.length < slots) equipped.push('');
    const cards = CHARMS.map((c) => {
      const on = equipped.includes(c.id);
      const locked = !owned.has(c.id);
      const full = !on && equipped.filter(Boolean).length >= slots;
      return '<button type="button" class="choice-card perk-card ' + (on ? 'chosen' : '') + (locked ? ' locked' : '') + '" data-charm="' + c.id + '" ' +
        (locked || full ? 'disabled' : '') + ' aria-pressed="' + on + '"><span class="choice-radio" aria-hidden="true"></span><span class="choice-text"><b>' +
        esc(c.name) + '</b><small>' + esc(c.blurb) + (locked ? ' · Find in a match and escape' : '') + '</small></span></button>';
    }).join('');
    return '<section class="setup-perks panel"><h3 class="section-title"><span>' + section + '</span> Charms</h3>' +
      '<p class="map-description">No downside. Unlock by escaping with a found charm. ' +
      (slots < 2 ? 'A second slot unlocks at <b>level 15</b>.' : 'Two charm slots.') +
      ' Charms are yours alone in co-op.</p><div class="choice-list perk-grid">' + cards + '</div></section>';
  }

  renderCampaign() {
    const snap = this.profileSnapshot();
    const completion = campaignCompletion(snap);
    const soloDone = new Set(completion.soloChapters);
    const coopDone = new Set(completion.coopChapters);
    const cards = CHAPTERS.map((ch) => {
      const soloOpen = isChapterUnlocked(snap, ch.id, { mode: 'solo' });
      const coopOpen = isChapterUnlocked(snap, ch.id, { mode: 'coop' });
      const unlocked = soloOpen || coopOpen;
      const monster = this.catalog.monsters.find((m) => m.id === ch.monster);
      const mission = this.catalog.missions.find((m) => m.id === ch.mission);
      const cleared = soloDone.has(ch.id) || coopDone.has(ch.id);
      const state = !unlocked ? 'locked' : (cleared ? 'cleared' : 'open');
      const status = state === 'locked' ? 'Locked' : state === 'cleared' ? 'Cleared' : 'Open';
      const soloStatus = !soloOpen ? 'Solo locked' : (soloDone.has(ch.id) ? 'Solo cleared' : 'Solo open');
      const coopStatus = !coopOpen ? 'Co-op locked' : (coopDone.has(ch.id) ? 'Co-op cleared' : 'Co-op open');
      return '<button type="button" class="choice-card chapter-card level-card is-' + state + (ch.boss ? ' is-boss' : '') + '" data-action="briefing" data-chapter="' + ch.id + '" ' +
        (unlocked ? '' : 'disabled ') + (ch.id === 1 ? ' data-autofocus' : '') + ' title="' + soloStatus + ' · ' + coopStatus + '">' +
        '<span class="level-index">' + String(ch.id).padStart(2, '0') + '</span>' +
        '<span class="choice-text"><b>' + esc(monster?.name ?? ch.monster) + '</b><small>' + esc(mission?.name ?? ch.mission) + (ch.boss ? ' · Boss' : '') + '</small></span>' +
        '<span class="level-state">' + status + '</span></button>';
    }).join('');
    const actOpen = isActOpen(snap);
    const actCards = readyActChapters().map((ch) => {
      const soloOpen = isChapterUnlocked(snap, ch.id, { mode: 'solo' });
      const coopOpen = isChapterUnlocked(snap, ch.id, { mode: 'coop' });
      const unlocked = actOpen && (soloOpen || coopOpen);
      const monster = this.catalog.monsters.find((m) => m.id === ch.monster);
      const mission = this.catalog.missions.find((m) => m.id === ch.mission);
      const soloStatus = !soloOpen ? 'Solo locked' : (soloDone.has(ch.id) ? 'Solo cleared' : 'Solo open');
      const coopStatus = !coopOpen ? 'Co-op locked' : (coopDone.has(ch.id) ? 'Co-op cleared' : 'Co-op open');
      return '<button type="button" class="choice-card chapter-card ' + (unlocked ? '' : 'locked') + (soloDone.has(ch.id) || coopDone.has(ch.id) ? ' chosen' : '') + '" data-action="briefing" data-chapter="' + ch.id + '" ' +
        (unlocked ? '' : 'disabled ') + '><span class="choice-radio" aria-hidden="true"></span><span class="choice-text"><b>' +
        ch.id + '. ' + esc(ch.title) + '</b><small>' + esc(monster?.name ?? ch.monster) + ' · ' + esc(mission?.name ?? ch.mission) + ' · ' + soloStatus + ' · ' + coopStatus + '</small></span></button>';
    }).join('');
    const actBlock = '<div class="page-heading" style="margin-top:28px"><div><div class="eyebrow">Optional · Nell\'s List</div>' +
      '<h2>Nell\'s List</h2></div></div>' +
      (actOpen
        ? '<p class="lede small-lede">Nell\'s list is not finished. These nights are optional and do not change the campaign ending, Gauntlet, or campaign rewards. Nell speaks only through the briefings.</p>' +
          (actCards ? '<div class="choice-list chapter-list">' + actCards + '</div>' : '<p class="muted">No list chapters are ready yet.</p>')
        : '<p class="lede small-lede">Locked until you clear campaign chapter 20 in solo or co-op. Opening the list in one mode opens it in both.</p>');
    return this.header('Campaign') +
      '<div class="content setup-shell"><div class="setup-scroll"><div class="page-heading"><div><div class="eyebrow">Level select · 20 chapters</div>' +
      '<h2>Find Nell</h2></div>' + btn('back', ico('back') + ' Back','ghost') + '</div>' +
      '<p class="lede small-lede">Pick a chapter, then start from the lobby. Chapters 10, 15 and 20 are boss nights. Solo and co-op progress are tracked separately.</p>' +
      '<p class="muted">Solo campaign: ' + (completion.solo ? 'complete' : 'in progress') + ' · Co-op campaign: ' + (completion.coop ? 'complete' : 'in progress') + '</p>' +
      '<div class="choice-list chapter-list level-select">' + cards + '</div>' + actBlock + '</div></div>' +
      this.footer('Co-op: anyone who started the chapter unlocks it if someone escapes.');
  }

  renderGauntlet() {
    const snap = this.profileSnapshot();
    const open = isGauntletUnlocked(snap);
    const depth = snap.gauntlet?.bestDepth?.solo || 0;
    const resume = canResumeGauntlet(snap.gauntletRun) && !snap.gauntletRun.weekly;
    return this.header('Gauntlet') +
      '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">' + GAUNTLET_LEVELS + ' nights · permadeath</div>' +
      '<h2>The Gauntlet</h2></div>' + btn('back', ico('back') + ' Back','ghost') + '</div>' +
      (open
        ? '<p class="lede">Reach and escape night ' + GAUNTLET_LEVELS + '. Full missions. Items carry. Dead co-op players are out until the run ends. Challenges grant no extra items.</p>'
        : '<p class="lede">Unlocks after you clear campaign chapter 20.</p>') +
      '<section class="panel coop-card"><div class="eyebrow">Best depth</div><p>Solo ' + depth +
      ' · Duo ' + (snap.gauntlet?.bestDepth?.duo || 0) + ' · Squad ' + (snap.gauntlet?.bestDepth?.squad || 0) + '</p>' +
      (snap.gauntlet?.title ? '<p><b>Title:</b> ' + esc(snap.gauntlet.title) + '</p>' : '') +
      '<p class="muted">Badges: ' + ((snap.gauntlet?.badges ?? []).length ? esc((snap.gauntlet.badges ?? []).join(', ')) : 'none yet') + '</p></section>' +
      '<div class="setup-bottom panel" style="margin-top:20px">' +
      (open ? (
        (resume ? btn('resume-gauntlet', 'Continue Gauntlet · night ' + ((snap.gauntletRun.index || 0) + 1), 'primary large', 'data-autofocus') : '') +
        btn('start-gauntlet', resume ? 'Start a new run' : 'Start a run ' + ico('arrow'), resume ? 'ghost large' : 'primary large', resume ? '' : 'data-autofocus') +
        (resume ? btn('abandon-gauntlet-save', 'Abandon save', 'ghost large') : '')
      ) : '') +
      btn('boards', 'Leaderboard', 'ghost large') +
      '</div></div>' + this.footer(open
        ? (resume && (snap.gauntletRun.party?.length || 0) > 1
          ? 'Co-op Continue needs every saved player back. Nobody new can take a seat. Abandon deletes the save.'
          : 'Resume is allowed between nights. Abandon deletes the save.')
        : 'Beat Find Nell to unlock.');
  }

  renderWeekly() {
    const week = weekNumber();
    const mods = modifiersForWeek(week);
    return this.header('Weekly challenge') +
      '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">Week ' + week + ' · resets Monday UTC</div>' +
      '<h2>This week’s Gauntlet</h2></div>' + btn('back', ico('back') + ' Back','ghost') + '</div>' +
      '<p class="lede">Same seed, same loadout for everyone: ' + WEEKLY_LOADOUT.items.join(', ') + '. No charms. Profile unlocks do not apply.</p>' +
      '<section class="panel coop-card"><div class="eyebrow">Modifiers</div>' +
      mods.map((m) => '<p><b>' + esc(m.name) + '</b> — ' + esc(m.effect) + '</p>').join('') + '</section>' +
      '<div class="setup-bottom panel" style="margin-top:20px">' +
      btn('start-weekly', 'Go in ' + ico('arrow'), 'primary large', 'data-autofocus') +
      btn('daily', 'Daily run', 'ghost large') +
      btn('boards', 'Leaderboards', 'ghost large') +
      '</div></div>' + this.footer('Top 10: week badge + trophy. No charm rewards.');
  }

  renderDaily() {
    const plan = dailyPlan();
    const snap = this.profileSnapshot();
    const attempt = dailyAttemptForToday(snap.dailyAttempt, plan.date);
    const scoredOpen = canScoreDaily(snap.dailyAttempt, plan.date);
    const map = this.catalog.maps.find((m) => m.id === plan.mapId);
    const monster = this.catalog.monsters.find((m) => m.id === plan.monster);
    const mission = this.catalog.missions.find((m) => m.id === plan.mode);
    return this.header('Daily run') +
      '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">' + esc(plan.date) + ' · UTC · seed ' + plan.seed + '</div>' +
      '<h2>Today’s run</h2></div>' + btn('back', ico('back') + ' Back','ghost') + '</div>' +
      '<p class="lede">Same map, monster, mission and seed for everyone today. One scored attempt pays Marks and XP. Practice runs stay open.</p>' +
      '<section class="panel coop-card"><div class="eyebrow">Tonight</div>' +
      '<p><b>' + esc(map?.name ?? plan.mapId) + '</b> · ' + esc(monster?.name ?? plan.monster) + ' · ' + esc(mission?.name ?? plan.mode) + '</p>' +
      '<p class="muted">' + (scoredOpen ? 'Your scored attempt is still open.' : 'Scored attempt used for today. Practice is still open.') + '</p></section>' +
      '<div class="setup-bottom panel" style="margin-top:20px">' +
      btn('start-daily', (scoredOpen ? 'Go in ' : 'Practice ') + ico('arrow'), 'primary large', 'data-autofocus') +
      btn('host-daily', 'Host co-op', 'ghost large') +
      '</div></div>' + this.footer('Resets at 00:00 UTC. Solo or co-op.');
  }

  renderPhotos() {
    const photos = this.galleryPhotos ?? [];
    const body = photos.length
      ? '<div class="photo-gallery">' + photos.map((p) =>
        '<figure class="photo-card">' +
        '<img src="' + (p.thumb || p.png) + '" alt="">' +
        '<figcaption><b>' + esc(p.monster || 'Photo') + '</b><small>' + esc(p.mapId || '') + '</small></figcaption>' +
        '<div class="row">' +
        '<button type="button" class="btn small" data-photo-download="' + esc(p.id) + '">Download PNG</button>' +
        '<button type="button" class="btn small ghost" data-photo-delete="' + esc(p.id) + '">Delete</button>' +
        '</div></figure>').join('') + '</div>'
      : '<p class="muted">No photos yet. Use the camera on an Evidence mission.</p>';
    return this.header('Photos') +
      '<div class="content"><div class="page-heading"><div><div class="eyebrow">Gallery</div><h2>Photos</h2></div>' +
      btn('back', ico('back') + ' Back','ghost') + '</div>' + body + '</div>' +
      this.footer('Saved on this device. Download keeps a PNG.');
  }

  saferoomState() {
    const snap = this.profileSnapshot();
    const run = snap.gauntletRun ?? {};
    const s = this.saferoom ?? {};
    const total = Number(s.seconds) > 0 ? Number(s.seconds) : SAFE_ROOM_SECONDS;
    const left = Math.max(0, Math.ceil(s.left ?? total));
    const inventory = carriedInventory({ inventory: s.inventory ?? run.inventory });
    const slots = restockSlotCount({ inventorySlots: s.inventorySlots ?? run.inventorySlots, inventory });
    const battery = Number.isFinite(s.battery) ? s.battery : (Number.isFinite(run.battery) ? run.battery : 1);
    const weekly = !!(s.weekly ?? run.weekly);
    const modifiers = s.modifiers ?? run.modifiers ?? [];
    const party = s.party ?? run.party ?? [];
    const coop = !!(s.coop || party.length > 1);
    return {
      ...s, depth: s.depth ?? run.depth ?? 0, next: s.next ?? ((run.depth ?? 0) + 1),
      seconds: total, left, inventory, slots, battery, weekly, modifiers, party, coop,
      marks: snap.marks ?? 0, level: snap.level ?? 1, ready: !!s.ready,
    };
  }

  stopSaferoomClock() {
    if (this._saferoomTick) {
      clearInterval(this._saferoomTick);
      this._saferoomTick = null;
    }
  }

  startSaferoomClock() {
    this.stopSaferoomClock();
    const s = this.saferoom ?? (this.saferoom = {});
    const total = Number(s.seconds) > 0 ? Number(s.seconds) : SAFE_ROOM_SECONDS;
    s.seconds = total;
    if (s.left == null) s.left = total;
    if (this.options.freezeTimers) {
      this._paintSaferoomClock();
      return;
    }
    s.endsAt = Date.now() + Math.max(0, s.left) * 1000;
    this._paintSaferoomClock();
    this._saferoomTick = setInterval(() => {
      if (this.screen !== 'saferoom') {
        this.stopSaferoomClock();
        return;
      }
      s.left = Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000));
      this._paintSaferoomClock();
      if (s.left <= 0) {
        this.stopSaferoomClock();
        this.emit('gauntlet-continue', {});
      }
    }, 250);
  }

  _paintSaferoomClock() {
    const s = this.saferoomState();
    const page = this.view.querySelector('.page-saferoom');
    if (!page) return;
    page.classList.toggle('is-urgent', s.left <= SAFE_ROOM_URGENCY_SECONDS);
    const clock = page.querySelector('[data-saferoom-left]');
    if (clock) clock.textContent = String(s.left);
    const label = page.querySelector('[data-saferoom-clock-label]');
    if (label) label.textContent = s.left <= SAFE_ROOM_URGENCY_SECONDS ? 'Night starting' : 'Until next night';
    const bar = page.querySelector('[data-saferoom-bar]');
    if (bar) bar.style.width = Math.round((s.left / Math.max(1, s.seconds)) * 100) + '%';
  }

  restockSaferoomItem(itemId) {
    const store = this.profile;
    const run = store?.get()?.gauntletRun;
    if (!store || !run) {
      this.toast('No Gauntlet save to restock.', 'danger');
      return;
    }
    const result = restockBuyItem(store, run, itemId);
    if (!result.ok) {
      const why = result.reason === 'marks' ? 'Not enough Marks'
        : result.reason === 'level' ? 'Level too low'
        : result.reason === 'full' ? 'Inventory is full'
        : result.reason === 'weekly' ? 'Weekly loadout is fixed'
        : result.reason === 'coldStop' ? 'Cold Stop: restock is closed this break'
        : 'Cannot buy';
      this.toast(why, 'danger');
      this.render();
      return;
    }
    const label = this.catalog.items[itemId]?.label ?? itemId;
    this.saferoom = { ...(this.saferoom ?? {}), inventory: [...(result.run.inventory ?? [])], inventorySlots: result.run.inventorySlots, battery: result.run.battery };
    this.toast(label + ' added · ' + (unlockAllEnabled() ? 'free' : result.cost + ' Marks'), 'info');
    this.render();
  }

  restockSaferoomBattery() {
    const store = this.profile;
    const run = store?.get()?.gauntletRun;
    if (!store || !run) {
      this.toast('No Gauntlet save to restock.', 'danger');
      return;
    }
    const result = restockRefillBattery(store, run);
    if (!result.ok) {
      const why = result.reason === 'marks' ? 'Not enough Marks'
        : result.reason === 'full' ? 'Flashlight is already full'
        : result.reason === 'weekly' ? 'Weekly loadout is fixed'
        : result.reason === 'coldStop' ? 'Cold Stop: restock is closed this break'
        : 'Cannot refill';
      this.toast(why, 'danger');
      this.render();
      return;
    }
    this.saferoom = { ...(this.saferoom ?? {}), battery: 1, inventory: [...(result.run.inventory ?? this.saferoom?.inventory ?? [])] };
    this.toast('Flashlight refilled · ' + (unlockAllEnabled() ? 'free' : result.cost + ' Marks'), 'info');
    this.render();
  }

  renderSaferoom() {
    const s = this.saferoomState();
    const snap = this.profileSnapshot();
    const run = { ...(snap.gauntletRun ?? {}), inventory: s.inventory, inventorySlots: s.slots, battery: s.battery, weekly: s.weekly, modifiers: s.modifiers, depth: s.depth };
    const open = restockOpenForRun(run);
    const urgent = s.left <= SAFE_ROOM_URGENCY_SECONDS;
    const pct = Math.round((s.battery ?? 1) * 100);
    const slots = Array.from({ length: s.slots }, (_, i) => {
      const kind = s.inventory[i];
      const label = kind ? (this.catalog.items[kind]?.label ?? kind) : 'Empty';
      return '<li class="saferoom-slot' + (kind ? '' : ' is-empty') + '">' + (kind ? ico(kind) : '') +
        '<span><b>' + esc(label) + '</b><small>' + (kind ? 'Carried' : 'Open pocket') + '</small></span></li>';
    }).join('');
    const refill = canRefillBattery({ ...snap, level: snap.level }, run);
    const refillCost = unlockAllEnabled() ? 0 : (SHOP_ITEMS.battery?.marks ?? 0);
    const shop = Object.entries(SHOP_ITEMS).filter(([id]) => itemInPlay(id)).map(([id, spec]) => {
      const label = this.catalog.items[id]?.label ?? id;
      const can = canRestockItem({ ...snap, level: snap.level }, run, id);
      const locked = snap.level < spec.level && !unlockAllEnabled();
      const cost = unlockAllEnabled() ? 0 : spec.marks;
      const reason = !open.ok ? open.reason
        : locked ? 'level'
        : !can.ok ? can.reason : '';
      const note = reason === 'level' ? 'Lv ' + spec.level
        : reason === 'full' ? 'Pockets full'
        : reason === 'marks' ? 'Need Marks'
        : reason === 'weekly' ? 'Weekly'
        : reason === 'coldStop' ? 'Closed'
        : cost + ' Marks';
      return '<div class="saferoom-shop-row' + (can.ok ? '' : ' is-disabled') + '">' +
        '<span class="saferoom-shop-icon">' + ico(id) + '</span>' +
        '<span class="saferoom-shop-copy"><b>' + esc(label) + '</b><small>' + esc(this.catalog.items[id]?.description ?? '') + '</small></span>' +
        '<span class="saferoom-shop-cost mono">' + esc(note) + '</span>' +
        '<button type="button" class="btn small" data-saferoom-buy="' + esc(id) + '"' + (can.ok ? '' : ' disabled') + '>Buy</button></div>';
    }).join('');
    const restockNote = open.ok
      ? 'Spend Marks to fill empty pockets. Prices match the Prep Room shop.'
      : open.reason === 'weekly' ? 'Weekly runs keep the fixed loadout. Restock is closed.'
      : open.reason === 'coldStop' ? 'Cold Stop: restock opens only every other night.'
      : 'Restock is closed.';
    const party = (s.party ?? []).filter((p) => p && (p.name || p.id != null));
    const partyHtml = s.coop && party.length
      ? '<section class="panel saferoom-party"><div class="eyebrow">Party</div><ul>' +
        party.map((p) => {
          const mine = !s.coop || p.id === this.lobby?.playerId || p.id === 0;
          const ready = mine ? s.ready : false;
          return '<li><b>' + esc(p.name || 'Survivor') + '</b><span class="badge ' + (ready ? 'amber' : '') + '">' +
            (ready ? 'Ready' : (mine ? 'Not ready' : 'Waiting')) + '</span></li>';
        }).join('') + '</ul><p class="muted">Ready is local. The night still starts when the clock hits zero.</p></section>'
      : '';
    const receivedSlot = '<div class="saferoom-received-slot" data-saferoom-received>' +
      renderItemsReceived(s.received) +
      '</div>';
    return this.header('Safe room') +
      '<div class="content saferoom-shell">' +
      '<div class="page-heading saferoom-heading"><div><div class="eyebrow">Night ' + s.depth + ' cleared · next is night ' + s.next + '</div>' +
      '<h2>Safe room</h2></div>' +
      '<div class="saferoom-clock panel' + (urgent ? ' is-urgent' : '') + '" role="timer" aria-live="polite" aria-atomic="true">' +
      '<span class="eyebrow" data-saferoom-clock-label>' + (urgent ? 'Night starting' : 'Until next night') + '</span>' +
      '<b class="saferoom-clock-value mono" data-saferoom-left>' + s.left + '</b>' +
      '<span class="saferoom-clock-unit">seconds</span>' +
      '<div class="saferoom-clock-track"><i data-saferoom-bar style="width:' + Math.round((s.left / Math.max(1, s.seconds)) * 100) + '%"></i></div>' +
      '</div></div>' +
      '<p class="lede small-lede">Inventory carries into night ' + s.next + '. Ready to skip the wait. Save and quit only here — quitting mid-night counts as a death.</p>' +
      '<div class="saferoom-scroll"><div class="saferoom-grid">' +
      '<section class="panel saferoom-carry"><div class="panel-title"><h3>Carried</h3><span class="mono">' + s.marks + ' Marks</span></div>' +
      '<ul class="saferoom-slots">' + slots + '</ul>' +
      '<div class="saferoom-battery"><div><span class="eyebrow">Flashlight</span><b class="mono">' + pct + '%</b></div>' +
      '<button type="button" class="btn small" data-saferoom-refill' + (refill.ok ? '' : ' disabled') + '>' +
      (s.battery >= 0.999 ? 'Battery full' : ('Refill · ' + refillCost + ' Marks')) + '</button></div>' +
      partyHtml + '</section>' +
      '<section class="panel saferoom-shop"><div class="panel-title"><h3>Restock</h3><span class="mono">' + s.inventory.length + ' / ' + s.slots + '</span></div>' +
      '<p class="muted saferoom-shop-note">' + esc(restockNote) + '</p>' +
      '<div class="saferoom-shop-list">' + shop + '</div></section></div>' +
      receivedSlot +
      '</div>' +
      '<div class="setup-bottom panel saferoom-actions">' +
      btn('gauntlet-ready', (s.ready ? 'Continue now ' : 'Ready — continue now ') + ico('arrow'), 'primary large', 'data-autofocus') +
      btn('gauntlet-save-quit', 'Save and quit', 'ghost large') +
      btn('abandon', 'End the run', 'ghost large') +
      '</div></div>' + this.footer('One save per profile. A death or a new run deletes it.');
  }

  leaderboardTitleHtml(titles) {
    const list = titles ?? [];
    if (!list.length) return '';
    return list.map((title) => title === 'Survivor'
      ? ' · <img class="campaign-title-tag" src="/assets/models/cosmetics/campaign/titles/survivor_leaderboard_2x.png" alt="Survivor" style="image-rendering:pixelated;height:16px;vertical-align:middle">'
      : ' · ' + esc(title)).join('');
  }

  renderBoards() {
    const rows = this.boardRows ?? [];
    const board = this.boardKind ?? 'solo';
    return this.header('Boards') +
      '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">Gauntlet · weekly</div>' +
      '<h2>Leaderboards</h2></div>' + btn('back', ico('back') + ' Back','ghost') + '</div>' +
      '<div class="choice-list">' +
      ['solo','duo','squad'].map((b) => btn('board-' + b, b, b === board ? 'primary' : 'ghost')).join('') +
      '</div>' +
      '<section class="panel coop-card" style="margin-top:16px">' +
      (rows.length ? rows.map((r) => '<p>#' + (r.rank || '') + ' ' + esc(r.username || r.accountId) + leaderboardTitleHtml(r.titles) + ' · depth ' + (r.depth || 0) + '</p>').join('') : '<p class="muted">No scores yet.</p>') +
      '</section></div>' + this.footer('Signed-in scores land on the Render server.');
  }

  renderBriefing() {
    const ch = chapterById(this.briefingChapter) ?? CHAPTERS[0];
    const snap = this.profileSnapshot();
    const soloOpen = isChapterUnlocked(snap, ch.id, { mode: 'solo' });
    const coopOpen = isChapterUnlocked(snap, ch.id, { mode: 'coop' });
    const monster = this.catalog.monsters.find((m) => m.id === ch.monster);
    const mission = this.catalog.missions.find((m) => m.id === ch.mission);
    const map = this.catalog.maps.find((m) => m.id === ch.mapId);
    const heading = ch.act ? ch.title : (monster?.name ?? ch.monster);
    const metBefore = ch.act && metMonsterBeforeChapter(snap, ch);
    return this.header('Chapter ' + ch.id) +
      '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">' + (ch.act ? 'Nell\'s List' : 'Briefing') + '</div>' +
      '<h2>' + esc(heading) + '</h2></div>' + btn('back', ico('back') + ' Chapters','ghost') + '</div>' +
      '<p class="lede">' + esc(ch.story) + '</p>' +
      (metBefore ? '<p class="muted">You\'ve met this one before.</p>' : '') +
      '<section class="panel coop-card"><div class="eyebrow">Tonight</div>' +
      '<p><b>' + esc(mission?.name ?? ch.mission) + '</b>' + (ch.boss ? ' · Boss' : '') + ' · ' + esc(map?.name ?? ch.mapId) + '</p>' +
      '<p class="muted">' + esc(ch.mapBlurb) + '</p>' +
      '<p><b>Remember:</b> ' + esc(ch.teaches) + '</p>' + this.familyBadgeHtml(ch.monster) + '</section>' +
      '<div class="setup-bottom panel" style="margin-top:20px">' +
      (soloOpen ? btn('start-campaign', 'Go in ' + ico('arrow'), 'primary large', 'data-autofocus') : '') +
      (coopOpen ? btn('host-campaign', 'Host co-op', soloOpen ? 'ghost large' : 'primary large', soloOpen ? '' : 'data-autofocus') : '') +
      '</div></div>' + this.footer('Retry on fail. Progress saves to your profile.');
  }

  renderSetup() {
    const hosting = this.setupMode === 'host';
    const s = this.selection;
    const snap = this.profileSnapshot();
    const campaignRun = Number(s.campaignChapter) > 0;
    const dailyRun = !!s.daily;
    const option = (field, entry) => {
      const on = field === 'monster' ? (!s.unknown && s.monster === entry.id) : s[field] === entry.id;
      const locked = dailyRun || (campaignRun ? false
        : field === 'monster' ? !isMonsterUnlocked(snap, entry.id)
        : field === 'mission' ? !isMissionUnlocked(snap, entry.id) : false);
      return '<button type="button" class="choice-card ' + (on ? 'chosen' : '') + (locked ? ' locked' : '') + '" data-pick="' + field + '" data-value="' +
        esc(entry.id) + '" aria-pressed="' + on + '"' + (locked ? ' disabled' : '') + '>' +
        '<span class="choice-radio" aria-hidden="true"></span><span class="choice-text"><b>' + esc(entry.name) + '</b>' +
        '<small>' + esc(dailyRun ? 'Fixed for today’s daily run' : (locked ? 'Clear the campaign chapter to unlock' : (entry.description ?? entry.blurb ?? ''))) + '</small></span></button>';
    };
    return this.header(hosting ? 'Co-op / Host a room' : 'Solo / Prepare to go in') +
      '<div class="content setup-shell"><div class="setup-scroll"><div class="page-heading"><div><div class="eyebrow">' + (hosting ? 'Online co-op · 2–4 survivors' : 'Single player') + '</div>' +
      '<h2>' + (dailyRun ? (hosting ? 'Host today’s daily run' : 'Today’s daily run') : (hosting ? 'Host a room' : 'Choose your descent')) + '</h2></div><div class="row">' +
      (dailyRun ? '' : btn('daily', 'Daily run', 'ghost')) + btn('back', ico('back') + ' Back','ghost') + '</div></div>' +
      (dailyRun ? '<p class="lede">Same map, monster, mission and seed for everyone today.</p>' : '') +
      '<div class="setup-grid"><section class="setup-maps"><h3 class="section-title"><span>01</span> Map</h3><div class="map-grid">' +
      this.catalog.maps.map((m) => '<button type="button" class="map-card ' + (m.id === s.map ? 'chosen' : '') + (dailyRun ? ' locked' : '') + '" data-pick="map" data-value="' + esc(m.id) + '" aria-pressed="' + (m.id === s.map) + '"' + (dailyRun ? ' disabled' : '') + '>' +
        '<span class="map-thumb">' + this.image(m.id) + '<span class="map-check">' + ico('check') + '</span></span><span class="map-name">' + esc(m.name) + '</span></button>').join('') +
      '</div><p class="map-description">' + esc(this.map().description ?? '') + '</p></section>' +
      '<section class="setup-monsters"><h3 class="section-title"><span>02</span> What’s down there</h3><div class="choice-list">' +
      (campaignRun ? '' : '<button type="button" class="choice-card ' + (s.unknown ? 'chosen' : '') + '" data-pick="unknown" data-value="1" aria-pressed="' + !!s.unknown + '">' +
        '<span class="choice-radio" aria-hidden="true"></span><span class="choice-text"><b>Unknown</b>' +
        '<small>No name, no preview. Identify it from its tells. A correct guess pays extra Marks and XP. After the objective, extra loot stays out while it hunts harder.</small></span></button>') +
      this.familyPickerHtml(s, snap, campaignRun, option) + '</div><p class="map-description">' + esc(s.unknown ? 'Unknown. Identify it from its tells.' : (this.monster().description ?? this.monster().blurb ?? '')) + '</p></section>' +
      '<section class="setup-missions"><h3 class="section-title"><span>03</span> Mission</h3><div class="choice-list">' +
      this.catalog.missions.map((m) => option('mission',m)).join('') + '</div></section>' +
      (hosting ? '' : this.perkCards({ max: perkEquipSlots(this.profileSnapshot().level), active: this.filteredSoloPerks() })) +
      (hosting ? '' : this.charmPicker('05')) +
      (hosting ? '' : this.loadoutPicker('06')) + '</div></div>' +
      '<div class="setup-bottom panel"><div class="setup-brief"><span class="eyebrow">Selected</span><p>' +
      esc(this.map().name) + ' <span>/</span> ' + esc(this.monsterLabel().name) + ' <span>/</span> ' + esc(this.mission().name) + '</p>' +
      '<p class="form-error" data-error role="alert">' + esc(this.errorText) + '</p></div>' +
      (hosting ? '<label class="inline-field"><span>Your name</span><input id="hs-host-name" maxlength="18" autocomplete="off" aria-label="Your name" placeholder="Your name" value="' + esc(this.settings.values.playerName) + '"></label>' : '') +
      (hosting ? btn('create-room', (this.pending ? 'Creating room…' : 'Create room') + ico('arrow'), 'primary large', 'data-connect ' + (this.pending ? 'disabled' : '')) :
        btn('start-solo','Go in ' + ico('arrow'),'primary large','data-autofocus')) +
      '</div></div>' + this.footer(hosting ? 'The map is fixed once the room is created.' : 'Changing maps loads the selected building.');
  }

  renderCoop() {
    return this.header('Online co-op') + '<div class="content narrow">' +
      '<div class="page-heading"><div><div class="eyebrow">2–4 survivors</div><h2>Go in together</h2></div>' + btn('back',ico('back')+' Back','ghost') + '</div>' +
      '<p class="lede small-lede">It’s easier with someone else down there. Not much easier.</p>' +
      '<div class="coop-grid"><section class="panel coop-card"><div class="coop-icon">' + ico('team') + '</div><div class="eyebrow">Create a room</div><h3>Host co-op</h3>' +
      '<p>Choose the map, the monster and the mission. Share the four-character code or an invite link with your friends.</p>' +
      this.summary() + btn('host','Set up a room ' + ico('arrow'),'primary wide') + '</section>' +
      '<section class="panel coop-card"><div class="coop-icon">' + ico('door') + '</div><div class="eyebrow">Have an invite?</div><h3>Join co-op</h3>' +
      '<form data-form="join"><label class="field"><span>Your name</span><input id="hs-join-name" name="name" maxlength="18" autocomplete="off" value="' + esc(this.settings.values.playerName) + '"></label>' +
      '<label class="field"><span>Room code</span><input id="hs-join-code" class="code-input" name="code" maxlength="4" autocomplete="off" spellcheck="false" placeholder="ABCD" value="' + esc(this.joinCode) + '" aria-describedby="hs-code-help" data-autofocus></label>' +
      '<p id="hs-code-help" class="help">Enter the 4-character code shared by the host.</p>' +
      '<p class="form-error" data-error role="alert">' + esc(this.errorText) + '</p>' +
      '<button class="btn primary wide" type="submit" data-connect ' + (this.pending ? 'disabled' : '') + '>' + (this.pending ? 'Joining…' : 'Join room') + ico('arrow') + '</button></form></section></div>' +
      '</div>' + this.footer('Co-op requires a connection to the game server.');
  }

  chatHtml() {
    return this.hud.chat.length ? this.hud.chat.slice(-30).map((m) => '<div class="chat-line ' + (m.name === 'System' ? 'system' : '') + '"><b>' + esc(m.name) + '</b><span>' + esc(m.text) + '</span></div>').join('') :
      '<p class="muted empty-chat">No messages yet.</p>';
  }

  renderLobby() {
    const l = this.lobby, s = l.settings ?? this.selection;
    const isHost = l.hostId != null ? l.hostId === l.playerId : !!l.isHost;
    const partySave = this.profileSnapshot()?.gauntletRun;
    const lobbyGauntlet = ['gauntlet', 'challenges'].includes(l.settings?.playMode || this.selection.playMode || this.modeKind);
    const partyCheck = (lobbyGauntlet && !this.selection.freshGauntlet && canResumeGauntlet(partySave))
      ? gauntletPartyCheck(partySave, l.players ?? [])
      : { ok: true, solo: true, missing: [], extra: [] };
    const partyOk = partyCheck.ok;
    const allReady = (l.players ?? []).length > 0 && (l.players ?? []).every((p) => p.ready) && partyOk;
    const mineReady = !!(l.players ?? []).find((p) => p.id === l.playerId)?.ready;
    const reviveMul = (s.teamPerks ?? l.players.map((p) => p.perkId).filter(Boolean)).includes('fieldMedic') ? 2 : 1;
    const reviveSec = (Math.round((3.2 / reviveMul) * 10) / 10).toFixed(1).replace(/\.0$/, '');
    const select = (field, list, disabled) => {
      const current = field === 'monster' && s.unknown ? 'unknown' : s[field];
      return '<select id="hs-lobby-' + field + '" data-lobby="' + field + '" ' + (disabled ? 'disabled' : '') + '>' +
        list.map((x) => '<option value="' + esc(x.id) + '" ' + (x.id === current ? 'selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>';
    };
    const slots = Array.from({length:4}, (_,i) => {
      const p = l.players[i];
      if (!p) return '<li class="player-slot vacant"><span class="player-avatar">' + String(i+1).padStart(2,'0') + '</span><span>Waiting for a survivor…</span></li>';
      const host = p.id === l.hostId || p.isHost;
      const lvlBadge = p.id === l.playerId ? '<span class="badge mono">Lv ' + this.profileSnapshot().level + '</span>' : '';
      return '<li class="player-slot ' + (host ? 'is-host' : '') + '"><span class="player-avatar">' + esc((p.name || '?').slice(0,1).toUpperCase()) + '</span>' +
        '<div class="player-name"><b>' + esc(p.name) + '</b><small>' + (p.id === l.playerId ? 'You' : 'Connected') + '</small></div>' + lvlBadge +
        '<span class="badge ' + (p.ready ? 'amber' : '') + '">' + (p.ready ? 'Ready' : 'Not ready') + '</span>' +
        '<span class="badge ' + (host ? 'amber' : '') + '">' + (host ? 'Host' : 'Joined') + '</span></li>';
    }).join('');
    return this.header('Online co-op / Lobby') + '<div class="content lobby-shell">' +
      '<div class="lobby-scroll lobby-content">' +
      '<div class="page-heading"><div><div class="eyebrow">Survive together</div><h2>Co-op lobby</h2></div><div class="row">' +
      btn('settings',ico('settings')+' Settings','ghost') + btn('leave-lobby',ico('exit')+' Leave','ghost') + '</div></div>' +
      '<div class="lobby-grid"><div class="lobby-left">' +
      '<section class="panel invite-panel"><div><div class="eyebrow">Room code</div><div class="room-code" aria-label="Room code ' + esc(l.code) + '">' +
      [...String(l.code)].map((c) => '<span>' + esc(c) + '</span>').join('') + '</div></div>' +
      '<div class="invite-copy"><label class="eyebrow" for="hs-invite">Invite link</label><div class="copy-row"><input id="hs-invite" readonly value="' + esc(l.invite) + '">' +
      btn('copy-invite',ico('copy')+' Copy','primary small') + '</div><small class="muted">Share the code or link. Friends can also enter the code under Play co-op.</small></div></section>' +
      '<section class="panel lobby-players"><div class="panel-title"><h3>Survivors</h3><span class="mono">' + l.players.length + ' / 4</span></div>' +
      renderLobbyPreviewSlot((l.players ?? []).map((p) => ({
        name: p.name,
        ready: !!p.ready,
        isHost: p.id === l.hostId || !!p.isHost,
        isLocal: p.id === l.playerId,
        connecting: !!p.connecting,
        perkName: PERKS.find((x) => x.id === p.perkId)?.name,
        charmIds: p.charmIds,
      }))) +
      '<ul class="player-slots">' + slots + '</ul></section>' +
      '<section class="panel lobby-chat"><div class="panel-title"><h3>Team messages</h3>' + ico('chat') + '</div><div class="lobby-chat-log" aria-live="polite">' + this.chatHtml() + '</div>' +
      '<form data-form="lobby-chat" class="chat-form"><label class="sr-only" for="hs-lobby-chat">Message your team</label><input id="hs-lobby-chat" maxlength="80" autocomplete="off" placeholder="Ping the team…"><button class="btn small" type="submit" aria-label="Send message">' + ico('send') + '</button></form></section>' +
      '</div><div class="lobby-right"><section class="panel lobby-run"><div class="lobby-map-image">' + this.image(s.map) +
      '<div><span class="eyebrow">' + (isHost ? 'Your run' : 'Host’s run') + '</span><h3>' + esc(this.map(s).name) + '</h3></div></div>' +
      '<div class="lobby-fields"><label class="field"><span>Map ' + ico('lock') + '</span>' + select('map',this.catalog.maps,true) + '</label>' +
      '<label class="field"><span>Monster</span>' + select('monster', [{ id: 'unknown', name: 'Unknown' }, ...this.catalog.monsters], !isHost || !!s.daily) + '</label>' +
      '<label class="field"><span>Mission</span>' + select('mission',this.catalog.missions,!isHost || !!s.daily) + '</label></div>' +
      '<div class="lobby-descriptions"><p><b>' + esc(this.monsterLabel(s).name) + '.</b> ' + esc(this.monsterLabel(s).description ?? this.monsterLabel(s).blurb ?? '') + '</p>' +
      (s.unknown ? '' : this.familyBadgeHtml(s.monster)) +
      '<p><b>' + esc(this.mission(s).name) + '.</b> ' + esc(this.mission(s).description ?? this.mission(s).blurb ?? '') + '</p></div></section>' +
      this.perkCards({
        max:1,
        active:[l.players.find((p) => p.id === l.playerId)?.perkId].filter(Boolean),
        taken:new Set(l.players.map((p) => p.perkId).filter(Boolean)),
        disabled:false,
        section:'04',
      }) +
      this.charmPicker('05') +
      this.loadoutPicker('06') +
      '<section class="panel lobby-rules"><h3>Co-op rules</h3><ul>' +
      '<li>Pickups and mission objectives are shared.</li>' +
      '<li>Team perks stack — each player picks one unique perk for everyone. Charms do not merge.</li>' +
      '<li>Each survivor has their own flashlight, breath and inventory slots.</li>' +
      '<li>Hold ' + this.settings.kbd('interact') + ' near a downed teammate for ' + reviveSec + ' seconds to revive them.</li>' +
      '<li>The run ends when nobody is left standing inside. One survivor out is a win for the team.</li></ul></section>' +
      '</div></div></div>' +
      '<div class="lobby-actions panel"><p>' + ico('lock') + '<span>' +
      (!partyCheck.solo && !partyOk
        ? ('Waiting for ' + (partyCheck.missing.map((p) => esc(p.name)).join(', ') || 'the original party') +
          (partyCheck.extra.length ? '. Extra players cannot take their place.' : '. Nobody new can take their place.'))
        : (s.daily
          ? 'Daily run: map, monster, mission and seed stay fixed for everyone today.'
          : ('The map is fixed for this room. ' + (isHost ? 'You can still change the monster and mission. The host cannot start until everyone is ready.' : 'The host chooses the run. Everyone must ready up before the host can start.'))))
      + '</span></p>' +
      btn('lobby-ready', mineReady ? 'Unready' : 'Ready', mineReady ? 'ghost large' : 'primary large') +
      (isHost ? btn('start-coop','Start run ' + ico('arrow'),'primary large', allReady ? 'data-autofocus' : 'disabled') : '<div class="waiting"><span class="pulse"></span>' + (allReady ? 'Waiting for the host to start' : 'Waiting for everyone to ready up') + '</div>') +
      '</div></div>';
  }

  renderLoading() {
    const p = Math.round(clamp(this.loading.progress) * 100);
    const s = this.loading.selection ?? this.selection;
    const err = this.loading.error;
    const failed = (this.loading.failedKeys ?? []).filter(Boolean);
    const errorBlock = err
      ? '<div role="alert" class="loading-error panel"><p class="lede">' + esc(err) + '</p>'
        + (failed.length ? '<p class="mono small">Missing: ' + esc(failed.join(', ')) + '</p>' : '')
        + btn('retry-load', 'Retry', 'primary large', 'data-autofocus') + '</div>'
      : '';
    return this.header('Loading') + '<div class="loading-main">' + this.logo('loading-logo') +
      '<div class="eyebrow">Going into</div><h2>' + esc(this.map(s).name) + '</h2><p class="lede">' + esc(this.mission(s).description ?? this.mission(s).blurb ?? '') + '</p>'
      + errorBlock + '</div>' +
      '<div class="loading-bottom"><div class="loading-meta"><span data-load-label>' + esc(this.loading.label) + '</span><span data-load-pct class="mono">' + p + '%</span></div>' +
      '<div class="loading-track" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><i style="width:' + p + '%"></i></div>' +
      (err ? '' : '<div class="loading-tip"><span class="eyebrow">Tip</span><span>' + esc(this.loading.tip || TIPS[0]) + '</span></div>') + '</div>';
  }

  renderPause() {
    const s = this.hud.state;
    const coop = s.coop;
    return this.header(coop ? 'Co-op / Game still running' : 'Solo / Paused') +
      '<div class="menu-watch" aria-hidden="true"><span class="menu-watch-ring"></span><span class="menu-watch-iris"></span></div>' +
      '<div class="pause-main"><div class="eyebrow title-kicker"><span></span> ' + (coop ? 'The world hasn’t stopped' : 'Everything is quiet. For now.') + '</div>' +
      '<h2>' + (coop ? 'Game menu' : 'Paused') + '</h2><p class="lede">' + (coop ? 'Your teammates are still down there.<br>Co-op does not pause.' : 'It’s waiting.') + '</p>' +
      '<div class="pause-actions">' +
      btn('resume',ico('play')+' Resume','primary large','data-autofocus') +
      btn('settings',ico('settings')+' Settings') +
      btn('howto',ico('book')+' How to survive') +
      (!coop ? btn('restart',ico('restart')+' Restart run') : '') +
      btn('abandon',ico('exit')+(coop ? ' Leave co-op' : ' Abandon run'),'danger-btn') +
      '</div></div><aside class="pause-summary panel"><div class="eyebrow">Current run</div><h3>' + esc(this.mission(s).name) + '</h3>' +
      '<div class="pause-time">' + clock(s.seconds) + '<small>elapsed</small></div>' + this.summary(s) +
      '<ul class="pause-objectives">' + missionView(s).lines.map((l) => '<li class="' + (l.done ? 'done' : '') + '"><span class="check">' + (l.done ? '✓' : '') + '</span>' + esc(l.text) + '</li>').join('') + '</ul></aside>' +
      this.footer(coop ? 'Room ' + esc(s.room) : '');
  }

  renderSettings() {
    const tab = TABS.find((t) => t.id === this.tab) ?? TABS[0];
    return this.header(this.returnTo === 'pause' && this.hud.state.coop ? 'Settings / Co-op still running' : 'Settings') +
      '<div class="content settings-content-wrap"><div class="page-heading"><div><div class="eyebrow">Preferences</div><h2>Settings</h2><p class="lede small-lede">Display, audio, controls, gameplay, and accessibility.</p></div>' +
      '<div class="row">' + btn('howto', ico('book') + ' How to survive', 'ghost') + btn('back',ico('back')+' Back','ghost') + '</div></div>' +
      '<div class="settings-panel panel"><nav class="settings-tabs" role="tablist" aria-orientation="vertical" aria-label="Settings categories">' +
      TABS.map((t) => '<button type="button" role="tab" id="hs-tab-' + t.id + '" aria-controls="hs-settings-panel" aria-selected="' + (t.id === tab.id) + '" tabindex="' + (t.id === tab.id ? '0' : '-1') + '" data-tab="' + t.id + '" class="' + (t.id === tab.id ? 'active' : '') + '">' + ico(t.icon) + '<span>' + t.label + '</span></button>').join('') +
      '<div class="settings-side-note">Saved in this browser on this device.</div></nav>' +
      '<div class="settings-main"><div class="settings-content" id="hs-settings-panel" role="tabpanel" aria-labelledby="hs-tab-' + tab.id + '">' +
      renderSettings(this.settings,tab.id) + '</div><div class="settings-foot"><span data-saved>' +
      (this.settings.persisted ? 'Changes saved automatically' : 'Storage unavailable — changes last for this session') + '</span><div class="row">' +
      btn('reset-tab','Reset this tab','ghost small') + btn('back','Done','primary small') + '</div></div></div></div>';
  }

  renderAuth() {
    const signed = this.signedInUser();
    if (signed) {
      return this.header('Account') + '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">Cloud profile</div><h2>' +
        esc(signed) + '</h2></div>' + btn('back', ico('back') + ' Back', 'ghost') + '</div>' +
        '<div class="panel"><p class="lede">Progress syncs to the co-op server when you are signed in.</p>' +
        (unlockAllEnabled() ? '<p class="muted">Testing mode: all perks and shop items are unlocked (?unlockAll).</p>' : '') +
        btn('profile', 'Open profile / shop', 'primary wide') +
        btn('auth-logout', 'Sign out', 'ghost wide') + '</div></div>' +
        this.footer('Guest play still works from Profile.');
    }
    const mode = this.authMode;
    return this.header('Sign in') + '<div class="content narrow"><div class="page-heading"><div><div class="eyebrow">Cloud save</div><h2>' +
      (mode === 'register' ? 'Create account' : 'Sign in') + '</h2></div>' + btn('back', ico('back') + ' Back', 'ghost') + '</div>' +
      '<p class="lede small-lede">Store XP, Marks and unlocks on the co-op server. <b>Play as guest</b> keeps everything in this browser only.</p>' +
      '<nav class="profile-tabs" aria-label="Auth mode">' +
      '<button type="button" class="text-link ' + (mode === 'login' ? 'active' : '') + '" data-auth-mode="login">Sign in</button>' +
      '<button type="button" class="text-link ' + (mode === 'register' ? 'active' : '') + '" data-auth-mode="register">Create account</button></nav>' +
      '<form class="panel" data-form="' + mode + '">' +
      '<label class="field"><span>Username</span><input name="username" autocomplete="username" maxlength="20" pattern="[a-zA-Z0-9_]{3,20}" required placeholder="survivor_01"></label>' +
      '<label class="field"><span>Password</span><input name="password" type="password" autocomplete="' + (mode === 'register' ? 'new-password' : 'current-password') +
      '" minlength="8" maxlength="128" required></label>' +
      '<p class="form-error" role="alert">' + esc(this.authError) + '</p>' +
      '<button class="btn primary wide" type="submit">' + (mode === 'register' ? 'Create account' : 'Sign in') + ico('arrow') + '</button></form>' +
      '<button type="button" class="btn ghost wide" data-action="guest">Play as guest</button></div>' +
      this.footer('Uses the same server as online co-op.');
  }

  renderProfile() {
    const snap = this.profileSnapshot();
    const tab = this.profileTab;
    const tabs = [['perks','Perks'],['charms','Charms'],['stash','Stash'],['challenges','Challenges'],['stats','Stats'],['photos','Photos']];
    const tabNav = '<nav class="profile-tabs" aria-label="Profile sections">' +
      tabs.map(([id, label]) => '<button type="button" class="text-link ' + (tab === id ? 'active' : '') + '" data-profile-tab="' + id + '">' + esc(label) + '</button>').join('') +
      '</nav>';
    let body = '';
    if (tab === 'perks') {
      body = '<div class="choice-list perk-grid">' + PERKS.map((p) => {
        const owned = snap.unlockedPerks?.includes(p.id);
        const spec = perkUnlockSpec(p.id);
        const can = !owned && this.profile ? canUnlockPerk({ ...snap, level: snap.level }, p.id) : { ok: false };
        return '<article class="choice-card perk-card ' + (owned ? 'chosen' : '') + '"><span class="choice-text"><b>' + esc(p.name) +
          '</b><small>+ ' + esc(p.upside) + ' · − ' + esc(p.downside) + '</small></span>' +
          (owned || unlockAllEnabled() ? '<span class="badge">Unlocked</span>' : (spec?.free ? '<span class="badge">Free</span>' :
            '<button type="button" class="btn small primary" data-buy-perk="' + esc(p.id) + '" ' + (can.ok ? '' : 'disabled') + '>Unlock · ' +
            (spec?.marks ?? '—') + ' Marks · Lv ' + (spec?.level ?? '—') + '</button>')) +
          '</article>';
      }).join('') + '</div>';
    } else if (tab === 'charms') {
      const owned = new Set(snap.unlockedCharms ?? []);
      body = '<p class="muted">Charms cannot be bought. Escape while holding one to keep it forever.</p>' +
        '<div class="choice-list perk-grid">' + CHARMS.map((c) => {
          const have = owned.has(c.id) || unlockAllEnabled();
          return '<article class="choice-card perk-card ' + (have ? 'chosen' : 'locked') + '"><span class="choice-text"><b>' +
            esc(c.name) + '</b><small>' + esc(c.blurb) + '</small></span>' +
            (have ? '<span class="badge">Unlocked</span>' : '<span class="badge">Not found</span>') + '</article>';
        }).join('') + '</div>' + this.charmPicker('—');
    } else if (tab === 'challenges') {
      const done = new Set(snap.completedChallenges ?? []);
      body = '<div class="item-guide shop-grid">' + CHALLENGE_LIST.map((ch) => {
        const ok = done.has(ch.id);
        return '<div class="shop-row"><span><span><b>' + esc(ch.label) + '</b><small>' +
          (ok ? 'Complete' : 'One-time · +' + ch.marks + ' Marks') + '</small></span></span>' +
          (ok ? '<span class="badge">Done</span>' : '') + '</div>';
      }).join('') + '</div>';
    } else if (tab === 'photos') {
      const photos = this.galleryPhotos ?? [];
      body = photos.length
        ? '<div class="photo-gallery">' + photos.map((p) =>
          '<figure class="photo-card"><img src="' + (p.thumb || p.png) + '" alt="">' +
          '<figcaption><b>' + esc(p.monster || 'Photo') + '</b></figcaption>' +
          '<button type="button" class="btn small" data-photo-download="' + esc(p.id) + '">Download PNG</button></figure>').join('') + '</div>'
        : '<p class="muted">No photos yet.</p><button type="button" class="btn" data-action="photos">Open gallery</button>';
      if (!this.galleryPhotos) void this.loadGallery();
    } else if (tab === 'stash') {
      body = '<div class="item-guide shop-grid">' + Object.entries(SHOP_ITEMS).filter(([id]) => itemInPlay(id)).map(([id, spec]) => {
        const label = this.catalog.items[id]?.label ?? id;
        const count = snap.stash?.[id] ?? 0;
        const can = this.profile ? canBuyItem({ ...snap, level: snap.level }, id) : { ok: false };
        return '<div class="shop-row"><span>' + ico(id) + '<span><b>' + esc(label) +
          '</b><small>In stash: ' + count + ' · ' + (unlockAllEnabled() ? 'Free during testing' : spec.marks + ' Marks · Lv ' + spec.level) + '</small></span></span>' +
          '<button type="button" class="btn small" data-buy-item="' + esc(id) + '" ' + (can.ok ? '' : 'disabled') + '>Buy</button></div>';
      }).join('') + '</div>' + this.loadoutPicker('—');
    } else {
      const st = snap.stats ?? {};
      body = '<dl class="summary stats-grid"><div><dt>Runs</dt><dd>' + (st.runs ?? 0) + '</dd></div><div><dt>Escapes</dt><dd>' +
        (st.escapes ?? 0) + '</dd></div><div><dt>Deaths</dt><dd>' + (st.deaths ?? 0) + '</dd></div><div><dt>Monsters stunned</dt><dd>' +
        (st.monstersStunned ?? 0) + '</dd></div><div><dt>Teammates revived</dt><dd>' + (st.teammatesRevived ?? 0) + '</dd></div><div><dt>Best escape</dt><dd>' +
        (typeof st.bestEscapeSeconds === 'number' ? clock(st.bestEscapeSeconds) : '—') + '</dd></div></dl>';
    }
    const xpBar = snap.xpToNext > 0
      ? '<div class="xp-bar"><div class="xp-fill" style="width:' + Math.round((snap.xpIntoLevel / snap.xpToNext) * 100) + '%"></div></div>' +
        '<p class="muted">' + snap.xpIntoLevel + ' / ' + snap.xpToNext + ' XP to next level</p>'
      : '<p class="muted">Maximum level</p>';
    return this.header('Profile / Shop') + '<div class="content"><div class="page-heading"><div><div class="eyebrow">Progression</div><h2>Survivor profile</h2></div>' +
      btn('back', ico('back') + ' Back', 'ghost') + '</div>' +
      (unlockAllEnabled() ? '<p class="muted">Testing: everything unlocked (?unlockAll) — XP and Marks still accrue.</p>' : '') +
      '<div class="panel profile-hero"><div class="row spread"><div><span class="eyebrow">Level</span><h3 class="mono">Lv ' + snap.level + '</h3></div>' +
      '<div><span class="eyebrow">Marks</span><h3 class="mono">' + snap.marks + '</h3></div></div>' + xpBar + tabNav + body + '</div></div>' +
      this.footer('Earn XP and Marks from every run. Unlock perks and stash items here.');
  }

  familyBadgeHtml(monsterId) {
    const family = familyForMonster(monsterId);
    if (!family) return '';
    return '<p class="family-badge">' + ico(family.icon) + '<span>' + esc(family.name) + '</span></p>';
  }

  familyCardHtml(family, { scope, open }) {
    return '<button type="button" class="family-card' + (open ? ' open' : '') + '" data-action="family-open" data-scope="' + esc(scope) + '" data-family="' + esc(family.id) + '" aria-expanded="' + !!open + '">' +
      '<span class="family-card-head">' + ico(family.icon) + '<b>' + esc(family.name) + '</b></span>' +
      '<small>' + esc(family.rule) + '</small>' +
      '<small>Tell: ' + esc(family.tell) + '</small>' +
      '<small>Counter: ' + esc(family.counter) + '</small></button>';
  }

  familyMembers(familyId, role) {
    const ids = Object.entries(MONSTER_FAMILY).filter(([, spec]) => spec.family === familyId);
    if (role === 'main') {
      return ids.map(([id, spec]) => {
        const entry = this.catalog.monsters.find((m) => m.id === id);
        return entry ? { ...entry, ...spec } : null;
      }).filter(Boolean);
    }
    return ids.map(([id, spec]) => {
      const entry = STRAYS.find((m) => m.id === id);
      return entry ? { ...entry, ...spec } : null;
    }).filter(Boolean);
  }

  familyPickerHtml(s, snap, campaignRun, option) {
    const mains = MAIN_FAMILIES.filter((family) => family.id !== 'cold').map((family) => {
      const members = this.familyMembers(family.id, 'main');
      if (!members.length) return '';
      const open = this.openFamily === 'picker:' + family.id || members.some((m) => m.id === s.monster && !s.unknown);
      return '<div class="family-block">' + this.familyCardHtml(family, { scope: 'picker', open }) +
        members.filter((m) => !m.parent).map((m) => option('monster', m)).join('') +
        (open ? members.filter((m) => m.parent).map((m) => option('monster', { ...m, description: m.twist || m.description })).join('') : '') +
        '</div>';
    }).join('');
    const strays = STRAY_FAMILIES.map((family) => {
      const members = this.familyMembers(family.id, 'stray');
      if (!members.length) return '';
      const open = this.openFamily === 'picker-stray:' + family.id;
      return '<div class="family-block">' + this.familyCardHtml(family, { scope: 'picker-stray', open }) +
        (open ? members.map((m) => '<p class="family-member muted"><b>' + esc(m.parent ? 'Variant' : m.name) + '</b> — ' + esc(m.parent ? (m.twist || 'A twist on its parent.') : m.description) + '</p>').join('') : '') +
        '</div>';
    }).join('');
    return mains + '<p class="muted family-section">Strays</p>' + strays;
  }

  journalFamiliesHtml(journal) {
    const section = (title, families, role) =>
      '<h3 class="spaced">' + esc(title) + '</h3>' + families.map((family) => {
        const members = this.familyMembers(family.id, role);
        if (!members.length) return '';
        const open = this.openFamily === 'journal:' + family.id;
        const anyMet = members.some((m) => journal[m.id]?.met);
        return '<article class="family-block">' + this.familyCardHtml(family, { scope: 'journal', open }) +
          (open ? members.filter((m) => !m.parent).map((parent) => {
            const page = renderJournalLines(parent.id, journal[parent.id]);
            const variants = members.filter((m) => m.parent === parent.id);
            return '<div class="field-note' + (page.locked ? ' locked' : '') + '"><h4>' + esc(page.locked ? '???' : page.name) + '</h4>' +
              page.lines.map((line) => '<p>' + esc(line) + '</p>').join('') +
              variants.map((variant) => {
                const vpage = renderJournalLines(variant.id, journal[variant.id]);
                return '<p class="family-variant"><b>' + esc(vpage.locked ? '???' : (variant.twist || 'Variant')) + '</b>' +
                  (vpage.locked ? ' Meet it in a run to fill this page.' : '') + '</p>';
              }).join('') + '</div>';
          }).join('') : '<p class="muted">' + (anyMet ? 'Open this family to read its pages.' : 'Meet it in a run to fill this page.') + '</p>') +
          '</article>';
      }).join('');
    return section('Main monsters', MAIN_FAMILIES.filter((f) => f.id !== 'cold'), 'main') +
      section('Strays', STRAY_FAMILIES, 'stray');
  }

  renderHowto() {
    const k = (a) => this.settings.kbd(a);
    const journal = this.profileSnapshot()?.journal ?? {};
    const progress = journalProgress(journal);
    const rows = [
      [['forward','left','backward','right'].map(k).join(''), 'Move'],
      [k('sprint'),'Run — loud, and uses breath'],
      [k('crouch'),'Creep — slow and quiet'],
      [k('sprint') + ' + ' + k('crouch'),'Slide while sprinting — loud, uses stamina'],
      [k('holdBreath'),'Hold breath — against The Tally'],
      [k('interact'),'Pick up, hide in a locker, or hold to revive'],
      [k('flashlight'),'Toggle flashlight'],
      [k('burst'),'Flashlight burst — uses 25% battery'],
      [['slot0','slot1','slot2','slotFlashlight'].map(k).join('')+' <kbd>Wheel</kbd>','Select an item or the flashlight'],
      [k('throw'),'Use the selected item'],
      [k('chat'),'Send a co-op message'],
      [k('identify'),'Identify the unknown monster'],
      ['<kbd>Esc</kbd> / '+k('pause'),'Pause or open the game menu'],
    ];
    return this.header('Field notes') + '<div class="content"><div class="page-heading"><div><div class="eyebrow">Field notes</div><h2>How to survive</h2></div>' +
      btn('back',ico('back')+' Back','ghost') + '</div><div class="howto-grid">' +
      '<section class="panel howto-panel"><h3>Controls</h3><div class="control-list">' + rows.map(([a,b]) => '<div><span class="keys">'+a+'</span><span>'+b+'</span></div>').join('') + '</div></section>' +
      '<section class="panel howto-panel"><h3>Monster journal</h3><p class="muted journal-progress">' + progress.met + ' / ' + progress.total + ' met</p>' +
      this.journalFamiliesHtml(journal) +
      '<h3 class="spaced">In your pockets</h3><div class="item-guide">' + Object.entries(this.catalog.items).map(([id,i]) => '<div>'+ico(id)+'<span><b>'+i.label+'</b><small>'+i.description+'</small></span></div>').join('') + '</div></section>' +
      '</div></div>' + this.footer();
  }

  renderPrep() {
    const snap = this.profileSnapshot();
    const equipped = cleanEquippedCosmetics(this.equippedCosmetics ?? snap.equippedCosmetics, snap);
    const unlocks = {};
    for (const id of Object.keys(COSMETICS)) {
      unlocks[id] = canUnlockCosmetic({ ...snap, level: snap.level }, id);
    }
    return this.header('Prep Room') + renderPrepRoom({
      panel: this.prepPanel || 'look',
      snap,
      equipped,
      unlocks,
      unlockedPerks: this.unlockedPerkSet(),
      soloPerks: this.soloPerkSlots(),
      perkLimit: perkEquipSlots(snap.level),
      perkSlotUnlocks: PERK_SLOT_UNLOCK_LEVELS,
      preview: this.previewCosmetics ?? {},
      slotTarget: this.prepSlotTarget ?? null,
      equippedLoadout: this.equippedLoadout ?? snap.equippedLoadout ?? [],
      colors: cleanAppearanceColors(this.appearanceColors ?? snap.appearanceColors, equipped),
      hungTrophies: this.hungTrophies ?? snap.hungTrophies,
      trophyPick: this.trophyPick ?? '',
      equippedCharms: this.equippedCharms ?? [],
      charmSlots: charmEquipSlots(snap.level),
      ownedCharms: new Set(unlockAllEnabled() ? CHARMS.map((c) => c.id) : (snap.unlockedCharms ?? [])),
      loadoutHtml: this.loadoutPicker(''),
      itemLabel: (id) => this.catalog.items[id]?.label ?? id,
    });
  }

  renderCredits() {
    const snap = this.profileSnapshot();
    const authHtml = this.renderAuthForms();
    return this.header('Profile') + renderProfilePage({
      snap,
      signedIn: this.signedInUser(),
      playerName: this.settings.values.playerName ?? '',
      authHtml,
      creditsHtml: renderCreditsBlock({ sourceUrl: this.options.sourceUrl, logoHtml: this.logo(), markHtml: LOGO_MARK }),
    }) + this.footer('Version 1.1.0');
  }

  renderAuthForms() {
    const mode = this.authMode;
    return '<nav class="profile-tabs" aria-label="Auth mode">' +
      '<button type="button" class="text-link ' + (mode === 'login' ? 'active' : '') + '" data-auth-mode="login">Sign in</button>' +
      '<button type="button" class="text-link ' + (mode === 'register' ? 'active' : '') + '" data-auth-mode="register">Create account</button></nav>' +
      '<form class="panel" data-form="' + mode + '">' +
      '<label class="field"><span>Username</span><input name="username" autocomplete="username" maxlength="20" pattern="[a-zA-Z0-9_]{3,20}" required placeholder="survivor_01"></label>' +
      '<label class="field"><span>Password</span><input name="password" type="password" autocomplete="' + (mode === 'register' ? 'new-password' : 'current-password') +
      '" minlength="8" maxlength="128" required></label>' +
      '<p class="form-error" role="alert">' + esc(this.authError) + '</p>' +
      '<button class="btn primary wide" type="submit">' + (mode === 'register' ? 'Create account' : 'Sign in') + ico('arrow') + '</button></form>' +
      '<button type="button" class="btn ghost wide" data-action="guest">Play as guest</button>';
  }

  renderResults() {
    const r = this.result;
    const escaped = !!r.escaped;
    const coop = !!r.coop;
    const s = { ...this.hud.state, ...r };
    let progress;
    if (s.mission === 'keycard') progress = (Number(s.notesFound) || 0) + '/3';
    else if (s.mission === 'radio') progress = s.radioPlaced ? 'Placed' : s.carryingRadio ? 'Carried' : 'Not found';
    else if (s.mission === 'rescue') progress = escaped ? 'Rescued' : r.reason === 'survivor' ? 'Lost' : s.survivorFollowing ? 'Found' : 'Not found';
    else if (s.mission === 'dawn') progress = s.dawnWon || escaped ? 'Sunrise' : clock(s.dawnLeft || 0);
    else if (s.mission === 'getaway') progress = s.vehicleStarted ? 'Started' : (s.fuelLoaded || 0) + '/' + (s.fuelNeeded || 2);
    else if (s.mission === 'evidence') progress = (Number(s.photos) || 0) + '/' + (s.photosNeeded || 5);
    else if (s.mission === 'beacons') progress = (Number(s.beaconsLit) || 0) + '/' + (s.beaconsNeeded || 3);
    else if (s.mission === 'supply') progress = (Number(s.delivered) || 0) + '/' + (s.medicineNeeded || 4);
    else if (s.mission === 'lockdown') progress = s.doorOpen ? 'Open' : (Number(s.breakersSolved) || 0) + '/' + (s.breakersNeeded || 2);
    else progress = s.installed + '/' + (s.needed || 3);
    const progressLabel = {
      fuses: 'Fuses fitted', keycard: 'Code notes', radio: 'Radio', rescue: 'Survivor',
      dawn: 'Dawn', getaway: 'Vehicle', evidence: 'Photos', beacons: 'Beacons',
      supply: 'Medicine', lockdown: 'Breakers',
    }[s.mission] ?? 'Fuses fitted';
    const team = r.team ?? (coop ? s.team : []);
    const primary = coop && !r.disconnected ? btn('return-lobby','Return to lobby '+ico('arrow'),'primary large','data-autofocus') :
      coop ? btn('results-menu','Main menu '+ico('arrow'),'primary large','data-autofocus') :
      btn('retry',ico('restart')+' Go back in','primary large','data-autofocus');
    return this.header(escaped ? 'Run complete' : 'Run ended') + '<div class="results-main">' +
      '<div class="eyebrow result-kicker">' + (escaped ? (s.mission === 'dawn' ? 'Survived the night' : 'Escaped') : 'The end of this run') + '</div>' +
      '<h2>' + esc(r.title || (escaped ? 'You got out' : 'It caught you')) + '</h2>' +
      '<p class="lede">' + esc(r.note ?? '') + '</p>' +
      (r.recap?.lines?.length ? '<section class="panel death-recap"><h3 class="section-title"><span>—</span> What gave you away</h3><ul>' +
        r.recap.lines.map((line) => '<li>' + esc(line) + '</li>').join('') + '</ul></section>' : '') +
      (r.unknown ? '<p class="muted">' + (r.identifiedUnknown ? 'You identified it.' : 'It was ' + esc(this.monster({ monster: r.monster }).name) + '.') + '</p>' : '') +
      '<div class="result-card panel"><div class="result-stats">' +
      '<div><span class="eyebrow">Time</span><b>' + clock(r.seconds) + '</b></div>' +
      '<div><span class="eyebrow">' + progressLabel + '</span><b>' + esc(progress) + '</b></div>' +
      '<div><span class="eyebrow">Light remaining</span><b>' + Math.round(clamp(s.battery)*100) + '%</b></div>' +
      '<div><span class="eyebrow">Best escape</span><b>' + (typeof r.best === 'number' ? clock(r.best) : '—') + '</b></div></div>' +
      this.summary(s) +
      (r.isNewBest && escaped ? '<div class="new-best">✓ New best time for this run</div>' : '') +
      (coop && team.length ? '<div class="result-team">' + team.map((p) => '<div><span class="team-avatar">'+esc((p.name||'?').slice(0,1).toUpperCase())+'</span><b>'+esc(p.name)+'</b><span class="team-status '+esc(p.status)+'">'+esc(( {escaped:'Escaped',downed:'Down',active:'Survived',hiding:'Survived',creeping:'Survived'})[p.status] ?? p.status)+'</span></div>').join('') + '</div>' : '') +
      this.renderProgressionRewards(r.progression) +
      renderItemsReceived(r.received) +
      '</div><div class="result-actions">' + primary +
      (!coop ? btn('change-run','Choose another run') : '') +
      (!(coop && r.disconnected) ? btn('results-menu',coop ? 'Leave co-op' : 'Main menu','ghost') : '') + '</div></div>';
  }

  renderProgressionRewards(progression) {
    if (!progression?.payout) return '';
    const { payout, levelMeta, unlocks } = progression;
    const lines = payout.lines.map((l) =>
      '<div class="payout-line"><span>' + esc(l.label) + '</span><span class="mono">+' + l.xp + ' XP · +' + l.marks + ' Marks</span></div>',
    ).join('');
    const levelBanner = levelMeta?.leveledUp
      ? '<div class="level-up-banner"><span class="eyebrow">Level up</span><b>Lv ' + levelMeta.beforeLevel + ' → Lv ' + levelMeta.afterLevel + '</b>' +
        (unlocks?.length ? '<ul>' + unlocks.flatMap((u) => u.items.map((t) => '<li>' + esc(t) + '</li>')).join('') + '</ul>' : '') +
        '</div>'
      : '';
    const kept = (progression.charmsKept ?? []).map((id) => charmLabel(id));
    const charmLine = kept.length
      ? '<div class="payout-line"><span>Charm kept: ' + esc(kept.join(', ')) + '</span><span class="mono">unlocked</span></div>'
      : '';
    const chals = (progression.challenges ?? []).map((c) =>
      '<div class="payout-line"><span>Challenge: ' + esc(c.label ?? c.id) + '</span><span class="mono">+' + (c.marks ?? 0) + ' Marks</span></div>',
    ).join('');
    return '<section class="panel progression-rewards"><h3 class="section-title"><span>—</span> Rewards</h3>' + lines + charmLine + chals +
      '<div class="payout-total mono"><span>Total</span><span>+' + payout.xp + ' XP · +' + payout.marks + ' Marks</span></div>' +
      levelBanner + '</section>';
  }

  openIdentify() {
    if (this.identifyOpen) return;
    this.identifyOpen = true;
    this.lastFocus = this.root.activeElement;
    const choices = this.catalog.monsters.map((m) =>
      '<button type="button" class="choice-card" data-action="identify-guess" data-guess="' + esc(m.id) + '">' +
      '<span class="choice-text"><b>' + esc(m.name) + '</b></span></button>').join('');
    this.modal.innerHTML = '<div class="modal-backdrop"><div class="modal panel identify-modal" role="dialog" aria-modal="true" aria-labelledby="hs-identify-title">' +
      '<h2 id="hs-identify-title">What is it?</h2><p>Name the monster from its tells. A wrong guess draws it to you.</p>' +
      '<div class="choice-list identify-list">' + choices + '</div>' +
      '<div class="row end">' + btn('identify-close', 'Not yet', 'ghost') + '</div></div></div>';
    this.modal.querySelector('[data-action="identify-close"]')?.focus();
  }

  closeIdentify() {
    if (!this.identifyOpen) return;
    this.identifyOpen = false;
    this.modal.replaceChildren();
    this.lastFocus?.focus?.({ preventScroll: true });
  }

  submitIdentify(guess) {
    this.closeIdentify();
    this.emit('identify', { guess });
  }

  confirm({ title, text, confirmLabel = 'Confirm', onConfirm, onCancel = null }) {
    this.lastFocus = this.root.activeElement;
    this.modal.innerHTML = '<div class="modal-backdrop"><div class="modal panel" role="alertdialog" aria-modal="true" aria-labelledby="hs-modal-title" aria-describedby="hs-modal-text">' +
      '<h2 id="hs-modal-title">'+esc(title)+'</h2><p id="hs-modal-text">'+esc(text)+'</p><div class="row end">' +
      btn('cancel-modal','Cancel','ghost') + btn('confirm-modal',esc(confirmLabel),'primary') + '</div></div></div>';
    this.modalConfirm = onConfirm;
    this.modalCancel = onCancel;
    this.view.inert = true;
    this.modal.querySelector('[data-action="cancel-modal"]').focus();
  }

  closeModal() {
    if (!this.modal) return;
    const was = this.modal.childElementCount;
    this.modal.replaceChildren();
    this.modalConfirm = null;
    this.modalCancel = null;
    if (this.view) this.view.inert = false;
    if (was) this.lastFocus?.focus?.({preventScroll:true});
  }

  confirmLeave() {
    this.confirm({title:'Leave the room?',text:'You will leave this co-op room and return to the main menu.',confirmLabel:'Leave room',onConfirm:()=>this.emit('leave-lobby',{})});
  }

  /** What the player is using, 'mouse' or 'keys'. Only that one highlights things, so two never look picked at once. */
  setInputMode(mode) { this.hs.dataset.input = mode; }

  /** Focus follows the mouse, so that Enter and the arrow keys carry on from the item it was last on. */
  onPointer(e) {
    // The browser also reports a move when the page changes under a mouse that is lying still.
    const still = this.pointer?.x === e.clientX && this.pointer.y === e.clientY;
    this.pointer = { x:e.clientX, y:e.clientY };
    if (still || this.screen === 'hud') return;
    this.setInputMode('mouse');
    if (this.capturing || this.root.activeElement?.matches('input, select')) return;
    const item = e.composedPath()[0].closest?.('button:not(:disabled), a[href]');
    if (item && item !== this.root.activeElement) item.focus({ preventScroll:true });
  }

  onClick(e) {
    if (this.suppressClick) { this.suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
    const target = e.composedPath()[0];
    if (!(target instanceof Element)) return;
    const el = target.closest('button, [data-action]');
    if (!el || el.disabled) return;
    this.clickSound();

    if (el.dataset.bind) {
      this.capturing = { action:el.dataset.bind, index:Number(el.dataset.index) };
      el.classList.add('capturing');
      el.textContent = 'Press a key…';
      const note = this.view.querySelector('[data-bind-note]');
      if (note) note.textContent = 'Press a keyboard key or mouse button. Esc cancels; Backspace clears this binding.';
      return;
    }
    if (el.dataset.tab) { this.setTab(el.dataset.tab); return; }
    if (el.dataset.prepSlot) {
      const [kind, index] = el.dataset.prepSlot.split(':');
      this.prepSlotTarget = { kind, index: Number(index) || 0 };
      this.prepPanel = kind;
      this.render();
      return;
    }
    if (el.dataset.prepPanel) {
      this.prepPanel = el.dataset.prepPanel;
      if (!this.prepSlotTarget || this.prepSlotTarget.kind !== this.prepPanel) this.prepSlotTarget = null;
      this.render();
      return;
    }
    if (el.dataset.trophyPick) {
      this.trophyPick = this.trophyPick === el.dataset.trophyPick ? '' : el.dataset.trophyPick;
      this.render();
      return;
    }
    if (el.dataset.trophyHook) {
      const [place, idx] = el.dataset.trophyHook.split(':');
      const i = Number(idx);
      const hung = cleanHungTrophies(this.hungTrophies);
      if (hung[place]?.[i] && !this.trophyPick) this.setHungTrophies(unhangAt(hung, place, i));
      else if (this.trophyPick) {
        this.setHungTrophies(hangTrophy(hung, place, i, this.trophyPick));
        this.trophyPick = '';
      }
      return;
    }
    if (el.dataset.perkRemove) {
      const kept = (this.selection.soloPerks ?? []).map((p) => (p === el.dataset.perkRemove ? '' : p));
      while (kept.length && !kept[kept.length - 1]) kept.pop();
      this.selection.soloPerks = kept;
      this.render();
      return;
    }
    if (el.dataset.loadoutItem) { this.chooseLoadoutItem(el.dataset.loadoutItem); return; }
    if (el.dataset.loadoutRemove != null) { this.removeLoadoutSlot(Number(el.dataset.loadoutRemove)); return; }
    if (el.dataset.profileTab) { this.profileTab = el.dataset.profileTab; this.render(); return; }
    if (el.dataset.photoDownload) {
      void getPhoto(el.dataset.photoDownload).then((photo) => { if (photo) downloadPhotoPng(photo); });
      return;
    }
    if (el.dataset.photoDelete) {
      void deletePhoto(el.dataset.photoDelete).then(() => this.loadGallery());
      return;
    }
    if (el.dataset.authMode) { this.authMode = el.dataset.authMode; this.authError = ''; this.render(); return; }
    if (el.dataset.buyPerk) { this.emit('profile-buy-perk', { perkId: el.dataset.buyPerk }); return; }
    if (el.dataset.saferoomBuy) { this.restockSaferoomItem(el.dataset.saferoomBuy); return; }
    if (el.hasAttribute('data-saferoom-refill')) { this.restockSaferoomBattery(); return; }
    if (el.dataset.buyItem) { this.emit('profile-buy-item', { itemId: el.dataset.buyItem }); return; }
    if (el.dataset.setting && el.getAttribute('role') === 'switch') {
      const on = el.getAttribute('aria-checked') !== 'true';
      this.settings.set(el.dataset.setting,on);
      el.setAttribute('aria-checked',String(this.settings.values[el.dataset.setting]));
      const text = el.querySelector('.switch-text');
      if (text) text.textContent = this.settings.values[el.dataset.setting] ? 'On' : 'Off';
      if (el.dataset.setting === 'wildcardOn') {
        this.freePlay = {
          ...(this.freePlay ?? {}),
          straysOn: on,
          strayMax: Math.max(1, Number(this.settings.values.wildcardMax) || 1),
          strayChance: Number(this.settings.values.wildcardChance ?? 35),
        };
        this.emit('save-freeplay', this.freePlay);
        if (this.screen === 'settings') this.render();
      }
      return;
    }
    if (el.dataset.perk) {
      const id = el.dataset.perk;
      if (!isPerkSelectable(this.profile?.get?.() ?? {}, id)) return;
      if (this.screen === 'lobby') {
        const mine = this.lobby.players.find((p) => p.id === this.lobby.playerId)?.perkId;
        if (el.disabled && id !== mine) return;
        this.emit('pick-perk', { perkId: mine === id ? null : id });
        return;
      }
      const slots = perkEquipSlots(this.profileSnapshot().level);
      let picks = [...(this.selection.soloPerks ?? [])].map((p) => p || '');
      while (picks.length < slots) picks.push('');
      const target = this.screen === 'prep' && this.prepSlotTarget?.kind === 'perks' ? this.prepSlotTarget.index : null;
      if (target != null && target < slots) {
        // Fill or swap the chosen slot. Picking the perk already in it clears the slot.
        if (picks[target] === id) picks[target] = '';
        else {
          const other = picks.indexOf(id);
          if (other >= 0) picks[other] = picks[target] ?? '';
          picks[target] = id;
        }
        while (picks.length && !picks[picks.length - 1]) picks.pop();
        this.prepSlotTarget = null;
      } else if (picks.includes(id)) picks = picks.map((p) => (p === id ? '' : p));
      else if (picks.filter(Boolean).length < slots) {
        const empty = picks.findIndex((p) => !p);
        if (empty >= 0) picks[empty] = id;
        else picks.push(id);
      }
      picks = picks.slice(0, slots);
      while (picks.length && !picks[picks.length - 1]) picks.pop();
      this.selection.soloPerks = picks;
      this.render();
      return;
    }
    if (el.dataset.charm) {
      const id = el.dataset.charm;
      const snap = this.profileSnapshot();
      const slots = charmEquipSlots(snap.level);
      const owned = new Set(unlockAllEnabled() ? CHARMS.map((c) => c.id) : (snap.unlockedCharms ?? []));
      if (!owned.has(id)) return;
      let next = [...(this.equippedCharms ?? [])].map((c) => (owned.has(c) ? c : ''));
      while (next.length < slots) next.push('');
      const target = this.screen === 'prep' && this.prepSlotTarget?.kind === 'charms' && !el.classList.contains('hpr-remove')
        ? this.prepSlotTarget.index : null;
      if (target != null && target < slots) {
        if (next[target] === id) next[target] = '';
        else {
          const other = next.indexOf(id);
          if (other >= 0) next[other] = next[target] ?? '';
          next[target] = id;
        }
        while (next.length && !next[next.length - 1]) next.pop();
        this.prepSlotTarget = null;
      } else if (next.includes(id)) next = next.map((c) => (c === id ? '' : c));
      else if (next.filter(Boolean).length < slots) {
        const empty = next.findIndex((c) => !c);
        if (empty >= 0) next[empty] = id;
        else next.push(id);
      }
      next = next.slice(0, slots);
      while (next.length && !next[next.length - 1]) next.pop();
      this.equippedCharms = next;
      this.profile?.setEquippedCharms?.((this.equippedCharms ?? []).filter(Boolean));
      if (this.screen === 'lobby') this.emit('pick-charms', { charmIds: (this.equippedCharms ?? []).filter(Boolean) });
      this.render();
      return;
    }
    if (el.dataset.pickerToggle) {
      const picker = el.closest('.mode-picker');
      const list = picker?.querySelector('.mode-picker-list');
      const open = !!list?.hidden;
      this.view.querySelectorAll('.mode-picker-list').forEach((node) => { node.hidden = true; });
      if (list) list.hidden = !open;
      return;
    }
    if (el.dataset.difficulty) {
      this.selection.difficulty = el.dataset.difficulty;
      this.emit('set-difficulty', { difficulty: el.dataset.difficulty });
      this.render();
      return;
    }
    if (el.dataset.strays) {
      const on = el.dataset.strays === 'on';
      const keptMax = Math.max(1, Number(this.freePlay?.strayMax) || Number(this.settings.values.wildcardMax) || 1);
      const keptChance = Number(this.freePlay?.strayChance ?? this.settings.values.wildcardChance ?? 35);
      this.freePlay = { ...(this.freePlay ?? {}), straysOn: on, strayMax: keptMax, strayChance: keptChance };
      this.settings.set('wildcardOn', on);
      this.settings.set('wildcardMax', keptMax);
      this.settings.set('wildcardChance', keptChance);
      this.emit('save-freeplay', this.freePlay);
      this.render();
      return;
    }
    if (el.dataset.pick) {
      if (Number(this.selection.campaignChapter) > 0 || this.selection.daily) return;
      const field = el.dataset.pick, value = el.dataset.value;
      const nameInput = this.view.querySelector('#hs-host-name');
      if (nameInput) this.settings.set('playerName', nameInput.value);
      if (field === 'unknown') {
        this.selection.unknown = true;
      } else {
        this.selection[field] = value;
        if (field === 'monster') this.selection.unknown = false;
      }
      if (this.modeKind === 'freeplay' || this.selection.playMode === 'freeplay') {
        this.freePlay = { ...(this.freePlay ?? {}), monster: this.selection.monster, unknown: !!this.selection.unknown, [field]: field === 'unknown' ? true : value };
        if (field === 'monster') this.freePlay.unknown = false;
        this.emit('save-freeplay', this.freePlay);
      }
      this.emit('selection', {...this.selection, changed: field === 'unknown' ? 'unknown' : field});
      this.render();
      const next = [...this.view.querySelectorAll('[data-pick]')].find((x)=>x.dataset.pick===field && x.dataset.value===value);
      next?.focus({preventScroll:true});
      return;
    }
    const action = el.dataset.action;
    if (!action) return;
    switch (action) {
      case 'play': this.show('play'); break;
      case 'campaign': case 'mode-campaign': this.show('campaign'); break;
      case 'gauntlet': case 'mode-gauntlet': this.modeKind = 'gauntlet'; this.emit('open-modepage', { mode: 'gauntlet' }); break;
      case 'weekly': case 'challenges': case 'mode-challenges': this.show('challenges'); break;
      case 'freeplay': case 'solo': case 'mode-freeplay': this.modeKind = 'freeplay'; this.selection.campaignChapter = 0; this.selection.daily = false; this.emit('open-modepage', { mode: 'freeplay' }); break;
      case 'challenge-level': this.modeKind = 'challenges'; this.emit('open-modepage', { mode: 'challenges' }); break;
      case 'daily': this.returnTo = ['weekly','setup','mode','challenges'].includes(this.screen) ? this.screen : 'menu'; this.show('daily'); break;
      case 'photos': this.show('photos'); void this.loadGallery(); break;
      case 'boards': this.show('boards'); break;
      case 'board-solo': this.boardKind = 'solo'; this.boardRows = null; this.loadBoards(); this.render(); break;
      case 'board-duo': this.boardKind = 'duo'; this.boardRows = null; this.loadBoards(); this.render(); break;
      case 'board-squad': this.boardKind = 'squad'; this.boardRows = null; this.loadBoards(); this.render(); break;
      case 'mode-start': {
        const kind = this.modeKind || 'freeplay';
        const snap = this.profileSnapshot();
        const resume = (kind === 'gauntlet' && canResumeGauntlet(snap.gauntletRun) && !snap.gauntletRun.weekly)
          || (kind === 'challenges' && canResumeGauntlet(snap.gauntletRun) && snap.gauntletRun.weekly);
        if (kind === 'campaign') {
          const ch = chapterById(this.briefingChapter);
          if (!ch) break;
          Object.assign(this.selection, { campaignChapter: ch.id, map: ch.mapId, monster: ch.monster, mission: ch.mission });
          this.emit('solo', { ...this.selection });
        } else if (kind === 'gauntlet' || kind === 'challenges') {
          if (resume) {
            Object.assign(this.selection, { gauntlet: true, weekly: kind === 'challenges', freshGauntlet: false, campaignChapter: 0 });
            const party = this.profile?.get?.()?.gauntletRun?.party ?? [];
            if (party.length > 1) {
              this.show('setup', { mode: 'host' });
              this.toast('Host a lobby. Everyone from the save must rejoin — nobody else can take a seat.', 'info');
            } else {
              this.emit('solo', { ...this.selection });
            }
          }
          else if (kind === 'challenges') {
            this.profile?.saveGauntletRun?.(null);
            Object.assign(this.selection, { gauntlet: true, weekly: true, campaignChapter: 0 });
            this.emit('solo', { ...this.selection });
          } else {
            this.profile?.saveGauntletRun?.(null);
            Object.assign(this.selection, { gauntlet: true, weekly: false, freshGauntlet: true, campaignChapter: 0 });
            this.emit('solo', { ...this.selection });
          }
        } else {
          this.emit('solo', { ...this.selection, campaignChapter: 0 });
        }
        break;
      }
      case 'start-gauntlet': {
        this.profile?.saveGauntletRun?.(null);
        Object.assign(this.selection, { gauntlet: true, weekly: false, daily: false, freshGauntlet: true, campaignChapter: 0 });
        this.emit('solo', { ...this.selection });
        break;
      }
      case 'resume-gauntlet': {
        Object.assign(this.selection, { gauntlet: true, weekly: this.modeKind === 'challenges', freshGauntlet: false, campaignChapter: 0 });
        const party = this.profile?.get?.()?.gauntletRun?.party ?? [];
        if (party.length > 1) {
          this.show('setup', { mode: 'host' });
          this.toast('Host a lobby. Everyone from the save must rejoin — nobody else can take a seat.', 'info');
        } else {
          this.emit('solo', { ...this.selection });
        }
        break;
      }
      case 'abandon-gauntlet-save': {
        this.confirm({
          title: 'Abandon this Gauntlet save?',
          text: 'The save is deleted. The original party cannot Continue it.',
          confirmLabel: 'Abandon save',
          onConfirm: () => {
            this.profile?.saveGauntletRun?.(null);
            this.render();
          },
        });
        break;
      }
      case 'gauntlet-save-quit': this.emit('gauntlet-save-quit', {}); break;
      case 'start-weekly': {
        this.profile?.saveGauntletRun?.(null);
        Object.assign(this.selection, { gauntlet: true, weekly: true, daily: false, campaignChapter: 0 });
        this.emit('solo', { ...this.selection });
        break;
      }
      case 'start-daily': {
        const plan = dailyPlan();
        Object.assign(this.selection, {
          daily: true, gauntlet: false, weekly: false, campaignChapter: 0,
          map: plan.mapId, monster: plan.monster, mission: plan.mode, mapSeed: plan.seed,
        });
        this.emit('solo', { ...this.selection });
        break;
      }
      case 'host-daily': {
        const plan = dailyPlan();
        Object.assign(this.selection, {
          daily: true, gauntlet: false, weekly: false, campaignChapter: 0,
          map: plan.mapId, monster: plan.monster, mission: plan.mode, mapSeed: plan.seed,
        });
        this.show('setup', { mode: 'host' });
        break;
      }
      case 'gauntlet-continue':
      case 'gauntlet-ready':
        if (this.saferoom) this.saferoom.ready = true;
        this.stopSaferoomClock();
        this.emit('gauntlet-continue', {});
        break;
      case 'briefing': {
        this.briefingChapter = Number(el.dataset.chapter) || 1;
        const ch = chapterById(this.briefingChapter);
        if (ch) Object.assign(this.selection, { campaignChapter: ch.id, map: ch.mapId, monster: ch.monster, mission: ch.mission });
        this.modeKind = 'campaign';
        this.emit('open-modepage', { mode: 'campaign' });
        break;
      }
      case 'host': this.show('setup',{mode:'host'}); break;
      case 'coop': this.show('coop'); break;
      case 'profile': this.show('profile'); break;
      case 'prep': this.show('prep'); break;
      case 'auth': this.show('credits'); break;
      case 'account': this.show('credits'); break;
      case 'guest': this.toast('Playing as guest — progress stays on this device.', 'info'); break;
      case 'auth-logout': this.emit('auth-logout', {}); break;
      case 'settings': this.show('settings'); break;
      case 'howto': this.show('howto'); break;
      case 'family-open': {
        const key = (el.dataset.scope || 'journal') + ':' + (el.dataset.family || '');
        this.openFamily = this.openFamily === key ? null : key;
        this.render();
        break;
      }
      case 'identify-close': this.closeIdentify(); break;
      case 'identify-guess': this.submitIdentify(el.dataset.guess); break;
      case 'credits': this.show('credits'); break;
      case 'back': this.back(); break;
      case 'start-solo': this.emit('solo',{...this.selection, campaignChapter: 0, gauntlet: false, weekly: false, freePlay: true, playMode: 'freeplay'}); break;
      case 'start-campaign': {
        const ch = chapterById(this.briefingChapter);
        if (!ch || !isChapterUnlocked(this.profileSnapshot(), ch.id, { mode: 'solo' })) break;
        Object.assign(this.selection, { campaignChapter: ch.id, map: ch.mapId, monster: ch.monster, mission: ch.mission });
        this.emit('solo', { ...this.selection });
        break;
      }
      case 'host-campaign': {
        const ch = chapterById(this.briefingChapter);
        if (!ch || !isChapterUnlocked(this.profileSnapshot(), ch.id, { mode: 'coop' })) break;
        Object.assign(this.selection, { campaignChapter: ch.id, map: ch.mapId, monster: ch.monster, mission: ch.mission });
        this.show('setup', { mode: 'host' });
        this.setSelection({ campaignChapter: ch.id, map: ch.mapId, monster: ch.monster, mission: ch.mission });
        break;
      }
      case 'invite-friends':
      case 'create-room': {
        const name = this.view.querySelector('#hs-host-name')?.value.trim() || 'Survivor';
        this.settings.set('playerName',name);
        this.setPending(true);
        this.emit('host',{...this.selection,name});
        break;
      }
      case 'copy-invite': this.copyInvite(); break;
      case 'start-coop': this.emit('start-coop',{...this.lobby.settings}); break;
      case 'lobby-ready': this.emit('lobby-ready', { ready: !this.lobby.players.find((p) => p.id === this.lobby.playerId)?.ready }); break;
      case 'leave-lobby': this.confirmLeave(); break;
      case 'resume': this.emit('resume',{}); break;
      case 'restart':
        this.confirm({title:'Restart this run?',text:'Your current progress will be lost.',confirmLabel:'Restart',onConfirm:()=>this.emit('restart',{...this.selection})});
        break;
      case 'abandon': {
        const host = this.lobby.hostId != null ? this.lobby.hostId === this.lobby.playerId : this.lobby.isHost;
        this.confirm({title:this.hud.state.coop?'Leave co-op?':'Abandon this run?',
          text:this.hud.state.coop ? (host ? 'You are the host. Leaving ends the session for everyone.' : 'You will leave your teammates and return to the main menu.') : 'Your current progress will be lost.',
          confirmLabel:this.hud.state.coop?'Leave co-op':'Abandon run',onConfirm:()=>this.emit('abandon',{coop:this.hud.state.coop})});
        break;
      }
      case 'retry': this.emit('retry',{...this.selection}); break;
      case 'change-run': this.emit('change-run',{}); break;
      case 'return-lobby': this.emit('return-lobby',{}); break;
      case 'results-menu': this.emit('main-menu',{coop:!!this.result.coop}); break;
      case 'cancel-modal': { const cancel = this.modalCancel; this.closeModal(); cancel?.(); break; }
      case 'confirm-modal': { const fn=this.modalConfirm; this.closeModal(); fn?.(); break; }
      case 'reset-tab':
        this.confirm({title:'Reset these settings?',text:'Restore the defaults for this settings tab.',confirmLabel:'Reset',
          onConfirm:()=>{
            const was=this.settings.values.fullscreen;
            this.settings.reset(this.tab);
            if(was!==this.settings.values.fullscreen) this.applyFullscreen(this.settings.values.fullscreen);
            this.render();
          }});
        break;
      case 'audio-test': this.clickSound(true); this.emit('audio-test',{}); break;
      case 'resetMimicMemory':
        this.emit('reset-mimic-memory', {});
        this.toast('The Mimic forgets what it learned here.');
        break;
      case 'resetProgression':
        this.confirm({
          title: 'Reset profile?',
          text: 'This clears XP, Marks, unlocks, stash and lifetime stats. Best times per run are kept.',
          confirmLabel: 'Reset profile',
          onConfirm: () => this.emit('reset-progression', {}),
        });
        break;
      default: this.emit(action,{});
    }
  }

  async loadGallery() {
    try {
      this.galleryPhotos = await listPhotos();
    } catch {
      this.galleryPhotos = [];
    }
    if (this.screen === 'photos' || this.screen === 'profile' || this.screen === 'credits') this.render();
  }

  setPending(on) {
    this.pending = on;
    for (const b of this.view.querySelectorAll('[data-connect]')) b.disabled = on;
    if (!on && ['coop','setup'].includes(this.screen)) this.render();
  }

  ensureCanvas(storeKey, host) {
    if (!this[storeKey]) {
      const c = document.createElement('canvas');
      c.className = storeKey === '_prepCanvas' ? 'prep-canvas' : 'lobby-canvas';
      this[storeKey] = c;
    }
    const canvas = this[storeKey];
    host.replaceChildren(canvas);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    return canvas;
  }

  teardownStages() {
    this._prepStage?.unmount();
    this._lobbyLineup?.unmount();
    this._prepStage = null;
    this._lobbyLineup = null;
  }

  currentPrepLook() {
    const cosmetics = cleanEquippedCosmetics({ ...this.equippedCosmetics, ...this.previewCosmetics }, this.profileSnapshot());
    return {
      cosmetics,
      charmIds: this.equippedCharms ?? [],
      colors: cleanAppearanceColors(this.appearanceColors, cosmetics),
      hungTrophies: this.hungTrophies,
      profile: this.profile?.get?.(),
    };
  }

  lobbyLooks() {
    return (this.lobby.players ?? []).map((p) => ({
      name: p.name,
      cosmetics: p.id === this.lobby.playerId ? this.equippedCosmetics : p.cosmetics,
      charmIds: p.id === this.lobby.playerId ? this.equippedCharms : (p.charmIds ?? []),
      colors: p.id === this.lobby.playerId ? this.appearanceColors : p.colors,
      hungTrophies: p.id === this.lobby.playerId ? this.hungTrophies : p.hungTrophies,
      profile: { cleanEscapes: p.cleanEscapes ?? this.profile?.get()?.cleanEscapes },
    }));
  }

  syncStages() {
    if (this.screen === 'prep') {
      this._lobbyLineup?.unmount();
      this._lobbyLineup = null;
      const host = this.view.querySelector('[data-prep-stage]');
      if (!host) return;
      const canvas = this.ensureCanvas('_prepCanvas', host);
      const look = this.currentPrepLook();
      if (!this._prepStage) this._prepStage = createStage();
      const run = this._prepStage.running()
        ? this._prepStage.setLook(look)
        : this._prepStage.mount(canvas, look);
      host.closest('[data-prep-root]')?.classList.add('hpr-full-stage');
      this._prepStage.setCamera?.(this.prepPanel || 'overview');
      this._prepStage.resize?.();
      Promise.resolve(run).then(() => this._prepStage?.resize?.()).catch(() => {});
      return;
    }
    if (this.screen === 'lobby') {
      this._prepStage?.unmount();
      this._prepStage = null;
      const host = this.view.querySelector('[data-lobby-stage]');
      if (!host) return;
      const canvas = this.ensureCanvas('_lobbyCanvas', host);
      const looks = this.lobbyLooks();
      if (!this._lobbyLineup) this._lobbyLineup = createLobbyLineup();
      const run = this._lobbyLineup.running()
        ? this._lobbyLineup.setPlayers(looks)
        : this._lobbyLineup.mount(canvas, looks);
      Promise.resolve(run).catch(() => {});
      return;
    }
    this.teardownStages();
  }

  async copyInvite() {
    const value = this.lobby.invite || '';
    try {
      await navigator.clipboard.writeText(value);
      this.toast('Invite link copied');
    } catch {
      const input=this.view.querySelector('#hs-invite');
      input?.focus(); input?.select();
      this.toast('Select and copy the invite link.');
    }
  }

  setTab(id) {
    this.capturing=null;
    this.tab=id;
    this.render();
    const sc=this.view.querySelector('.settings-content');
    if(sc) sc.scrollTop=0;
    this.root.getElementById('hs-tab-'+id)?.focus({preventScroll:true});
  }

  inputSetting(el) {
    const id=el.dataset.setting;
    if(!id) return;
    const item=TABS.flatMap(t=>t.groups.flatMap(g=>g.items)).find(i=>i.id===id);
    if(!item) return;
    if(item.type==='range'){
      const value=Number(el.value);
      this.settings.set(id,value);
      el.style.setProperty('--pct',((value-item.min)/(item.max-item.min)*100)+'%');
      const output=el.parentElement.querySelector('output');
      if(output) output.textContent=value+item.unit;
      if(id==='subtitleSize'){
        const sample=this.view.querySelector('.subtitle-sample');
        if(sample) sample.style.setProperty('--sub',String(value/100));
      }
    } else {
      this.settings.set(id,el.value);
    }
  }

  onInput(e) {
    const el=e.composedPath()[0];
    if(!(el instanceof Element)) return;
    if(el.id==='hs-join-code'){
      el.value=el.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);
      this.joinCode=el.value;
    }
    if(el.matches('input[data-setting]')) this.inputSetting(el);
    if (el.id === 'hs-stray-max' || el.id === 'hs-stray-chance') {
      if (el.disabled) return;
      const patch = el.id === 'hs-stray-max'
        ? { strayMax: Number(el.value) }
        : { strayChance: Number(el.value) };
      this.freePlay = { ...(this.freePlay ?? {}), ...patch };
      if (el.id === 'hs-stray-max') this.settings.set('wildcardMax', Number(el.value));
      if (el.id === 'hs-stray-chance') this.settings.set('wildcardChance', Number(el.value));
      this.emit('save-freeplay', this.freePlay);
      const output = el.parentElement?.querySelector('output');
      if (output) output.textContent = el.id === 'hs-stray-chance' ? el.value + '%' : el.value;
    }
  }

  onChange(e) {
    const el=e.composedPath()[0];
    if(!(el instanceof Element)) return;
    if(el.matches('select[data-setting]')) this.inputSetting(el);
    if(el.dataset.lobby && ['monster','mission'].includes(el.dataset.lobby)){
      const settings={...this.lobby.settings,[el.dataset.lobby]:el.value};
      if (el.dataset.lobby === 'monster') {
        if (el.value === 'unknown') {
          settings.unknown = true;
          settings.monster = this.lobby.settings.monster && this.lobby.settings.monster !== 'unknown'
            ? this.lobby.settings.monster : 'hollow';
        } else settings.unknown = false;
      }
      this.lobby.settings=settings;
      this.emit('lobby-settings',settings);
      this.setLobby({settings});
    }
    if (el.dataset.cosmetic) { this.chooseCosmetic(el.dataset.cosmetic); return; }
    if (el.dataset.colorSlot) { this.setAppearanceColor(el.dataset.colorSlot, el.value); return; }
    if (el.id === 'hs-profile-name') {
      this.settings.set('playerName', el.value.trim().slice(0, 18));
      return;
    }
    if (el.dataset.loadoutSlot != null) {
      const slots = loadoutSlotCount(this.profileSnapshot().level);
      const next = [...(this.equippedLoadout ?? [])];
      while (next.length < slots) next.push('');
      next[Number(el.dataset.loadoutSlot)] = el.value || '';
      this.setEquippedLoadout(next);
    }
  }

  onSubmit(e) {
    const form=e.composedPath()[0];
    if(!(form instanceof HTMLFormElement)) return;
    e.preventDefault();
    if(form.dataset.form==='join'){
      const name=form.elements.namedItem('name').value.trim() || 'Survivor';
      const code=form.elements.namedItem('code').value.trim().toUpperCase();
      if(!/^[A-Z0-9]{4}$/.test(code)){
        this.toast('Enter the 4-character room code.','danger');
        form.elements.namedItem('code').focus();
        return;
      }
      this.settings.set('playerName',name);
      this.joinCode=code;
      this.setPending(true);
      this.emit('join',{name,code});
    } else if (form.dataset.form === 'login' || form.dataset.form === 'register') {
      const username = form.elements.namedItem('username').value.trim().toLowerCase();
      const password = form.elements.namedItem('password').value;
      this.authError = '';
      this.emit(form.dataset.form === 'register' ? 'auth-register' : 'auth-login', { username, password });
    } else if(form.dataset.form==='lobby-chat'){
      const input=form.querySelector('input');
      const text=input.value.trim().slice(0,80);
      if(text){this.emit('chat',{text});input.value='';}
    }
  }

  assignBinding(code) {
    const c=this.capturing;
    if(!c) return;
    this.capturing=null;
    const result=this.settings.bind(c.action,c.index,code);
    this.render();
    const note=this.view.querySelector('[data-bind-note]');
    if(note){
      note.textContent=result.message || (result.ok?'Binding saved for “'+BINDINGS[c.action][0]+'”.':'');
      note.classList.toggle('error',!result.ok);
    }
    const b=this.view.querySelector('[data-bind="'+c.action+'"][data-index="'+c.index+'"]');
    b?.focus({preventScroll:true});
  }

  onKey(e) {
    const path=e.composedPath();
    const inside=path.includes(this.host);
    const target=path[0];
    const editing=target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
    if (!editing || ['Tab','Escape'].includes(e.code)) this.setInputMode('keys');

    if(this.capturing){
      e.preventDefault(); e.stopImmediatePropagation();
      if(e.repeat) return;
      if(e.code==='Escape'||e.code==='Tab'){this.capturing=null;this.render();return;}
      if(e.code==='Backspace'||e.code==='Delete'){this.assignBinding(null);return;}
      this.assignBinding(e.code);
      return;
    }

    if(this.screen==='hud' && this.hud.chatOpen){
      if(e.code==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();
        this.hud.closeChat();
      } else {
        // Allow default typing while keeping gameplay listeners from seeing the text.
        e.stopPropagation();
      }
      return;
    }

    if(this.screen==='hud'){
      if(editing && !inside) return;
      const action=this.settings.actionFor(e.code);
      if(e.code==='Escape'||action==='pause'){
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat)this.emit('pause',{});
        return;
      }
      if(action==='chat' && this.hud.state.coop && this.settings.values.showChat){
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat)this.hud.openChat();
      }
      return;
    }
    if(this.screen==='none'||this.screen==='loading') return;
    if(!inside && target !== document.body && target !== document.documentElement) return;

    if(e.code==='Escape' || (this.screen==='pause' && this.settings.actionFor(e.code)==='pause')){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)this.back();
      return;
    }

    const scope=this.modal.childElementCount ? this.modal : this.view;
    if(e.code==='Tab' && this.modal.childElementCount){
      const list=[...scope.querySelectorAll('button:not(:disabled),input,select,a[href]')];
      const i=list.indexOf(this.root.activeElement);
      if(e.shiftKey && i<=0){e.preventDefault();list.at(-1)?.focus();}
      else if(!e.shiftKey && i===list.length-1){e.preventDefault();list[0]?.focus();}
    }

    if(target instanceof Element && target.matches('[role="tab"]') && ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.code)){
      e.preventDefault();
      const i=TABS.findIndex(t=>t.id===this.tab);
      let n=i;
      if(e.code==='Home')n=0;
      else if(e.code==='End')n=TABS.length-1;
      else n=(i+(['ArrowDown','ArrowRight'].includes(e.code)?1:-1)+TABS.length)%TABS.length;
      this.setTab(TABS[n].id);
      return;
    }

    if(!editing && ['ArrowDown','ArrowUp'].includes(e.code)){
      const list=[...scope.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]')].filter(x=>x.offsetParent!==null);
      if(list.length){
        e.preventDefault();
        const i=list.indexOf(this.root.activeElement);
        const dir=e.code==='ArrowDown'?1:-1;
        const n=i<0?(dir>0?0:list.length-1):(i+dir+list.length)%list.length;
        list[n].focus();
      }
    }
  }

  clickSound(test=false) {
    const v=this.settings.values;
    const volume=(v.muted?0:v.master/100)*v.uiVolume/100;
    if(volume<=0)return;
    try{
      this.audioCtx ??= new (window.AudioContext||window.webkitAudioContext)();
      const ctx=this.audioCtx;
      if(ctx.state==='suspended')ctx.resume();
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.setValueAtTime(test?440:180,ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(test?660:110,ctx.currentTime+.045);
      g.gain.setValueAtTime(.0001,ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(.06*volume+.0001,ctx.currentTime+.005);
      g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+(test?.22:.06));
      o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+(test?.24:.08));
    }catch{/* Audio is optional. */}
  }

  destroy() {
    window.removeEventListener('keydown',this._key,true);
    window.removeEventListener('mousedown',this._mouse,true);
    window.removeEventListener('click',this._restoreFullscreen,true);
    window.removeEventListener('storage',this._storage);
    document.removeEventListener('fullscreenchange',this._fullscreen);
    this.unsubscribe();
    this.stopSaferoomClock();
    clearTimeout(this.toastTimer);
    this.hud.destroy();
    this.audioCtx?.close().catch(()=>{});
    this.host.remove();
    this.fontStyle.remove();
    this.listeners.clear();
  }

  // APPEND
}
export function createUI(options) { return new HoldStillUI(options); }
