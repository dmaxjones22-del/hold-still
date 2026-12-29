// Bootstrap: renderer, screens, pointer lock and the main loop.
import * as THREE from 'three';
import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { PostProcess } from './post.js';
import { mountMapPicker } from './mapPicker.js';
import { installMonsterPicker } from './monsters/index.js';
import { installObjectivePicker } from './objectives.js';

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
  for (const panel of document.querySelectorAll('.screen')) panel.classList.toggle('hidden', panel.id !== `screen-${next}`);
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
  audio.suspend();
  show('paused');
}

function resume() {
  audio.resume();
  show(null);
  capturePointer();
}

function showEnd({ escaped, reason, seconds, ending }) {
  const time = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const [title, note] = ending ?? (escaped ? ['You got out', `It took you ${time}. It is still down there.`] : (game.monster.deaths?.[reason] ?? DEATHS[reason]));
  $('#end-title').textContent = title;
  $('#end-note').textContent = note;
  $('#screen-end').classList.toggle('escaped', escaped);
  show('end');
}

$('#start').onclick = play;
$('#again').onclick = play;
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
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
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

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  // Two frames can share a timestamp, and speeds are worked out by dividing by dt.
  if (screen !== 'paused' && dt > 0) game.update(dt, input.keys);
  post.render(game.scene, game.camera, game.time, game.look);
});

if (new URLSearchParams(location.search).has('debug')) window.holdStill = { game, input, post, audio, renderer };
