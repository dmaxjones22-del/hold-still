// Bootstrap: renderer, screens, pointer lock and the main loop.
import * as THREE from 'three';
import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { PostProcess } from './post.js';
import { mountMapPicker } from './mapPicker.js';
import { installMonsterPicker, setMonster, chosenId as chosenMonsterId } from './monsters/index.js';
import { installObjectivePicker, chosenMission } from './objectives.js';
import { DEFAULT_MAP, MAP_CHOICES, selectedMap } from './maps.js';
import { CoopSession } from './net/coop.js';
import { mountLobbyUi } from './net/lobby.js';
import { parseRoomFromUrl, saveSession, takeSession } from './net/protocol.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#view');

const DEATHS = {
  chase: ['It caught you', 'It runs at every sound you make. Stop moving and it can’t find you.'],
  moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const post = new PostProcess(renderer);
const audio = new AudioEngine();
const hud = new Hud();
const game = new Game({ audio, hud, onEnd: showEnd });
mountMapPicker();
installMonsterPicker(game);
installObjectivePicker();
const input = new Input({
  onAction: (action) => game.act(action),
  onLook: (dx, dy) => game.player.look(dx, dy),
});

let screen = 'title';

/** Shows one full-screen panel, or none while playing. */
function show(next) {
  screen = next;
  for (const panel of document.querySelectorAll('.screen')) {
    panel.classList.toggle('hidden', panel.id !== `screen-${next}`);
  }
  input.setEnabled(next === null);
  hud.setVisible(next === null);
  if (next !== null && document.pointerLockElement) document.exitPointerLock();
}

async function capturePointer() {
  try {
    await canvas.requestPointerLock();
  } catch {
    // Refused right after Esc, or unsupported in an embedded view. Still playable, and the next click tries again.
  }
}

function play() {
  audio.init();
  game.start();
  show(null);
  capturePointer();
}

function pause() {
  if (screen !== null || game.mode !== 'playing') return;
  if (game.coop?.active) return; // co-op stays live; Esc still releases pointer but does not pause the world
  audio.suspend();
  show('paused');
}

function resume() {
  audio.resume();
  show(null);
  capturePointer();
}

function showEnd({ escaped, reason, seconds, ending, coop: isCoop, title, note }) {
  const time = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  let endTitle = title;
  let endNote = note;
  if (!endTitle) {
    const pair = ending ?? (escaped ? ['You got out', `It took you ${time}. It is still down there.`] : (game.monster.deaths?.[reason] ?? DEATHS[reason]));
    endTitle = pair[0];
    endNote = pair[1];
  }
  $('#end-title').textContent = endTitle;
  $('#end-note').textContent = endNote;
  $('#screen-end').classList.toggle('escaped', escaped);
  show('end');
  if (game.coop?.active && game.coop.isHost) {
    // Stay in room so host can return to lobby.
  }
}

$('#again').onclick = () => {
  if (game.coop?.active) {
    if (game.coop.isHost) game.coop.net.returnLobby();
    show('lobby');
    return;
  }
  game.coop = null; // the room has gone, so play on alone
  play();
};
$('#resume').onclick = resume;

let hadPointerLock = false;
let canCapture = false; // known once the browser has granted pointer lock at least once
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  // Esc releases the pointer without a keydown event, so losing the lock is the pause request.
  if (!locked && hadPointerLock) pause();
  hadPointerLock = locked;
  canCapture ||= locked;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !game.coop?.active) pause();
});
canvas.addEventListener('mousedown', (e) => {
  if (screen !== null || document.pointerLockElement) return;
  // A click that only gets the pointer back shouldn't also set off the flashlight.
  if (canCapture) e.stopPropagation();
  capturePointer();
});

function resize() {
  post.resize(window.innerWidth, window.innerHeight);
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- co-op

function currentSettings() {
  return {
    map: selectedMap?.id ?? DEFAULT_MAP,
    monster: chosenMonsterId(),
    mission: chosenMission(),
  };
}

function settingsUrl({ map, monster, mission, room }) {
  const url = new URL('/play/', location.origin);
  if (map && map !== DEFAULT_MAP) url.searchParams.set('map', map);
  if (monster && monster !== 'listener') url.searchParams.set('monster', monster);
  if (mission && mission !== 'fuses') url.searchParams.set('mode', mission);
  if (room) url.searchParams.set('room', room);
  if (new URLSearchParams(location.search).has('debug')) url.searchParams.set('debug', '');
  if (new URLSearchParams(location.search).has('host')) url.searchParams.set('host', '');
  return url;
}

let switchingMap = false;

/** Reloads onto the host's map if this page has a different one, keeping the player's place in the room. */
function ensureMap(settings, room) {
  const here = selectedMap?.id ?? DEFAULT_MAP;
  if (settings.map === here || !MAP_CHOICES.some((choice) => choice.id === settings.map)) return false;
  if (switchingMap) return true;
  switchingMap = true;
  saveSession({ ...coop.net.session, code: room, name: coop.localName });
  location.assign(settingsUrl({ ...settings, room }).href);
  return true;
}

const coop = new CoopSession({
  game,
  onEnded: (result) => {
    if (result?.coop) showEnd(result);
  },
});
game.coop = null;

function wireMonsterCatch() {
  const monster = game.monster;
  monster.onCatch = (reason) => game.caught(reason);
  monster.onCatchRemote = (id, reason) => {
    if (game.coop?.isHost) game.coop.downRemote(id, reason);
  };
  monster.onCry = (kind, strength) => game.coop?.passOnCry(kind, strength);
}

mountLobbyUi({
  coop,
  getSoloSettings: currentSettings,
  showScreen: show,
  startSolo: () => {
    game.coop = null;
    play();
  },
  startCoopGame: (msg) => {
    if (ensureMap(msg.settings, coop.code)) return;
    // Align monster / mission with host settings without a reload when possible.
    try { localStorage.setItem('holdStill.monster', msg.settings.monster); } catch {}
    try { sessionStorage.setItem('holdStill.objective', msg.settings.mission); } catch {}
    const url = settingsUrl({ ...msg.settings, room: coop.code });
    if (url.href !== location.href && msg.settings.map === (selectedMap?.id ?? DEFAULT_MAP)) {
      history.replaceState(null, '', url.href);
    }
    setMonster(game, msg.settings.monster);
    wireMonsterCatch();
    game.coop = coop;
    play();
  },
});

// Joiners on the wrong baked map reload once, then re-enter the lobby.
const prevLobby = coop.onLobby;
coop.onLobby = (msg) => {
  if (!coop.isHost && msg.settings?.map && ensureMap(msg.settings, msg.code)) return;
  prevLobby?.(msg);
};

// Closing the tab gives up the place in the room at once, instead of after the server's grace period.
window.addEventListener('pagehide', () => {
  if (coop.active && !switchingMap) coop.leave();
});

const saved = takeSession(parseRoomFromUrl());
if (saved) coop.resume(saved);

wireMonsterCatch();

let last = performance.now();
function step(now) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  // Two frames can share a timestamp, and speeds are worked out by dividing by dt.
  if (screen !== 'paused' && dt > 0) game.update(dt, input.keys);
}
renderer.setAnimationLoop((now) => {
  step(now);
  post.render(game.scene, game.camera, game.time, game.look);
});

// A hidden tab gets no animation frames, and its own timers slow to a crawl. A worker's timer keeps its pace, so a
// co-op round goes on: the host's browser runs it for everyone.
let hiddenTimer = null;
function keepRoundRunning() {
  hiddenTimer?.terminate();
  hiddenTimer = null;
  if (!document.hidden) return;
  const source = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }));
  hiddenTimer = new Worker(source);
  URL.revokeObjectURL(source);
  hiddenTimer.onmessage = () => {
    if (document.hidden && game.coop?.active && game.mode === 'playing') step(performance.now());
  };
}
document.addEventListener('visibilitychange', keepRoundRunning);
keepRoundRunning();

if (new URLSearchParams(location.search).has('debug')) {
  window.holdStill = { game, input, post, audio, renderer, coop };
}
