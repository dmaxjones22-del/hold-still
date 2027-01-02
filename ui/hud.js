import { ico, esc, clamp, clock, find } from './catalog.js';
import { keyLabel } from './settings.js';

function initial() {
  return {
    battery: 1, stamina: 1, noise: 0, exhausted: false,
    flashlightOn: true, burstCooldown: 0, adrenaline: 0,
    stance: 'still', seconds: 0, prompt: '', holdStill: false, fidget: 0,
    warning: '', inventory: { slots: [null, null, null], uses: [], selected: 0, flashlight: true },
    mission: 'fuses', map: 'original', monster: 'hollow',
    installed: 0, carried: 0, needed: 3, powered: false,
    hasCard: false, notesFound: 0, code: '', carryingRadio: false, radioPlaced: false,
    survivorFollowing: false, survivorDistance: 0, exitUnlocked: false,
    dawnLeft: 0, dawnProgress: 0, dawnWon: false,
    fuelLoaded: 0, fuelNeeded: 2, keysLoaded: false, vehicleStarted: false, startProgress: 0,
    hasCamera: false, photos: 0, photosNeeded: 5,
    beaconsLit: 0, beaconsNeeded: 3, waitLeft: 60, waitStarted: false, rescueArrived: false,
    delivered: 0, medicineNeeded: 4, inSafeRoom: false,
    breakersSolved: 0, breakersNeeded: 2, doorOpen: false, blastProgress: 0,
    coop: false, team: [], localStatus: 'active', spectating: '',
    revive: null, reviveSeconds: 3.2, room: '', monsterCue: '', lungs: 1, showLungs: false, fps: 0,
  };
}

export function missionView(s) {
  const line = (text, done = false, warn = false) => ({ text, done, warn });
  let lines = [], label = '', detail = '', pips = [];
  if (s.mission === 'keycard') {
    const notes = Number(s.notesFound) || 0;
    lines = [
      line('Find the keycard', s.hasCard),
      line('Find code notes · ' + notes + '/3' + (s.code ? ' · ' + s.code : ''), notes >= 3),
      line(s.exitUnlocked ? 'Get to the exit' : 'Unlock the exit', s.exitUnlocked),
    ];
    label = 'Keycard & Code'; detail = s.hasCard ? 'Keycard found' : 'No keycard';
    pips = [s.hasCard ? 'fitted' : '', ...Array.from({ length: 3 }, (_, i) => i < notes ? 'carried' : '')];
  } else if (s.mission === 'radio') {
    const carrying = s.carryingRadio && !s.radioPlaced;
    lines = [
      line(carrying ? 'Carrying the radio — it is crying' : 'Find the crying radio', s.carryingRadio || s.radioPlaced, carrying),
      line('Put it in the relay cradle', s.radioPlaced),
      line(s.exitUnlocked ? 'The exit is open. Get out.' : 'Get to the exit', s.exitUnlocked),
    ];
    label = 'Radio'; detail = s.radioPlaced ? 'In the cradle' : s.carryingRadio ? 'Carrying' : 'Not found';
    pips = [s.radioPlaced ? 'fitted' : s.carryingRadio ? 'carried' : ''];
  } else if (s.mission === 'rescue') {
    lines = [
      line(s.survivorFollowing ? 'The survivor is following you' : 'Find the survivor', s.survivorFollowing),
      line(s.exitUnlocked ? 'Get out together' : 'Open the exit together', s.exitUnlocked),
    ];
    if (s.survivorFollowing) lines.push(line('Survivor ' + Math.round(s.survivorDistance) + ' m away', false, s.survivorDistance >= 6));
    label = 'Survivor'; detail = s.survivorFollowing ? Math.round(s.survivorDistance) + ' m away' : 'Not found';
    pips = [s.exitUnlocked ? 'fitted' : s.survivorFollowing ? 'carried' : ''];
  } else if (s.mission === 'dawn') {
    lines = [
      line(s.dawnWon ? 'Sunrise' : 'Survive until sunrise · ' + clock(s.dawnLeft), !!s.dawnWon, !s.dawnWon && s.dawnProgress > 0.75),
      line('Stay alive. It grows restless.', false, s.dawnProgress > 0.5),
    ];
    label = 'Dawn'; detail = s.dawnWon ? 'Sunrise' : clock(s.dawnLeft) + ' to dawn';
    pips = [0, 1, 2].map((i) => (s.dawnProgress > (i + 1) / 3 ? 'fitted' : s.dawnProgress > i / 3 ? 'carried' : ''));
  } else if (s.mission === 'getaway') {
    const fuelNeeded = s.fuelNeeded || 2;
    lines = [
      line('Fuel the vehicle · ' + (s.fuelLoaded || 0) + '/' + fuelNeeded, (s.fuelLoaded || 0) >= fuelNeeded),
      line(s.keysFound ? 'Put the keys in the car' : 'Find the car keys', !!s.keysLoaded),
      line(s.vehicleStarted ? 'Engine running' : 'Start the vehicle', !!s.vehicleStarted, !!s.startProgress && !s.vehicleStarted),
      line(s.exitUnlocked ? 'Get to the exit' : 'Escape', !!s.exitUnlocked),
    ];
    label = 'Getaway';
    detail = s.vehicleStarted ? 'Engine running' : (s.fuelLoaded || 0) + '/' + fuelNeeded + ' fuel';
    pips = [
      (s.fuelLoaded || 0) >= fuelNeeded ? 'fitted' : (s.fuelLoaded || 0) > 0 ? 'carried' : '',
      s.keysLoaded ? 'fitted' : '',
      s.vehicleStarted ? 'fitted' : s.startProgress ? 'carried' : '',
    ];
  } else if (s.mission === 'evidence') {
    const needed = s.photosNeeded || 5;
    const photos = Number(s.photos) || 0;
    lines = [
      line('Find the camera', !!s.hasCamera),
      line('Photograph anomalies · ' + photos + '/' + needed, photos >= needed),
      line(s.exitUnlocked ? 'Get to the exit' : 'Unlock the exit', !!s.exitUnlocked),
    ];
    label = 'Evidence'; detail = photos + '/' + needed + ' photos';
    pips = [s.hasCamera ? 'fitted' : '', ...Array.from({ length: 3 }, (_, i) => i < Math.floor(photos / needed * 3) ? 'carried' : '')];
  } else if (s.mission === 'beacons') {
    const needed = s.beaconsNeeded || 3;
    const lit = Number(s.beaconsLit) || 0;
    lines = [
      line('Light signal fires · ' + lit + '/' + needed, lit >= needed),
    ];
    lines.push(s.waitStarted ? line('Rescue in ' + clock(s.waitLeft), !!s.rescueArrived, !s.rescueArrived) : line('Hold out for rescue'));
    lines.push(line('Or reach extraction by the exit'));
    label = 'Beacons'; detail = lit + '/' + needed + ' lit';
    pips = Array.from({ length: needed }, (_, i) => i < lit ? 'fitted' : '');
  } else if (s.mission === 'supply') {
    const needed = s.medicineNeeded || 4;
    const delivered = Number(s.delivered) || 0;
    lines = [
      line('Deliver medicine · ' + delivered + '/' + needed, delivered >= needed),
      line(s.exitUnlocked ? 'Get to the exit' : 'Unlock the exit', !!s.exitUnlocked),
    ];
    if (s.checkpoint) lines.push(line('Checkpoint saved', true));
    if (s.inSafeRoom) lines.push(line('Safe room. It can’t come in.', true));
    label = 'Supply Run'; detail = delivered + '/' + needed + ' delivered';
    pips = Array.from({ length: needed }, (_, i) => i < delivered ? 'fitted' : '');
  } else if (s.mission === 'lockdown') {
    const needed = s.breakersNeeded || 2;
    const solved = Number(s.breakersSolved) || 0;
    lines = [
      line('Restore breakers · ' + solved + '/' + needed, solved >= needed),
      line(s.doorOpen ? 'Blast door open' : 'Force the blast door', !!s.doorOpen, !!s.blastProgress && !s.doorOpen),
      line(s.exitUnlocked ? 'Get to the exit' : 'Escape', !!s.exitUnlocked),
    ];
    label = 'Lockdown'; detail = solved + '/' + needed + ' breakers';
    pips = [
      solved >= 1 ? 'fitted' : '',
      solved >= 2 ? 'fitted' : '',
      s.doorOpen ? 'fitted' : s.blastProgress ? 'carried' : '',
    ];
  } else {
    const installed = s.installed, carried = s.carried, needed = s.needed || 3;
    const powered = s.powered || installed >= needed;
    lines = [
      line('Find fuses · ' + Math.min(needed, installed + carried) + '/' + needed, installed + carried >= needed || powered),
      line('Power the generator · ' + installed + '/' + needed, powered),
      line(powered ? 'The door is open. Get out.' : 'Reach the exit', powered),
    ];
    label = 'Fuses'; detail = installed + ' fitted · ' + carried + ' carried';
    pips = Array.from({ length: needed }, (_, i) => i < installed ? 'fitted' : i < installed + carried ? 'carried' : '');
  }
  return { lines, label, detail, pips };
}

const STATUS = {
  active: ['Active', '●'],
  hiding: ['Hiding', '◆'],
  downed: ['Down', '✕'],
  dead: ['Dead', '†'],
  escaped: ['Escaped', '↗'],
  creeping: ['Creeping', '◇'],
};

export class GameHud {
  constructor(ui, root) {
    this.ui = ui;
    this.root = root;
    this.state = initial();
    this.cache = {};
    this.messageLeft = 0;
    this.messageText = '';
    this.captionTimers = new Map();
    this.chat = [];
    this.chatOpen = false;

    root.innerHTML = '<div class="hud-danger" data-h="danger"></div><div class="hud-down-vignette" data-h="downfx"></div>' +
      '<div class="hud-layer">' +
      '<section class="hud-objective hud-zone" aria-label="Objective" data-h="objective"></section>' +
      '<div class="hud-top hud-zone" data-h="top"></div>' +
      '<section class="hud-team hud-zone" data-h="team" aria-label="Survivors"></section>' +
      '<div class="hud-fps hud-zone" data-h="fps"></div>' +
      '<div class="hud-warning" data-h="warning" role="status"></div>' +
      '<div class="crosshair" data-h="crosshair" aria-hidden="true"><i></i></div>' +
      '<div class="hud-prompt" data-h="prompt" role="status"></div>' +
      '<div class="hud-center-state" data-h="center"></div>' +
      '<div class="hud-notifications" data-h="notifications" aria-live="polite"></div>' +
      '<div class="hud-chat-wrap hud-zone"><div class="hud-chat" data-h="chat"></div>' +
      '<form class="hud-chat-form" data-chat-form hidden><label class="sr-only" for="hs-chat-game">Team message</label>' +
      '<input id="hs-chat-game" maxlength="80" autocomplete="off" placeholder="Ping the team…"><button class="btn small" type="submit">Send</button></form></div>' +
      '<div class="hud-bottom-center hud-zone"><div class="hud-captions" data-h="captions" aria-live="polite"></div>' +
      '<div class="hud-message" data-h="message" role="status"></div><div class="hud-inventory" data-h="inventory"></div></div>' +
      '<section class="hud-meters hud-zone" aria-label="Player status"><div data-h="stance" class="stance"></div>' +
      [['battery','Light','light'],['stamina','Breath','breath'],['lungs','Lungs','breath'],['noise','Noise','noise']].map(([id,label,icon]) =>
        '<div class="meter meter-' + id + '" data-meter="' + id + '">' + ico(icon) + '<span class="meter-name">' + label + '</span>' +
        '<div class="meter-bar" role="meter" aria-label="' + label + '" aria-valuemin="0" aria-valuemax="100"><i></i></div><span class="meter-value"></span></div>').join('') +
      '</section><section class="hud-equipment hud-zone" data-h="equipment" aria-label="Equipment"></section>' +
      '<div class="hud-hint hud-zone" data-h="hint"></div><div class="hud-signal" data-h="signal" hidden></div></div>';

    this.form = root.querySelector('[data-chat-form]');
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.form.querySelector('input');
      const text = input.value.trim().slice(0, 80);
      input.value = '';
      if (text) this.ui.emit('chat', { text });
      this.closeChat();
    });
    this.render();
  }

  el(name) { return this.root.querySelector('[data-h="' + name + '"]'); }

  put(name, html) {
    if (this.cache[name] === html) return;
    this.cache[name] = html;
    this.el(name).innerHTML = html;
  }

  reset() {
    this.closeChat({ silent: true });
    this.state = initial();
    this.clearMessages();
    this.render();
  }

  clearMessages() {
    this.messageLeft = 0;
    this.messageText = '';
    for (const t of this.captionTimers.values()) clearTimeout(t);
    this.captionTimers.clear();
    this.el('captions').replaceChildren();
    this.el('notifications').replaceChildren();
    this.put('message', '');
  }

  setVisible(on) { this.root.hidden = !on; }

  /** Merge a partial state. battery, stamina, noise and fidget are 0..1. */
  update(patch = {}, dt = 0) {
    const safe = { ...patch };
    for (const k of ['battery','stamina','noise','fidget']) if (k in safe) safe[k] = clamp(safe[k]);
    Object.assign(this.state, safe);
    if (dt > 0 && this.messageLeft > 0) {
      this.messageLeft = Math.max(0, this.messageLeft - dt);
      if (!this.messageLeft) this.messageText = '';
    }
    this.render();
  }

  setBattery(v) { this.update({ battery: v }); }
  setStamina(v) { this.update({ stamina: v }); }
  setNoise(v) { this.update({ noise: v }); }
  setInventory(slots, selected = 0, uses = []) { this.update({ inventory: { slots: [...slots], uses: [...uses], selected } }); }
  setTeam(team) { this.update({ team: [...team], coop: team.length > 0 }); }
  setPrompt(prompt = '') { this.update({ prompt }); }
  setTimer(seconds) { this.update({ seconds }); }
  setWarning(on, fidget = 0, warning = '') { this.update({ holdStill: !!on, fidget, warning }); }

  say(text, seconds = 4, { kind } = {}) {
    const value = String(text ?? '');
    this.messageKind = kind ?? (/^[“"]/.test(value) ? 'dialogue' : 'message');
    this.messageText = value;
    this.messageLeft = Math.max(0, Number(seconds) || 0);
    this.render();
  }

  notify(title, detail = '', type = 'info') {
    const box = this.el('notifications');
    const n = document.createElement('div');
    n.className = 'notification ' + (['info','danger','success'].includes(type) ? type : 'info');
    n.innerHTML = '<b>' + esc(title) + '</b>' + (detail ? '<span>' + esc(detail) + '</span>' : '');
    box.prepend(n);
    while (box.children.length > 3) box.lastElementChild.remove();
    if (!this.ui.options.freezeTimers) setTimeout(() => n.remove(), 4500);
    return n;
  }

  caption(text, direction = '', seconds = 3.5) {
    if (!this.ui.settings.values.captions) return;
    const box = this.el('captions');
    const key = String(text);
    clearTimeout(this.captionTimers.get(key));
    for (const child of [...box.children]) if (child.dataset.key === key) child.remove();
    const c = document.createElement('div');
    c.className = 'caption';
    c.dataset.key = key;
    c.textContent = '[' + key + (direction ? ' · ' + direction : '') + ']';
    box.append(c);
    while (box.children.length > 3) box.firstElementChild.remove();
    if (!this.ui.options.freezeTimers) {
      this.captionTimers.set(key, setTimeout(() => { c.remove(); this.captionTimers.delete(key); }, seconds * 1000));
    }
  }

  addChat(msg) {
    this.chat.push({ name: String(msg.name ?? 'System'), text: String(msg.text ?? '').slice(0, 80), at: Date.now() });
    if (this.chat.length > 50) this.chat.shift();
    this.renderChat();
  }

  setChat(messages) {
    this.chat = messages.map((m) => ({ ...m, at: m.at ?? Date.now() }));
    this.renderChat();
  }

  openChat() {
    if (!this.state.coop || this.ui.screen !== 'hud') return;
    this.chatOpen = true;
    this.form.hidden = false;
    this.renderChat();
    this.form.querySelector('input').focus();
    this.ui.emit('chat-open', {});
  }

  closeChat({ silent = false } = {}) {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.form.hidden = true;
    this.form.querySelector('input').value = '';
    this.ui.root.activeElement?.blur?.();
    this.renderChat();
    if (!silent) this.ui.emit('chat-close', {});
  }

  renderChat() {
    const s = this.state, v = this.ui.settings.values;
    const recent = this.chat.filter((m) => this.chatOpen || this.ui.options.freezeTimers || Date.now() - m.at < 12000).slice(-4);
    this.put('chat', s.coop && v.showChat && recent.length
      ? recent.map((m) => '<div><b>' + esc(m.name) + '</b><span>' + esc(m.text) + '</span></div>').join('')
      : '');
  }

  refresh() { this.cache = {}; this.render(); }

  render() {
    const s = this.state, set = this.ui.settings, v = set.values;
    const k = (a) => set.kbd(a);
    const mission = missionView(s);

    this.put('objective', v.showObjectives ?
      '<div class="eyebrow">' + esc(find(this.ui.catalog.maps, s.map).name) + '</div>' +
      '<h3>' + esc(find(this.ui.catalog.missions, s.mission).name) + '</h3><ul>' +
      mission.lines.map((l) => '<li class="' + (l.done ? 'done' : '') + ' ' + (l.warn ? 'warn' : '') + '"><span class="check">' +
      (l.done ? '✓' : l.warn ? '!' : '') + '</span><span>' + esc(l.text) + '</span></li>').join('') +
      (s.canIdentify ? '<li class="warn"><span class="check">?</span><span>Unknown — ' + esc(set.label('identify')) + ' to identify</span></li>' : '') +
      (s.lootPhase ? '<li class="warn"><span class="check">!</span><span>Extra loot is out. It is hunting harder. Leave when you are ready.</span></li>' : '') +
      '</ul>' : '');

    this.put('top',
      (v.showTimer ? '<div class="hud-time"><span>' + (s.coop ? 'CO-OP' : 'SOLO') + '</span><b>' + clock(s.seconds) + '</b>' +
        (s.coop && s.room ? '<span>' + esc(s.room) + '</span>' : '') + '</div>' : '') +
      (s.monsterCue ? '<div class="monster-cue">' + esc(s.monsterCue) + '</div>' : ''));

    this.put('team', s.coop && v.showTeammates ?
      '<div class="team-heading"><span class="eyebrow">Survivors</span><span class="mono">' + s.team.length + ' / 4</span></div>' +
      s.team.map((p) => {
        const [label, symbol] = STATUS[p.status] ?? STATUS.active;
        const battery = Math.round(clamp(p.battery ?? 0) * 100);
        return '<div class="teammate ' + esc(STATUS[p.status] ? p.status : 'active') + '">' +
          '<span class="team-avatar">' + esc((p.name || '?').slice(0,1).toUpperCase()) + '</span>' +
          '<div class="team-info"><div class="team-line"><b>' + esc(p.name) + (p.self ? ' <em>(you)</em>' : '') + '</b>' +
          '<span class="team-status"><i aria-hidden="true">' + symbol + '</i> ' + label + '</span></div>' +
          '<div class="team-sub"><span>' + ico('light') + '<span class="mini"><i style="width:' + battery + '%"></i></span>' + battery + '%</span>' +
          '<span>' + (!p.self && Number.isFinite(p.distance) ? Math.round(p.distance) + ' m' : '') + '</span></div></div></div>';
      }).join('') : '');

    this.put('fps', v.showFps ? Math.round(s.fps) + ' FPS' : '');

    let warning = '';
    if (s.holdStill) {
      const stillOne = s.monster === 'still' && !(s.unknownMode && !s.monsterIdentified);
      const title = s.warning || (stillOne ? 'Keep watching' : 'Hold still');
      const sub = stillOne ? 'It moves when nobody is looking.' :
        s.fidget > 0.05 ? 'Let go of the keys and the mouse.' :
        s.monster === 'crawler' ? 'Something is close.' : 'Don’t make a sound.';
      warning = '<div class="hold-title">' + esc(title) + '</div><div class="hold-sub">' + esc(sub) + '</div>' +
        (!stillOne ? '<div class="fidget"><i style="width:' + Math.round(s.fidget * 100) + '%"></i></div>' : '');
    }
    this.put('warning', warning);
    this.root.style.setProperty('--fidget', s.fidget.toFixed(2));
    this.el('danger').classList.toggle('on', !!s.holdStill && s.monster !== 'still');
    this.el('downfx').classList.toggle('on', s.localStatus === 'downed');
    this.root.querySelector('.hud-layer')?.classList.toggle('is-downed', s.localStatus === 'downed');

    const cross = this.el('crosshair');
    cross.hidden = !v.crosshair || s.localStatus !== 'active';
    cross.classList.toggle('target', !!s.prompt);

    let promptHtml = esc(s.prompt ?? '').replace(/\[(\w+)\]/g, (_, key) =>
      key.toUpperCase() === 'E' ? set.kbd('interact') : '<kbd>' + key + '</kbd>');
    if (s.revive && s.revive.progress > 0) {
      const p = Math.round(clamp(s.revive.progress) * 100);
      promptHtml += '<div class="revive-bar" role="progressbar" aria-label="Revive progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '"><i style="width:' + p + '%"></i></div>';
    }
    this.put('prompt', s.prompt && s.localStatus !== 'downed' && s.localStatus !== 'dead' ? '<div class="prompt-box">' + promptHtml + '</div>' : '');

    const watching = s.spectating ? '<p>Spectating <b>' + esc(s.spectating) + '</b> · ' + k('left') + ' ' + k('right') + ' to switch</p>' : '';
    const reviveSec = (Math.round(clamp(s.reviveSeconds ?? 3.2) * 10) / 10).toFixed(1).replace(/\.0$/, '');
    this.put('center', s.localStatus === 'dead'
      ? '<div class="down-banner"><span class="eyebrow">No coming back</span><h2>You are gone</h2><p>The rest of the team is still down there.</p>' +
        (s.spectating ? '<p class="watching">Watching ' + esc(s.spectating) + '</p>' : '') + '</div>'
      : s.localStatus === 'downed'
      ? '<div class="down-banner"><span class="eyebrow">A teammate can bring you back</span><h2>You are down</h2><p>They need to hold ' + k('interact') + ' near you for ' + reviveSec + ' seconds.</p>' +
        watching + '</div>'
      : s.localStatus === 'escaped'
        ? '<div class="down-banner escaped-banner"><span class="eyebrow">Exit reached</span><h2>You got out</h2><p>Waiting for the rest of the team…</p>' + watching + '</div>' : '');

    const stance = {
      still: ['Still', 'Making no footsteps'], walking: ['Walking', 'Footsteps carry'],
      running: ['Running', 'Loud'], creeping: ['Creeping', 'Quiet'],
      hiding: ['Hidden in locker', 'Stay still'], adrenaline: ['Adrenaline', 'Fast and loud'],
      downed: ['Down', 'Waiting for revive'],
    }[s.localStatus === 'downed' ? 'downed' : s.stance] ?? ['Still', ''];
    this.put('stance', '<span class="stance-dot"></span><b>' + stance[0] + '</b><span class="stance-note">' + (s.exhausted ? 'Out of breath' : stance[1]) + '</span>');

    for (const id of ['battery','stamina','lungs','noise']) {
      const m = this.root.querySelector('[data-meter="' + id + '"]');
      if (id === 'lungs') {
        m.hidden = !s.showLungs;
        if (!s.showLungs) continue;
      }
      const value = Math.round(clamp(s[id] ?? 0) * 100);
      const low = id === 'battery' ? s.battery < .3
        : id === 'stamina' ? (s.exhausted || s.stamina < .25)
        : id === 'lungs' ? s.lungs < .3
        : s.noise > .7;
      const key = value + '|' + low + '|' + v.showPercent + '|' + !!s.showLungs;
      if (this.cache['m-' + id] === key) continue;
      this.cache['m-' + id] = key;
      const bar = m.querySelector('.meter-bar');
      bar.firstElementChild.style.width = value + '%';
      bar.setAttribute('aria-valuenow', String(value));
      m.classList.toggle('alert', low);
      m.querySelector('.meter-value').textContent = v.showPercent ? (low ? '! ' : '') + value + (id === 'noise' ? '' : '%') : (low ? '!' : '');
    }

    const slots = s.inventory?.slots ?? [];
    const selected = s.inventory?.selected ?? 0;
    const items = this.ui.catalog.items;
    const known = (kind) => (Object.hasOwn(items, kind ?? '') ? items[kind] : null);
    const flashlightIndex = slots.length || 3;
    const holdingFlashlight = selected === flashlightIndex;
    const current = holdingFlashlight ? known('flashlight') : known(slots[selected]);
    const uses = (i) => (known(slots[i])?.uses ? s.inventory.uses?.[i] ?? known(slots[i]).uses : null);
    const useKeys = set.values.bindings.throw.filter(Boolean).map((c) => '<kbd>' + esc(keyLabel(c)) + '</kbd>').join(' ');
    this.put('inventory',
      (s.adrenaline > 0 ? '<div class="adrenaline">' + ico('adrenaline') + ' Adrenaline <b>' + (Math.ceil(s.adrenaline * 10) / 10).toFixed(1) + 's</b></div>' : '') +
      '<div class="inventory" aria-label="Inventory">' + Array.from({length:flashlightIndex}, (_,i) => {
        const item = known(slots[i]);
        return '<div class="slot slot-item ' + (i === selected ? 'selected' : '') + ' ' + (item ? '' : 'empty') + '" data-item="' + (item ? slots[i] : '') + '" aria-label="Slot ' + (i+1) + ': ' + (item ? item.label + (uses(i) ? ', ' + uses(i) + ' left' : '') : 'Empty') + '">' +
          '<span class="slot-key">' + esc(set.label('slot' + i)) + '</span>' + (item ? ico(slots[i]) : '<span class="empty-mark" aria-hidden="true"></span>') +
          (item && uses(i) ? '<span class="slot-uses">×' + uses(i) + '</span>' : '') +
          '<span class="slot-label">' + (item ? item.label : 'Empty') + '</span></div>';
      }).join('') +
      '<div class="slot slot-flashlight ' + (holdingFlashlight ? 'selected' : '') + (s.flashlightOn ? ' is-on' : ' is-off') + '" data-item="flashlight" aria-label="Flashlight slot: ' + (s.flashlightOn ? 'On' : 'Off') + '">' +
        '<span class="slot-key">' + esc(set.label('slotFlashlight')) + '</span>' + ico('light') +
        '<span class="slot-label">Flashlight</span></div></div>' +
      (v.showHints && !/^Searching/.test(s.prompt ?? '') ? '<div class="inventory-help">' + (current ? esc(current.description) + ' <span>·</span> ' + useKeys + (holdingFlashlight ? ' toggle' : ' use') : 'Pick up items with ' + k('interact')) + '</div>' : ''));

    const burstReady = s.battery >= .25 && s.burstCooldown <= 0 && s.stance !== 'hiding' && s.localStatus !== 'downed';
    const burstText = s.battery < .25 ? 'No charge' : s.stance === 'hiding' ? 'Unavailable' : s.burstCooldown > 0 ? 'Recharging' : 'Ready';
    this.put('equipment',
      '<div class="mission-items"><div><span class="eyebrow">' + esc(mission.label) + '</span><b>' + esc(mission.detail) + '</b></div>' +
      '<div class="pips">' + mission.pips.map((p) => '<i class="pip ' + p + '"></i>').join('') + '</div></div>' +
      '<div class="light-state"><span>' + k('flashlight') + ' Flashlight <b>' + (s.flashlightOn ? 'On' : 'Off') + '</b></span>' +
      '<span class="' + (burstReady ? '' : 'unavailable') + '">' + k('burst') + ' Burst <b>' + burstText + '</b></span></div>');

    this.put('hint', v.showHints ?
      '<span>' + ['forward','left','backward','right'].map(k).join('') + ' Move</span><span>' + k('crouch') + ' Creep</span><span>' + k('sprint') +
      ' Run</span><span>' + k('sprint') + '+' + k('crouch') + ' Slide</span>' +
      (s.teamPerks?.length ? '<span class="perk-hud" title="Team perks">' + s.teamPerks.map((id) => '<i class="perk-dot" data-perk="' + id + '"></i>').join('') + '</span>' : '') +
      (s.coop ? '<span>' + k('pingMonster') + ' Monster</span><span>' + k('pingFreeze') + ' Hold</span><span>' + k('pingCome') + ' Come</span>' : '') +
      '<span>' + k('dropItem') + ' Drop</span>' + (s.coop ? '<span>' + k('handItem') + ' Hand</span>' : '') +
      (s.coop && v.showChat ? '<span>' + k('chat') + ' Ping</span>' : '') + '<span><kbd>Esc</kbd> Menu</span>' : '');
    const signal = (s.signals ?? []).filter((row) => row.left > 0).at(-1);
    const signalEl = this.el('signal');
    if (signalEl) {
      signalEl.hidden = !signal;
      signalEl.textContent = signal ? ((signal.name || 'Teammate') + ' · ' + (signal.kind === 'freeze' ? 'Hold still' : signal.kind === 'come' ? 'Come here' : 'Monster here')) : '';
    }

    const hidden = s.holdStill || (this.messageKind === 'dialogue' && !v.subtitles);
    const msg = !hidden && this.messageText ? esc(this.messageText).replace(/\[E\]/g, set.kbd('interact')) : '';
    this.put('message', msg ? '<span class="' + (this.messageKind === 'dialogue' ? 'dialogue' : '') + '">' + msg + '</span>' : '');
    if (!v.captions) this.el('captions').replaceChildren();
    this.root.dataset.coop = String(!!s.coop);
    this.renderChat();
  }

  destroy() {
    this.clearMessages();
  }
}
