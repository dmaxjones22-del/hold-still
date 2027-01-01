import { esc, ico } from './catalog.js';
import { WILDCARD_GROUP_LABEL, WILDCARD_GROUP_SINGULAR, wildcardGroupLower } from '../src/monsters/labels.js';

export const STORAGE_KEY = 'holdStill.ui.settings.v1';

// action: [label, primary, alternate]. Actions match the game's Input / Game.act names.
export const BINDINGS = {
  forward: ['Move forward', 'KeyW', 'ArrowUp'],
  backward: ['Move backward', 'KeyS', 'ArrowDown'],
  left: ['Move left', 'KeyA', 'ArrowLeft'],
  right: ['Move right', 'KeyD', 'ArrowRight'],
  sprint: ['Run', 'ShiftLeft', 'ShiftRight'],
  crouch: ['Creep (toggle)', 'KeyZ', null],
  holdBreath: ['Hold breath', 'KeyC', null],
  interact: ['Interact / hide / revive', 'KeyE', null],
  flashlight: ['Toggle flashlight', 'KeyF', null],
  burst: ['Flashlight burst', 'Mouse0', null],
  throw: ['Use selected item', 'KeyQ', 'Mouse2'],
  slot0: ['Select slot 1', 'Digit1', 'Numpad1'],
  slot1: ['Select slot 2', 'Digit2', 'Numpad2'],
  slot2: ['Select slot 3', 'Digit3', 'Numpad3'],
  slotFlashlight: ['Select flashlight', 'Digit4', 'Numpad4'],
  pingMonster: ['Ping: monster here', 'KeyG', null],
  pingFreeze: ['Ping: freeze', 'KeyH', null],
  pingCome: ['Ping: come here', 'KeyV', null],
  dropItem: ['Drop selected item', 'KeyX', null],
  handItem: ['Hand item to teammate', 'KeyR', null],
  chat: ['Co-op text ping', 'Enter', null],
  identify: ['Identify unknown monster', 'KeyI', null],
  pause: ['Pause / game menu', 'KeyP', null],
};
const defaultBindings = () => Object.fromEntries(Object.entries(BINDINGS).map(([k, v]) => [k, [v[1], v[2]]]));

const range = (id, label, def, min, max, step, unit = '', description = '') => ({ id, type: 'range', label, def, min, max, step, unit, description });
const toggle = (id, label, def, description = '') => ({ id, type: 'toggle', label, def, description });
const choice = (id, label, def, options, description = '') => ({ id, type: 'choice', label, def, options, description });

const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const TABS = [
  { id: 'graphics', label: 'Graphics / Display', icon: 'display', groups: [
    { title: 'Display', items: [
      toggle('fullscreen', 'Fullscreen', false, 'Fill the whole screen. Requires a click or key press.'),
      range('fov', 'Field of view', 74, 60, 100, 1, '°', 'How much of the world the camera shows.'),
      range('brightness', 'Brightness', 100, 60, 160, 5, '%', 'Adjusts the rendered scene without changing the UI.'),
      choice('resolution', 'Render resolution', 'original', [['low','Low'],['original','Original'],['high','High'],['native','Native']], 'The original game renders at a deliberately low resolution.'),
      toggle('showFps', 'Show frame rate', false),
    ]},
    { title: 'Effects', items: [
      toggle('shadows', 'Shadows', true, 'Flashlight shadows cast by the world.'),
      range('grain', 'Film grain', 100, 0, 150, 5, '%'),
      range('distortion', 'Lens distortion', 100, 0, 100, 5, '%', 'Colour separation toward the edges of the screen.'),
      range('vignette', 'Vignette', 100, 0, 100, 5, '%'),
      toggle('gore', 'Gore kills', true, 'Brutal gore meshes during kill cinematics. Off keeps clean kills.'),
    ]},
  ]},
  { id: 'audio', label: 'Audio', icon: 'audio', groups: [
    { title: 'Volume', items: [
      range('master', 'Master volume', 100, 0, 100, 1, '%', 'Controls every sound in the game.'),
      range('music', 'Music volume', 80, 0, 100, 1, '%', 'Musical stings and residual tension layers (no chase music).'),
      range('sfx', 'Sound effects', 100, 0, 100, 1, '%', 'Footsteps, monsters, items and alarms.'),
      range('ambience', 'Ambience', 80, 0, 100, 1, '%', 'Drones, ventilation and distant sounds.'),
      range('uiVolume', 'Interface sounds', 35, 0, 100, 1, '%', 'Clicks and changes inside menus.'),
      toggle('muted', 'Mute all', false),
    ]},
    { title: 'Microphone', items: [
      toggle('micAttract', 'Mic attracts monsters', false, 'Off by default. When on, loud speech becomes noise at your position. Audio is never sent to other players.'),
      range('micSensitivity', 'Mic sensitivity', 55, 10, 100, 1, '%', 'Higher values treat quieter speech as noise.'),
    ]},
  ]},
  { id: 'controls', label: 'Controls', icon: 'keyboard', groups: [
    { title: 'Mouse', items: [
      range('sensitivity', 'Mouse sensitivity', 100, 20, 300, 5, '%'),
      toggle('invertY', 'Invert vertical look', false),
    ]},
  ]},
  { id: 'gameplay', label: 'Gameplay', icon: 'play', groups: [
    { title: 'Heads-up display', items: [
      toggle('crosshair', 'Crosshair', true),
      toggle('showObjectives', 'Objectives', true),
      toggle('showTimer', 'Elapsed time', true),
      toggle('showHints', 'Control hints', true),
      toggle('tutorialHints', 'First-time tips', true, 'Tips that appear the first time you encounter something.'),
      range('hudOpacity', 'HUD opacity', 100, 40, 100, 5, '%'),
      toggle('showPercent', 'Numeric meter values', true),
    ]},
    { title: 'Co-op and pausing', items: [
      { id: 'playerName', type: 'text', label: 'Player name', def: 'Survivor', max: 18, description: 'Shown to other survivors in co-op.' },
      toggle('showTeammates', 'Teammate status', true),
      toggle('showChat', 'Team messages', true),
      toggle('pauseOnBlur', 'Pause when tab is hidden', true, 'Solo only. Co-op keeps running.'),
    ]},
    { title: `${WILDCARD_GROUP_LABEL}`, items: [
      toggle('wildcardOn', `${WILDCARD_GROUP_LABEL}`, true, `Turns ${wildcardGroupLower()} on or off. Off keeps the sliders below, so turning them back on restores the same values. In co-op the host’s values apply. Campaign chapters that force a ${WILDCARD_GROUP_SINGULAR} still do.`),
      range('wildcardMax', `Max ${wildcardGroupLower()} per round`, 1, 0, 3, 1, '', `Each slot may spawn a quieter ${WILDCARD_GROUP_SINGULAR.toLowerCase()}. Greyed out while ${WILDCARD_GROUP_LABEL} are off. In co-op the host’s values apply.`),
      range('wildcardChance', 'Spawn chance', 35, 0, 100, 1, '%', 'Rolled once per remaining slot. Home maps bias which Stray appears, not how often. 100% with 3 slots is allowed for testing. Greyed out while Strays are off.'),
      { id: 'resetMimicMemory', type: 'action', label: 'Forget what The Mimic learned', description: 'Clears The Mimic’s saved habits from this browser.' },
      { id: 'resetProgression', type: 'action', label: 'Reset profile & progression', description: 'Clears XP, Marks, unlocks, stash and lifetime stats from this browser.' },
    ]},
  ]},
  { id: 'accessibility', label: 'Accessibility', icon: 'access', groups: [
    { title: 'Interface', items: [
      range('uiScale', 'UI scale', 100, 75, 140, 5, '%'),
      choice('colorBlind', 'Colour-blind palette', 'none', [['none','Off'],['deuteranopia','Deuteranopia'],['protanopia','Protanopia'],['tritanopia','Tritanopia']], 'Changes UI colours and adds patterns and symbols to status indicators.'),
      toggle('highContrast', 'High contrast UI', false),
      toggle('readableFont', 'Readable font', false, 'Use a plainer typeface and increase text spacing.'),
      choice('crosshairSize', 'Crosshair size', 'normal', [['normal','Normal'],['large','Large']]),
    ]},
    { title: 'Sound and text', items: [
      toggle('subtitles', 'Subtitles', true, 'Show survivor dialogue.'),
      toggle('captions', 'Sound captions', false, 'Show text descriptions of important sounds and their direction.'),
      range('subtitleSize', 'Subtitle size', 100, 80, 160, 10, '%'),
    ]},
    { title: 'Comfort', items: [
      toggle('reducedMotion', 'Reduce motion', reducedMotion, 'Removes UI animation and reduces camera bob.'),
      toggle('reduceFlashing', 'Reduce flashing', false, 'Softens flashlight flares, flicker and blackouts.'),
      range('cameraShake', 'Camera movement', 100, 0, 100, 5, '%', 'Head bob and camera shake.'),
    ]},
  ]},
];

const ALL = TABS.flatMap((t) => t.groups.flatMap((g) => g.items.flatMap((i) => ({ ...i, tab: t.id }))));
const STORED = ALL.filter((i) => i.type !== 'action');
export const DEFAULTS = Object.freeze({ ...Object.fromEntries(STORED.map((i) => [i.id, i.def])) });

export function keyLabel(code) {
  if (!code) return '—';
  const names = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Backspace: 'Backspace' };
  if (names[code]) return names[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

function validCode(code) {
  return code === null || (typeof code === 'string' && /^(Key[A-Z]|Digit[0-9]|Numpad[0-9A-Za-z]+|Arrow(Up|Down|Left|Right)|Mouse[0-4]|[A-Z][A-Za-z0-9]*)$/.test(code));
}

function sanitizeValue(item, value) {
  if (value === undefined) return item.def;
  if (item.type === 'toggle') return typeof value === 'boolean' ? value : item.def;
  if (item.type === 'range') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return item.def;
    return Math.min(item.max, Math.max(item.min, value));
  }
  if (item.type === 'choice') return item.options.some(([v]) => v === value) ? value : item.def;
  if (item.type === 'text') return typeof value === 'string' ? value.slice(0, item.max) : item.def;
  return item.def;
}

export class Settings {
  constructor({ storageKey = STORAGE_KEY } = {}) {
    this.storageKey = storageKey;
    this.listeners = new Set();
    this.values = { ...DEFAULTS, bindings: defaultBindings() };
    this.persisted = true;
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) this.values = this.sanitize(JSON.parse(raw));
    } catch { /* Private browsing or corrupt data: keep defaults. */ }
    return this.get();
  }

  sanitize(data) {
    const src = data && typeof data === 'object' ? data : {};
    const out = {};
    for (const item of STORED) out[item.id] = sanitizeValue(item, src[item.id]);
    out.bindings = defaultBindings();
    if (src.bindings && typeof src.bindings === 'object') {
      const next = defaultBindings();
      const used = new Set();
      let ok = true;
      for (const action of Object.keys(BINDINGS)) {
        const pair = src.bindings[action];
        if (pair !== undefined) {
          if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(validCode)) { ok = false; break; }
          next[action] = [...pair];
        }
        for (const c of next[action]) {
          if (c === null) continue;
          if (c === 'Escape' || c === 'Tab' || used.has(c)) ok = false;
          used.add(c);
        }
      }
      if (ok && Object.values(next).every((p) => p.some(Boolean))) out.bindings = next;
    }
    // Older saves used Max 0 as the off switch. Keep that choice, and restore a usable max.
    if (src.wildcardOn === undefined && src.wildcardMax === 0) {
      out.wildcardOn = false;
      out.wildcardMax = DEFAULTS.wildcardMax;
    }
    return out;
  }

  get() { return JSON.parse(JSON.stringify(this.values)); }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  commit(changed) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.values));
      this.persisted = true;
    } catch { this.persisted = false; }
    const snapshot = this.get();
    for (const fn of this.listeners) fn(snapshot, changed);
  }

  set(key, value) {
    const item = STORED.find((i) => i.id === key);
    if (!item) throw new Error(`Unknown setting: ${key}`);
    this.values[key] = sanitizeValue(item, value);
    this.commit(key);
  }

  /** Assign a binding. A code already in use is swapped with the previous binding. */
  bind(action, index, code) {
    if (!BINDINGS[action] || (index !== 0 && index !== 1)) return { ok: false, message: 'Unknown control.' };
    if (code === 'Escape' || code === 'Tab') return { ok: false, message: 'Esc and Tab are reserved for menu navigation.' };
    if (!validCode(code)) return { ok: false, message: 'That key cannot be used.' };
    const b = this.values.bindings;
    const previous = b[action][index];
    if (code === null && !b[action][1 - index]) return { ok: false, message: 'Each action needs at least one binding.' };
    let message = '';
    if (code !== null) {
      for (const other of Object.keys(b)) {
        const j = b[other].indexOf(code);
        if (j < 0 || (other === action && j === index)) continue;
        if (previous === null && !b[other][1 - j]) {
          return { ok: false, message: `${keyLabel(code)} is the only key for “${BINDINGS[other][0]}”. Choose another key.` };
        }
        b[other][j] = previous;
        message = `Swapped with “${BINDINGS[other][0]}”.`;
      }
    }
    b[action][index] = code;
    this.commit('bindings');
    return { ok: true, message };
  }

  reset(tab) {
    for (const item of STORED) if (!tab || item.tab === tab) this.values[item.id] = item.def;
    if (!tab || tab === 'controls') this.values.bindings = defaultBindings();
    this.commit(tab ?? '*');
  }

  actionFor(code) {
    for (const [action, pair] of Object.entries(this.values.bindings)) if (pair.includes(code) && code !== null) return action;
    return null;
  }

  code(action) {
    const pair = this.values.bindings[action] ?? [];
    return pair.find(Boolean) ?? null;
  }

  label(action) { return keyLabel(this.code(action)); }
  kbd(action) { return `<kbd>${esc(this.label(action))}</kbd>`; }
}

/** Translate remapped keys into the canonical codes that Player.move and CoopSession already read. */
export function canonicalKey(action) {
  return {
    forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD',
    sprint: 'ShiftLeft', crouch: 'KeyZ', holdBreath: 'HoldBreath', interact: 'KeyE', flashlight: 'KeyF',
    throw: 'KeyQ', slot0: 'Digit1', slot1: 'Digit2', slot2: 'Digit3', slotFlashlight: 'Digit4',
  }[action] ?? null;
}

export function renderControl(item, value, { disabled = false } = {}) {
  const id = `hs-set-${item.id}`;
  const desc = item.description ? `<small id="${id}-desc">${esc(item.description)}</small>` : '';
  const lock = disabled ? ' disabled' : '';
  let control;
  if (item.type === 'range') {
    const pct = ((value - item.min) / (item.max - item.min)) * 100;
    control = `<div class="range"><input type="range" id="${id}" data-setting="${item.id}" min="${item.min}" max="${item.max}" step="${item.step}" value="${value}" style="--pct:${pct}%"${lock} ${desc ? `aria-describedby="${id}-desc"` : ''}><output for="${id}">${value}${item.unit}</output></div>`;
  } else if (item.type === 'toggle') {
    control = `<button type="button" role="switch" class="switch" id="${id}" data-setting="${item.id}" aria-checked="${!!value}" aria-labelledby="${id}-label"${lock} ${desc ? `aria-describedby="${id}-desc"` : ''}><span class="switch-text">${value ? 'On' : 'Off'}</span><i></i></button>`;
  } else if (item.type === 'choice') {
    control = `<select id="${id}" data-setting="${item.id}"${lock} ${desc ? `aria-describedby="${id}-desc"` : ''}>${item.options.map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  } else if (item.type === 'action') {
    control = `<button type="button" class="btn small" data-action="${item.id}" ${desc ? `aria-describedby="${id}-desc"` : ''}>Reset</button>`;
  } else {
    control = `<input type="text" id="${id}" data-setting="${item.id}" maxlength="${item.max}" value="${esc(value)}"${lock}>`;
  }
  const label = item.type === 'toggle' || item.type === 'action'
    ? `<span class="setting-label" id="${id}-label">${esc(item.label)}${desc}</span>`
    : `<label class="setting-label" id="${id}-label" for="${id}">${esc(item.label)}${desc}</label>`;
  return `<div class="setting-row${disabled ? ' is-disabled' : ''}">${label}<div class="setting-control">${control}</div></div>`;
}

export function renderSettings(settings, tabId) {
  const tab = TABS.find((t) => t.id === tabId) ?? TABS[0];
  const v = settings.values;
  let body = tab.groups.map((g) => {
    const strayOff = g.title === WILDCARD_GROUP_LABEL && v.wildcardOn === false;
    return `<section class="setting-group"><h3>${esc(g.title)}</h3>${g.items.map((i) => renderControl(i, v[i.id], { disabled: strayOff && (i.id === 'wildcardMax' || i.id === 'wildcardChance') })).join('')}</section>`;
  }).join('');
  if (tab.id === 'controls') {
    body += `<section class="setting-group"><h3>Key bindings</h3>
      <p class="bind-note" role="status" data-bind-note>Select a binding, then press a key or click a mouse button. Esc cancels. Selecting a used key swaps the two.</p>
      <div class="bind-grid bind-head"><span>Action</span><span>Primary</span><span>Alternate</span></div>
      ${Object.entries(BINDINGS).map(([a, [label]]) => `<div class="bind-grid"><span>${label}</span>${[0, 1].map((i) => `<button type="button" class="bind" data-bind="${a}" data-index="${i}" aria-label="${esc(label)}, ${i ? 'alternate' : 'primary'}: ${esc(keyLabel(v.bindings[a][i]))}" title="Click to rebind. Backspace or Delete clears.">${esc(keyLabel(v.bindings[a][i]))}</button>`).join('')}</div>`).join('')}
      <div class="bind-grid fixed"><span>Pause / back</span><span><kbd>Esc</kbd></span><span class="muted">Reserved</span></div>
      <div class="bind-grid fixed"><span>Cycle inventory</span><span><kbd>Wheel</kbd></span><span class="muted">Fixed</span></div>
    </section>`;
  }
  if (tab.id === 'audio') {
    body += `<section class="setting-group"><h3>Test</h3><div class="setting-row"><span class="setting-label">Preview audio<small>Plays a short test sound at the current volume.</small></span><div class="setting-control"><button type="button" class="btn small" data-action="audio-test">${ico('audio')} Play test</button></div></div></section>`;
    body += `<section class="setting-group"><h3>Input level</h3>
      <div class="setting-row"><span class="setting-label">Microphone meter<small>Moves only while “Mic attracts monsters” is on. Permission is asked at that moment.</small></span>
      <div class="setting-control"><div class="mic-meter" data-mic-meter role="meter" aria-label="Microphone input level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div></div></div>
    </section>`;
  }
  if (tab.id === 'accessibility') {
    body += `<section class="setting-group"><h3>Preview</h3><div class="access-preview"><div class="legend"><span><i class="pip carried"></i>Carried</span><span><i class="pip fitted"></i>Installed / done</span><span><i class="pip danger"></i>Danger</span></div><div class="subtitle-sample" style="--sub:${v.subtitleSize / 100}">“Please… don’t leave me.”</div></div></section>`;
  }
  return body;
}
