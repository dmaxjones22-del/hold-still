// Bridge between the game and the UI: live state to the HUD, remapped keys to the game, and settings to the engine.
import { clamp, clock } from './catalog.js';
import { staminaRatio } from '../src/stamina.js';
import { canonicalKey, keyLabel } from './settings.js';

const DEATHS = {
  chase: ['It caught you', 'It runs at every sound you make. Stop moving and it can’t find you.'],
  moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
};

/** Stands in for the old Hud class. The game calls `say` and `update`; everything shown is read from the live game. */
export class LegacyHudBridge {
  constructor(ui) {
    this.ui = ui;
    this.game = null; // set once the game exists: it needs a HUD to be built
    this.map = 'original';
    this.fps = 0;
  }

  /** What is being played now, which can differ from what is picked in the menus. */
  get run() {
    return { map: this.map, monster: this.game.monster.kind, mission: this.game.objectives.mission };
  }

  /** The game's texts name the original keys. */
  say(text, seconds) {
    const { settings } = this.ui;
    const use = settings.values.bindings.throw.filter(Boolean).map(keyLabel).join(' or ');
    const slots = [0, 1, 2].map((i) => settings.label('slot' + i)).join('/') + '/' + settings.label('slotFlashlight');
    this.ui.hud.say(String(text).replace(/right-click or Q\b/i, use).replace('1–3', slots), seconds);
  }

  update(dt, { prompt, holdStill, fidget }) {
    syncGame(this.ui, this.game, this.run, { prompt, holdStill, fidget, fps: this.fps }, dt);
  }
}

const CREEPING_EYE = 1.35; // metres; between crouching (1.0) and standing (1.65)

function memberStatus(m) {
  if (m.escaped) return 'escaped';
  if (m.dead) return 'dead';
  if (m.downed) return 'downed';
  if (m.locker >= 0) return 'hiding';
  return m.eye < CREEPING_EYE ? 'creeping' : 'active';
}

/** Read everything the HUD needs from the live game. */
export function readGameState(game, run) {
  const p = game.player;
  const o = game.objectives;
  const coop = game.coop?.active ? game.coop : null;
  const speed = Math.hypot(p.velocity.x, p.velocity.z);
  let stance = 'still';
  if (p.locker) stance = 'hiding';
  else if (p.crouching) stance = 'creeping';
  else if (speed > .2) stance = p.adrenaline > 0 ? 'adrenaline' : speed > 3.3 ? 'running' : 'walking';

  const hideIdentity = !!(game.unknownMode && !game.monsterIdentified);
  const state = {
    ...run,
    monster: hideIdentity ? '?' : (run.monster ?? game.monster?.kind),
    battery:p.battery, stamina:staminaRatio(p), noise:game.loudness,
    exhausted:p.exhausted, flashlightOn:p.flashlightOn,
    burstCooldown:p.burstCooldown, adrenaline:p.adrenaline,
    stance, seconds:game.seconds,
    inventory:{ slots:[...p.inventory.slots], uses:[...(p.inventory.charges ?? [])], selected:p.inventory.selected, flashlight:true },
    micLevel: game.micAttract ? (game.mic?.level ?? 0) : 0,
    installed:game.installed, carried:p.fuses, needed:3,
    powered:!!game.world.powered, exitUnlocked:!!o.exitUnlocked,
    coop:!!coop, room:coop?.code ?? '',
    localStatus:'active', spectating:'', team:[], revive:null, monsterCue:'',
    lungs: p.lungs ?? 1, showLungs: !hideIdentity && game.monster?.kind === 'tally',
    teamPerks: game.teamPerks ?? [],
    unknownMode: !!game.unknownMode,
    monsterIdentified: !!game.monsterIdentified,
    lootPhase: !!game.lootPhase,
    canIdentify: hideIdentity,
    signals: (game.signals?.snapshot?.() ?? []).filter((row) => row.from !== game.coop?.playerId),
  };
  if (o.mission === 'keycard') {
    state.hasCard = !!o.hasCard;
    state.notesFound = o.notesFound;
    state.code = o.notesFound ? o.codeText : '';
  } else if (o.mission === 'radio') {
    state.carryingRadio = !!o.carryingRadio;
    state.radioPlaced = !!o.radioPlaced;
  } else if (o.mission === 'rescue' && o.survivor) {
    state.survivorFollowing = !!o.survivor.following;
    state.survivorDistance = Math.hypot(o.survivor.x - p.x, o.survivor.z - p.z);
  } else if (typeof o.hudState === 'function') {
    Object.assign(state, o.hudState());
  }

  const reviveMul = game.perkMods?.reviveSpeedMul ?? 1;
  state.reviveSeconds = coop?.active ? coop.reviveSeconds() : 3.2 / reviveMul;

  if (coop) {
    state.team = coop.allMemberStates().map((m) => ({
      id:m.id, name:m.name || 'Survivor', self:m.id === coop.playerId, status:memberStatus(m),
      battery:clamp(m.battery), distance:Math.hypot(m.x - p.x, m.z - p.z),
    }));
    state.localStatus = coop.escaped ? 'escaped' : coop.dead ? 'dead' : coop.downed ? 'downed' : 'active';
    state.spectating = coop.out ? coop.spectating ?? '' : '';
    state.revive = coop.reviveTarget ? { name:coop.reviveTarget.name, progress:clamp(coop.reviveProgress) } : null;
  }
  if (game.monster.kind === 'still') {
    if (game.monster.pinned > 0) state.monsterCue = 'The Still One is pinned';
    else if (game.monster.watched) state.monsterCue = 'The Still One is being watched';
  }
  if (game.monster.hint) state.monsterCue = game.monster.hint;
  return state;
}

const slotCounts = (slots = []) => {
  const counts = {};
  for (const kind of slots) if (kind) counts[kind] = (counts[kind] || 0) + 1;
  return counts;
};

/** Record newly granted in-run items. Starting loadout is ignored on the first synced frame. */
function noticePickups(ui, game, before, next) {
  if (ui.screen !== 'hud' || !ui.noteRunPickup) return;
  const prev = slotCounts(before.inventory?.slots);
  const now = slotCounts(next.inventory?.slots);
  for (const [kind, n] of Object.entries(now)) {
    const gained = n - (prev[kind] || 0);
    if (gained > 0) ui.noteRunPickup({ id: kind, qty: gained });
  }
  if ((next.carried || 0) > (before.carried || 0)) {
    ui.noteRunPickup({ id: 'fuse', qty: next.carried - before.carried });
  }
  if (next.hasCard && !before.hasCard) ui.noteRunPickup({ id: 'keycard' });
  if ((next.notesFound || 0) > (before.notesFound || 0)) {
    ui.noteRunPickup({ id: 'note', qty: next.notesFound - before.notesFound });
  }
  if (next.carryingRadio && !before.carryingRadio) ui.noteRunPickup({ id: 'radio' });
  const held = game?.player?.runFoundCharms ?? [];
  const seen = ui._seenCharms ?? [];
  for (const id of held) {
    if (!seen.includes(id)) ui.noteRunPickup({ id, type: 'Charm' });
  }
  ui._seenCharms = [...held];
}

/** Brings the HUD up to date. `extra` holds what only the game's own frame knows: the prompt and the warning. */
export function syncGame(ui, game, run, extra = {}, dt = 0) {
  const state = ui.hud.state;
  const before = {
    ...state,
    inventory: { slots: [...(state.inventory?.slots ?? [])] },
    team: [...(state.team ?? [])],
  };
  const next = { ...readGameState(game, run), ...extra };
  if (next.localStatus !== 'active') next.prompt = ''; // the banner says it instead
  ui.hud.update(next, dt);

  if (!before.seconds || before.seconds > next.seconds) {
    ui.runReceived?.reset?.();
    ui._seenCharms = [...(game?.player?.runFoundCharms ?? [])];
    return; // the first frame of a run
  }
  noticePickups(ui, game, before, next);
  for (const m of next.team) {
    const old = before.team.find((p) => p.id === m.id);
    if (!old || old.status === m.status || m.self) continue;
    if (m.status === 'downed') ui.hud.notify(m.name + ' is down', 'Hold ' + ui.settings.label('interact') + ' nearby to revive', 'danger');
    else if (m.status === 'dead') ui.hud.notify(m.name + ' is gone', '', 'danger');
    else if (m.status === 'escaped') ui.hud.notify(m.name + ' escaped', '', 'success');
    else if (old.status === 'downed') ui.hud.notify(m.name + ' was revived', '', 'success');
  }
  if (next.powered && !before.powered) ui.hud.notify('The exit is open', 'Get out', 'success');
}

/** Convert any ending, including a host disconnect, into result-screen data. */
export function resultData(ui, game, run, result, { progression = null } = {}) {
  const { seconds, escaped } = result;
  const pair = result.ending ?? (escaped
    ? ['You got out', 'It took you ' + clock(seconds) + '. It is still down there.']
    : ((game.killer ?? game.monster).deaths?.[result.reason] ?? DEATHS[result.reason] ?? DEATHS.chase));
  const data = {
    ...ui.hud.state, ...run, ...result,
    title:result.title || pair[0],
    note:result.note ?? pair[1],
    coop:!!result.coop,
    disconnected:!!result.coop && !game.coop?.active, // there is no room to go back to
  };
  const wildNames = (game.wildcardInfos ?? (game.wildcardInfo ? [game.wildcardInfo] : []))
    .map((info) => info?.name)
    .filter(Boolean);
  if (wildNames.length) {
    data.wildcard = wildNames.join(', ');
    data.strays = data.wildcard;
    data.note = (data.note ? data.note + ' ' : '') + `Also in the dark: ${wildNames.join(', ')}.`;
  }
  const banished = game.banishLabel?.() ?? [];
  if (banished.length) {
    data.banished = banished;
    data.note = (data.note ? data.note + ' ' : '') + banished.map((name) => `Banished: ${name}.`).join(' ');
  }
  if (escaped) {
    const record = ui.recordEscape(data);
    data.best = record.best;
    data.isNewBest = record.isNew;
  } else data.best = ui.bestSeconds(data);
  if (progression) data.progression = progression;
  if (game?.unknownMode && !game?.monsterIdentified && !result.escaped) {
    data.monster = game.monster?.kind;
    data.unknown = true;
  }
  if (result.recap) data.recap = result.recap;
  if (game?.unknownMode) {
    data.unknown = true;
    data.identifiedUnknown = !!(result.identifiedUnknown || game.identifyCorrect);
    data.monsterIdentified = true; // the run is over, so the results can name it
  }
  return data;
}

/**
 * Replace the existing Input instance's listeners with remappable input.
 * Call immediately after constructing Input.
 */
export function installInput(ui, input, { onAction, onLook, requestPointerLock }) {
  const held = new Map();
  const formTarget = (e) => e.composedPath().some((n) =>
    n instanceof HTMLElement && (n.matches?.('input,select,textarea,[contenteditable="true"]') || n.closest?.('button')));

  const originalSetEnabled = input.setEnabled.bind(input);
  input.setEnabled = (enabled) => {
    if (!enabled) held.clear();
    originalSetEnabled(enabled);
  };

  const release = (physical) => {
    held.delete(physical);
    // Rebuild the canonical set so two bindings for... each action remains independent.
    input.keys.clear();
    for (const canonical of held.values()) if (canonical) input.keys.add(canonical);
  };

  const canPlay = () => input.enabled && !ui.blocksInput;
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

  const onKeyDown = (e) => {
    if (!canPlay()) {
      // Prevent the original game listeners from acting while UI has focus.
      // Don't preventDefault: menus, typing and preview controls still need the key.
      e.stopImmediatePropagation();
      return;
    }
    const action = ui.settings.actionFor(e.code);
    if (!action) {
      // The original Input has its own fixed bindings; block those if remapped away.
      e.stopImmediatePropagation();
      return;
    }
    stop(e); // the UI has already taken pause and chat if they apply now
    if (action === 'pause' || action === 'chat') return;
    if (e.repeat) return;
    held.set(e.code, canonicalKey(action));
    const canonical = canonicalKey(action);
    if (canonical) input.keys.add(canonical);
    emitAction(action);
  };

  // Remove blocking when focus is outside the game? Keep gameplay fully disabled in menus.
  const onKeyUp = (e) => {
    if (held.has(e.code)) {
      release(e.code);
      e.stopImmediatePropagation();
    }
  };

  function emitAction(action) {
    if (action === 'slotFlashlight') onAction('slot-flashlight');
    else if (action.startsWith('slot')) onAction('slot:' + action.slice(4));
    else if (['interact','flashlight','crouch','burst','throw','identify'].includes(action)) onAction(action);
    else if (action === 'pingMonster') onAction('ping:monster');
    else if (action === 'pingFreeze') onAction('ping:freeze');
    else if (action === 'pingCome') onAction('ping:come');
    else if (action === 'dropItem') onAction('drop');
    else if (action === 'handItem') onAction('hand');
  }

  let hadLock = false;
  const onLock = () => {
    if (document.pointerLockElement) hadLock = true;
  };
  const onMouseDown = (e) => {
    if (!canPlay()) {
      e.stopImmediatePropagation();
      return;
    }
    if (e.composedPath().includes(ui.host) && formTarget(e)) {
      e.stopImmediatePropagation();
      return;
    }
    stop(e);
    if (!document.pointerLockElement) {
      requestPointerLock?.();
      if (hadLock) return;
    }
    const action = ui.settings.actionFor('Mouse' + e.button);
    if (action) {
      const physical = 'Mouse' + e.button;
      const canonical = canonicalKey(action);
      held.set(physical, canonical);
      if (canonical) input.keys.add(canonical);
      emitAction(action);
    }
  };
  const onMouseUp = (e) => {
    const physical = 'Mouse' + e.button;
    if (held.has(physical)) release(physical);
  };
  const onMouseMove = (e) => {
    stopLook(e);
  };
  function stopLook(e) {
    e.stopImmediatePropagation();
    if (!canPlay()) return;
    const v = ui.settings.values;
    const factor = v.sensitivity / 100;
    onLook(e.movementX * factor, e.movementY * factor * (v.invertY ? -1 : 1), e.movementX, e.movementY);
  }
  const onWheel = (e) => {
    if (!canPlay()) e.stopImmediatePropagation();
  };
  const clear = () => { held.clear(); input.keys.clear(); };
  const unsub = ui.settings.subscribe((_values, changed) => {
    if (changed === 'bindings' || changed === 'controls' || changed === '*') clear();
  });
  const unsubChat = ui.on('chat-open', clear);

  // UI keyboard shortcuts are registered earlier and consume Esc/Enter first.
  window.addEventListener('keydown',onKeyDown,true);
  window.addEventListener('keyup',onKeyUp,true);
  window.addEventListener('mousedown',onMouseDown,true);
  window.addEventListener('mouseup',onMouseUp,true);
  window.addEventListener('mousemove',onMouseMove,true);
  window.addEventListener('wheel',onWheel,{capture:true,passive:true});
  window.addEventListener('blur',clear);
  document.addEventListener('pointerlockchange',onLock);

  return () => {
    clear();
    window.removeEventListener('keydown',onKeyDown,true);
    window.removeEventListener('keyup',onKeyUp,true);
    window.removeEventListener('mousedown',onMouseDown,true);
    window.removeEventListener('mouseup',onMouseUp,true);
    window.removeEventListener('mousemove',onMouseMove,true);
    window.removeEventListener('wheel',onWheel,true);
    window.removeEventListener('blur',clear);
    document.removeEventListener('pointerlockchange',onLock);
    unsub(); unsubChat();
    input.setEnabled = originalSetEnabled;
  };
}

/** Apply settings to existing renderer, camera and audio objects. */
export function applyGameSettings(v, { game, renderer, post, audio }) {
  if (game.camera.fov !== v.fov) {
    game.camera.fov = v.fov;
    game.camera.updateProjectionMatrix();
  }
  post.configure({
    resolution:v.resolution, brightness:v.brightness / 100, grain:v.grain / 100, distortion:v.distortion / 100,
    vignette:v.vignette / 100, maxTint:v.reduceFlashing ? .25 : 1,
  });
  if (renderer.shadowMap.enabled !== v.shadows) {
    renderer.shadowMap.enabled = v.shadows;
    game.player.light.castShadow = v.shadows;
    game.scene.traverse(({ material }) => {
      for (const m of [material].flat()) if (m) m.needsUpdate = true;
    });
  }
  game.player.cameraMotion = (v.reducedMotion ? Math.min(v.cameraShake, 25) : v.cameraShake) / 100;
  game.player.reduceFlashing = v.reduceFlashing;
  game.tutorialHints = v.tutorialHints;

  if (!audio.ctx) return; // it starts with the first run, which applies them again
  const levels = [[audio.master, v.muted ? 0 : .85 * v.master / 100], [audio.music, v.music / 100], [audio.sfx, v.sfx / 100], [audio.ambience, v.ambience / 100]];
  for (const [bus, level] of levels) bus.gain.setTargetAtTime(level, audio.ctx.currentTime, .03);
}

const CAPTION_RANGE = 24; // metres
const AUDIO_CAPTIONS = {
  growl:'Monster growls', alert:'Monster screams', hurt:'Monster shrieks', monsterStep:'Heavy footsteps',
  shatter:'Glass breaking', lockerDoor:'Locker door', installFuse:'Fuse clunks into place', powerUp:'Power returning',
};
const MONSTER_CAPTIONS = {
  stoneScrape:'Stone scraping', stoneLock:'Stone cracks', sniff:'Sniffing', hollowCall:'Clicking call', hollowStep:'Wet footsteps',
  ventRattle:'Vents rattling', skitter:'Claws skittering', grateBurst:'A grate bangs open',
  mimicWhisper:'A warped voice', rotDrip:'Wet dripping', rotCreak:'Something creaking wet',
  tallyInhale:'Breathing nearby', tallyGasp:'A sharp gasp', hostessHum:'A low hum',
  mothFlutter:'Wings fluttering', echoGlitch:'A glitching echo', collectorClick:'Dry clicking',
  wraithRise:'Air drawing in', wraithFly:'A rushing wail', wraithRecoil:'A hiss', mournerSniff:'Deep sniffing', mournerSob:'Sobbing',
  iceCreak:'Ice creaking', chainSettle:'Chains settling', chainPull:'Chains pulled tight', interrogate:'A low voice asking questions',
  sleeperWake:'A long waking breath', rotSizzle:'Wet sizzling', callerVoice:'A voice calling, calling', callerUnhinge:'A jaw cracking open',
  glassStep:'Something sliding off glass', glassCrack:'Glass cracking', fakeScream:'A shriek', illusionReach:'Air humming',
};
const SURVIVOR_CAPTIONS = { whimper:'Someone whimpering', hushedPlea:'The survivor whispers', raggedBreath:'Ragged breathing' };

/** Where a sound is from where the player looks. */
function direction(player, at) {
  const dx = at.x - player.x, dz = at.z - player.z;
  if (Math.hypot(dx, dz) < 1.5) return 'right here';
  const turn = Math.atan2(-dx, -dz) - player.yaw; // anticlockwise is to the left
  const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (Math.abs(angle) < Math.PI / 4) return 'ahead';
  if (Math.abs(angle) > Math.PI * 3 / 4) return 'behind you';
  return angle > 0 ? 'to your left' : 'to your right';
}

/** Describes the sounds that matter, by wrapping what plays them. */
export function installCaptions(ui, game, { monsterSounds, survivorSounds }) {
  const caption = (label, at) => {
    if (!ui.settings.values.captions || game.mode !== 'playing') return;
    const far = Math.hypot(at.x - game.player.x, at.z - game.player.z);
    if (far <= CAPTION_RANGE) ui.hud.caption(label, direction(game.player, at));
  };
  const wrap = (sounds, labels, place) => {
    for (const [name, label] of Object.entries(labels)) {
      const play = sounds[name];
      sounds[name] = function captioned(...args) {
        const at = place(args);
        // The crying radio borrows the monster's growl, but passes a bare position.
        caption(name === 'growl' && at !== game.monster ? 'The radio wails' : label, at);
        return play.apply(this, args);
      };
    }
  };
  wrap(game.audio, AUDIO_CAPTIONS, ([at]) => at);
  wrap(monsterSounds, MONSTER_CAPTIONS, ([, at]) => at);
  wrap(survivorSounds, SURVIVOR_CAPTIONS, ([, at]) => at);
}
