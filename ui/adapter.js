// Optional bridge between the existing Hold Still game and the new UI.
// See ../INTEGRATION.md for the remaining changes in src/main.js and src/audio.js.
import { canonicalKey } from './settings.js';

const clamp = (n) => Math.min(1, Math.max(0, Number(n) || 0));
const DEATHS = {
  chase: ['It caught you', 'It runs at every sound you make. Stop moving and it can’t find you.'],
  moved: ['You moved', 'When it is this close, let go of the keys and the mouse.'],
};
const formatTime = (seconds) => {
  const s = Math.max(0, Number(seconds) || 0);
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
};

/** Drop-in replacement for the existing Hud class. Create after the UI. */
export class LegacyHudBridge {
  constructor(ui) {
    this.ui = ui;
    this.root = ui.hudView;
    this.inventory = {
      update: (player) => ui.hud.update({
        inventory: { slots: [...player.inventory.slots], selected: player.inventory.selected },
        adrenaline: player.adrenaline || 0,
      }),
    };
  }
  setVisible(visible) {
    // Screen visibility is controlled by ui.show().
    if (visible && this.ui.screen !== 'hud' && this.ui.screen !== 'pause') this.ui.show('hud');
  }
  say(text, seconds) {
    // The new HUD has its own spectating panel.
    const spectating = /^Spectating (.*?)  ·  /.exec(String(text));
    if (spectating) {
      this.ui.hud.update({ spectating: spectating[1] });
      return;
    }
    this.ui.hud.say(text, seconds);
  }
  set(key, value, apply) {
    apply?.(value);
  }
  update(dt, data) {
    const patch = {};
    for (const key of ['battery','stamina','noise','installed','prompt','holdStill','fidget']) {
      if (data[key] !== undefined) patch[key] = data[key];
    }
    if (data.carried !== undefined) patch.carried = data.carried;
    if (data.player) {
      patch.inventory = { slots:[...data.player.inventory.slots], selected:data.player.inventory.selected };
      patch.adrenaline = data.player.adrenaline || 0;
    }
    this.ui.hud.update(patch, this.ui.hud.messageLeft > 0 ? dt : 0);
  }
}

/** Read everything the HUD needs from the live game. */
export function readGameState(game, selection, previous = {}) {
  const p = game.player;
  const o = game.objectives;
  const coop = game.coop?.active ? game.coop : null;
  const speed = Math.hypot(p.velocity?.x || 0, p.velocity?.y || 0, p.velocity?.z || 0);
  let stance = 'still';
  if (p.locker) stance = 'hiding';
  else if (speed > .2) {
    if (p.crouching) stance = 'creeping';
    else if (p.adrenaline > 0) stance = 'adrenaline';
    else if (speed > 3.3) stance = 'running';
    else stance = 'walking';
  } else if (p.crouching) stance = 'creeping';

  const state = {
    battery:p.battery, stamina:p.stamina, noise:game.loudness || 0,
    exhausted:!!p.exhausted, flashlightOn:!!p.flashlightOn,
    burstCooldown:p.burstCooldown || 0, adrenaline:p.adrenaline || 0,
    stance, seconds:game.seconds || 0,
    inventory:{slots:[...p.inventory.slots],selected:p.inventory.selected},
    mission:o?.mission || selection.mission,
    map:selection.map, monster:game.monster?.kind || selection.monster,
    installed:game.installed || 0, carried:p.fuses || 0, needed:3,
    powered:!!game.world?.powered,
    coop:!!coop, room:coop?.code || '',
    localStatus:'active', spectating:'', team:[], revive:null,
    monsterCue:'',
  };
  if (o?.mission === 'keycard') {
    state.hasCard = !!o.hasCard;
    state.notesFound = o.notesFound || 0;
    try { state.code = o.notes?.some((n) => n.taken) ? o.codeText : ''; } catch { state.code = ''; }
  }
  if (o?.mission === 'radio') {
    state.carryingRadio = !!o.carryingRadio;
    state.radioPlaced = !!o.radioPlaced;
  }
  if (o?.mission === 'rescue' && o.survivor) {
    state.survivorFollowing = !!o.survivor.following;
    state.survivorDistance = Math.hypot(o.survivor.x-p.x,o.survivor.z-p.z);
  }
  state.exitUnlocked = !!o?.exitUnlocked;

  if (coop) {
    state.team = coop.allMemberStates().map((m) => ({
      id:m.id, name:m.name || 'Survivor', self:m.id===coop.playerId,
      status:m.escaped ? 'escaped' : m.downed ? 'downed' : m.locker ? 'hiding' : 'active',
      battery:clamp(m.battery),
      distance:Math.hypot(m.x-p.x,m.z-p.z),
    }));
    state.localStatus = coop.escaped ? 'escaped' : coop.downed ? 'downed' : 'active';
    state.spectating = coop.downed ? (previous.spectating || '') : '';
    state.revive = coop.reviveTarget ? { name:coop.reviveTarget.name, progress:clamp(coop.reviveProgress / 3.2) } : null;
  }
  if (game.monster?.kind === 'still') {
    if (game.monster.pinned > 0) state.monsterCue = 'The Still One is pinned';
    else if (game.monster.watched) state.monsterCue = 'The Still One is being watched';
  }
  return state;
}

/** Call once per animation frame, after game.update(). */
export function syncGame(ui, game, selection, frame = 0) {
  const before = ui.hud.state;
  const next = readGameState(game, selection, before);
  if (frame) next.fps = frame;
  ui.hud.update(next);

  // Notifications for changes; skip the first synchronised frame.
  if (before.coop && next.coop && before.seconds <= next.seconds) {
    for (const m of next.team) {
      const old = before.team.find((p) => p.id === m.id);
      if (old && old.status !== m.status) {
        if (m.status === 'downed') ui.hud.notify(m.name + ' is down', 'Hold ' + ui.settings.label('interact') + ' nearby to revive', 'danger');
        else if (m.status === 'escaped') ui.hud.notify(m.name + ' escaped', '', 'success');
        else if (old.status === 'downed') ui.hud.notify(m.name + ' was revived', '', 'success');
      }
    }
  }
  if (before.seconds > 0 && next.seconds >= before.seconds) {
    const powered = next.mission === 'fuses' ? next.powered : next.exitUnlocked;
    const was = before.mission === 'fuses' ? before.powered : before.exitUnlocked;
    if (powered && !was) ui.hud.notify('The exit is open', 'Get out', 'success');
  }
}

/** Convert any ending, including a host disconnect, into result-screen data. */
export function resultData(ui, game, selection, result) {
  const seconds = result.seconds ?? game.seconds ?? 0;
  const escaped = !!result.escaped;
  const coop = !!result.coop;
  const disconnected = coop && !!result.reason && !game.coop?.active && result.seconds === undefined;
  const pair = result.ending ?? (escaped
    ? ['You got out', 'It took you ' + formatTime(seconds) + '. It is still down there.']
    : (game.monster?.deaths?.[result.reason] ?? DEATHS[result.reason] ?? DEATHS.chase));
  const data = {
    ...ui.hud.state,
    map:selection.map, monster:selection.monster, mission:game.objectives?.mission || selection.mission,
    ...result,
    seconds,
    title:result.title || (disconnected ? 'Session ended' : pair[0]),
    note:result.note ?? (disconnected ? 'The host left or the connection ended.' : pair[1]),
    disconnected,
  };
  if (escaped) {
    const record = ui.recordEscape(data);
    data.best = record.best;
    data.isNewBest = record.isNew;
  } else {
    try {
      const records = JSON.parse(localStorage.getItem('holdStill.ui.records.v1') || '{}');
      data.best = records[ui.bestKey(data)] ?? null;
    } catch { data.best = null; }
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
    if (action === 'pause' || action === 'chat') return;
    stop(e);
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
    if (action.startsWith('slot')) onAction('slot:' + action.slice(4));
    else if (['interact','flashlight','crouch','burst','throw'].includes(action)) onAction(action);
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
export function applyGameSettings(values, { game, renderer, post, audio }) {
  game.camera.fov = values.fov;
  game.camera.updateProjectionMatrix();

  post.uiSettings = values;
  post.resize(window.innerWidth, window.innerHeight);

  if (renderer) {
    const changed = renderer.shadowMap.enabled !== values.shadows;
    renderer.shadowMap.enabled = values.shadows;
    if (changed) {
      game.scene.traverse((object) => {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const m of materials) if (m) m.needsUpdate = true;
      });
    }
  }
  game.player.light.castShadow = values.shadows;
  game.player.uiCameraMotion = values.reducedMotion ? Math.min(values.cameraShake,25) / 100 : values.cameraShake / 100;
  game.player.uiReduceFlashing = values.reduceFlashing;

  audio.uiSettings = values;
  if (audio.ctx) {
    const gain = (param, value) => param.setTargetAtTime(value,audio.ctx.currentTime,.03);
    gain(audio.master.gain, values.muted ? 0 : .85 * values.master / 100);
    if (audio.music) gain(audio.music.gain,values.music/100);
    if (audio.sfx) gain(audio.sfx.gain,values.sfx/100);
    if (audio.ambienceBus) gain(audio.ambienceBus.gain,values.ambience/100);
  }
}
