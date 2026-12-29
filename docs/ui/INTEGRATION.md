# Hold Still — UI integration

Based on **dmaxjones22-del/hold-still**, commit **e692314** (version 1.1.0, including co-op from PR #1). The game repository itself has not been changed.

The UI consists of plain HTML, CSS and JavaScript ES modules, like the Three.js game. It needs no build step and uses a Shadow DOM to isolate its styles.

## Files

| Path | Purpose |
| --- | --- |
| ui/index.js | createUI(), screens, navigation and events |
| ui/hud.js | HUD, inventory, objectives, team, chat and captions |
| ui/settings.js | Settings, key bindings and localStorage |
| ui/catalog.js | Maps, monsters, missions, items and icons |
| ui/theme.css | Shared colours, fonts and accessibility tokens |
| ui/ui.css | Component and screen styles |
| ui/fonts.js | Embedded Barlow, Barlow Condensed and IBM Plex Mono |
| ui/favicon.svg | Original Hold Still mark |
| ui/adapter.js | Bridge to the existing game, input and settings |
| preview.html, preview.js | Interactive preview using simulated game data |
| preview-assets/ | Actual game captures used only as preview backgrounds |
| screenshots/ | Screenshot of each preview screen |

Serve the preview over HTTP, because browsers block ES modules from file:// pages:

~~~sh
cd /workspace/hold-still-ui
python3 -m http.server 8000
# Open http://localhost:8000/preview.html
~~~

Choose a screen with the selector in the top bar. Add **?clean=1** or press **F2** to hide the preview controls.

## Install

Copy the **ui/** folder into the game repository as **/ui/**. Fonts are embedded, so the existing server does not need additional font MIME types.

Create the UI as described below and add **document.body.classList.add('new-ui')**. Add this CSS to play/index.html:

~~~css
body.new-ui > #hud,
body.new-ui > .screen,
body.new-ui > #coop-chat,
body.new-ui > #coop-error { display: none !important; }
~~~

Keep the hidden legacy #hud elements: src/objectives.js still writes to #objective and #fuses. The new screens are inside the Shadow DOM and do not participate in main.js's .screen selector.

## 1. Bootstrap and loading

Create **src/boot.js** and change the module script in **play/index.html** to point to it:

~~~js
// src/boot.js
import { createUI } from '/ui/index.js';

window.holdStillUI = createUI({ initialScreen:'loading' });
document.body.classList.add('new-ui');
window.holdStillUI.setLoading({ progress:.1, label:'Loading Hold Still…' });

try {
  await import('./main.js');
} catch (error) {
  console.error(error);
  window.holdStillUI.setLoading({ progress:0, label:'Could not load the game. Reload to try again.' });
}
~~~

In **src/main.js**, use that instance:

~~~js
import { LegacyHudBridge, installInput, syncGame, applyGameSettings, resultData } from '/ui/adapter.js';
import { roomLink, parseRoomFromUrl } from './net/protocol.js';

const ui = window.holdStillUI;
const hud = new LegacyHudBridge(ui);
~~~

Remove the original **const hud = new Hud()** declaration.

Set the catalog and initial selection:

~~~js
import { MAP_CHOICES } from './maps.js';
import { ROSTER } from './monsters/index.js';
import { MISSIONS } from './objectives.js';

// Merge these with the existing imports where the same module is already imported.
Object.assign(ui.catalog, {
  maps: MAP_CHOICES,
  monsters: ROSTER.map(m => ({ id:m.id, name:m.name, description:m.blurb })),
  missions: MISSIONS.map(m => ({ id:m.id, name:m.name, description:m.blurb })),
});
ui.setSelection({
  map: selectedMap?.id ?? DEFAULT_MAP,
  monster: chosenMonsterId(),
  mission: chosenMission(),
});
~~~

The game does not currently expose detailed loading progress. Update the screen at actual bootstrap stages:

~~~js
ui.setLoading({ progress:.4, label:'Preparing the world…' });
// Construct Game here.
ui.setLoading({ progress:.85, label:'Preparing the run…' });
// At the end of main.js:
ui.show('menu');
~~~

## 2. Selection, persistence and map changes

Remove calls to **mountMapPicker()**, **installMonsterPicker()** and **installObjectivePicker()**. Preserve the initial monster and chase-audio behaviour of installMonsterPicker():

~~~js
game.monster.kind = 'listener';
setMonster(game, ui.selection.monster);
game.monsterId = () => game.monster.kind;

const originalAudioUpdate = audio.update.bind(audio);
audio.update = (dt, info) => originalAudioUpdate(dt, {
  ...info, chased:info.chased || Boolean(info.monster.chasing),
});
~~~

Keep using the existing persistence keys:

~~~js
function persistSelection(s) {
  try { localStorage.setItem('holdStill.monster', s.monster); } catch {}
  try { sessionStorage.setItem('holdStill.objective', s.mission); } catch {}
  const url = new URL(location.href);
  url.searchParams.set('monster', s.monster);
  url.searchParams.set('mode', s.mission);
  history.replaceState(null, '', url.href);
}

ui.on('selection', (s) => {
  persistSelection(s);
  if (s.changed === 'monster') {
    setMonster(game, s.monster);
    wireMonsterCatch();
  }
});
~~~

The world is fixed when the page loads. When the selected map differs, save the intended action and reload:

~~~js
function needsMapLoad(s, action) {
  if (s.map === (selectedMap?.id ?? DEFAULT_MAP)) return false;
  const url = settingsUrl(s);
  url.searchParams.delete('host');
  sessionStorage.setItem('holdStill.ui.pending', JSON.stringify({ action, selection:s }));
  ui.setLoading({ progress:.2, label:'Loading ' + ui.map(s).name + '…', selection:s });
  location.assign(url.href);
  return true;
}
~~~

After loading, reopen the setup screen so the next click can initialize audio and capture the pointer:

~~~js
const pending = JSON.parse(sessionStorage.getItem('holdStill.ui.pending') || 'null');
sessionStorage.removeItem('holdStill.ui.pending');
if (pending) {
  ui.setSelection(pending.selection);
  persistSelection(pending.selection);
  setMonster(game, pending.selection.monster);
  wireMonsterCatch();
  ui.show('setup', { mode:pending.action === 'host' ? 'host' : 'solo' });
}
~~~

## 3. Screen routing and pause

Replace **show(next)** in src/main.js with:

~~~js
function show(next) {
  const mapped = { title:'menu', paused:'pause', end:'results' };
  ui.show(next === null ? 'hud' : (mapped[next] ?? next));
}
~~~

Then synchronize the game whenever the UI changes screen, including internal navigation:

~~~js
function syncInput() {
  const paused = ui.screen === 'pause' ||
    (['settings','howto'].includes(ui.screen) && ui.returnTo === 'pause');

  if (ui.screen === 'hud') screen = null;
  else if (paused) screen = game.coop?.active ? 'coop-menu' : 'paused';
  else screen = ui.screen;

  input.setEnabled(ui.screen === 'hud' && !ui.hud.chatOpen);
  if (ui.screen !== 'hud' && document.pointerLockElement) document.exitPointerLock();
}

ui.on('screen', syncInput);
~~~

Replace the existing pause and resume functions:

~~~js
function pause() {
  if (screen !== null || game.mode !== 'playing') return;
  if (!game.coop?.active) audio.suspend();
  ui.show('pause');
}

function resume() {
  if (audio.ctx) audio.resume();
  show(null);
  capturePointer();
}
~~~

Co-op continues to run while its menu is open, as before. Keep the existing pointerlockchange listener. Replace the visibility listener with:

~~~js
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !game.coop?.active && ui.settings.values.pauseOnBlur) pause();
});
~~~

## 4. Actions and co-op

Remove **mountLobbyUi()** and the old handlers for #again and #resume. Add the following after **coop** is created:

~~~js
let connectTimer = 0;

function connectionTimeout() {
  clearTimeout(connectTimer);
  connectTimer = setTimeout(() => {
    if (ui.pending) ui.toast('Could not connect to the co-op server.', 'danger');
  }, 10000);
}

function beginRun() {
  ui.hud.reset();
  persistSelection(ui.selection);
  play(); // audio.init(); game.start(); show(null); capturePointer();
  syncGame(ui, game, ui.selection);
}

function toMainMenu() {
  clearTimeout(connectTimer);
  if (coop.active || game.coop) coop.leave();
  game.coop = null;
  ui.clearChat();
  ui.hud.reset();

  const url = new URL(location.href);
  url.searchParams.delete('room');
  url.searchParams.delete('host');
  history.replaceState(null, '', url.href);

  game.showTitle();
  ui.show('menu');
}

ui.setHandlers({
  solo(s) {
    if (needsMapLoad(s, 'solo')) return;
    game.coop = null;
    setMonster(game, s.monster);
    wireMonsterCatch();
    beginRun();
  },
  host(s) {
    if (needsMapLoad(s, 'host')) return;
    ui.clearChat();
    connectionTimeout();
    coop.hostGame({ name:s.name, map:s.map, monster:s.monster, mission:s.mission });
  },
  join({ name, code }) {
    ui.clearChat();
    connectionTimeout();
    coop.joinGame({ name, code });
  },
  'lobby-settings'(s) {
    if (coop.isHost) coop.setSettings(s);
  },
  'start-coop'() {
    if (coop.isHost) coop.start();
  },
  'leave-lobby': toMainMenu,
  pause,
  resume,
  restart() {
    if (!game.coop?.active) beginRun();
  },
  abandon: toMainMenu,
  retry() {
    if (!game.coop?.active) beginRun();
  },
  'change-run'() {
    toMainMenu();
    ui.show('setup', { mode:'solo' });
  },
  'return-lobby'() {
    if (coop.isHost) coop.net.returnLobby();
    else ui.show('lobby');
  },
  'main-menu': toMainMenu,
  chat({ text }) {
    coop.chat(text);
  },
  'chat-open': syncInput,
  'chat-close': syncInput,
  exit() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    location.assign('/');
  },
});
~~~

Replace all original **coop.onLobby** assignments, including the wrapper that handles map changes, with:

~~~js
coop.onLobby = (msg) => {
  clearTimeout(connectTimer);
  if (!coop.isHost && msg.settings?.map && ensureMap(msg.settings, msg.code)) return;

  const data = {
    code:msg.code,
    invite:roomLink(msg.code),
    hostId:msg.hostId,
    playerId:coop.playerId,
    players:msg.players,
    settings:msg.settings,
  };

  if (ui.screen === 'settings' && ui.returnTo === 'lobby') {
    ui.lobby = { ...ui.lobby, ...data };
  } else {
    ui.setLobby(data);
  }
};

coop.onChat = (msg) => ui.addChat(msg); // The server also echoes the sender's message.
coop.onError = (message) => {
  clearTimeout(connectTimer);
  ui.toast(message, 'danger');
};
coop.onStarted = (msg) => {
  if (ensureMap(msg.settings, coop.code)) return;
  ui.setSelection({ ...msg.settings });
  const url = settingsUrl({ ...msg.settings, room:coop.code });
  history.replaceState(null, '', url.href);
  setMonster(game, msg.settings.monster);
  wireMonsterCatch();
  game.coop = coop;
  beginRun();
};

// Deep links from the website.
const invitedRoom = parseRoomFromUrl();
if (invitedRoom) {
  ui.joinCode = invitedRoom;
  ui.show('coop');
} else if (new URLSearchParams(location.search).has('host')) {
  ui.show('host');
}
~~~

The current server has no manual ready check; all players join ready. The lobby therefore shows Host, Joined and empty slots. Its map remains locked, matching the original game.

## 5. HUD and results

In the existing **renderer.setAnimationLoop()** callback, after **game.update()**:


~~~js
// Before renderer.setAnimationLoop:
let fpsFrames = 0;
let fpsElapsed = 0;
let frameRate = 0;

// After game.update(dt, input.keys):
fpsFrames++;
fpsElapsed += dt;
if (fpsElapsed >= 1) {
  frameRate = Math.round(fpsFrames / fpsElapsed);
  fpsFrames = 0;
  fpsElapsed = 0;
}
if (game.mode === 'playing') {
  syncGame(ui, game, ui.selection, frameRate);
}
if (screen === null && (game.mode === 'caught' || game.mode === 'escaped')) {
  ui.show('none');
}
~~~

Replace the body of **showEnd()** with:

~~~js
function showEnd(result) {
  syncGame(ui, game, ui.selection);
  ui.showResults(resultData(ui, game, ui.selection, result));
}
~~~

resultData() preserves the game's ending messages and records the best escape time for each combination of map, monster, mission and solo/co-op under **holdStill.ui.records.v1**.

## Public API

Meter values use **0–1**, as in the game. Hold Still has no health, score, ammunition or round counter, so the UI does not show those.

| API | Meaning |
| --- | --- |
| createUI(options) | Create UI; options: parent, initialScreen, selection, maps, monsters, missions, mapImages, storageKey |
| ui.show(name, data) | Show menu, setup, coop, lobby, loading, hud, pause, settings, howto, results, credits or none |
| ui.back() | Return from a submenu |
| ui.on(event, callback) | Subscribe; returns an unsubscribe function |
| ui.setHandlers({...}) | Register several event handlers |
| ui.setSelection({map, monster, mission}) | Set selected run |
| ui.setLoading({progress, label, tip, selection}) | Show or update loading; progress is 0–1 |
| ui.setLobby({code, invite, hostId, playerId, players, settings}) | Show or update lobby |
| ui.addChat({name, text}), ui.clearChat() | Add or clear team messages |
| ui.showResults(result) | Show escaped, title, note, seconds and additional result details |
| ui.toast(text, type) | Show a notification; type is info or danger |
| ui.blocksInput | Whether gameplay should ignore input |
| ui.destroy() | Remove UI and listeners |
| ui.hud.update(partialState, dt) | Merge HUD state and advance message time |
| ui.hud.setBattery(v), setStamina(v), setNoise(v) | Update a meter |
| ui.hud.setInventory(slots, selected) | Update three slots; items are bottle, battery, noisemaker, adrenaline or null |
| ui.hud.setTeam(team) | Set teammates: {id, name, status, battery, distance, self} |
| ui.hud.setPrompt('[E] Hide') | Set interaction prompt |
| ui.hud.setWarning(on, fidget, title) | Set danger warning |
| ui.hud.setTimer(seconds) | Set elapsed time |
| ui.hud.say(text, seconds) | Show a message |
| ui.hud.notify(title, detail, type) | Add a notification; type is info, success or danger |
| ui.hud.caption(text, direction, seconds) | Add an optional sound caption |
| ui.hud.reset() | Reset HUD for a new run |
| ui.settings.get() | Copy current settings |
| ui.settings.set(key, value) | Change and save a setting |
| ui.settings.bind(action, index, code) | Change a binding; conflicting bindings are swapped |
| ui.settings.reset(tab) | Reset a tab, or all settings |
| ui.settings.subscribe(callback) | Observe changes |

Other HUD fields: **stance** (still, walking, running, creeping, hiding, adrenaline), **exhausted**, **flashlightOn**, **burstCooldown**, **adrenaline**, **mission**, **map**, **monster**, **installed**, **carried**, **needed**, **powered**, **hasCard**, **notesFound**, **code**, **carryingRadio**, **radioPlaced**, **survivorFollowing**, **survivorDistance**, **exitUnlocked**, **coop**, **localStatus** (active, downed, escaped), **spectating**, **revive** ({progress: 0–1}), **room**, **monsterCue**, **fps**. Team status: active, hiding, creeping, downed, escaped.

Events: **solo**, **host**, **join**, **selection**, **lobby-settings**, **start-coop**, **leave-lobby**, **pause**, **resume**, **restart**, **abandon**, **retry**, **change-run**, **return-lobby**, **main-menu**, **chat**, **chat-open**, **chat-close**, **settings**, **audio-test**, **exit**, **screen**. Listen to ***** for every event, delivered as {event, detail}.

## 6. Remappable input

Create the UI before installing the input bridge:

~~~js
installInput(ui, input, {
  onAction: (action) => game.act(action),
  onLook: (dx, dy, rawDx, rawDy) => game.player.look(dx, dy, rawDx, rawDy),
  requestPointerLock: capturePointer,
});
~~~

Extend **Player.look()** in **src/player.js** so sensitivity does not change how much the monster detects mouse movement:

~~~js
look(dx, dy, rawDx = dx, rawDy = dy) {
  // ... existing code ...
  this.fidget += Math.min(25, Math.hypot(rawDx, rawDy)) * (this.locker ? 0.6 : 1);
  // ... existing code ...
}
~~~

Keep the existing implementation and change only its signature and fidget calculation. The bridge maps remapped actions to the canonical keys used by **Player.move()** and **CoopSession.tryRevive()**. Mouse-wheel inventory cycling continues through the original Input listener. Escape always pauses or goes back.

## 7. Settings mapping

All settings are saved immediately to localStorage under **holdStill.ui.settings.v1**. The game's existing **holdStill.monster** and **holdStill.objective** entries are unchanged.

~~~js
const settingsContext = { game, renderer, post, audio };
applyGameSettings(ui.settings.get(), settingsContext);
ui.on('settings', ({ values }) => applyGameSettings(values, settingsContext));

// Audio starts after a user gesture.
const originalAudioInit = audio.init.bind(audio);
audio.init = () => {
  originalAudioInit();
  applyGameSettings(ui.settings.get(), settingsContext);
};
~~~

| Setting | Maps to |
| --- | --- |
| fullscreen | Browser Fullscreen API, handled by UI |
| fov | game.camera.fov, originally 74 |
| brightness, resolution, grain, distortion, vignette | PostProcess uniforms and render size, below |
| shadows | renderer.shadowMap.enabled, game.player.light.castShadow |
| showFps | New HUD frame-rate counter |
| master, muted | audio.master.gain; base value 0.85 |
| music, sfx, ambience | New audio buses, below |
| uiVolume | Menu sounds generated by UI |
| sensitivity, invertY | Player.look(); original SENSITIVITY = 0.0021 |
| bindings | input.keys and game.act() through installInput() |
| crosshair, crosshairSize | New HUD crosshair |
| showObjectives, showTimer, showHints, showPercent, hudOpacity | New HUD |
| tutorialHints | Game.hint() in src/game.js |
| playerName | Name passed to coop.hostGame() or coop.joinGame() |
| showTeammates, showChat | New HUD |
| pauseOnBlur | visibilitychange listener |
| uiScale, colorBlind, highContrast, readableFont | New UI styling |
| subtitles, subtitleSize, captions | New HUD messages and captions |
| reducedMotion, cameraShake | UI animation, Player.updateCamera(), Game.updateCaught() |
| reduceFlashing | Player.updateLight(), title blackouts, PostProcess tint |

### Post-processing

Add these declarations to the fragment shader in **src/post.js**:

~~~glsl
uniform float uBrightness;
uniform float uGrain;
uniform float uDistortion;
uniform float uVignette;
~~~

Add the uniforms in the **PostProcess** constructor:

~~~js
uBrightness: { value:1 },
uGrain: { value:1 },
uDistortion: { value:1 },
uVignette: { value:1 },
~~~

Change the shader lines:

~~~glsl
vec2 split = fromCentre * edge * (0.02 + uFear * 0.07) * uDistortion;
// ...
colour = 1.0 - exp(-colour * 1.15 * uBrightness);
// ...
colour *= 1.0 - edge * (1.05 + uFear * 1.1) * uVignette;
// ...
colour += (hash(pixel + fract(uTime) * 91.7) - 0.5) * (0.045 + uFear * 0.05) * uGrain;
~~~

In **PostProcess.resize()**:

~~~js
const mode = this.uiSettings?.resolution ?? 'original';
const targetLines = mode === 'low' ? 180 :
  mode === 'high' ? 600 :
  mode === 'native' ? height : TARGET_LINES;
const pixelSize = Math.max(1, Math.round(height / targetLines));
~~~

In **PostProcess.render()**, replace the assignment to uTintAmount and add:

~~~js
const v = this.uiSettings;
this.uniforms.uBrightness.value = v ? v.brightness / 100 : 1;
this.uniforms.uGrain.value = v ? v.grain / 100 : 1;
this.uniforms.uDistortion.value = v ? v.distortion / 100 : 1;
this.uniforms.uVignette.value = v ? v.vignette / 100 : 1;
this.uniforms.uTintAmount.value =
  v?.reduceFlashing ? Math.min(look.tintAmount, .25) : look.tintAmount;
~~~

### Camera, flashing and tips

In **Player.updateCamera()** in src/player.js:

~~~js
const motion = this.uiCameraMotion ?? 1;
this.camera.position.set(
  this.x + Math.cos(this.yaw) * swing * 0.025 * motion,
  this.eye - Math.abs(Math.cos(this.bob)) * 0.05 * this.sway * motion,
  this.z - Math.sin(this.yaw) * swing * 0.025 * motion,
);
this.camera.rotation.set(this.pitch, this.yaw, swing * -0.006 * motion);
~~~

In **Game.updateCaught()**, multiply its existing shake value by **this.player.uiCameraMotion ?? 1**.

In **Player.updateLight()**, use a flicker value of 1 when **this.uiReduceFlashing** is true. In **Game.updateTitle()** and **Game.updateMapTitle()**, do not set **this.world.blackout** when that flag is true.

In **Game.hint()**:

~~~js
hint(key, text) {
  if (this.shownHints.has(key)) return;
  this.shownHints.add(key);
  if (window.holdStillUI?.settings.values.tutorialHints === false) return;
  this.hud.say(text, 5);
}
~~~

### Audio

In **AudioEngine.init()** in src/audio.js, create buses after **this.master**:

~~~js
this.music = new GainNode(ctx, { gain:1 });
this.sfx = new GainNode(ctx, { gain:1 });
this.ambienceBus = new GainNode(ctx, { gain:1 });
for (const bus of [this.music, this.sfx, this.ambienceBus]) bus.connect(this.master);
~~~

| Existing connection | New destination |
| --- | --- |
| output(): out.connect(this.master) | this.sfx |
| this.echo.connect(new GainNode(ctx, { gain:0.5 })).connect(this.master) | this.sfx |
| buildAmbience(): drone and draught | this.ambienceBus |
| buildMonsterVoice(): this.voice.connect(this.master) | this.sfx |
| buildChaseStrings(): this.strings.connect(this.master) | this.music |

All game audio is procedural. The music setting controls the chase strings.

The game has no existing sound captions. To enable them:

~~~js
for (const [method, label] of Object.entries({
  growl:'Monster growl',
  alert:'Monster alert',
  shatter:'Glass breaking',
  monsterStep:'Heavy footsteps',
  lockerDoor:'Locker door',
})) {
  const original = audio[method].bind(audio);
  audio[method] = (...args) => {
    original(...args);
    ui.hud.caption(label);
  };
}
~~~

ui.hud.caption() also accepts a direction as its second argument, for example **ui.hud.caption('Footsteps', 'behind you')**.

## Integration checks

- Start solo and select each map, monster and mission.
- Host and join a co-op room, including by using an invite link.
- Pause solo play, change settings and resume; verify co-op continues behind its menu.
- Rebind controls, reload and confirm settings persist.
- Check both escape and defeat results and their navigation.
- Keep the existing mobile gate; its z-index remains above the new UI.
