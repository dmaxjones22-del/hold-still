// Bootstrap: renderer, screens, pointer lock and the main loop.
import * as THREE from 'three';
import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { PostProcess } from './post.js';
import { ACTIVE_ROSTER, setMonster, chosenId as chosenMonsterId } from './monsters/index.js';
import { mapRetiredId } from './monsters/disabledRoster.js';
import { Sounds } from './monsters/sounds.js';
import { MISSIONS, chosenMission } from './objectives.js';
import { DEFAULT_MAP, MAP_CHOICES, homeMonsterForMap, resolveLayoutSeed, selectedMap } from './maps.js';
import { CoopSession } from './net/coop.js';
import { clearSession, parseRoomFromUrl, roomLink, saveSession, takeSession } from './net/protocol.js';
import { serverOverride, wakeServer, wsUrl } from './net/server.js';
import { SurvivorSounds } from './survivor.js';
import { LegacyHudBridge, applyGameSettings, installCaptions, installInput, resultData } from '/ui/adapter.js';
import { applyRunRewards, applyStartingLoadout, prepareRunLoadout, applyRemoteLoadout } from './progression/apply.js';
import {
  applySignedInSession, guestHasProgress, loginAndLoad, registerAndLoad, signOut,
} from './progression/accountSession.js';
import { getModelDebugSnapshot, keysForRun, loadKeys, ModelLoadError } from './models/glbCache.js';
import { chapterById, isChapterReady } from './campaign/chapters.js';
import {
  beginGauntletNight, canResumeGauntlet, currentGauntletLevel, gauntletPartyCheck,
  gauntletRoomSettings, persistableGauntletSave, runFromGauntletSettings, startGauntletRun,
} from './gauntlet/run.js';
import { SAFE_ROOM_SECONDS } from './gauntlet/config.js';
import { weeklyFixedLoadout, weekNumber, weeklySeed, modifiersForWeek } from './weekly/week.js';
import {
  freePlayStraysFromSettings, gauntletLaunchPlan, gauntletLockReason, loadDifficulty, loadFreePlaySettings, lobbyNeedsGauntletParty, mapForLaunch,
  playModeOf, saveDifficulty, saveFreePlaySettings, selectionForMode, shouldBindGauntlet, straySpawnFromFreePlay, straySpawnFromSettings,
} from './playFlow.js';
import {
  fetchCampaignBoard, fetchGauntletBoard, fetchWeeklyBoard,
  submitCampaignScore, submitGauntletDepth, submitWeeklyScore,
} from './weekly/client.js';
import { scorePayload } from './weekly/leaderboard.js';
import { rollUnknownMonster, unknownModeEnabled } from './unknownMode.js';
import { loadFurniture } from './furniture/loader.js';
import { dailyPlan, utcDateKey } from './daily/day.js';
import { grabFrame } from './photos/capture.js';
import { savePhoto } from './photos/gallery.js';
import { loadObjectiveModels } from './minigames/objectiveModels.js';
import { objectiveWarmupGroup, objectiveTorchWarmup } from './minigames/objectiveProps.js';

const canvas = document.querySelector('#view');
const ui = window.holdStillUI;
const profile = window.holdStillProfile;

async function finishSignIn(session, mergeGuest) {
  try {
    await applySignedInSession(profile, ui, {
      token: session.token,
      username: session.username,
      remoteProfile: session.profile,
      mergeGuest,
    });
    ui.authError = '';
    ui.toast(`Signed in as ${session.username}`, 'info');
    ui.show('menu');
  } catch (err) {
    ui.authError = err.message || 'Sign-in failed';
    ui.render();
  }
}

function offerMergeThenSignIn(session) {
  if (!guestHasProgress(profile)) {
    void finishSignIn(session, false);
    return;
  }
  ui.confirm({
    title: 'Merge guest progress?',
    text: 'This browser has local progress. Merge it into your account (keeps the higher XP, Marks, and stash)? Cancel uses the account profile only.',
    confirmLabel: 'Merge guest progress',
    onConfirm: () => { void finishSignIn(session, true); },
    onCancel: () => { void finishSignIn(session, false); },
  });
}
const HERE = selectedMap?.id ?? DEFAULT_MAP; // the world is built once, so another map needs a reload
function playMonsterId() {
  if (new URLSearchParams(location.search).get('monster')) return chosenMonsterId();
  return mapRetiredId(homeMonsterForMap(HERE));
}
const PENDING_KEY = 'holdStill.ui.pending';
const CONNECT_MS = 10_000;
const SLOW_MS = 3000;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const post = new PostProcess(renderer);
const audio = new AudioEngine();
const hud = new LegacyHudBridge(ui);
await Promise.all([loadFurniture(), loadObjectiveModels()]);
const game = new Game({ audio, hud, onEnd: showEnd });
// Compile the objective prop shaders (digit decal, fire, faded planks, carried torch) while loading,
// so the first wall digit or lit brazier drawn mid-match does not stall a frame.
function warmUpObjectives() {
  const warm = objectiveWarmupGroup();
  game.scene.add(warm);
  renderer.compile(game.scene, game.camera);
  game.scene.remove(warm);
  const torch = objectiveTorchWarmup();
  if (torch) {
    game.heldView.scene.add(torch);
    post.warmUp(game.heldView);
    game.heldView.scene.remove(torch);
  }
}
hud.game = game;
hud.map = HERE;
game.monsterId = () => game.monster.kind;

async function ensureMenuMonster(monsterId = playMonsterId()) {
  // Include co-op survivor variants so lobby → start does not block on extra GLBs.
  await loadKeys(keysForRun({ monsterId, wildcardIds: [], coop: true }));
  setMonster(game, monsterId, { force: true });
}

const menuModelsReady = ensureMenuMonster().catch((error) => {
  console.warn('[models] menu preload failed', error);
});

const describe = ({ id, name, blurb }) => ({ id, name, description: blurb });
Object.assign(ui.catalog, { monsters: ACTIVE_ROSTER.map(describe), missions: MISSIONS.map(describe) });
ui.freePlay = { ...loadFreePlaySettings(localStorage, profile.get()), ...freePlayStraysFromSettings(ui.settings.values) };
ui.setSelection({
  map: HERE, monster: playMonsterId(), mission: chosenMission(),
});
if (new URLSearchParams(location.search).has('daily')) {
  const plan = dailyPlan();
  ui.setSelection({
    daily: true, gauntlet: false, weekly: false, campaignChapter: 0,
    map: plan.mapId, monster: plan.monster, mission: plan.mode, mapSeed: plan.seed,
  });
}

installCaptions(ui, game, { monsterSounds: Sounds, survivorSounds: SurvivorSounds });

const input = new Input({
  onAction: (action) => game.act(action),
  onLook: (dx, dy) => game.player.look(dx, dy),
});
installInput(ui, input, {
  onAction: (action) => game.act(action),
  onLook: (...movement) => game.player.look(...movement),
  requestPointerLock: capturePointer,
});

const applySettings = () => {
  applyGameSettings(ui.settings.values, { game, renderer, post, audio });
  applyStraySettings();
  game.micSensitivity = ui.settings.values.micSensitivity ?? 55;
  const wantMic = ui.settings.values.micAttract === true;
  game.micAttract = wantMic;
  if (wantMic) {
    void game.mic.setEnabled(true).then((ok) => {
      if (ok) return;
      game.micAttract = false;
      if (ui.settings.values.micAttract) ui.settings.set('micAttract', false);
      ui.toast?.('Microphone permission is needed for that option.', 'danger');
    });
  } else {
    void game.mic.setEnabled(false);
  }
};

function currentPlayMode() {
  return playModeOf({
    campaignChapter: ui.selection?.campaignChapter,
    gauntlet: ui.selection?.gauntlet,
    weekly: ui.selection?.weekly,
    freePlay: ui.selection?.freePlay,
    playMode: ui.selection?.playMode,
  });
}

function applyStraySettings() {
  const mode = currentPlayMode();
  if (mode === 'freeplay' || ui.selection?.freePlay) {
    const spawn = straySpawnFromFreePlay(ui.freePlay ?? loadFreePlaySettings(localStorage, profile.get()));
    game.wildcardMax = spawn.wildcardMax;
    game.wildcardChance = spawn.wildcardChance / 100;
    return;
  }
  const spawn = straySpawnFromSettings(ui.settings.values);
  game.wildcardMax = spawn.wildcardMax;
  game.wildcardChance = spawn.wildcardChance / 100;
}
applySettings();
ui.on('settings', applySettings);
ui.on('reset-mimic-memory', async () => {
  try {
    const { resetMemory } = await import('./monsters/mimicMemory.js');
    resetMemory();
  } catch { /* mimic module may be mid-load */ }
});

/** Solo stands still behind the pause menu and whatever opens from it. Co-op never does. */
function isPaused() {
  if (game.coop?.active) return false;
  return ui.screen === 'pause' || (['settings', 'howto'].includes(ui.screen) && ui.returnTo === 'pause');
}

function syncInput() {
  input.setEnabled(ui.screen === 'hud' && !ui.hud.chatOpen);
  if (!['hud', 'none'].includes(ui.screen) && document.pointerLockElement) document.exitPointerLock();
}
ui.on('screen', syncInput);

async function capturePointer() {
  try {
    await canvas.requestPointerLock();
  } catch {
    // Refused right after Esc, or unsupported in an embedded view. Still playable, and the next click tries again.
  }
}

function grantRunLoadout() {
  const store = ui.profile ?? window.holdStillProfile;
  if (!store) return [];
  if (game.gauntletRun?.index > 0) {
    const carried = game.gauntletRun.inventory?.length
      ? game.gauntletRun.inventory
      : (game.weekly ? weeklyFixedLoadout().items : []);
    if (carried.length) applyStartingLoadout(game, carried);
    if (Number.isFinite(game.gauntletRun.battery) && game.player) {
      game.player.battery = Math.max(0, Math.min(1, game.gauntletRun.battery));
      if (game.player.battery <= 0) game.player.flashlightOn = false;
    }
    return carried;
  }
  if (game.weekly) {
    const kinds = weeklyFixedLoadout().items;
    applyStartingLoadout(game, kinds);
    return kinds;
  }
  const mine = ui.equippedLoadout ?? store.get().equippedLoadout;
  const kinds = prepareRunLoadout(store, mine);
  applyStartingLoadout(game, kinds);
  const extra = chapterById(game.campaignChapter)?.extraItem;
  if (extra) applyStartingLoadout(game, [extra]);
  return kinds;
}

function unknownRunWanted() {
  if (game.campaignChapter || ui.selection?.campaignChapter || ui.selection?.gauntlet || ui.selection?.weekly || game.gauntletRun || game.weekly) {
    return false;
  }
  return unknownModeEnabled(ui.selection, game.coop?.active ? (game.coop.settings ?? coop.settings) : null);
}

async function prepareUnknownRun() {
  if (!unknownRunWanted()) {
    ui.selection.unknown = false;
    return;
  }
  ui.selection.unknown = true;
  const store = ui.profile ?? window.holdStillProfile;
  const profileData = store?.get?.() ?? {};
  let kind = game.coop?.active ? (game.coop.settings?.monster ?? coop.settings?.monster) : null;
  if (!game.coop?.active || game.coop.isHost) {
    if (!game.coop?.active) kind = rollUnknownMonster(profileData);
    else if (!kind || kind === 'unknown') kind = rollUnknownMonster(profileData);
    ui.selection.monster = kind;
    if (game.coop?.isHost) {
      coop.setSettings({ ...coop.settings, monster: kind, unknown: true, mission: ui.selection.mission, map: ui.selection.map });
    }
  }
  if (kind) await useSelection({ monster: kind, mission: ui.selection.mission, unknown: true });
}

async function play() {
  audio.init();
  audio.setOcclusion(game.level);
  game.playMode = currentPlayMode() || game.playMode || (game.campaignChapter ? 'campaign' : 'freeplay');
  game.freePlay = game.playMode === 'freeplay';
  applySettings();
  ui.hud.reset();
  const loading = ui.screen !== 'loading';
  if (loading) ui.setLoading({ progress: 0.05, label: 'Loading figures…' });
  ui.clearLoadingError();
  await prepareUnknownRun();
  await ensureMenuMonster(ui.selection?.monster ?? playMonsterId());
  try {
    await game.start();
    grantRunLoadout();
    invalidateGauntletNightSave();
    post.warmUp(game.heldView);
    warmUpObjectives();
  } catch (error) {
    if (error instanceof ModelLoadError || error?.name === 'ModelLoadError') {
      ui.setLoadingError({ message: error.message, failedKeys: error.failedKeys });
      return;
    }
    console.error(error);
    ui.setLoadingError({ message: 'Could not start the run. Try again.' });
    return;
  }
  ui.show('hud');
  capturePointer();
}

function pause() {
  if (ui.screen !== 'hud' || game.mode !== 'playing') return;
  if (!game.coop?.active) audio.suspend();
  ui.show('pause');
}

function resume() {
  audio.resume();
  ui.show('hud');
  capturePointer();
}

async function submitRunBoards(progression, runSnapshot = null) {
  const g = progression?.summary?.gauntlet;
  try {
    if (g?.weekly) {
      await submitWeeklyScore(scorePayload({
        week: weekNumber(),
        board: g.board,
        players: game.coop?.roster?.length || 1,
        depth: g.depth,
        cleanEscapes: runSnapshot?.cleanEscapes ?? 0,
        activeMs: runSnapshot?.activeMs || Math.round((progression.summary?.seconds || 0) * 1000),
        seed: runSnapshot?.seed ?? null,
      }));
    } else if (g) {
      await submitGauntletDepth({ board: g.board, players: game.coop?.roster?.length || 1, depth: g.depth });
    } else if (game.playMode === 'campaign' && progression?.summary?.escaped) {
      const store = ui.profile ?? window.holdStillProfile;
      const chapters = (store?.get()?.completedChapters ?? []).length;
      await submitCampaignScore({
        board: (game.coop?.roster?.length || 1) <= 1 ? 'solo' : (game.coop.roster.length === 2 ? 'duo' : 'squad'),
        players: game.coop?.roster?.length || 1,
        chapters,
        bestSeconds: progression.summary?.seconds ?? null,
      });
    }
  } catch { /* guest or offline: local progress still saved */ }
}

async function loadBoards() {
  const board = ui.boardKind ?? 'solo';
  try {
    const source = ui.boardSource ?? 'weekly';
    const data = source === 'campaign' ? await fetchCampaignBoard(board)
      : source === 'gauntlet' ? await fetchGauntletBoard(board)
        : await fetchWeeklyBoard(board);
    ui.boardRows = data.rows ?? data.top10 ?? [];
  } catch {
    ui.boardRows = [];
  }
  if (ui.screen === 'boards' || ui.screen === 'mode' || ui.screen === 'modepage') ui.render();
}

function showEnd(result) {
  hud.update(0, { prompt: '', holdStill: false, fidget: 0 }); // the last thing that happened belongs on the end screen
  if (result?.identifiedUnknown) game.identifyCorrect = true;
  const store = ui.profile ?? window.holdStillProfile;
  let progression = null;
  const runSnapshot = game.gauntletRun ? {
    seed: game.gauntletRun.seed,
    cleanEscapes: game.gauntletRun.cleanEscapes || 0,
    activeMs: (game.gauntletRun.activeMs || 0) + Math.round((result.seconds || 0) * 1000),
  } : null;
  if (store) {
    progression = applyRunRewards(store, game, result, { coopPlayerId: coop.playerId });
  }
  void submitRunBoards(progression, runSnapshot);
  const received = ui.collectRunReceived?.(progression) ?? null;
  const g = progression?.summary?.gauntlet;
  if (g && result.escaped && !g.ended) {
    const run = game.gauntletRun ?? store?.get()?.gauntletRun;
    ui.saferoom = {
      depth: g.depth,
      next: g.depth + 1,
      seconds: SAFE_ROOM_SECONDS,
      weekly: g.weekly,
      inventory: [...(run?.inventory ?? [])],
      inventorySlots: run?.inventorySlots,
      battery: run?.battery,
      modifiers: [...(run?.modifiers ?? g.modifiers ?? [])],
      party: [...(run?.party ?? [])],
      coop: !!game.coop?.active,
      received,
    };
    ui.show('saferoom');
    return;
  }
  if (result?.recap?.killerKind) game.noteJournalDeath?.(result.recap.killerKind, result.recap.reason);
  game.flushJournal?.({ revealUnknown: true });
  ui.showResults({ ...resultData(ui, game, hud.run, result, { progression }), received });
}

let hadPointerLock = false;
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  // Esc releases the pointer without a keydown event, so losing the lock is the pause request.
  if (!locked && hadPointerLock) {
    if (ui.hud.chatOpen) ui.hud.closeChat();
    else pause();
  }
  hadPointerLock = locked;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !game.coop?.active && ui.settings.values.pauseOnBlur) pause();
});
function resize() {
  post.resize(window.innerWidth, window.innerHeight);
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
  game.heldView.resize(game.camera.aspect);
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- co-op

/** Plays this monster and mission, and remembers them. Objectives.reset() reads the mission back from here. */
async function useSelection({ monster, mission, unknown = false }) {
  try { localStorage.setItem('holdStill.monster', unknown ? 'unknown' : monster); } catch { /* storage can be blocked */ }
  try { sessionStorage.setItem('holdStill.objective', mission); } catch { /* the address below still has it */ }
  const url = new URL(location.href);
  if (unknown) {
    url.searchParams.set('unknown', '1');
    url.searchParams.delete('monster');
  } else {
    url.searchParams.delete('unknown');
    url.searchParams.set('monster', monster);
  }
  url.searchParams.set('mode', mission);
  history.replaceState(null, '', url);
  try {
    await loadKeys(keysForRun({ monsterId: monster, wildcardIds: [], coop: false }));
    setMonster(game, monster, { force: true });
    wireMonsterCatch();
  } catch (error) {
    ui.toast(error instanceof ModelLoadError ? error.message : 'Could not load that monster.', 'danger');
  }
}
ui.on('selection', (selection) => {
  if (selection?.unknown) return; // keep the rolled identity off the menu model and the URL
  useSelection(selection);
});

/** Loads the picked map if it isn't this one, to carry on with `action` there. */
function loadPickedMap(selection, action) {
  const seed = layoutSeedFor(selection.map, selection.mapSeed);
  const hereSeed = layoutSeedFor(HERE);
  if (selection.map === HERE && seed === hereSeed) return false;
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({
      action, name: selection.name, campaignChapter: selection.campaignChapter || 0,
      gauntlet: !!selection.gauntlet, weekly: !!selection.weekly, unknown: !!selection.unknown, daily: !!selection.daily,
      freePlay: !!selection.freePlay, playMode: selection.playMode || '',
      previewGauntletRun: ui.previewGauntletRun || null,
      mapSeed: seed,
    }));
  } catch { /* the menu opens instead */ }
  const url = settingsUrl(selection);
  url.searchParams.delete('host');
  ui.setLoading({ progress: 0.05, label: `Loading ${ui.map(selection).name}…`, selection });
  location.assign(url.href);
  return true;
}

function takePending() {
  try {
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY));
    sessionStorage.removeItem(PENDING_KEY);
    return pending;
  } catch {
    return null;
  }
}

function layoutSeedFor(mapId, raw = new URLSearchParams(location.search).get('seed')) {
  return resolveLayoutSeed(mapId, raw);
}

function settingsUrl({ map, monster, mission, room, mapSeed, campaignChapter, unknown, daily }) {
  const url = new URL('/play/', location.origin);
  if (map && map !== DEFAULT_MAP) url.searchParams.set('map', map);
  const seed = layoutSeedFor(map || HERE, mapSeed);
  if (daily) url.searchParams.set('daily', '1');
  if (seed) url.searchParams.set('seed', String(seed));
  if (unknown) url.searchParams.set('unknown', '1');
  if (monster && monster !== 'hollow') url.searchParams.set('monster', monster);
  if (mission && mission !== 'fuses') url.searchParams.set('mode', mission);
  if (campaignChapter) url.searchParams.set('campaign', String(campaignChapter));
  if (room) url.searchParams.set('room', room);
  if (new URLSearchParams(location.search).has('debug')) url.searchParams.set('debug', '');
  const server = serverOverride();
  if (server) url.searchParams.set('server', server);
  if (new URLSearchParams(location.search).has('host')) url.searchParams.set('host', '');
  return url;
}

let switchingMap = false;

/** Reloads onto the host's map if this page has a different one, keeping the player's place in the room. */
function ensureMap(settings, room) {
  if (!MAP_CHOICES.some((choice) => choice.id === settings.map)) return false;
  const seed = layoutSeedFor(settings.map, settings.mapSeed);
  const hereSeed = layoutSeedFor(HERE);
  if (settings.map === HERE && seed === hereSeed) return false;
  if (switchingMap) return true;
  switchingMap = true;
  saveSession({ ...coop.net.session, code: room, name: coop.localName }, { mapSwitch: true });
  ui.setLoading({ progress: 0.05, label: `Loading ${ui.map(settings).name}…`, selection: settings });
  location.assign(settingsUrl({ ...settings, room, mapSeed: seed }).href);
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

let connectTimer = null;
let gaveUp = false;
function connecting({ graceMs = CONNECT_MS } = {}) {
  gaveUp = false;
  clearTimeout(connectTimer);
  connectTimer = setTimeout(() => {
    cancelConnecting();
    connectFailed('Could not connect to the co-op server.');
  }, graceMs);
}
function connected() {
  clearTimeout(connectTimer);
  connectTimer = null;
}
let waking = null; // the current wait for a co-op server that may be asleep
/** Makes sure the co-op server is up, then calls `start`. */
async function connect(start) {
  const wait = { screen: ui.screen, announced: false };
  waking = wait;
  const timer = setTimeout(() => {
    if (waking !== wait) return;
    wait.announced = true;
    ui.toast('Waking up the co-op server. This can take a minute.', 'info', 100);
  }, SLOW_MS);
  const awake = await wakeServer();
  clearTimeout(timer);
  if (waking !== wait) return;
  waking = null;
  if (!awake) {
    connectFailed('Could not reach the co-op server. Try again in a minute.');
    return;
  }
  if (wait.announced) ui.toast('The co-op server is up.');
  connecting();
  start();
}
function stopWaking() {
  if (waking?.announced) ui.toast('Stopped waiting for the co-op server.');
  waking = null;
}
/** Gives up on a room that hasn't answered, so a late answer can't pull the player into it. */
function cancelConnecting() {
  stopWaking();
  if (connectTimer === null) return;
  connected();
  gaveUp = true;
  if (ui.screen === 'loading') ui.show('coop');
  coop.leave();
  clearSession();
}
function connectFailed(message) {
  if (ui.screen === 'loading') ui.show('coop'); // was on the way back into a room after a map change
  ui.toast(message, 'danger');
}
ui.on('screen', ({ screen }) => {
  if (screen === 'menu') cancelConnecting();
  else if (waking && screen !== waking.screen) stopWaking();
  // Gives a sleeping server a head start while the player is still typing.
  if (screen === 'coop' || (screen === 'setup' && ui.setupMode === 'host')) wakeServer();
});

async function finishPhotoCapture() {
  if (!game.pendingPhoto) return;
  game.pendingPhoto = false;
  const frame = grabFrame(renderer);
  if (!frame.png) return;
  try {
    await savePhoto({
      png: frame.png,
      thumb: frame.thumb,
      mapId: game.level?.map?.id ?? '',
      monster: game.monster?.kind ?? '',
      mission: game.objectives?.mission ?? '',
    });
    game.hud.say('Photo saved to your gallery.', 2.4);
  } catch { /* gallery can be blocked */ }
}

function persistCoopSession() {
  if (!coop.active || !coop.net.session?.token || switchingMap) return;
  const inRound = game.mode === 'playing';
  saveSession({ ...coop.net.session, code: coop.code, name: coop.localName }, { inRound });
}

function wipeGauntletSave() {
  const store = ui.profile ?? window.holdStillProfile;
  store?.saveGauntletRun?.(null);
  if (game.gauntletRun) game.gauntletRun = { ...game.gauntletRun, ended: true, savedBetweenLevels: false };
}

/** A night in progress is permadeath: drop the between-night checkpoint as soon as play starts. */
function invalidateGauntletNightSave() {
  if (!game.gauntletRun || game.gauntletRun.ended) return;
  const store = ui.profile ?? window.holdStillProfile;
  game.gauntletRun = beginGauntletNight(game.gauntletRun);
  store?.saveGauntletRun?.(null);
}

function persistSaferoomRun() {
  const store = ui.profile ?? window.holdStillProfile;
  if (!game.gauntletRun) return;
  store?.saveGauntletRun?.(persistableGauntletSave(game.gauntletRun));
  ui.saferoom = {
    ...(ui.saferoom ?? {}),
    depth: game.gauntletRun.depth,
    next: (game.gauntletRun.depth || 0) + 1,
    weekly: game.gauntletRun.weekly,
    modifiers: [...(game.gauntletRun.modifiers ?? [])],
    inventory: [...(game.gauntletRun.inventory ?? [])],
    inventorySlots: game.gauntletRun.inventorySlots,
    battery: game.gauntletRun.battery,
    party: [...(game.gauntletRun.party ?? [])],
  };
  ui.render();
}

function bindGauntletFromCoopSettings(settings) {
  const packed = settings?.gauntlet;
  if (!packed) {
    if (!ui.selection.gauntlet && !ui.selection.weekly) {
      game.gauntletRun = null;
      game.gauntletLevel = null;
      game.weekly = false;
    }
    return;
  }
  const store = ui.profile ?? window.holdStillProfile;
  const saved = store?.get()?.gauntletRun;
  const run = runFromGauntletSettings(packed, canResumeGauntlet(saved) ? saved : null);
  if (!run) return;
  const level = currentGauntletLevel(run);
  game.gauntletRun = run;
  game.gauntletLevel = level;
  game.weekly = !!run.weekly;
  game.extraMainIds = [...(level?.extraMains ?? [])];
  game.wildcardIds = [...(level?.strays ?? [])];
  ui.selection.gauntlet = true;
  ui.selection.weekly = !!run.weekly;
}

function toMainMenu() {
  if (coop.active) coop.leave();
  clearSession();
  game.coop = null;
  ui.clearChat();
  ui.hud.reset();
  ui.lobby = { code: '----', invite: '', hostId: null, playerId: null, players: [], settings: { ...ui.selection } };
  ui.modeHosting = false;
  const url = new URL(location.href);
  url.searchParams.delete('room');
  url.searchParams.delete('host');
  url.searchParams.delete('daily');
  history.replaceState(null, '', url);
  game.daily = false;
  game.dailyPlan = null;
  ui.selection.daily = false;
  game.showTitle();
  ui.selection = {
    ...ui.selection,
    gauntlet: false,
    weekly: false,
    freePlay: false,
    playMode: '',
    campaignChapter: 0,
    freshGauntlet: false,
  };
  ui.previewGauntletRun = null;
  ui.modeHosting = false;
  ui.show('menu');
}

function bindDailyFromSelection() {
  const daily = !!ui.selection.daily;
  game.daily = daily;
  game.dailyPlan = daily ? dailyPlan() : null;
  if (!daily) return;
  const plan = game.dailyPlan;
  ui.setSelection({
    map: plan.mapId,
    monster: plan.monster,
    mission: plan.mode,
    mapSeed: plan.seed,
    daily: true,
    gauntlet: false,
    weekly: false,
    campaignChapter: 0,
  });
}

function bindGauntletFromSelection() {
  const store = ui.profile ?? window.holdStillProfile;
  const weekly = !!ui.selection.weekly || ui.selection.playMode === 'challenges';
  const gauntlet = shouldBindGauntlet(ui.selection);
  const mode = currentPlayMode();
  game.weekly = weekly;
  game.playMode = mode || (gauntlet ? (weekly ? 'challenges' : 'gauntlet') : (ui.selection.campaignChapter ? 'campaign' : 'freeplay'));
  game.freePlay = game.playMode === 'freeplay';
  if (!gauntlet) {
    game.gauntletRun = null;
    game.gauntletLevel = null;
    applyStraySettings();
    return;
  }
  const plan = gauntletLaunchPlan(store?.get?.() ?? {}, { weekly, fresh: !!ui.selection.freshGauntlet });
  let run;
  if (plan.resume) {
    run = plan.run;
  } else if (ui.previewGauntletRun && !!ui.previewGauntletRun.weekly === weekly && !ui.selection.freshGauntlet) {
    run = ui.previewGauntletRun;
  } else {
    store?.saveGauntletRun?.(null);
    const week = weekNumber();
    run = startGauntletRun({
      seed: weekly ? weeklySeed(week) : (Date.now() ^ (Math.random() * 1e9)),
      players: coop?.roster?.length || 1,
      weekly,
      party: coop?.roster?.map((p) => ({ id: p.id, name: p.name })) ?? null,
      modifiers: weekly ? modifiersForWeek(week).map((m) => m.id) : [],
      profile: store?.get?.() ?? null,
    });
  }
  ui.previewGauntletRun = run;
  const level = currentGauntletLevel(run);
  game.gauntletRun = run;
  game.gauntletLevel = level;
  if (level) {
    ui.setSelection({
      map: mapForLaunch({ gauntletLevel: level }),
      monster: level.monster,
      mission: level.mission,
      gauntlet: true,
      weekly,
      campaignChapter: 0,
      freePlay: false,
      playMode: weekly ? 'challenges' : 'gauntlet',
    });
  }
}

function prepareGauntletSelection() {
  bindGauntletFromSelection();
  return { ...ui.selection };
}

function playSolo() {
  if (game.coop?.active) return;
  game.coop = null; // the room has gone, so play on alone
  bindDailyFromSelection();
  bindGauntletFromSelection();
  useSelection(ui.selection);
  game.campaignChapter = Number(ui.selection.campaignChapter) || 0;
  if (game.weekly) game.soloPerks = weeklyFixedLoadout().perks;
  else game.soloPerks = ui.filteredSoloPerks?.() ?? ui.selection.soloPerks ?? [];
  play();
}

function hostRoom({ name, map, monster, mission, campaignChapter, unknown }) {
  bindDailyFromSelection();
  bindGauntletFromSelection();
  ui.clearChat();
  applyStraySettings();
  const spawn = game.playMode === 'freeplay'
    ? straySpawnFromFreePlay(ui.freePlay ?? loadFreePlaySettings(localStorage, profile.get()))
    : straySpawnFromSettings(ui.settings.values);
  const saved = (ui.profile ?? window.holdStillProfile)?.get()?.gauntletRun;
  const hostingGauntlet = !!(ui.selection.gauntlet || ui.selection.weekly);
  const resumeParty = hostingGauntlet && !ui.selection.freshGauntlet && canResumeGauntlet(saved)
    && !!saved.weekly === !!ui.selection.weekly && (saved.party?.length || 0) > 1
    ? saved.party
    : null;
  const hide = !!unknown && !(campaignChapter > 0) && !ui.selection.gauntlet && !ui.selection.weekly;
  const store = ui.profile ?? window.holdStillProfile;
  const rolled = hide ? rollUnknownMonster(store?.get?.() ?? {}) : monster;
  connect(() => coop.hostGame({
    name, map: ui.selection.map || map, monster: hide ? rolled : (ui.selection.monster || monster), mission: ui.selection.mission || mission,
    wildcardMax: spawn.wildcardMax, wildcardChance: spawn.wildcardChance, mapSeed: ui.selection.daily && ui.selection.mapSeed ? ui.selection.mapSeed : layoutSeedFor(ui.selection.map || map),
    campaignChapter: campaignChapter || 0,
    unknown: hide,
    gauntletParty: resumeParty,
    playMode: game.playMode || currentPlayMode() || 'freeplay',
    weekly: !!ui.selection.weekly,
    freePlay: game.playMode === 'freeplay',
    difficulty: ui.difficulty || loadDifficulty(),
    gauntlet: gauntletRoomSettings(game.gauntletRun),
    daily: !!ui.selection.daily,
    dailyDate: ui.selection.daily ? (game.dailyPlan?.date ?? utcDateKey()) : null,
  }));
}

function ensureModePreview() {
  const mode = currentPlayMode();
  if (mode === 'campaign') {
    const ch = chapterById(ui.selection.campaignChapter);
    if (ch) ui.setSelection({ map: mapForLaunch({ chapter: ch }), monster: ch.monster, mission: ch.mission, campaignChapter: ch.id, playMode: 'campaign', freePlay: false, gauntlet: false, weekly: false });
  } else if (mode === 'gauntlet' || mode === 'challenges') {
    prepareGauntletSelection();
  } else if (mode === 'freeplay') {
    const saved = { ...(ui.freePlay ?? loadFreePlaySettings(localStorage, profile.get())), ...freePlayStraysFromSettings(ui.settings.values) };
    ui.freePlay = saved;
    const params = new URLSearchParams(location.search);
    ui.setSelection({
      ...saved,
      map: params.get('map') || saved.map,
      monster: params.get('monster') || saved.monster,
      mission: params.get('mode') || saved.mission,
      freePlay: true, playMode: 'freeplay', campaignChapter: 0, gauntlet: false, weekly: false,
    });
  }
  ui.difficulty = ui.difficulty || loadDifficulty();
}

ui.openModePage = (mode) => {
  ui.modeKind = mode;
  if (mode === 'gauntlet' && gauntletLockReason(profile.get())) {
    ui.show('mode');
    return;
  }
  ui.setSelection(selectionForMode(mode, mode === 'campaign' ? { campaignChapter: ui.selection.campaignChapter || ui.briefingChapter } : {}));
  ensureModePreview();
  ui.show('mode');
  if (mode === 'campaign' || mode === 'challenges' || mode === 'gauntlet') {
    ui.boardSource = mode === 'campaign' ? 'campaign' : mode === 'challenges' ? 'weekly' : 'gauntlet';
    void loadBoards();
  }
};

ui.setHandlers({
  solo: (selection) => {
    ui.setSelection(selection);
    if (shouldBindGauntlet(ui.selection)) prepareGauntletSelection();
    if (!loadPickedMap({ ...ui.selection, map: mapForLaunch({ selection: ui.selection, gauntletLevel: game.gauntletLevel }) }, 'solo')) playSolo();
  },
  host: (selection) => {
    ui.setSelection(selection);
    if (shouldBindGauntlet(ui.selection)) prepareGauntletSelection();
    if (!loadPickedMap({ ...ui.selection, map: mapForLaunch({ selection: ui.selection, gauntletLevel: game.gauntletLevel }) }, 'host')) hostRoom(ui.selection);
  },
  join({ name, code }) {
    ui.clearChat();
    connect(() => coop.joinGame({ name, code }));
  },
  'lobby-settings': (settings) => {
    if (settings?.unknown && !coop.settings?.unknown) {
      const store = ui.profile ?? window.holdStillProfile;
      settings = { ...settings, monster: rollUnknownMonster(store?.get?.() ?? {}), unknown: true };
    }
    coop.setSettings(settings);
  },
  'pick-perk': ({ perkId }) => coop.pickPerk(perkId),
  'pick-charms': ({ charmIds }) => coop.pickCharms(charmIds),
  'pick-cosmetics': ({ cosmetics, colors, hungTrophies, cleanEscapes }) =>
    coop.pickCosmetics(cosmetics, colors, hungTrophies, cleanEscapes),
  'lobby-ready': ({ ready }) => coop.setReady(ready),
  'set-loadout': ({ loadout }) => coop.setLoadout(loadout),
  'profile-buy-perk': ({ perkId }) => ui.buyPerk?.(perkId),
  'profile-buy-item': ({ itemId }) => ui.buyItem?.(itemId),
  'profile-equip': ({ loadout }) => ui.setEquippedLoadout?.(loadout),
  'reset-progression': () => ui.resetProgression?.(),
  async 'auth-login'({ username, password }) {
    try {
      const session = await loginAndLoad(profile, username, password);
      offerMergeThenSignIn(session);
    } catch (err) {
      ui.authError = err.data?.error || err.message || 'Sign-in failed';
      ui.render();
    }
  },
  async 'auth-register'({ username, password }) {
    try {
      const session = await registerAndLoad(profile, username, password);
      offerMergeThenSignIn(session);
    } catch (err) {
      ui.authError = err.data?.error || err.message || 'Could not create account';
      ui.render();
    }
  },
  'auth-logout'() {
    signOut(profile, ui);
    ui.toast('Signed out', 'info');
    ui.show('menu');
  },
  'start-coop': () => {
    const saved = (ui.profile ?? window.holdStillProfile)?.get()?.gauntletRun;
    const lobbyGauntlet = lobbyNeedsGauntletParty(ui.selection, coop.settings);
    if (lobbyGauntlet && !ui.selection.freshGauntlet && canResumeGauntlet(saved)) {
      const check = gauntletPartyCheck(saved, ui.lobby?.players ?? coop?.roster ?? []);
      if (!check.ok) {
        const names = check.missing.map((p) => p.name).join(', ') || 'the original party';
        ui.toast('Waiting for ' + names + '. Nobody else can take their place.', 'warn');
        return;
      }
    }
    const loadout = ui.equippedLoadout ?? ui.profile?.get()?.equippedLoadout ?? [];
    coop.setLoadout(loadout);
    coop.start();
  },
  'leave-lobby': toMainMenu,
  pause,
  resume,
  restart() {
    wipeGauntletSave();
    playSolo();
  },
  retry: playSolo,
  'retry-load': () => { ui.clearLoadingError(); play(); },
  identify: ({ guess }) => {
    if (game.coop?.active) game.coop.reportIdentify(guess);
    else game.tryIdentify(guess);
  },
  abandon() {
    wipeGauntletSave();
    toMainMenu();
  },
  'main-menu': toMainMenu,
  'gauntlet-continue'() {
    ui.selection.gauntlet = true;
    ui.selection.freshGauntlet = false;
    ui.selection.weekly = !!game.weekly || !!ui.selection.weekly;
    ui.selection.playMode = ui.selection.weekly ? 'challenges' : 'gauntlet';
    prepareGauntletSelection();
    const store = ui.profile ?? window.holdStillProfile;
    const saved = store?.get()?.gauntletRun;
    if (saved && game.gauntletRun) {
      game.gauntletRun = { ...game.gauntletRun, inventory: [...(saved.inventory ?? [])], battery: saved.battery, inventorySlots: saved.inventorySlots };
    }
    const nextMap = mapForLaunch({ gauntletLevel: currentGauntletLevel(game.gauntletRun) ?? game.gauntletLevel, selection: ui.selection });
    if (!loadPickedMap({ ...ui.selection, map: nextMap }, 'solo')) {
      playSolo();
    }
  },
  'saferoom-restock'({ itemId } = {}) {
    ui.restockSaferoomItem?.(itemId);
  },
  'saferoom-refill-battery'() {
    ui.restockSaferoomBattery?.();
  },
  'gauntlet-save-quit'() {
    toMainMenu();
  },
  'change-run'() {
    toMainMenu();
    ui.selection.daily = false;
    ui.openModePage('freeplay');
  },
  boards() {
    ui.boardSource = ui.selection?.playMode === 'campaign' ? 'campaign' : ui.selection?.weekly ? 'weekly' : 'gauntlet';
    ui.show('boards');
    void loadBoards();
  },
  'open-modepage': ({ mode } = {}) => ui.openModePage(mode || currentPlayMode() || 'freeplay'),
  'set-difficulty': ({ difficulty }) => {
    ui.difficulty = saveDifficulty(difficulty);
    if (coop.active && coop.isHost) coop.setSettings({ ...coop.settings, difficulty: ui.difficulty });
    ui.render();
  },
  'save-freeplay': (settings) => {
    ui.freePlay = saveFreePlaySettings({ ...(ui.freePlay ?? {}), ...settings }, localStorage);
    ui.setSelection({ ...ui.freePlay, freePlay: true, playMode: 'freeplay' });
  },
  'board-solo': () => { ui.boardKind = 'solo'; void loadBoards(); },
  'board-duo': () => { ui.boardKind = 'duo'; void loadBoards(); },
  'board-squad': () => { ui.boardKind = 'squad'; void loadBoards(); },
  'return-lobby'() {
    if (coop.isHost) coop.net.returnLobby();
    ui.show('lobby');
  },
  chat: ({ text }) => coop.chat(text),
  'chat-open': syncInput,
  'chat-close': syncInput,
});

coop.onLobby = (msg) => {
  if (gaveUp) return;
  connected();
  // Joiners on the wrong baked map reload once, then re-enter the lobby.
  if (!coop.isHost && msg.settings?.map && ensureMap(msg.settings, msg.code)) return;
  const loadout = ui.equippedLoadout ?? profile.get().equippedLoadout ?? [];
  coop.setLoadout(loadout);
  coop.pickCharms(ui.equippedCharms ?? profile.get().equippedCharms ?? []);
  coop.pickCosmetics(
    ui.equippedCosmetics ?? profile.get().equippedCosmetics ?? {},
    ui.appearanceColors ?? profile.get().appearanceColors ?? {},
    ui.hungTrophies ?? profile.get().hungTrophies,
    profile.get().cleanEscapes,
  );
  const lobby = {
    code: msg.code, invite: roomLink(msg.code), hostId: msg.hostId, playerId: coop.playerId, players: msg.players, settings: msg.settings,
  };
  // The roster also changes when someone drops out of a round, which shouldn't pull the others out of it.
  const reading = ['settings', 'howto'].includes(ui.screen) && ui.returnTo === 'lobby';
  if (ui.screen === 'lobby' || (msg.phase === 'lobby' && !reading)) ui.setLobby(lobby);
  else Object.assign(ui.lobby, lobby);
};
coop.onChat = (msg) => ui.addChat(msg);
coop.onNotice = (message) => ui.toast(message);
coop.onError = (message) => {
  connected();
  connectFailed(message);
};
coop.onClosed = toMainMenu;
coop.onStarted = async (msg) => {
  connected();
  if (ensureMap(msg.settings, coop.code)) return;
  const { map, monster, mission, unknown } = msg.settings;
  ui.setSelection({ map, monster, mission, unknown: !!unknown });
  await useSelection({ ...msg.settings, unknown: !!unknown });
  const url = new URL(location.href);
  url.searchParams.set('room', coop.code);
  history.replaceState(null, '', url);
  game.coop = coop;
  coop.rosterLoadouts = Object.fromEntries((msg.players ?? []).map((p) => [p.id, p.loadout ?? []]));
  bindGauntletFromCoopSettings(msg.settings);
  game.daily = !!msg.settings?.daily;
  game.dailyPlan = game.daily ? dailyPlan(msg.settings.dailyDate || utcDateKey()) : null;
  ui.selection.daily = !!game.daily;
  persistCoopSession();
  await play();
};

coop.net.on('session', () => { persistCoopSession(); });
coop.net.on('open', () => { if (ui.screen === 'loading' && parseRoomFromUrl()) connected(); });

// Reloading should use the server's grace period; explicit Leave still sends leave.
window.addEventListener('pagehide', () => {
  persistCoopSession();
  if (game.gauntletRun && !game.gauntletRun.savedBetweenLevels && ['playing', 'loading', 'caught'].includes(game.mode)) {
    wipeGauntletSave();
  }
});

wireMonsterCatch();

const invitedTo = parseRoomFromUrl();
const saved = takeSession(invitedTo);
const pending = takePending();
function announceNamedServer() {
  if (!serverOverride()) return;
  let host = '';
  try { host = new URL(wsUrl()).host; } catch { host = String(serverOverride()); }
  if (host) ui.toast(`Co-op server: ${host}`, 'info', 20);
}
// An invite link can name any server, so say which one it is.
announceNamedServer();
if (saved) {
  ui.setLoading({ progress: 0.95, label: 'Going back into the room…' });
  connecting({ graceMs: 120_000 });
  const resumeMonster = ui.selection?.monster ?? playMonsterId();
  void loadKeys(keysForRun({ monsterId: resumeMonster, wildcardIds: [], coop: true }))
    .then(() => ensureMenuMonster(resumeMonster));
  coop.resume({ code: saved.code, token: saved.token, name: saved.name ?? '' });
} else if (invitedTo) {
  ui.joinCode = invitedTo;
  ui.show('coop');
  announceNamedServer();
} else if (pending) {
  if (pending.campaignChapter) {
    const ch = isChapterReady(pending.campaignChapter) ? chapterById(pending.campaignChapter) : null;
    if (ch) ui.setSelection({ campaignChapter: ch.id, map: ch.mapId, monster: ch.monster, mission: ch.mission });
  }
  if (pending.gauntlet || pending.weekly) {
    ui.setSelection({
      gauntlet: !!pending.gauntlet, weekly: !!pending.weekly, campaignChapter: 0,
      freePlay: false, playMode: pending.weekly ? 'challenges' : 'gauntlet',
    });
  }
  if (pending.freePlay || pending.playMode === 'freeplay') {
    ui.setSelection({ freePlay: true, playMode: 'freeplay', campaignChapter: 0, gauntlet: false, weekly: false });
  }
  if (pending.unknown) ui.setSelection({ unknown: true });
  if (pending.previewGauntletRun) ui.previewGauntletRun = pending.previewGauntletRun;
  if (pending.playMode) ui.selection.playMode = pending.playMode;
  if (pending.daily) {
    const plan = dailyPlan();
    ui.setSelection({
      daily: true, gauntlet: false, weekly: false, campaignChapter: 0,
      map: plan.mapId, monster: plan.monster, mission: plan.mode, mapSeed: plan.seed,
    });
  }
  if (pending.action === 'host') {
    ui.modeHosting = true;
    ui.show('mode');
    ui.setPending(true);
    hostRoom({ ...ui.selection, name: pending.name });
  } else if (pending.daily && pending.action === 'solo') {
    // The daily page already chose the run, so go straight in after the map loads.
    playSolo();
  } else {
    ensureModePreview();
    ui.show('mode');
    if (pending.action === 'mode' || pending.action === 'modepage' || pending.gauntlet || pending.weekly || pending.campaignChapter || pending.freePlay) {
      ui.toast(`${ui.map().name} is ready.`);
    }
  }
} else if (new URLSearchParams(location.search).has('host')) {
  ui.openModePage('freeplay');
}
else ui.show('menu');

let last = performance.now();
function step(now) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  // Two frames can share a timestamp, and speeds are worked out by dividing by dt.
  const meter = ui.root?.querySelector?.('[data-mic-meter] i');
  if (meter) {
    const level = game.micAttract ? game.mic.sample() : 0;
    meter.style.width = `${Math.round(level * 100)}%`;
    meter.parentElement?.setAttribute('aria-valuenow', String(Math.round(level * 100)));
  }
  if (isPaused() || dt === 0) return;
  game.update(dt, input.keys);
  if (game.mode === 'caught' && ui.screen === 'hud') ui.show('none');
}

let frames = 0;
let countedFrom = last;
renderer.setAnimationLoop((now) => {
  step(now);
  frames++;
  if (now - countedFrom >= 1000) {
    hud.fps = frames * 1000 / (now - countedFrom);
    frames = 0;
    countedFrom = now;
  }
  const unfold = game.world.foldStoreys(game.scene, game.camera);
  post.render(game.scene, game.camera, game.time, game.look, ui.screen === 'hud' && game.heldView.visible ? game.heldView : null);
  unfold();
  if (game.pendingPhoto) void finishPhotoCapture();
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
  window.holdStill = {
    game,
    input,
    post,
    audio,
    renderer,
    coop,
    ui,
    menuModelsReady,
    getModelDebugSnapshot,
    /** Debug: monster + victim paired kill at shared transform (for screenshots/tests). */
    async previewCoopPairedKill(kind, killIndex = 0) {
      const { GlbRemoteBody } = await import('./models/modelFactories.js');
      const {
        loadCoopPairedKills, pairedSurvivorClipForKill, playPairedKillOnAvatar,
      } = await import('./models/coopPairedKills.js');
      const { pickKillClip } = await import('./models/killClips.js');
      await loadCoopPairedKills();
      const monsterKind = kind || game.monster.kind;
      const model = game.monster.model;
      const goreOn = ui?.settings?.values?.gore !== false;
      const pick = pickKillClip(monsterKind, killIndex, goreOn, model.actions);
      if (!pick) return null;
      game.monster._killClipName = pick.name;
      game.monster._playKill = true;
      model.setKillView?.(true, pick.showGore);
      model.playClip?.(pick.name, { once: true, fade: 0.05 });
      if (!window._pairedPreviewBody) {
        window._pairedPreviewBody = new GlbRemoteBody(0);
        game.scene.add(window._pairedPreviewBody.root);
      }
      const victim = window._pairedPreviewBody;
      victim.root.position.set(game.monster.x, game.monster.model.root.position.y, game.monster.z);
      victim.root.rotation.y = game.monster.model.root.rotation.y;
      const paired = pairedSurvivorClipForKill(monsterKind, pick.name);
      if (paired) playPairedKillOnAvatar(victim, paired);
      return { pick, paired };
    },
  };
}
