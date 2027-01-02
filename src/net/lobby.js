// Title-screen lobby UI for Host / Join co-op.
import { DEFAULT_MAP, DEFAULT_SEEDS, MAP_CHOICES } from '../maps.js';
import { ACTIVE_ROSTER } from '../monsters/index.js';
import { MISSIONS } from '../objectives.js';
import { WILDCARD_GROUP_LABEL, wildcardGroupLower } from '../monsters/labels.js';
import { parseRoomFromUrl, roomLink } from './protocol.js';

const STYLE = `
#coop-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
#coop-bar .btn.ghost { background:transparent; border-color:rgba(217,210,192,.45); font-size:15px; padding:8px 18px; }
#screen-lobby { gap:14px; overflow-y:auto; justify-content:safe center; }
#screen-lobby .lobby-code { font-size:clamp(28px,5vw,48px); letter-spacing:.28em; color:var(--amber); font-weight:700; }
#screen-lobby .invite { display:flex; flex-wrap:wrap; gap:8px; align-items:center; max-width:min(560px,90vw); }
#screen-lobby .invite input { flex:1; min-width:180px; padding:8px 10px; border:1px solid rgba(217,210,192,.35); background:rgba(0,0,0,.55); color:var(--bone); font:inherit; }
#screen-lobby .roster { list-style:none; padding:0; display:flex; flex-wrap:wrap; gap:6px; max-width:min(560px,90vw); color:var(--dim); }
#screen-lobby .roster li { padding:6px 10px; border:1px solid rgba(217,210,192,.2); background:rgba(0,0,0,.35); }
#screen-lobby .roster li.host { color:var(--amber); border-color:rgba(231,154,55,.45); }
#screen-lobby .lobby-settings { display:grid; gap:8px; max-width:min(560px,90vw); }
#screen-lobby .lobby-settings label { color:var(--dim); font-size:12px; letter-spacing:.16em; text-transform:uppercase; display:grid; gap:4px; }
#screen-lobby select, #screen-lobby .name-input {
  padding:6px 10px; border:1px solid rgba(217,210,192,.4); border-radius:2px;
  background:#100f0d; color:var(--bone); font:inherit; font-size:15px;
}
#screen-join { gap:14px; max-width:420px; }
#coop-chat {
  position:fixed; left:16px; bottom:16px; width:min(320px,70vw); max-height:28vh;
  display:flex; flex-direction:column; gap:6px; pointer-events:auto; z-index:5;
}
#coop-chat.hidden { display:none !important; }
/* In a round, sit above the battery, stamina and noise meters. In the lobby, keep clear of the buttons. */
#hud:not(.hidden) ~ #coop-chat { bottom:128px; }
#screen-lobby:not(.hidden) ~ #coop-chat { left:auto; right:16px; bottom:16px; }
@media (max-width:1000px) {
  #screen-lobby { bottom:calc(28vh + 32px); }
  #screen-lobby:not(.hidden) ~ #coop-chat { left:16px; width:auto; }
}
#coop-chat .log {
  overflow:auto; max-height:18vh; padding:8px; background:rgba(0,0,0,.55);
  border:1px solid rgba(217,210,192,.2); font-size:13px; color:var(--dim);
}
#coop-chat .log div { margin:2px 0; }
#coop-chat .log b { color:var(--bone); font-weight:600; }
#coop-chat form { display:flex; gap:6px; }
#coop-chat input {
  flex:1; padding:6px 8px; border:1px solid rgba(217,210,192,.3);
  background:rgba(0,0,0,.6); color:var(--bone); font:inherit; font-size:13px;
}
#coop-error {
  position:fixed; top:18px; left:50%; transform:translateX(-50%); z-index:8;
  padding:10px 16px; background:rgba(80,10,8,.92); border:1px solid var(--blood);
  color:var(--bone); font-size:15px; opacity:0; pointer-events:none; transition:opacity .25s;
}
#coop-error.show { opacity:1; }
#coop-error.notice { background:rgba(20,30,22,.94); border-color:var(--green); }
`;

function injectStyle() {
  if (document.getElementById('coop-style')) return;
  const style = document.createElement('style');
  style.id = 'coop-style';
  style.textContent = STYLE;
  document.head.append(style);
}

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function mountLobbyUi({ coop, getSoloSettings, showScreen, startSolo, startCoopGame }) {
  injectStyle();

  const title = document.querySelector('#screen-title');
  const startBtn = document.querySelector('#start');

  const bar = el(`<div id="coop-bar">
    <button type="button" class="btn" id="btn-solo">Go in (solo)</button>
    <button type="button" class="btn ghost" id="btn-host">Host co-op</button>
    <button type="button" class="btn ghost" id="btn-join">Join co-op</button>
  </div>`);
  startBtn.replaceWith(bar);

  const lobby = el(`<section id="screen-lobby" class="screen hidden">
    <h2>Co-op lobby</h2>
    <p class="lede">2–4 survivors. Host picks the map, monster and mission.</p>
    <div class="lobby-code" id="lobby-code">————</div>
    <div class="invite">
      <input id="lobby-link" readonly>
      <button type="button" class="btn" id="copy-link">Copy link</button>
    </div>
    <div class="lobby-settings" id="lobby-settings"></div>
    <ul class="roster" id="lobby-roster"></ul>
    <div id="lobby-actions" style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn" id="lobby-ready">Ready</button>
      <button type="button" class="btn" id="lobby-start">Start</button>
      <button type="button" class="btn ghost" id="lobby-leave">Leave</button>
    </div>
  </section>`);

  const join = el(`<section id="screen-join" class="screen dim hidden">
    <h2>Join room</h2>
    <label>Your name<input class="name-input" id="join-name" maxlength="18" value="Survivor"></label>
    <label>Room code<input class="name-input" id="join-code" maxlength="6" placeholder="ABCD" style="letter-spacing:.2em;text-transform:uppercase"></label>
    <div style="display:flex;gap:10px">
      <button type="button" class="btn" id="join-go">Join</button>
      <button type="button" class="btn ghost" id="join-cancel">Back</button>
    </div>
  </section>`);

  const hostPrompt = el(`<section id="screen-host" class="screen dim hidden">
    <h2>Host a room</h2>
    <label>Your name<input class="name-input" id="host-name" maxlength="18" value="Survivor"></label>
    <div style="display:flex;gap:10px">
      <button type="button" class="btn" id="host-go">Create room</button>
      <button type="button" class="btn ghost" id="host-cancel">Back</button>
    </div>
  </section>`);

  const chat = el(`<div id="coop-chat" class="hidden">
    <div class="log" id="coop-chat-log"></div>
    <form id="coop-chat-form"><input id="coop-chat-input" maxlength="80" placeholder="Ping the team… (Enter)" autocomplete="off"><button class="btn" style="padding:6px 12px;font-size:13px">Send</button></form>
  </div>`);
  const error = el(`<div id="coop-error" role="status"></div>`);

  document.body.append(lobby, join, hostPrompt, chat, error);

  const settingsBox = lobby.querySelector('#lobby-settings');
  settingsBox.innerHTML = `
    <label>Map<select id="lobby-map">${MAP_CHOICES.map((m) => `<option value="${m.id}">${m.name}</option>`).join('')}</select></label>
    <p class="lede" style="font-size:13px;color:var(--dim);margin:0">Map is fixed to this page. Pick it on the title screen before hosting.</p>
    <label>Monster<select id="lobby-monster">${ACTIVE_ROSTER.map((m) => `<option value="${m.id}">${m.name}</option>`).join('')}</select></label>
    <label>Mission<select id="lobby-mission">${MISSIONS.map((m) => `<option value="${m.id}">${m.name}</option>`).join('')}</select></label>
    <label>Max ${wildcardGroupLower()}<select id="lobby-wildcard-max">${[0, 1, 2, 3].map((n) => `<option value="${n}">${n}${n === 0 ? ' (off)' : ''}</option>`).join('')}</select></label>
    <label>${WILDCARD_GROUP_LABEL} spawn chance (%)<input id="lobby-wildcard-chance" type="number" min="0" max="100" step="1" value="35"></label>
  `;
  // Map cannot hot-swap (the mesh world is baked). Host picks it before creating the room.
  settingsBox.querySelector('#lobby-map').disabled = true;

  let errorTimer = 0;
  function flash(text, notice) {
    error.textContent = text;
    error.classList.toggle('notice', notice);
    error.classList.add('show');
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => error.classList.remove('show'), 4000);
  }

  const flashError = (text) => flash(text, false);
  const flashNotice = (text) => flash(text, true);

  function setChatVisible(on) {
    chat.classList.toggle('hidden', !on);
  }

  function appendChat(msg) {
    const log = chat.querySelector('#coop-chat-log');
    const line = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = `${msg.name}:`;
    line.append(name, ` ${msg.text}`);
    log.append(line);
    log.scrollTop = log.scrollHeight;
  }

  function renderLobby(msg) {
    lobby.querySelector('#lobby-code').textContent = msg.code;
    lobby.querySelector('#lobby-link').value = roomLinkSafe(msg.code);
    const roster = lobby.querySelector('#lobby-roster');
    roster.replaceChildren(...msg.players.map((p) => {
      const line = document.createElement('li');
      line.classList.toggle('host', p.isHost);
      line.textContent = `${p.name}${p.isHost ? ' · host' : ''}${p.ready ? ' · ready' : ' · not ready'}`;
      return line;
    }));
    const map = lobby.querySelector('#lobby-map');
    const monster = lobby.querySelector('#lobby-monster');
    const mission = lobby.querySelector('#lobby-mission');
    const wildMax = lobby.querySelector('#lobby-wildcard-max');
    const wildChance = lobby.querySelector('#lobby-wildcard-chance');
    map.value = msg.settings.map;
    monster.value = msg.settings.monster;
    mission.value = msg.settings.mission;
    wildMax.value = String(msg.settings.wildcardMax ?? 1);
    wildChance.value = String(msg.settings.wildcardChance ?? 35);
    const host = msg.hostId === coop.playerId || msg.players.find((p) => p.id === coop.playerId)?.isHost;
    const me = msg.players.find((p) => p.id === coop.playerId);
    const allReady = msg.players.length > 0 && msg.players.every((p) => p.ready);
    map.disabled = true;
    monster.disabled = !host;
    mission.disabled = !host;
    wildMax.disabled = !host;
    wildChance.disabled = !host;
    const readyBtn = lobby.querySelector('#lobby-ready');
    readyBtn.textContent = me?.ready ? 'Unready' : 'Ready';
    const startBtn = lobby.querySelector('#lobby-start');
    startBtn.style.display = host ? '' : 'none';
    startBtn.disabled = !allReady;
    // The roster also changes when someone drops out of a round, which shouldn't pull the others out of it.
    if (msg.phase === 'lobby') showScreen('lobby');
    setChatVisible(true);
  }

  function roomLinkSafe(code) {
    return roomLink(code);
  }

  function pushSettings() {
    if (!coop.isHost) return;
    const chance = Number(lobby.querySelector('#lobby-wildcard-chance').value);
    const map = lobby.querySelector('#lobby-map').value || DEFAULT_MAP;
    const seedRaw = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10);
    coop.setSettings({
      map,
      mapSeed: Number.isFinite(seedRaw) && seedRaw > 0 ? seedRaw : (DEFAULT_SEEDS[map] ?? 3),
      monster: lobby.querySelector('#lobby-monster').value,
      mission: lobby.querySelector('#lobby-mission').value,
      wildcardMax: Number(lobby.querySelector('#lobby-wildcard-max').value),
      wildcardChance: Number.isFinite(chance) ? chance : 35,
    });
  }

  lobby.querySelector('#lobby-monster').onchange = pushSettings;
  lobby.querySelector('#lobby-mission').onchange = pushSettings;
  lobby.querySelector('#lobby-wildcard-max').onchange = pushSettings;
  lobby.querySelector('#lobby-wildcard-chance').onchange = pushSettings;
  lobby.querySelector('#lobby-wildcard-chance').oninput = pushSettings;
  lobby.querySelector('#copy-link').onclick = async () => {
    const value = lobby.querySelector('#lobby-link').value;
    try {
      await navigator.clipboard.writeText(value);
      flashNotice('Invite link copied');
    } catch {
      lobby.querySelector('#lobby-link').select();
    }
  };
  lobby.querySelector('#lobby-ready').onclick = () => {
    const on = lobby.querySelector('#lobby-ready').textContent !== 'Unready';
    coop.setReady(on);
  };
  lobby.querySelector('#lobby-start').onclick = () => coop.start();
  lobby.querySelector('#lobby-leave').onclick = () => {
    coop.leave();
    setChatVisible(false);
    showScreen('title');
  };

  bar.querySelector('#btn-solo').onclick = () => startSolo();
  bar.querySelector('#btn-host').onclick = () => showScreen('host');
  bar.querySelector('#btn-join').onclick = () => showScreen('join');

  hostPrompt.querySelector('#host-cancel').onclick = () => showScreen('title');
  hostPrompt.querySelector('#host-go').onclick = () => {
    const name = hostPrompt.querySelector('#host-name').value.trim() || 'Survivor';
    const solo = getSoloSettings();
    const wild = typeof solo.wildcardMax === 'number'
      ? { wildcardMax: solo.wildcardMax, wildcardChance: solo.wildcardChance ?? 35 }
      : {};
    coop.hostGame({ name, ...solo, ...wild });
  };

  join.querySelector('#join-cancel').onclick = () => showScreen('title');
  join.querySelector('#join-go').onclick = () => {
    const name = join.querySelector('#join-name').value.trim() || 'Survivor';
    const code = join.querySelector('#join-code').value.trim().toUpperCase();
    if (code.length < 4) return flashError('Enter a room code');
    coop.joinGame({ code, name });
  };

  chat.querySelector('#coop-chat-form').onsubmit = (e) => {
    e.preventDefault();
    const input = chat.querySelector('#coop-chat-input');
    const text = input.value.trim();
    if (!text) return;
    coop.chat(text);
    input.value = '';
    input.blur();
  };
  // Enter opens the text ping during a round, where the mouse belongs to the game.
  window.addEventListener('keydown', (e) => {
    const input = chat.querySelector('#coop-chat-input');
    if (e.code === 'Escape' && document.activeElement === input) input.blur();
    if (e.code !== 'Enter' || chat.classList.contains('hidden')) return;
    if (e.target.matches?.('input, select, textarea, button, a')) return;
    e.preventDefault();
    input.focus();
  });

  coop.onLobby = (msg) => renderLobby(msg);
  coop.onChat = (msg) => {
    setChatVisible(true);
    appendChat(msg);
  };
  coop.onError = (message) => flashError(message);
  coop.onNotice = (message) => flashNotice(message);
  coop.onClosed = () => {
    setChatVisible(false);
    showScreen('title');
  };
  coop.onStarted = (msg) => {
    setChatVisible(true);
    startCoopGame(msg);
  };

  // Deep links from the marketing site: ?room=CODE or ?host=1
  const params = new URLSearchParams(location.search);
  const room = parseRoomFromUrl();
  if (room) {
    join.querySelector('#join-code').value = room;
    showScreen('join');
  } else if (params.has('host')) {
    showScreen('host');
  }

  return { flashError, setChatVisible, appendChat };
}
