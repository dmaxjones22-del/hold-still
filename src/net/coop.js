// Co-op session glue: host-authoritative sync, downed/revive, remote players, shared win/lose.
//
// The host's browser runs the world. Other players send where they are (`pose`) and what they want to do (`action`).
// The host checks each request, applies it, and everyone else takes the result from the next snapshot (`state`).
import {
  ADRENALINE_SECONDS, BATTERY_CHARGE, MIRROR_SECONDS, isFlashlight, isInventoryItem, isMissionItem,
} from '../inventory.js';
import { DEPLOYABLE, SELF_USE, THROWABLE } from '../items.js';
import { applySalts, trySelfRevive } from '../salts.js';
import { applySleepNet, sleepNetFields } from '../monsters/anesthetist.js';
import { fillStamina } from '../stamina.js';
import { isNewItem, useNewItemFor } from '../itemUse.js';
import { GRACE_SECONDS } from '../monster.js';
import { applyHitEvent, applyItemStun } from '../monsters/hits.js';
import { playCry } from '../monsters/sounds.js';
import { GAITS } from '../player.js';
import { NetClient } from './client.js';
import { POSE_HZ, REVIVE_RANGE, REVIVE_SECONDS, SNAPSHOT_HZ, roomLink } from './protocol.js';
import { BURST_SEAL_HINT, trySecondWind } from '../perks.js';
import { applyCharmsToPlayer, pickupCharm, resolveCharmSwap, tryLastBreath, trySlipFree } from '../charms.js';
import { charmEquipSlots } from '../progression/unlocks.js';
import { noteRevive } from '../progression/runStats.js';
import { applyRemoteLoadout } from '../progression/apply.js';
import { chapterById } from '../campaign/chapters.js';
import { taintCleanEscape, cleanHungTrophies } from '../trophies.js';
import { setTrophyLod, trophyLodDistance } from '../cosmeticView.js';
import { spectateCameraOffset } from './spectateCam.js';
import { RemotePlayer } from './remotePlayer.js';
import { pairedSurvivorClipForKill } from '../models/coopPairedKills.js';
import { POSSESSED_CLIPS, POSSESS_ATTACK, POSSESS_FRENZY, POSSESS_GRAB, POSSESS_HUNT, POSSESS_RISE, POSSESS_SPEED } from '../models/coopPossessed.js';
import { goreKillsForKind } from '../models/goreMapping.js';
import { GoreKillEffects } from '../models/goreProps.js';
import { resolveCoopVictimClip } from '../models/coopGoreKills.js';
import { pickKillClip } from '../models/killClips.js';
import {
  BLEED_SECONDS, SAVE_STUN_SECONDS, contactTime, downedNoiseRadius, killClipDuration,
  knockKillerBack, reviveDuration, rollKillSave,
} from '../killSave.js';
import { isSignalKind } from '../signals.js';
import { HAND_RANGE, canShareItem } from '../share.js';
import { MIC_MAX_RADIUS, micReport } from '../micNoise.js';
import { readResult, readSnapshot, writeThreatBody } from './snapshot.js';
import {
  applyInfectedSnapshot, beginConversion, dropMissionItems, isConverted, isPatientZeroKill, recordFirstDown,
  seedInfected, snapshotInfected,
} from '../monsters/infected.js';
import { applyContainerSnapshot, containerSnapshot } from '../loot/stock.js';
import { captureKillContext, recapPayload } from '../deathRecap.js';
import { identifyGuess, applyWrongIdentifyPenalty, tickUnknownMode } from '../unknownMode.js';
import { revealUnknownLoot } from '../unknownLoot.js';
import { resolveAnimatedSurvivorClip } from '../models/animatedClips.js';
import {
  clipDurationOf, dequantiseClipTime, killClipShouldRestart, reviveTargetsFromPlayers, survivorClipCatalog, tickClipClock, writeClipState,
} from './animSync.js';

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const round = (value) => Math.round(value * 1000) / 1000;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const REACH = 2.1;
/** Extra reach for a remote player, whose position on the host is a moment old. */
const REACH_SLACK = 1;
/** The loudest noise a player makes with their own feet: a running step. Everything louder has its own action. */
const LOUDEST_STEP = 35;
const NOISE_INTERVAL_MS = 100;
const BURST_INTERVAL_MS = 1000;
/** A revive stops if the helper hasn't been heard from for this long. */
const HOLD_TIMEOUT_MS = 600;
/** How long a client trusts its own guess about its inventory before falling back to the host's. */
const ACTION_TIMEOUT_MS = 1500;
/** A client this far (metres) from where the host has it, for this long, is moved back. */
const DRIFT_METRES = 2.5;
const DRIFT_MS = 1200;
const HOST_QUIET_MS = 2500;
/** Client: above this speed (m/s) the monster is heard running: longer strides, heavier steps. */
const MONSTER_RUN_SPEED = 4;

/** Slow snapshot fields: sent only when changed, and in full on every keyframe. */
const SLOW_FIELDS = [
  'installed', 'powered', 'taken', 'containers', 'activeItems', 'objectives', 'gates', 'wildcard', 'wildcards',
  'extraMains', 'gauntlet', 'banished', 'signals', 'drops', 'mapId', 'mapSeed', 'teamTainted', 'handicap',
  'campaignChapter', 'playMode', 'freePlay', 'unknown', 'identified', 'identifyCorrect', 'lootPhase',
];
/** One-shot lists that belong to the snapshot they came in. */
const EVENT_FIELDS = ['cries', 'hits', 'events'];
const KEYFRAME_MS = 2000;

const ENDED = {
  host_left: ['The host left', 'The session is over.'],
  connection_lost: ['Connection lost', 'Could not get back into the room.'],
  missed_end: ['The round is over', 'It ended while you were reconnecting.'],
};

export class CoopSession {
  constructor({ game, onLobby, onStarted, onEnded, onChat, onError }) {
    this.game = game;
    this.onLobby = onLobby;
    this.onStarted = onStarted;
    this.onEnded = onEnded;
    this.onChat = onChat;
    this.onError = onError;
    this.onNotice = null;
    this.onClosed = null; // the room is gone and no round was running
    this.net = new NetClient();
    this.active = false;
    this.isHost = false;
    this.playerId = null;
    this.players = [];
    this.roster = [];
    this.settings = null;
    this.remotes = new Map();
    this.localName = 'Survivor';
    this._sentPicks = {};
    this._resetRound();
    this._bindNet();
  }

  /** Dead or escaped: watching the others. Downed players still crawl. */
  get out() { return this.dead || this.escaped; }

  _resetRound() {
    this.downed = false;
    this.dead = false;
    this.escaped = false;
    this.resolved = false;
    this.latestState = null;
    this.stateAt = performance.now();
    this.poseSentAt = -Infinity;
    this.stateSentAt = -Infinity;
    this._forceKeyframe = true;
    this._snapBase = null;
    this.spectateIndex = 0;
    this.events = []; // host: messages to go out with the next snapshot
    this.cries = []; // host: the monster's screams and growls to go out with the next snapshot
    this.hits = []; // host: thrown-item / salts hits for guests
    this.revives = new Map(); // host: helper id -> { targetId, startedAt }
    this.reviveTickAt = performance.now();
    this.reviveCandidate = null;
    this.reviveTarget = null;
    this.reviveProgress = 0;
    this.helped = false;
    this.actionSeq = 0; // client: number of the last request sent
    this.actionAt = 0;
    this.driftSince = null;
    this.monsterTarget = null;
    this.wildcardTargets = new Map();
    this.monsterStride = 0; // client: metres it has moved since its last footstep
    this.closeFor = 0;
    this.teamWipeKill = false;
    this._teamWipeReason = 'chase';
    this.lastDownedId = null;
    this.lastKiller = null; // host: what took them, when it was a Stray with a kill of its own
    this.deathRecaps = {};
    this._stagedKill = null;
    this.possess = null;
    this.grab = null;
    this.grabs = new Map();
    this._grabFocus = null;
    this.downCounts = new Map();
    this.bleed = new Map();
    this._bleedPulseAt = 0;
    this._localClip = { name: 'Idle', time: 0, once: false, speed: 1 };
    this._killSeq = 0;
  }

  _bindNet() {
    const { net } = this;
    net.on('welcome', () => { this.playerId = net.playerId; });
    net.on('hello', () => { this.playerId = net.playerId; });
    net.on('lobby', (msg) => this._enterLobby(msg));
    net.on('started', (msg) => this._startRound(msg));
    net.on('resumed', (msg) => {
      this.playerId = msg.playerId;
      const playing = this.game.mode === 'playing' && this.game.coop === this;
      this._enterLobby(msg.lobby);
      if (msg.started && !playing) this._startRound(msg.started);
      else if (playing && !msg.started && !this.isHost) this._endHere('missed_end');
    });
    net.on('reconnecting', () => this.onNotice?.('Connection lost. Reconnecting…'));
    net.on('pose', (msg) => {
      if (!this.isHost || this.game.mode !== 'playing') return;
      this.remotes.get(msg.from)?.acceptPose(msg.pose, this.game.level, performance.now());
    });
    net.on('action', (msg) => {
      if (!this.isHost) return;
      this._hostHandleAction(msg.from, msg.action, msg.data);
    });
    net.on('state', (msg) => {
      if (this.isHost || this.game.mode !== 'playing') return;
      const merged = this._mergeSnapshot(msg.state);
      if (!merged) return;
      this.latestState = readSnapshot(merged);
      this.stateAt = performance.now();
      this.applySnapshot(this.latestState);
    });
    net.on('gameOver', (msg) => {
      // The host already showed the end when it decided the outcome.
      if (this.isHost || this.game.mode === 'over') return;
      this.game.setMode('over');
      const parsed = readResult(msg.result);
      const key = String(this.playerId);
      const mine = parsed.recaps?.[key] ?? parsed.recaps?.[this.playerId] ?? null;
      this.onEnded?.({ ...parsed, recap: mine, coop: true });
    });
    net.on('ended', (msg) => this._closeRoom(msg.reason));
    net.on('needKeyframe', () => {
      if (!this.isHost || this.game.mode !== 'playing') return;
      this._forceKeyframe = true;
      this.net.state(this.nextSnapshot());
    });
    net.on('playerLeft', (msg) => {
      const remote = this.remotes.get(msg.id);
      if (remote) {
        remote.dispose(this.game.scene);
        this.remotes.delete(msg.id);
      }
      this.roster = this.roster.filter((p) => p.id !== msg.id);
      this.onChat?.({ from: 0, name: 'System', text: `${msg.name} disconnected.` });
      this._checkOutcome('chase');
    });
    net.on('chat', (msg) => this.onChat?.(msg));
    net.on('error', (msg) => this.onError?.(msg.message || 'Network error'));
    net.on('left', () => {
      this.active = false;
      this._clearRemotes();
    });
  }

  _enterLobby(msg) {
    this.active = true;
    this.isHost = msg.hostId === this.playerId;
    this.hostId = msg.hostId;
    this.players = msg.players;
    this.settings = { ...msg.settings, teamPerks: msg.settings?.teamPerks ?? [] };
    this.code = msg.code;
    this.invite = roomLink(msg.code);
    this.onLobby?.(msg);
  }

  _startRound(msg) {
    this.isHost = msg.hostId === this.playerId;
    this.hostId = msg.hostId;
    this.settings = msg.settings;
    this.roster = msg.players;
    this.rosterLoadouts = Object.fromEntries((msg.players ?? []).map((p) => [p.id, p.loadout ?? []]));
    this.seed = msg.seed ?? null;
    this._resetRound();
    // Remote avatars need survivor GLBs; onRunStart runs after ensureRunModels loads them.
    this.onStarted?.(msg);
  }

  /** Called by Game once a run has been set up. */
  onRunStart() {
    this._resetRound();
    this._ensureRemotes(this.roster);
    const wind = this.game.perkMods?.secondWind ? 1 : 0;
    this.game.player.secondWindLeft = wind;
    this.game.player.burstSealed = false;
    const loadouts = this.rosterLoadouts ?? {};
    this.roster.forEach(({ id, loadout: rosterLoadout, charmIds }, i) => {
      const { spot, yaw } = this.game.spawnFor(i);
      const remote = this.remotes.get(id);
      remote?.reset(spot, yaw);
      if (remote) {
        remote.secondWindLeft = wind;
        remote.saltsSaveLeft = 1;
        remote.burstSealed = false;
        remote.perkMods = this.game.perkMods;
        remote.charmSlots = charmEquipSlots((charmIds ?? []).length >= 2 ? 15 : 1);
        applyCharmsToPlayer(remote, charmIds ?? []);
        fillStamina(remote);
        const info = this.roster.find((p) => p.id === id);
        remote.applyLook?.({
          cosmetics: info?.cosmetics, charmIds: charmIds ?? [], colors: info?.colors,
          hungTrophies: info?.hungTrophies, profile: { cleanEscapes: info?.cleanEscapes ?? {} },
        });
        applyRemoteLoadout(remote, loadouts[id] ?? rosterLoadout ?? []);
        const slots = this.game.perkMods?.inventorySlots ?? remote.inventory.length;
        while (remote.inventory.length < slots) {
          remote.inventory.push(null);
          remote.charges.push(null);
        }
        const extra = chapterById(this.game.campaignChapter)?.extraItem;
        if (extra) applyRemoteLoadout(remote, [extra]);
        remote.handicapSenseMul = this.game.handicap?.senseMul ?? 1;
      }
    });
  }

  /** Waits for the teammates' cosmetics while the loading screen is still up. */
  async prepareRemotes() {
    const looks = [...this.remotes.values()].map((remote) => remote._lookPromise).filter(Boolean);
    await Promise.allSettled(looks);
  }

  _closeRoom(reason) {
    this.teamWipeKill = false;
    const playing = this.game.mode === 'playing' && this.game.coop === this;
    this.active = false;
    this._clearRemotes();
    if (playing) this._endHere(reason);
    else {
      this.onError?.(ENDED[reason]?.[0] ?? 'Session ended.');
      this.onClosed?.();
    }
  }

  _endHere(reason) {
    const [title, note] = ENDED[reason] ?? ['Session ended', ''];
    this.game.setMode('over');
    this.onEnded?.({ escaped: false, reason, seconds: this.game.seconds, coop: true, title, note });
  }

  connect() {
    this.net.connect();
  }

  hostGame({ name, map, mapSeed, monster, mission, wildcardMax, wildcardChance, campaignChapter, unknown, gauntletParty, playMode, weekly, freePlay, difficulty, gauntlet, daily, dailyDate }) {
    this.localName = name;
    this.connect();
    this.net.send('hello', { name });
    this.net.create({ name, map, mapSeed, monster, mission, wildcardMax, wildcardChance, campaignChapter, unknown, gauntletParty, playMode, weekly, freePlay, difficulty, gauntlet, daily, dailyDate });
  }

  joinGame({ code, name }) {
    this.localName = name;
    this.connect();
    this.net.send('hello', { name });
    this.net.join({ code, name });
  }

  /** Picks up a place in a room that this player held before the page reloaded. */
  resume({ code, token, name }) {
    this.localName = name;
    this.net.resume({ code, token });
  }

  setSettings(settings) {
    if (this.isHost) this.net.setSettings(settings);
  }

  start() {
    if (this.isHost) this.net.start();
  }

  setReady(ready) {
    this.net.send('setReady', { ready: !!ready });
  }

  pickPerk(perkId) {
    this.net.send('pickPerk', { perkId });
  }

  pickCharms(charmIds) {
    this._sendPick('pickCharms', { charmIds: Array.isArray(charmIds) ? charmIds.slice(0, 2) : [] });
  }

  pickCosmetics(cosmetics, colors, hungTrophies, cleanEscapes) {
    this._sendPick('pickCosmetics', {
      cosmetics: cosmetics && typeof cosmetics === 'object' ? cosmetics : {},
      colors: colors && typeof colors === 'object' ? colors : {},
      hungTrophies: cleanHungTrophies(hungTrophies),
      cleanEscapes: cleanEscapes && typeof cleanEscapes === 'object' ? cleanEscapes : {},
    });
  }

  /** The server answers a pick with a new lobby message, and each lobby message re-sends the picks, so only changes go out. */
  _sendPick(type, pick) {
    const key = JSON.stringify([this.code, this.playerId, pick]);
    if (this._sentPicks[type] === key) return;
    this._sentPicks[type] = key;
    this.net.send(type, pick);
  }

  setLoadout(loadout) {
    const next = Array.isArray(loadout) ? loadout.filter(Boolean).slice(0, 2) : [];
    const key = next.join(',');
    if (this._loadoutKey === key) return;
    this._loadoutKey = key;
    this.net.send('setLoadout', { loadout: next });
    this.pendingLoadout = next;
  }

  leave() {
    this.net.leave();
    this.active = false;
    this._clearRemotes();
  }

  chat(text) {
    this.net.chat(text);
  }

  // ---------------------------------------------------------------- players

  /** One RemotePlayer for everyone else in the roster, and none for people who have gone. */
  _ensureRemotes(roster) {
    for (const [id, remote] of this.remotes) {
      if (roster.some((p) => p.id === id)) continue;
      remote.dispose(this.game.scene);
      this.remotes.delete(id);
    }
    for (const info of roster) {
      if (info.id === this.playerId) continue;
      if (this.remotes.has(info.id)) this.remotes.get(info.id).setName(info.name);
      else this.remotes.set(info.id, new RemotePlayer(this.game.scene, info, this.game.level, { roster: this.players }));
    }
  }

  _clearRemotes() {
    for (const remote of this.remotes.values()) remote.dispose(this.game.scene);
    this.remotes.clear();
  }

  livingSurvivors() {
    const grabbed = this._grabbedSet();
    const converted = (id) => isConverted(this.game?.infected, id);
    const remotes = [...this.remotes.values()].filter((remote) => remote.living && !grabbed.has(remote.id) && !converted(remote.id));
    if (this.out || this.downed || grabbed.has(this.playerId) || converted(this.playerId)) return remotes;
    return [this.game.player, ...remotes];
  }

  _grabbedSet() {
    return new Set(this.grabs.keys());
  }

  grabForThreat(threat) {
    for (const grab of this.grabs.values()) {
      if (!grab.saved && grab.killer === threat) return grab;
    }
    return null;
  }

  _setGrab(grab) {
    this.grabs.set(grab.victimId, grab);
    this._grabFocus = grab.victimId;
    this.grab = grab;
  }

  _dropGrab(victimId) {
    this.grabs.delete(victimId);
    if (this.grab?.victimId === victimId) this.grab = null;
    if (this._grabFocus === victimId) this._grabFocus = null;
    if (!this.grab && this.grabs.size) {
      const last = [...this.grabs.values()].at(-1);
      this.grab = last;
      this._grabFocus = last.victimId;
    }
  }

  allMemberStates() {
    const { player, level } = this.game;
    const describe = (who, extra) => ({
      yaw: round(who.yaw),
      pitch: round(who.pitch),
      eye: round(who.eye),
      flashlightOn: who.flashlightOn,
      burst: round(who.burst),
      battery: round(who.battery),
      isStill: who.isStill,
      locker: level.lockers.indexOf(who.locker),
      fuses: who.fuses,
      ...extra,
    });
    const reviving = (id) => {
      const hold = this.revives.get(id);
      const reviveSec = this.reviveSeconds();
      return hold ? { id: hold.targetId, p: round((performance.now() - hold.startedAt) / 1000 / reviveSec) } : null;
    };
    return [
      describe(player, {
        id: this.playerId,
        name: this.localName,
        x: round(player.x),
        z: round(player.z),
        inventory: player.inventory.slots,
        charges: player.inventory.charges,
        selected: player.inventory.selected,
        downed: this.downed,
        dead: this.dead,
        escaped: this.escaped,
        sliding: player.slideFor > 0,
        crouching: player.crouching === true,
        sprinting: !player.crouching && (!!player.sprinting || Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0) > 3.8 || player.adrenaline > 0),
        reviving: reviving(this.playerId),
        helped: this.helped === true,
        checkpointWake: this._checkpointWake?.has(this.playerId) === true,
        ...sleepNetFields(player),
        ...this._clipFields(this._localClip),
      }),
      ...[...this.remotes.values()].map((remote) => describe(remote, {
        id: remote.id,
        name: remote.name,
        x: round(remote.at.x),
        z: round(remote.at.z),
        inventory: remote.inventory,
        charges: remote.charges,
        selected: remote.selected,
        downed: remote.downed,
        dead: remote.dead,
        escaped: remote.escaped,
        sliding: remote.sliding,
        crouching: remote.crouching === true,
        sprinting: remote.sprinting,
        ack: remote.ack,
        reviving: reviving(remote.id),
        helped: remote.helped === true,
        checkpointWake: this._checkpointWake?.has(remote.id) === true,
        ...sleepNetFields(remote),
        ...this._remoteClipFields(remote),
      })),
    ];
  }

  _clipFields(clock) {
    return writeClipState(clock?.name, clock?.time ?? 0, survivorClipCatalog(), { once: !!clock?.once }) ?? {};
  }

  _remoteClipFields(remote) {
    // The host owns who is being revived. A downed guest may still be sending Hurt
    // until the next snapshot tells them they are the target.
    if (!(remote.helped && remote.downed) && Number.isInteger(remote.netClipI)) {
      return { clipI: remote.netClipI, clipT: remote.netClipT ?? 0, clipO: remote.netClipO ?? 0 };
    }
    const clip = resolveAnimatedSurvivorClip(remote);
    return writeClipState(clip.name, remote.avatar?._current?.time ?? 0, survivorClipCatalog(), { once: !!clip.once }) ?? {};
  }

  _localSurvivorState() {
    const { player } = this.game;
    const speed = Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0);
    return {
      sliding: player.slideFor > 0,
      crouching: player.crouching === true,
      downed: this.downed,
      dead: this.dead,
      reviveProgress: this.reviveProgress,
      helped: this.helped === true,
      hidden: !!player.locker,
      holdingBreath: !!player.holdingBreath,
      eye: player.eye,
      selected: player.inventory?.selected,
      inventory: player.inventory?.slots,
      moveSpeed: speed,
      sprinting: !player.crouching && (!!player.sprinting || speed > 3.8 || player.adrenaline > 0),
      x: player.x,
      z: player.z,
    };
  }

  _clipDuration(name) {
    const fromTemplate = clipDurationOf(name);
    if (fromTemplate > 0) return fromTemplate;
    for (const remote of this.remotes.values()) {
      const action = remote.avatar?.actions?.[name];
      const duration = action?.getClip?.()?.duration;
      if (duration > 0) return duration;
    }
    return 0;
  }

  _tickLocalClip(dt) {
    const state = this._localSurvivorState();
    let clip = resolveAnimatedSurvivorClip(state);
    const held = this._localClip?.name;
    // One slow frame at the start of a sprint used to drop Run back to Walk or Idle.
    if ((held === 'Walk' || held === 'Run') && clip.name === 'Idle' && (state.sprinting || state.moveSpeed > 0.15)) {
      clip = { name: held === 'Run' || state.sprinting ? 'Run' : 'Walk', speed: held === 'Run' ? 1 : 1 };
    }
    if (held === 'Run' && clip.name === 'Walk' && state.sprinting) clip = { name: 'Run', speed: 1 };
    this._localClip = tickClipClock(this._localClip, clip, dt, this._clipDuration(clip.name));
  }

  _leaveKillClip(monster) {
    if (!monster) return;
    monster._playKill = false;
    monster._killVictimId = undefined;
    monster._goreKillEntry = null;
    monster.model?.setKillView?.(false, false);
    monster.model?.leaveKillClip?.();
    if (monster.model?.syncAnimation) monster.model.syncAnimation(monster);
    else monster.animate?.(0);
  }

  // ---------------------------------------------------------------- snapshots

  /**
   * Host: the snapshot to send now. Slow world fields (containers, taken items, gates, ...) only go out when they
   * changed since the last snapshot; a full keyframe goes out every KEYFRAME_MS, at the start of a round, and when a
   * guest comes back (needKeyframe). Guests merge deltas onto the last keyframe.
   */
  nextSnapshot() {
    const full = this.buildSnapshot();
    const now = performance.now();
    const d = this._delta ?? (this._delta = { sent: null, keyAt: -Infinity });
    const keyframe = this._forceKeyframe || !d.sent || now - d.keyAt >= KEYFRAME_MS;
    this._forceKeyframe = false;
    const doorControl = this.game.world?.doors;
    delete full.doorChanges;
    if (doorControl?.doors.length) {
      const closed = doorControl.closedList();
      if (keyframe) {
        // Keyframes carry only doors that differ from the default, for guests who join or reconnect.
        if (closed.length) full.doors = closed;
      } else {
        const before = new Set(d.doors ?? []);
        const after = new Set(closed);
        const changes = [];
        for (const i of after) if (!before.has(i)) changes.push([i, 1]);
        for (const i of before) if (!after.has(i)) changes.push([i, doorControl.doors[i]?.lastCause === 'monster' ? 2 : 0]);
        if (changes.length) full.doorChanges = changes;
      }
      d.doors = closed;
    }
    const slow = {};
    for (const field of SLOW_FIELDS) slow[field] = JSON.stringify(full[field] ?? null);
    if (keyframe) {
      d.sent = slow;
      d.keyAt = now;
      return { ...full, kf: 1 };
    }
    const out = { ...full, kf: 0 };
    for (const field of SLOW_FIELDS) {
      if (slow[field] === d.sent[field]) delete out[field];
      else d.sent[field] = slow[field];
    }
    return out;
  }

  /** Guest: rebuilds the full snapshot from a keyframe or a delta. Null until the first keyframe arrives. */
  _mergeSnapshot(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.kf === 0) {
      if (!this._snapBase) {
        // Missed the keyframe (joined or came back just after one): ask the host for a new one, at most once a second.
        const now = performance.now();
        if (!this._keyAskedAt || now - this._keyAskedAt > 1000) {
          this._keyAskedAt = now;
          this.net.action('needKeyframe');
        }
        return null;
      }
      const doors = this.game?.world?.doors;
      if (doors && Array.isArray(raw.doorChanges)) doors.applyDelta(raw.doorChanges);
      const merged = { ...this._snapBase, ...raw };
      delete merged.doorChanges;
      for (const field of EVENT_FIELDS) merged[field] = raw[field] ?? [];
      this._snapBase = { ...merged };
      for (const field of EVENT_FIELDS) this._snapBase[field] = [];
      return merged;
    }
    // A keyframe, or a full snapshot from an older host.
    const doors = this.game?.world?.doors;
    if (doors) doors.applyFull(Array.isArray(raw.doors) ? raw.doors.filter(Number.isInteger) : []);
    this._snapBase = { ...raw };
    for (const field of EVENT_FIELDS) this._snapBase[field] = [];
    return raw;
  }

  /** Host: build a compact world snapshot. It has to stay well under the server's 16 KB message limit. */
  buildSnapshot() {
    const { game } = this;
    const { monster, level } = game;
    const snapshot = {
      seconds: round(game.seconds),
      installed: game.installed,
      powered: !!game.world.powered,
      players: this.allMemberStates(),
      monster: writeThreatBody(monster, level),
      wildcardBodies: (game.wildcards ?? [])
        .filter((m) => m && !m.banished)
        .map((m) => writeThreatBody(m, level)),
      taken: game.world.items.flatMap((item, i) => (item.taken ? [i] : [])),
      containers: containerSnapshot(game.world),
      activeItems: game.activeItems.snapshot(),
      charmsTaken: (game.charmPickups ?? []).filter((charm) => charm.taken).map((charm) => charm.id),
      foundCharms: Object.fromEntries([
        [this.playerId, [...(game.player?.runFoundCharms ?? [])]],
        ...[...this.remotes.values()].map((remote) => [remote.id, [...(remote.runFoundCharms ?? [])]]),
      ]),
      charmIds: Object.fromEntries([
        [this.playerId, [...(game.player?.charmIds ?? [])]],
        ...[...this.remotes.values()].map((remote) => [remote.id, [...(remote.charmIds ?? [])]]),
      ]),
      pendingCharm: Object.fromEntries([
        [this.playerId, game.player?.pendingCharm?.id ?? null],
        ...[...this.remotes.values()].map((remote) => [remote.id, remote.pendingCharm?.id ?? null]),
      ]),
      objectives: game.objectives.snapshot(),
      gates: game.gates?.snapshot(),
      cries: this.cries,
      hits: this.hits,
      events: this.events,
      wildcard: game.wildcardId || null,
      wildcards: [...(game.wildcardIds ?? (game.wildcardId ? [game.wildcardId] : []))].slice(0, 24),
      extraMains: [...(game.extraMainIds ?? [])].slice(0, 8),
      gauntlet: game.gauntletRun ? {
        seed: game.gauntletRun.seed,
        index: game.gauntletRun.index,
        depth: game.gauntletRun.depth,
        weekly: !!game.gauntletRun.weekly,
      } : null,
      banished: [...(game.banished ?? [])].slice(0, 6),
      possess: this.possess,
      infected: this.game.monster?.kind === 'patientzero' ? snapshotInfected(this.game.infected) : null,
      signals: game.signals.snapshot(),
      drops: game.drops.snapshot(),
      mapId: game.level.map?.id ?? 'original',
      mapSeed: game.level.map?.seed ?? this.settings?.mapSeed ?? null,
      teamTainted: !!game.runStats?.teamTainted,
      handicap: game.handicap ?? null,
      campaignChapter: game.campaignChapter || 0,
      playMode: game.playMode || '',
      freePlay: !!game.freePlay,
      unknown: !!game.unknownMode,
      identified: !!game.monsterIdentified,
      identifyCorrect: !!game.identifyCorrect,
      lootPhase: !!game.lootPhase,
    };
    this.cries = [];
    this.hits = [];
    this.events = [];
    return snapshot;
  }

  /** Client: takes the world as the host has it. */
  applySnapshot(state) {
    const { game } = this;
    game.seconds = state.seconds;
    if (state.campaignChapter) game.campaignChapter = state.campaignChapter;
    if (state.playMode) game.playMode = state.playMode;
    if (state.freePlay) game.freePlay = true;
    if (state.handicap) {
      game.handicap = state.handicap;
      if (game.player) game.player.handicapSenseMul = state.handicap.senseMul;
    }
    const nextWild = Array.isArray(state.wildcards)
      ? state.wildcards
      : (state.wildcard ? [state.wildcard] : []);
    const cur = game.wildcardIds ?? (game.wildcardId ? [game.wildcardId] : []);
    const prevExtras = [...(game.extraMainIds ?? [])];
    if (Array.isArray(state.extraMains)) game.extraMainIds = state.extraMains;
    const extrasChanged = (game.extraMainIds ?? []).join() !== prevExtras.join();
    if (nextWild.join() !== cur.join() || extrasChanged) void game.applyWildcardIds(nextWild);
    if (Array.isArray(state.banished)) game.applyBanished(state.banished);
    this._applyThreatBody(game.monster, state.monster, { main: true });
    for (const body of state.wildcardBodies ?? []) {
      const wild = (game.wildcards ?? []).find((m) => m.kind === body.kind);
      if (wild) this._applyThreatBody(wild, body);
    }
    for (const { kind, strength, at } of state.cries) playCry(at ? { ...at, audio: game.audio } : game.monster, kind, strength);
    for (const hit of state.hits ?? []) applyHitEvent(game, hit);
    const taken = new Set(state.taken);
    game.world.items.forEach((item, i) => {
      if (taken.has(i) !== item.taken) game.world.setTaken(item, taken.has(i));
    });
    if (Array.isArray(state.charmsTaken)) {
      const gone = new Set(state.charmsTaken);
      for (const charm of game.charmPickups ?? []) {
        if (!gone.has(charm.id) || charm.taken) continue;
        charm.taken = true;
        if (charm.mesh) charm.mesh.visible = false;
      }
    }
    const mine = String(this.playerId);
    if (state.foundCharms?.[this.playerId] || state.foundCharms?.[mine]) {
      game.player.runFoundCharms = [...(state.foundCharms[this.playerId] ?? state.foundCharms[mine])];
    }
    const nextCharms = state.charmIds?.[this.playerId] ?? state.charmIds?.[mine];
    if (Array.isArray(nextCharms) && nextCharms.join() !== (game.player.charmIds ?? []).join()) {
      applyCharmsToPlayer(game.player, nextCharms);
    }
    const pendingId = state.pendingCharm?.[this.playerId] ?? state.pendingCharm?.[mine];
    if (pendingId) {
      const pickup = (game.charmPickups ?? []).find((charm) => charm.charmId === pendingId && !charm.taken);
      if (pickup) game.player.pendingCharm = { id: pendingId, pickup };
    } else if (game.player.pendingCharm && state.pendingCharm) {
      game.player.pendingCharm = null;
    }
    applyContainerSnapshot(game.world, state.containers);
    game.activeItems.mirror(state.activeItems);
    game.signals.apply(state.signals, game.level);
    game.drops.apply(state.drops);
    if (state.installed !== game.installed) {
      game.installed = state.installed;
      game.world.setInstalledFuses(state.installed);
      game.audio.installFuse(game.world.generator);
    }
    if (state.powered && !game.world.powered) {
      game.world.restorePower();
      game.audio.powerUp(game.objectives.active ? game.world.exit : game.world.generator);
    }
    game.objectives.applySnapshot(state.objectives, this.playerId);
    if (state.unknown) game.unknownMode = true;
    if (state.identified) game.monsterIdentified = true;
    if (state.identifyCorrect) game.identifyCorrect = true;
    if (state.identified && game.unknownMode) {
      game.noteJournalMeet?.(game.monster?.kind);
    }
    if (state.lootPhase && !game.lootPhase) {
      game.lootPhase = true;
      revealUnknownLoot(game);
    }
    game.gates?.applySnapshot(state.gates);
    this._applyPossessSnapshot(state.possess);
    if (state.infected && this.game.infected) applyInfectedSnapshot(this.game.infected, state.infected);
    if (state.teamTainted) taintCleanEscape(game);

    for (const member of state.players) {
      if (member.id === this.playerId) this._applySelf(member);
      else this.remotes.get(member.id)?.applyState(member, game.level.lockers);
    }
    this._applyReviveTargets(state.players);
    for (const event of state.events) {
      if (event.to && event.to !== this.playerId) continue;
      if (event.denied) game.audio.denied();
      if (event.slipFree) {
        game.player.slipFreeFor = 3;
        game.player.exhausted = false;
      }
      game.hud.say(event.text, event.seconds);
    }
  }

  _applyThreatBody(monster, state, { main = false } = {}) {
    const { level } = this.game;
    for (const key of ['state', 'speed', 'anger', 'watched', 'pinned', 'alive', 'faceHeight', 'goal', 'seed', 'ticks', 'delay', 'disguiseName', 'hint', 'bait', 'banishProgress', 'frozen', 'frenzyFor', 'saltsStunFor', 'saltsImmuneFor', 'burnGlow']) {
      if (key in state) monster[key] = state[key];
    }
    if ('infectedN' in state) monster._infectedN = state.infectedN;
    if (state.net) monster.applyNet?.(state.net);
    if ('visible' in state) {
      monster.visible = state.visible !== false;
      if (monster.model?.root) monster.model.root.visible = state.visible !== false;
    }
    if ('stateTime' in state) monster.stateTime = state.stateTime;
    if (state.exposed && typeof monster.model?.setExposed === 'function') monster.model.setExposed();
    monster.inspecting = level.lockers[state.inspecting] ?? null;
    if ('watched' in state && monster.model) monster.model.frozen = state.watched ? 1 : 0;
    if (typeof monster.rebuild === 'function' && 'ticks' in state) monster.rebuild(state.ticks);
    if (state.disguiseName && monster.model?.setDisguise) monster.model.setDisguise({ name: state.disguiseName });
    if (main) this.monsterTarget = state;
    else if (state.kind) this.wildcardTargets.set(state.kind, state);
    if (between(monster, state) > 4) Object.assign(monster, { x: state.x, z: state.z, heading: state.heading });
    if (Number.isInteger(state.clipI)) {
      monster._netClipI = state.clipI;
      monster._netClipT = state.clipT ?? 0;
      monster._netClipO = state.clipO ?? 0;
      monster._netClipSec = dequantiseClipTime(monster._netClipT);
    } else {
      monster._netClipI = undefined;
      monster._netClipSec = undefined;
    }
    const killSeqChanged = Number.isInteger(state.killN) && state.killN !== monster._killSeq;
    if (!Number.isInteger(state.killI) || state.killI < 0) {
      if (monster._playKill || monster._killClipIndex != null) {
        this.disposeRemoteGoreFx();
        monster._playKill = false;
        monster._killClipIndex = undefined;
        monster._killVictimId = undefined;
        monster._goreKillEntry = null;
        monster.model?.setKillView?.(false, false);
        monster.model?.leaveKillClip?.();
        this._stagedKill = null;
        for (const remote of this.remotes.values()) {
          remote._pairedKillClip = null;
          remote.killer = null;
          if (remote.dead) remote._playDeath = true;
          else remote._playDeath = false;
        }
      }
    }
    if (Number.isInteger(state.killI) && state.killI >= 0) {
      const kind = monster.kind ?? 'watcher';
      const goreOn = typeof window !== 'undefined' && window.holdStillUI?.settings?.values?.gore !== false;
      const goreRows = goreKillsForKind(kind, monster.model?.assetKey);
      const goreEntry = goreRows[state.killI] ?? null;
      let killName = monster._killClipName;
      if (monster._killClipIndex !== state.killI || killSeqChanged) {
        const pick = pickKillClip(kind, state.killI, goreOn, monster.model?.actions, monster.model?.assetKey);
        if (pick) {
          const restart = killClipShouldRestart({
            playing: !!monster._playKill,
            currentName: monster._killClipName ?? monster.model?._lastClipName,
            nextName: pick.name,
            clipTime: monster.model?._current?.time ?? 0,
            currentVictim: monster._killVictimId ?? null,
            nextVictim: state.killVictim ?? null,
          });
          monster._killClipIndex = state.killI;
          monster._killSeq = state.killN ?? monster._killSeq;
          monster._killClipName = pick.name;
          monster._goreKillEntry = pick.goreEntry ?? goreEntry;
          killName = pick.name;
          monster._playKill = true;
          monster.model?.setKillView?.(true, pick.showGore);
          if (restart) monster.model?.playClip?.(pick.name, { once: true, fade: 0.05 });
        }
      }
      if (state.killVictim != null) {
        this._stageVictim(monster, state.killVictim, killName ?? monster._killClipName, monster._goreKillEntry ?? goreEntry, goreOn);
      }
    }
  }

  /** Puts a teammate's body into the victim's half of the kill. Once per kill, or the clip and the gore would keep restarting. */
  _stageVictim(monster, victimId, killName, entry, goreOn) {
    const victim = this.remotes.get(victimId);
    const key = `${monster.kind}|${killName}|${victimId}`;
    if (!victim || this._stagedKill === key) return;
    this._stagedKill = key;
    const paired = resolveCoopVictimClip(monster.kind ?? 'watcher', killName, goreOn, entry, pairedSurvivorClipForKill);
    victim._pairedKillClip = paired;
    victim._goreKillClip = goreOn && entry?.survivor_clip === paired;
    victim._playDeath = !paired;
    victim.killer = monster;
    this._syncVictimGoreFx(victim, monster, entry, goreOn);
  }

  /** The one place a co-op kill moves on, for the host and for guests, so that it keeps time with the victim's clip. */
  stepKill(monster, dt) {
    const { root } = monster.model;
    root.position.x = monster.x;
    root.position.z = monster.z;
    if (monster.wildcard || monster.extraMain) root.position.y = this.game.level.standHeightAt(monster.x, monster.z);
    root.rotation.y = monster.heading;
    monster.model.update(dt, { threat: monster, jaw: 1, reach: 1 });
    const killTime = monster.model._current?.time ?? 0;
    this.game._goreKillFx?.update(killTime);
    this.tickRemoteGoreFx(killTime);
  }

  disposeRemoteGoreFx() {
    this._remoteGoreFx?.dispose();
    this._remoteGoreFx = null;
  }

  _syncVictimGoreFx(victim, monster, entry, goreOn) {
    this.disposeRemoteGoreFx();
    if (!goreOn || !entry || !monster.model || victim.id === this.playerId) return;
    const remoteBody = victim.avatar;
    if (!remoteBody?.mesh) return;
    const fx = new GoreKillEffects({
      entry,
      model: monster.model,
      scene: this.game.scene,
      survivorMesh: remoteBody.mesh,
      attachRoot: remoteBody.root,
    });
    this._remoteGoreFx = fx;
    void fx.prepare();
  }

  /** Advance props for a remote victim during co-op kill (host + guests). */
  tickRemoteGoreFx(killTime) {
    this._remoteGoreFx?.update(killTime);
  }

  /** Host: sync kill clip index for spectators (local victim uses first-person path). */
  syncKillClip(index, name, showGore, victimId = null, monster = this.game.monster) {
    if (!this.active || !this.isHost) return;
    monster._killClipIndex = index;
    monster._killClipName = name;
    monster._playKill = true;
    monster._killVictimId = victimId ?? undefined;
    monster.model?.setKillView?.(true, showGore);
  }

  _applySelf(state) {
    const { game } = this;
    const { player, level, audio } = game;
    if (state.dead) {
      this.dead = true;
      this.downed = false;
      player.downed = false;
    } else {
      if (state.downed && !this.downed) this._enterDownedLocal();
      if (!state.downed && this.downed) {
        this._standUp();
        if (between(player, state) > 1) game.wakeAt(state);
      }
      this.downed = state.downed;
      player.downed = !!state.downed;
      this.dead = false;
      if (state.checkpointWake) game.wakeAt(state);
    }
    if (state.escaped && !this.escaped) this._enterEscapedLocal();
    this.escaped = state.escaped;
    this.reviveProgress = state.reviving?.p ?? 0;
    this.helped = state.helped === true && !!state.downed;

    // Until the host has dealt with the last request, its idea of what we carry is older than ours.
    const settled = state.ack >= this.actionSeq || performance.now() - this.actionAt > ACTION_TIMEOUT_MS;
    if (settled) {
      if (state.fuses > player.fuses) {
        audio.pickUpFuse();
        game.hintFuse();
      }
      player.fuses = state.fuses;
      this._applyInventory(state.inventory, state.charges);
      const locker = level.lockers[state.locker] ?? null;
      if (!this.out && locker !== player.locker) {
        const door = locker ?? player.locker;
        door.open = true;
        audio.lockerDoor(door);
        if (locker) player.hideIn(locker);
        else player.leaveLocker();
      }
    }
    // A guest who just used salts stays awake until the host snapshot catches up.
    if ((player.saltsFor ?? 0) > 0 && !player.asleep && state.asleep) {
      /* keep the local wake */
    } else {
      applySleepNet(player, state);
    }
    this._correctDrift(state);
  }

  _applyInventory(slots, charges) {
    const { game } = this;
    const { inventory } = game.player;
    const holdingFlashlight = inventory.holdingFlashlight;
    while (inventory.slots.length < slots.length) {
      inventory.slots.push(null);
      inventory.charges.push(null);
    }
    inventory.charges = [...charges];
    slots.forEach((kind, i) => {
      if (kind === inventory.slots[i] || (kind !== null && !isInventoryItem(kind))) return;
      const empty = inventory.current === null;
      inventory.slots[i] = kind;
      if (kind === null) return;
      if (empty) inventory.select(i);
      game.audio.pickUp();
      game.hintItem(kind);
    });
    if (holdingFlashlight) inventory.select(inventory.flashlightIndex);
  }

  /** The host refuses impossible movement. If that leaves us somewhere else, go to where the host has us. */
  _correctDrift(state) {
    const { player } = this.game;
    const now = performance.now();
    if (this.out || player.locker || between(player, state) < DRIFT_METRES) this.driftSince = null;
    else if (this.driftSince === null) this.driftSince = now;
    else if (now - this.driftSince > DRIFT_MS) {
      player.x = state.x;
      player.z = state.z;
      this.driftSince = null;
    }
  }

  // ---------------------------------------------------------------- requests from this client

  _request(action, data) {
    this.actionSeq++;
    this.actionAt = performance.now();
    this.net.action(action, { ...data, seq: this.actionSeq });
  }

  /** Client: asks the host to do what [E] would do here. Returns true if the host will handle it. */
  interceptInteract(target) {
    if (!this.active || this.isHost || this.out) return false;
    if (!target || target.kind === 'exit') return false;
    if (target.kind === 'minigame' && target.run?.id === 'chimes' && target.run.state.demo?.playing) return true;
    const { world, level } = this.game;
    const item = world.items.indexOf(target);
    if (target.kind === 'roomDoor') this._request('interact', { what: 'roomDoor', index: (this.game.world.doors?.doors.indexOf(target) ?? 0) * 2 + (target.closed ? 0 : 1) });
    else if (item >= 0) this._request('interact', { what: 'item', index: item });
    else if (target.kind === 'drop') this._request('interact', { what: 'drop', index: target.id });
    else if (target.kind === 'charm') this._request('interact', { what: 'charm', id: target.id });
    else if (target.kind === 'container') return false;
    else if (target.kind === 'locker') this._request('interact', { what: 'locker', index: level.lockers.indexOf(target.locker) });
    else this._request('interact', { what: target.kind, index: target.index ?? 0 });
    return true;
  }

  /** Client: the selected item was just used here, so the host has to take it away and make its noise. */
  reportUse(slot, kind) {
    if (this.active && !this.isHost) this._request('use', { slot, kind });
  }

  reportNoise(radius) {
    if (this.active && !this.isHost) this.net.action('noise', { radius });
  }

  /** Returns true if the host will work out what the flashlight burst does. */
  reportBurst() {
    if (!this.active || this.isHost) return false;
    this.net.action('burst');
    return true;
  }

  reportPing(kind) {
    if (this.active && !this.isHost && isSignalKind(kind)) this._request('ping', { kind });
  }

  reportDrop(slot, kind) {
    if (this.active && !this.isHost) this._request('drop', { slot, kind });
  }

  reportHand(to, slot, kind) {
    if (this.active && !this.isHost) this._request('hand', { to, slot, kind });
  }

  reportMic(level) {
    if (!this.active || this.isHost) return;
    const report = micReport(level);
    if (report) this.net.action('mic', report);
  }

  // ---------------------------------------------------------------- host: requests from clients

  _hostHandleAction(fromId, action, data) {
    const remote = this.remotes.get(fromId);
    if (!remote || this.game.mode !== 'playing') return;
    data = data && typeof data === 'object' ? data : {};
    if (action === 'needKeyframe') {
      // A guest that missed the last keyframe (reload, reconnect) asks for a full snapshot.
      this._forceKeyframe = true;
      return;
    }
    if (Number.isInteger(data.seq)) remote.ack = Math.max(remote.ack, data.seq);
    if (!remote.living || this.grabs.has(fromId)) return;
    const now = performance.now();
    if (action === 'interact') this._hostInteract(remote, data);
    else if (action === 'charmSwap') this._hostCharmSwap(remote, data);
    else if (action === 'use') this._hostUse(remote, data);
    else if (action === 'burst') {
      if (remote.burstSealed) {
        this.tell(remote.id, BURST_SEAL_HINT, 3, true);
        return;
      }
      if (remote.hidden || now < remote.burstReadyAt) return;
      remote.burstReadyAt = now + BURST_INTERVAL_MS;
      this.game.squeal(remote.at, remote);
    } else if (action === 'noise') {
      if (!(data.radius > 0) || now < remote.noiseReadyAt) return;
      remote.noiseReadyAt = now + NOISE_INTERVAL_MS;
      // Always from where they stand. Thrown gear is handled by the host in _hostUse.
      this.game.makeNoise(remote.at.x, remote.at.z, Math.min(data.radius, LOUDEST_STEP));
    } else if (action === 'identify') {
      this._hostIdentify(remote, data);
    } else if (action === 'mic') {
      this._hostMic(remote, data, now);
    } else if (action === 'ping') {
      this._hostPing(remote, data, now);
    } else if (action === 'drop') {
      this._hostDrop(remote, data);
    } else if (action === 'hand') {
      this._hostHand(remote, data);
    }
  }

  _hostIdentify(remote, data) {
    if (!this.game.unknownMode || this.game.monsterIdentified) return;
    const result = identifyGuess(this.game, data?.guess);
    if (!result.ok) return;
    if (result.correct) {
      this._sayToAll('Someone named it.', 3);
      this.game.noteJournalMeet?.(this.game.monster?.kind);
    } else {
      applyWrongIdentifyPenalty(this.game, remote);
      this.tell(remote.id, 'Wrong. It heard that.', 3, true);
    }
  }

  reportIdentify(guess) {
    if (!this.active) return;
    if (this.isHost) {
      this.game.tryIdentify(guess);
      return;
    }
    this.net.action('identify', { guess });
  }

  _hostMic(remote, data, now) {
    const report = micReport(data.level);
    if (!report || now < (remote.micReadyAt ?? 0)) return;
    remote.micReadyAt = now + 100;
    if (!(report.level > 0)) return;
    const radius = report.level * MIC_MAX_RADIUS;
    const mul = remote.perkMods?.outgoingNoiseMul ?? 1;
    this.game.makeNoise(remote.at.x, remote.at.z, Math.min(MIC_MAX_RADIUS, radius * mul));
  }

  _hostPing(remote, data, now) {
    if (!isSignalKind(data.kind) || remote.hidden) return;
    if (!this.game.signals.canSend(remote.id, now)) return;
    this.game.signals.markSent(remote.id, now);
    this.game._placeSignal(remote.id, data.kind, {
      x: remote.at.x, z: remote.at.z, yaw: remote.yaw, pitch: remote.pitch, eye: remote.eye,
    }, remote.name);
  }

  _hostDrop(remote, data) {
    if (remote.hidden) return;
    const slot = data.slot;
    if (!Number.isInteger(slot) || remote.inventory[slot] !== data.kind || !canShareItem(data.kind)) return;
    this.game._dropFrom(
      { x: remote.at.x, z: remote.at.z, yaw: remote.yaw, id: remote.id },
      remote,
      slot,
    );
  }

  _hostHand(remote, data) {
    if (remote.hidden) return;
    const slot = data.slot;
    if (!Number.isInteger(slot) || remote.inventory[slot] !== data.kind || !canShareItem(data.kind)) return;
    const targetId = data.to;
    let receiver = null;
    if (targetId === this.playerId) receiver = this.game.player;
    else receiver = this.remotes.get(targetId);
    if (!receiver || receiver.dead || receiver.escaped || receiver.downed) return;
    const at = receiver.at ?? receiver;
    const reach = this.game.level?.gap ? this.game.level.gap(remote.at, at) : between(remote.at, at);
    if (reach > HAND_RANGE + 1) return;
    this.game._handFrom(remote, remote, slot, receiver);
  }

  /** Host queues a compact hit (thrown item / salts cloud) for guests. */
  reportHit(event) {
    if (this.active && this.isHost && event) this.hits.push(event);
  }

  _findTarget({ what, index, id }) {
    const { world, level, objectives } = this.game;
    if (what === 'charm') {
      const key = id ?? index;
      return (this.game.charmPickups ?? []).find((charm) => charm.id === key) ?? null;
    }
    if (!Number.isInteger(index)) return null;
    if (what === 'item') return world.items[index] ?? null;
    if (what === 'drop') return this.game.drops.get(index);
    if (what === 'locker') {
      const locker = level.lockers[index];
      return locker ? { kind: 'locker', locker, x: locker.x, z: locker.z } : null;
    }
    if (what === 'generator') return { kind: 'generator', x: world.generator.x, z: world.generator.z, reach: 2.5 };
    if (what === 'illusion') return this.game.allInteractables().find((thing) => thing.kind === what && thing.index === index) ?? null;
    if (what === 'minigame') return this.game.gates?.findPiece(index) ?? null;
    return objectives.interactables().find((thing) => thing.kind === what && (thing.index ?? 0) === index) ?? null;
  }

  _hostInteract(remote, data) {
    const { game } = this;
    if (data.what === 'roomDoor') {
      if (remote.hidden || !Number.isInteger(data.index) || data.index < 0) return;
      const doors = game.world.doors;
      const door = doors?.doors[Math.floor(data.index / 2)];
      if (!door) return;
      // Encode the requested state so two simultaneous requests cannot undo each other.
      const closed = data.index % 2 === 1;
      if (door.closed === closed) return;
      const at = remote.at;
      if (Math.hypot(at.x - door.x, at.z - door.z) > door.reach + 0.75) return;
      const side = doors.target({ x: at.x, z: at.z, yaw: Math.atan2(-(door.x - at.x), -(door.z - at.z)) });
      if (side !== door) return;
      const changed = doors.use(door, at);
      if (changed) game.makeNoise?.(door.x, door.z, 6);
      return;
    }
    if (remote.hidden) {
      if (data.what === 'leave') this._hostLeaveLocker(remote);
      return;
    }
    const target = this._findTarget(data);
    if (!target || target.taken || game.objectives.hidesFuseThings(target.kind)) return;
    if (target.kind === 'collectorNest' || target.kind === 'puppetPerch' || (target.kind === 'locker' && target.locker?.locked)) return;
    const { at } = remote;
    const gap = target.kind === 'drop' && game.level.gap ? game.level.gap(at, target) : between(at, target);
    if (gap > (target.reach ?? REACH) + REACH_SLACK) return;
    if (target.kind !== 'generator' && !game.level.canSee(at.x, at.z, target.x, target.z)) return;

    // Mission items look like ordinary ones, but the mission decides what taking them means.
    if (isInventoryItem(target.kind) && !game.objectives.things.includes(target)) {
      const free = remote.inventory.indexOf(null);
      if (free < 0) {
        this.tell(remote.id, 'Inventory full. Use an item to free a slot.', 2.5, true);
        return;
      }
      remote.inventory[free] = target.kind;
      remote.charges[free] = null;
      game.take(target, at);
    } else if (target.kind === 'drop') {
      const drop = game.drops.get(target.id);
      if (!drop || drop.taken) return;
      const free = remote.inventory.indexOf(null);
      if (free < 0) {
        this.tell(remote.id, 'Inventory full. Use an item to free a slot.', 2.5, true);
        return;
      }
      remote.inventory[free] = drop.itemKind;
      remote.charges[free] = drop.charges;
      game.drops.take(drop.id);
      game.makeNoise(at.x, at.z, 6);
    } else if (target.kind === 'fuse') {
      remote.fuses++;
      game.take(target, at);
    } else if (target.kind === 'generator') game.fitFuses(remote, at);
    else if (target.kind === 'locker') this._hostHide(remote, target.locker);
    else if (target.kind === 'charm') {
      const result = pickupCharm(game, target, remote);
      if (result && result !== 'pending') this.tell(remote.id, `Charm found: ${target.charmId}`, 3.4);
    }
    else if (target.kind === 'illusion') target.threat.grabFake(target.index, remote);
    else if (target.kind === 'tenantKeys' && target.threat?.takeKeys()) game.hud.say('Keys. Find the marked door.', 3);
    else if (target.kind === 'tenantDoor' && target.threat?.useKeysOnPrison()) game.hud.say('Locked in. The latches open.', 3.5);
    else if (target.kind === 'minigame') {
      // Hold stations (crank, barricade) advance from the guest's held pose instead.
      if (game.gates.holding(target)) return;
      game.gates.interact(target, { x: at.x, z: at.z, id: remote.id });
    }
    else game.objectives.interact(target, { x: at.x, z: at.z, id: remote.id });
  }

  _hostCharmSwap(remote, data) {
    const choice = data?.choice === 'leave' ? 'leave' : data?.choice;
    resolveCharmSwap(remote, choice, this.game);
  }

  reportCharmSwap(choice) {
    if (this.active && !this.isHost) this._request('charmSwap', { choice });
  }

  _hostHide(remote, locker) {
    const { game } = this;
    if (this.lockerTaken(locker)) {
      this.tell(remote.id, 'Someone is already in there.', 2, true);
      return;
    }
    remote.setLocker(game.level.lockers, game.level.lockers.indexOf(locker));
    remote.moveTo(locker.front.x, locker.front.z);
    game.lockerNoise(locker);
  }

  _hostLeaveLocker(remote) {
    const { game } = this;
    const { locker } = remote;
    if (game.monster.isInEarshot(remote)) {
      this.downRemote(remote.id, 'moved');
      return;
    }
    remote.setLocker(game.level.lockers, -1);
    game.lockerNoise(locker);
  }

  _hostUse(remote, { slot, kind }) {
    if (isFlashlight(kind)) return;
    if (!isInventoryItem(kind) || remote.inventory[slot] !== kind) return;
    if (remote.hidden && kind !== 'battery') return;
    this.game.noteItemUse(remote.at);
    if (kind === 'camera') this.game.objectives.handleUse({ ...remote.at, yaw: remote.aim, id: remote.id });
    if (isMissionItem(kind)) return; // never used up from the pocket
    if (isNewItem(kind)) {
      useNewItemFor(this.game, remote, slot, kind);
      return;
    }
    if (SELF_USE.includes(kind)) {
      this._hostSelfUse(remote, kind);
    }
    remote.inventory[slot] = null;
    remote.charges[slot] = null;
    if (kind === 'snare') this.game.activeItems.setSnare({ ...remote.at, yaw: remote.yaw });
    else if (kind === 'bottle' || DEPLOYABLE.includes(kind) || THROWABLE.includes(kind)) {
      this.game.throwFor(remote, kind);
    }
  }

  /** Host: apply a guest's self-use item to that survivor. */
  _hostSelfUse(remote, kind) {
    if (kind === 'battery') {
      const wasDead = (remote.battery ?? 0) === 0;
      remote.chargeBattery(BATTERY_CHARGE);
      if (wasDead && !remote.hidden) remote.flashlightOn = true;
      return;
    }
    if (kind === 'adrenaline') {
      remote.adrenaline = ADRENALINE_SECONDS * (remote.perkMods?.stimDurationMul ?? 1);
      fillStamina(remote);
      remote.exhausted = false;
      remote.lungs = 1;
      return;
    }
    if (kind === 'salts') {
      applySalts(remote, this.game);
      return;
    }
    if (kind === 'mirror') remote.mirrorFor = MIRROR_SECONDS;
  }

  lockerTaken(locker) {
    if (!this.out && this.game.player.locker === locker) return true;
    return [...this.remotes.values()].some((remote) => remote.locker === locker);
  }

  /** Host: a monster just cried out here, and the others should hear it too. `at` is for one that isn't the main monster. */
  passOnCry(kind, strength, at = null) {
    if (this.active && this.isHost) this.cries.push({ kind, strength, at: at ? { x: round(at.x), z: round(at.z) } : undefined });
  }

  /** Host: shows a line to one player. */
  tell(to, text, seconds, denied = false) {
    this.events.push({ to, text, seconds, denied });
  }

  /** Host: shows a line to everyone else. */
  tellAll(text, seconds) {
    if (this.active && this.isHost) this.events.push({ text, seconds });
  }

  _sayToAll(text, seconds) {
    this.game.hud.say(text, seconds);
    this.tellAll(text, seconds);
  }

  // ---------------------------------------------------------------- downed, revived, escaped

  /** Called from Game when the local player would be caught. */
  reviveSeconds(targetId = this.reviveTarget?.id) {
    const mul = this.game.perkMods?.reviveSpeedMul ?? 1;
    const downs = Math.max(0, (this.downCounts.get(targetId) ?? 1) - 1);
    const base = this.game.handicap?.reviveSeconds ?? REVIVE_SECONDS;
    return reviveDuration(base, downs, mul);
  }

  onLocalCaught(reason, by = null) {
    taintCleanEscape(this.game);
    if (!this.active) return false;
    if (!this.isHost || this.out) return true;
    if (this.grabs.has(this.playerId)) return true;
    if (trySecondWind(this.game)) return true;
    if (tryLastBreath(this.game.player, this.game)) return true;
    if (trySelfRevive(this.game, this.game.player)) return true;
    if (trySlipFree(this.game.player, this.game)) return true;
    if (reason === 'survivor') {
      const [title, note] = this.game.objectives.ending(false, reason);
      this._finish({ escaped: false, reason, title, note });
      return true;
    }
    if (this.downed) {
      this._markDead(this.playerId, reason, by);
      return true;
    }
    this._recordDeathRecap(this.playerId, reason, by, this.game.player);
    this._beginKillGrab(this.playerId, reason, by);
    return true;
  }

  /** Host marks a remote as downed when the monster catches them. */
  downRemote(id, reason, by = null) {
    taintCleanEscape(this.game);
    const remote = this.remotes.get(id);
    if (!remote || remote.dead || remote.escaped || this.game.objectives.protects(remote.at)) return;
    if (this.grabs.has(id)) return;
    if (remote.downed) {
      this._markDead(id, reason, by);
      return;
    }
    if (!remote.living) return;
    if (trySecondWind(this.game, remote)) {
      this._sayToAll(`${remote.name} got up — Second Wind. They limp now.`, 3.5);
      return;
    }
    if (tryLastBreath(remote, this.game)) {
      this._sayToAll(`${remote.name}: The Last Breath — it missed.`, 3.5);
      return;
    }
    if (trySelfRevive(this.game, remote)) {
      this._sayToAll(`${remote.name} forced themselves up with smelling salts.`, 3.2);
      this.events.push({ to: id, text: 'Smelling salts — you force yourself up.', seconds: 3.2 });
      return;
    }
    if (trySlipFree(remote, this.game)) {
      this._sayToAll(`${remote.name} slipped free.`, 3.5);
      this.events.push({ to: id, text: 'Slip Free — you break loose. Sprint for 3 seconds.', seconds: 3.4, slipFree: true });
      return;
    }
    if (remote.locker) {
      this.game.lockerNoise(remote.locker);
      remote.setLocker(this.game.level.lockers, -1);
    }
    this._recordDeathRecap(id, reason, by, remote);
    this._beginKillGrab(id, reason, by);
  }

  _recordDeathRecap(id, reason, by, victim) {
    const ctx = captureKillContext(this.game, { reason, by: by ?? this.game.monster, victim });
    this.deathRecaps[id] = recapPayload(ctx);
    this.game.noteJournalDeath?.(by?.kind ?? this.game.monster?.kind, reason);
  }

  _beginKillGrab(victimId, reason, by = null) {
    if (this.grabs.has(victimId)) return;
    const { game } = this;
    const monster = by && !by.banished ? by : game.monster;
    const kind = monster.kind ?? 'watcher';
    const goreOn = typeof window !== 'undefined' && window.holdStillUI?.settings?.values?.gore !== false;
    const pick = pickKillClip(kind, monster._killClipIndex, goreOn, monster.model?.actions);
    const name = pick?.name ?? monster._killClipName ?? 'kill';
    if (pick) {
      monster._killClipIndex = pick.index;
      monster._killClipName = pick.name;
      monster._goreKillEntry = pick.goreEntry ?? null;
    }
    monster._playKill = true;
    monster._killVictimId = victimId;
    monster._killSeq = (monster._killSeq ?? 0) + 1;
    this._killSeq = monster._killSeq;
    monster.model?.setKillView?.(true, !!pick?.showGore);
    if (name) monster.model?.playClip?.(name, { once: true, fade: 0.08, restart: true });
    const duration = killClipDuration(monster);
    const clipName = monster._killClipName ?? name;
    const at = this._victimPlace(victimId);
    if (at) monster.heading = Math.atan2(at.x - monster.x, at.z - monster.z);
    this.lastKiller = monster;
    this._setGrab({
      victimId,
      reason: reason || 'chase',
      t: 0,
      duration,
      clipName,
      contact: contactTime(clipName, duration),
      saved: false,
      stray: !!monster.wildcard,
      killer: monster,
    });
    this._lockVictim(victimId, true);
    if (victimId !== this.playerId) {
      this._stageVictim(monster, victimId, clipName, monster._goreKillEntry, goreOn);
    }
    this.syncKillClip(monster._killClipIndex ?? 0, clipName, !!pick?.showGore, victimId, monster);
    this.net.state(this.nextSnapshot());
    this._sayToAll('It has someone.', 2.2);
  }

  _lockVictim(id, on) {
    if (id === this.playerId) {
      const { player } = this.game;
      player.heldFor = on ? 99 : 0;
      player.velocity = { x: 0, z: 0 };
      if (on && player.locker) {
        player.locker.open = true;
        player.leaveLocker();
      }
      return;
    }
    const remote = this.remotes.get(id);
    if (remote) remote.flashlightOn = on ? false : remote.flashlightOn;
  }

  _victimPlace(id) {
    if (id === this.playerId) return this.game.player;
    return this.remotes.get(id)?.at ?? null;
  }

  tryKillSaveHit(threat, kind, rng = Math.random) {
    const grab = this.grabForThreat(threat) ?? this.grab;
    if (!this.isHost || !grab || grab.saved || grab.killer !== threat) return false;
    const result = rollKillSave({
      kind,
      elapsed: grab.t,
      duration: grab.duration,
      clipName: grab.clipName,
      contact: grab.contact,
      stray: grab.stray,
      alreadySaved: grab.saved,
      rng,
    });
    if (!result.ok) return false;
    this._applyKillSave(result.tier, grab);
    return true;
  }

  _applyKillSave(tier, grab = this.grab) {
    if (!grab || grab.saved) return;
    grab.saved = true;
    const monster = grab.killer ?? this.lastKiller;
    const victimId = grab.victimId;
    const at = this._victimPlace(victimId);
    this._stopKillVisuals(monster, victimId);
    if (monster && at) {
      knockKillerBack(monster, at);
      const cell = this.game.level.nearestFloor?.(monster.x, monster.z);
      if (cell) { monster.x = cell.x; monster.z = cell.z; }
      applyItemStun(monster, SAVE_STUN_SECONDS);
    }
    this._lockVictim(victimId, false);
    this._dropGrab(victimId);
    if (tier === 'downed') this._putDowned(victimId, grab.reason, monster);
    else this._freeVictim(victimId);
  }

  _stopKillVisuals(monster, victimId = null) {
    if (!monster) return;
    const other = [...this.grabs.values()].some((g) => g.killer === monster && g.victimId !== victimId);
    if (!other) {
      this._leaveKillClip(monster);
      this.game._disposeGoreKillFx?.();
      this.disposeRemoteGoreFx();
    }
    this._stagedKill = null;
    for (const remote of this.remotes.values()) {
      if (victimId != null && remote.id !== victimId) continue;
      remote._pairedKillClip = null;
      remote._playDeath = false;
      remote.killer = null;
    }
  }

  _freeVictim(id) {
    this._sayToAll(id === this.playerId ? `${this.localName} broke free.` : `${this.remotes.get(id)?.name ?? 'They'} broke free.`, 3);
    if (id === this.playerId) {
      this.game.player.fidget = 0;
      this.game.hud.say('It missed — you are free.', 3);
    }
  }

  _putDowned(id, reason, by) {
    const n = (this.downCounts.get(id) ?? 0) + 1;
    this.downCounts.set(id, n);
    this.bleed.set(id, 0);
    this.lastDownedId = id;
    this.lastKiller = by;
    if (this.game.infected) recordFirstDown(this.game.infected, id, by?.kind ?? this.game.monster?.kind);
    if (id === this.playerId) {
      this.downed = true;
      this.game.player.downed = true;
      this._enterDownedLocal();
      this.tellAll(`${this.localName} is down.`, 3);
    } else {
      const remote = this.remotes.get(id);
      if (!remote) return;
      remote.downed = true;
      remote.flashlightOn = false;
      this._sayToAll(`${remote.name} is down.`, 3);
    }
    const at = this._victimPlace(id);
    if (at) this.game.makeNoise(at.x, at.z, downedNoiseRadius(n));
    this._checkOutcome(reason);
  }

  _markDead(id, reason, by = null, { possess = true } = {}) {
    this.lastDownedId = id;
    this.lastKiller = by;
    if (!this.deathRecaps[id]) {
      const victim = id === this.playerId ? this.game.player : this.remotes.get(id);
      this._recordDeathRecap(id, reason, by, victim);
    }
    this.bleed.delete(id);
    if (this.grabs.has(id)) {
      const killer = this.grabs.get(id).killer ?? this.lastKiller;
      // A team wipe that starts on this death should finish the kill already playing.
      if (this._skipWipeKill || !this._teamWipePending(id)) this._stopKillVisuals(killer, id);
      this._dropGrab(id);
      this._lockVictim(id, false);
    }
    if (id === this.playerId) {
      this.dead = true;
      this.downed = false;
      this.game.player.downed = false;
      this.game.hud.say('You are gone.', 3);
      this.tellAll(`${this.localName} is gone.`, 3);
    } else {
      const remote = this.remotes.get(id);
      if (remote) {
        remote.dead = true;
        remote.downed = false;
        remote._playDeath = true;
        this._sayToAll(`${remote.name} is gone.`, 3);
      }
    }
    this._checkOutcome(reason);
    if (possess && this.active && this.game.mode === 'playing' && by?.kind === 'wraith') {
      this._beginWraithPossess(id, by, { afterKill: true });
    }
    this._beginPatientZeroConversion(id, by);
  }

  _firstDowner(id) {
    const kind = this.game.infected?.firstDownedBy?.[id] ?? this.game.infected?.firstDownedBy?.[String(id)];
    if (!kind) return this.lastKiller;
    return this.game.threats().find((threat) => threat.kind === kind) ?? { kind };
  }

  _beginPatientZeroConversion(id, by) {
    if (!this.active || this.game.mode !== 'playing') return;
    if (this.game.monster?.kind !== 'patientzero' || !this.game.infected) return;
    if (!isPatientZeroKill(by, this.game.infected, id) && !isPatientZeroKill(this._firstDowner(id), this.game.infected, id)) return;
    const at = this._victimPlace(id);
    if (!at) return;
    beginConversion(this.game.infected, { id, x: at.x, z: at.z });
    const who = id === this.playerId ? this.game.player : this.remotes.get(id);
    dropMissionItems(this.game, who, at);
  }

  _tickGrab(dt) {
    if (!this.isHost || !this.grabs.size) return;
    const seenKillers = new Set();
    for (const grab of [...this.grabs.values()]) {
      const monster = grab.killer ?? this.lastKiller;
      if (!monster) {
        this._dropGrab(grab.victimId);
        continue;
      }
      grab.t += dt;
      if (!seenKillers.has(monster)) {
        seenKillers.add(monster);
        this.stepKill(monster, dt);
      }
      if (grab.saved) continue;
      const clipDone = grab === this.grab ? monster.model?.killClipFinished?.() : grab.t >= grab.duration;
      if (grab.t < grab.duration && !clipDone) continue;
      this._skipWipeKill = true;
      this._markDead(grab.victimId, grab.reason, monster);
    }
  }

  _tickBleed(dt) {
    if (!this.isHost) return;
    const pulse = [];
    for (const [id, t] of this.bleed) {
      const next = t + dt;
      this.bleed.set(id, next);
      if (Math.floor(next / 4) !== Math.floor(t / 4)) pulse.push(id);
      if (next >= BLEED_SECONDS) this._markDead(id, 'bleed', this._firstDowner(id));
    }
    for (const id of pulse) {
      const at = this._victimPlace(id);
      const n = this.downCounts.get(id) ?? 1;
      if (at) this.game.makeNoise(at.x, at.z, downedNoiseRadius(n));
    }
  }

  _enterDownedLocal() {
    const { player, audio, hud } = this.game;
    if (player.locker) {
      player.locker.open = true;
      player.leaveLocker();
    }
    player.velocity = { x: 0, z: 0 };
    player.downed = true;
    audio.caught();
    hud.say('You are down. Crawl. A teammate can revive you — hold [E].', 5);
  }

  _standUp() {
    const { player, hud } = this.game;
    player.fidget = 0;
    player.crouching = false;
    player.downed = false;
    hud.say('You are back up.', 3);
  }

  _enterEscapedLocal() {
    this.game.audio.escaped();
    this.game.hud.say('You reached the exit. Waiting for the rest of the team…', 5);
  }

  markEscaped(id = this.playerId) {
    if (!this.isHost) return; // the host sees us at the exit and says so in its next snapshot
    if (id === this.playerId) {
      if (!this.escaped) this._enterEscapedLocal();
      this.escaped = true;
      this.tellAll(`${this.localName} got out.`, 3);
    } else {
      const remote = this.remotes.get(id);
      if (!remote) return;
      remote.escaped = true;
      this._sayToAll(`${remote.name} got out.`, 3);
    }
    this._checkOutcome();
  }

  /** True when this death leaves nobody standing and the round will play a team-wipe kill. */
  _teamWipePending(deadId) {
    if (!this.isHost || !this.active || this.game.mode !== 'playing') return false;
    const members = [
      { id: this.playerId, downed: this.downed, dead: this.dead || deadId === this.playerId, escaped: this.escaped },
      ...[...this.remotes.values()].map((remote) => ({
        id: remote.id,
        downed: remote.downed,
        dead: remote.dead || deadId === remote.id,
        escaped: remote.escaped,
      })),
    ];
    if (members.some((p) => !p.downed && !p.dead && !p.escaped)) return false;
    if (members.some((p) => p.escaped)) return false;
    // recover() spends the checkpoint, so only look at whether one is still waiting.
    if (this.game.objectives?.extra?.checkpoint) return false;
    return true;
  }

  /** Host: ends the round once nobody is left standing inside. One person out is a win for the team. */
  _checkOutcome(reason) {
    if (!this.isHost || !this.active || this.game.mode !== 'playing') return;
    const members = [
      { downed: this.downed, dead: this.dead, escaped: this.escaped },
      ...this.remotes.values(),
    ];
    if (this.grabs.size) return;
    if (members.some((p) => !p.downed && !p.dead && !p.escaped)) return;
    if (members.some((p) => p.escaped)) {
      const [title, note] = this.game.objectives.extra?.ending(this.game.objectives) ?? ['You got out', `The team escaped in ${clock(this.game.seconds)}.`];
      this._finish({ escaped: true, title, note });
    } else {
      const spot = this.game.objectives.recover();
      if (spot) {
        this._wakeEveryone(spot);
        return;
      }
      if (this.possess?.phase === 'kill' && !this.livingSurvivors().length) {
        this.teamWipeKill = true;
        this._teamWipeReason = reason || 'chase';
        this.possess = null;
        return;
      }
      if (this.possess) return;
      if (!this._skipWipeKill && this._beginTeamWipeKill(reason || 'chase')) return;
      this._skipWipeKill = false;
      this._finish({ escaped: false, reason: reason || 'chase', title: 'No one made it', note: 'Everyone was caught. It is still down there.' });
    }
  }

  /** Host: play a synced gore kill on the last downed survivor before results. */
  _beginTeamWipeKill(reason) {
    if (this.teamWipeKill || this.resolved) return false;
    const { game } = this;
    const monster = this.lastKiller && !this.lastKiller.banished ? this.lastKiller : game.monster;
    const kind = monster.kind ?? 'watcher';
    const goreOn = typeof window !== 'undefined' && window.holdStillUI?.settings?.values?.gore !== false;
    const pick = pickKillClip(kind, monster._killClipIndex, goreOn, monster.model?.actions, monster.model?.assetKey);
    if (!pick?.name) return false;
    const victimId = this.lastDownedId ?? this.playerId;
    this.teamWipeKill = true;
    this._wipeT = 0;
    this.lastKiller = monster;
    this._teamWipeReason = reason;
    const continuing = !killClipShouldRestart({
      playing: !!monster._playKill,
      currentName: monster._killClipName ?? monster.model?._lastClipName,
      nextName: pick.name,
      clipTime: monster.model?._current?.time ?? 0,
      currentVictim: monster._killVictimId ?? null,
      nextVictim: victimId,
    });
    monster._killClipIndex = pick.index;
    monster._killClipName = pick.name;
    monster._goreKillEntry = pick.goreEntry ?? null;
    monster._playKill = true;
    if (!continuing) monster._killSeq = (monster._killSeq ?? 0) + 1;
    monster.model?.setKillView?.(true, pick.showGore);
    if (!continuing) monster.model?.playClip?.(pick.name, { once: true, fade: 0.08, restart: true });
    monster._killVictimId = victimId;
    const at = this.remotes.get(victimId) ?? game.player;
    monster.heading = Math.atan2(at.x - monster.x, at.z - monster.z);
    game._disposeGoreKillFx?.();
    this._stageVictim(monster, victimId, pick.name, pick.goreEntry, goreOn);
    if (pick.showGore && pick.goreEntry && !this.remotes.has(victimId)) {
      const fx = new GoreKillEffects({
        entry: pick.goreEntry, model: monster.model, scene: game.scene, camera: game.camera, fpsKill: false,
      });
      game._goreKillFx = fx;
      void fx.prepare();
    }
    this.syncKillClip(pick.index, pick.name, pick.showGore, victimId, monster);
    this.net.state(this.nextSnapshot());
    return true;
  }

  _tickTeamWipeKill(dt) {
    if (!this.teamWipeKill || !this.isHost) return;
    const { game, lastKiller: monster } = this;
    const { model } = monster;
    this.stepKill(monster, dt);
    this._wipeT = (this._wipeT ?? 0) + dt;
    const clipDone = typeof model?.killClipFinished !== 'function' || model.killClipFinished();
    const cap = Math.max(6, killClipDuration(monster) + 0.5);
    if (!clipDone && this._wipeT < cap) return;
    this.teamWipeKill = false;
    game._disposeGoreKillFx?.();
    this._leaveKillClip(monster);
    this._finish({
      escaped: false,
      reason: this._teamWipeReason || 'chase',
      title: 'No one made it',
      note: 'Everyone was caught. It is still down there.',
    });
  }

  stageInterrogateVictim(monster, prey) {
    const clip = pairedSurvivorClipForKill('inquisitor', 'Interrogate');
    if (!clip) return;
    const id = prey.id ?? this.playerId;
    const victim = this.remotes.get(id);
    if (!victim) return;
    victim._pairedKillClip = clip;
    victim._pairedKillLoop = true;
    victim.killer = monster;
  }

  _clearInterrogateVictim() {
    const monster = this.game.monster;
    if (monster?.kind === 'inquisitor' && monster.state === 'interrogate') return;
    for (const remote of this.remotes.values()) {
      if (!remote._pairedKillLoop) continue;
      remote._pairedKillClip = null;
      remote._pairedKillLoop = false;
    }
  }

  _possessBody() {
    if (!this.possess) return null;
    if (this.possess.id === this.playerId) return this.game.player;
    return this.remotes.get(this.possess.id) ?? null;
  }

  _beginWraithPossess(victimId, monster, { afterKill = false } = {}) {
    if (this.possess || this.teamWipeKill || this.resolved) return false;
    if (!this.livingSurvivors().length) return false;
    const at = this.remotes.get(victimId) ?? this.game.player;
    this.lastKiller = monster;
    if (afterKill || monster.model?.killClipFinished?.()) {
      this._leaveKillClip(monster);
      monster.possessHidden = true;
      monster.visible = false;
      if (monster.model?.root) monster.model.root.visible = false;
      const victim = this.remotes.get(victimId);
      if (victim) {
        victim._pairedKillClip = null;
        victim._possessedClip = POSSESSED_CLIPS.rise;
        victim.downed = true;
      }
      this.possess = { id: victimId, phase: 'rise', t: 0, x: at.x, z: at.z, yaw: monster.heading };
      return true;
    }
    const goreOn = typeof window !== 'undefined' && window.holdStillUI?.settings?.values?.gore !== false;
    const pick = pickKillClip('wraith', monster._killClipIndex, goreOn, monster.model?.actions);
    if (!pick?.name) return false;
    this.possess = {
      id: victimId, phase: 'kill', t: 0, x: at.x, z: at.z, yaw: monster.heading,
    };
    monster._killClipIndex = pick.index;
    monster._killClipName = pick.name;
    monster._goreKillEntry = pick.goreEntry ?? null;
    monster._playKill = true;
    monster._killSeq = (monster._killSeq ?? 0) + 1;
    monster.model?.setKillView?.(true, pick.showGore);
    monster.model?.playClip?.(pick.name, { once: true, fade: 0.08, restart: true });
    monster._killVictimId = victimId;
    monster.heading = Math.atan2(at.x - monster.x, at.z - monster.z);
    this._stageVictim(monster, victimId, pick.name, pick.goreEntry, goreOn);
    this.syncKillClip(pick.index, pick.name, pick.showGore, victimId, monster);
    return true;
  }

  _tickPossess(dt) {
    if (!this.possess || !this.isHost) return;
    const { game } = this;
    const monster = this.lastKiller?.kind === 'wraith' ? this.lastKiller : game.monster;
    const body = this._possessBody();
    if (!body) {
      this.possess = null;
      return;
    }
    if (this.possess.id === this.playerId) {
      this.downed = true;
      this.game.player.downed = true;
    } else body.downed = true;
    if (this.possess.phase === 'kill') {
      this.stepKill(monster, dt);
      if (!monster.model?.killClipFinished?.()) return;
      this._leaveKillClip(monster);
      monster.possessHidden = true;
      monster.visible = false;
      if (monster.model?.root) monster.model.root.visible = false;
      const victim = this.remotes.get(this.possess.id);
      if (victim) {
        victim._pairedKillClip = null;
        victim._possessedClip = POSSESSED_CLIPS.rise;
      }
      this.possess.phase = 'rise';
      this.possess.t = 0;
      return;
    }
    if (this.possess.phase === 'rise') {
      this.possess.t += dt;
      if (this.possess.t < POSSESS_RISE) return;
      const victim = this.remotes.get(this.possess.id);
      if (victim) victim._possessedClip = POSSESSED_CLIPS.walk;
      this.possess.phase = 'hunt';
      this.possess.t = 0;
      return;
    }
    if (this.possess.phase === 'attack') {
      this.possess.t += dt;
      if (this.possess.t < POSSESS_ATTACK) return;
      if (this.livingSurvivors().length) {
        const victim = this.remotes.get(this.possess.id);
        if (victim) victim._possessedClip = POSSESSED_CLIPS.walk;
        this.possess.phase = 'hunt';
        return;
      }
      this.possess = null;
      this._finish({
        escaped: false, reason: 'chase', title: 'No one made it',
        note: 'It took them, then wore the body.',
      });
      return;
    }
    if (this.possess.phase === 'hunt') {
      this.possess.t += dt;
      const party = this.livingSurvivors();
      const [near] = [...party].sort((a, b) => between(body, a) - between(body, b));
      if (near) {
        const dx = near.x - body.x;
        const dz = near.z - body.z;
        const dist = Math.hypot(dx, dz) || 1;
        const nx = body.x + (dx / dist) * POSSESS_SPEED * dt;
        const nz = body.z + (dz / dist) * POSSESS_SPEED * dt;
        if (game.level.cellAt(nx, nz) && !game.level.isInsideSolid(nx, nz)) {
          if (typeof body.moveTo === 'function') body.moveTo(nx, nz);
          else { body.x = nx; body.z = nz; }
        }
        body.yaw = Math.atan2(dx, dz);
        if (body._tyaw != null) body._tyaw = body.yaw;
        this.possess.x = body.x;
        this.possess.z = body.z;
        this.possess.yaw = body.yaw;
        if (dist < POSSESS_GRAB) {
          const victim = this.remotes.get(this.possess.id);
          if (victim) victim._possessedClip = POSSESSED_CLIPS.attack;
          this.possess.phase = 'attack';
          this.possess.t = 0;
          if (near === game.player) this.onLocalCaught('chase', monster);
          else this.downRemote(near.id, 'chase', monster);
          return;
        }
      }
      if (this.possess.t < POSSESS_HUNT) return;
      const victim = this.remotes.get(this.possess.id);
      if (victim) victim._possessedClip = null;
      monster.possessHidden = false;
      monster.visible = true;
      if (monster.model?.root) monster.model.root.visible = true;
      monster.frenzyFor = POSSESS_FRENZY;
      monster.x = this.possess.x;
      monster.z = this.possess.z;
      this.possess = null;
    }
  }

  _applyPossessSnapshot(possess) {
    this.possess = possess && possess.phase ? possess : null;
    const wraith = this.game.monster.kind === 'wraith' ? this.game.monster : null;
    const hide = this.possess && this.possess.phase !== 'kill';
    if (wraith) {
      wraith.possessHidden = !!hide;
      wraith.visible = !hide;
      if (wraith.model?.root) wraith.model.root.visible = !hide;
    }
    for (const remote of this.remotes.values()) {
      if (!this.possess || remote.id !== this.possess.id) {
        if (remote._possessedClip) remote._possessedClip = null;
        continue;
      }
      if (typeof remote.moveTo === 'function') remote.moveTo(this.possess.x, this.possess.z);
      else {
        remote.x = this.possess.x;
        remote.z = this.possess.z;
      }
      remote.yaw = this.possess.yaw;
      if (remote._tyaw != null) remote._tyaw = this.possess.yaw;
      remote._possessedClip = {
        rise: POSSESSED_CLIPS.rise,
        hunt: POSSESSED_CLIPS.walk,
        attack: POSSESSED_CLIPS.attack,
      }[this.possess.phase] ?? null;
      remote.downed = true;
    }
  }

  /** Host: the whole team was down, and the mission has them start again here. */
  _wakeEveryone(spot) {
    this.revives.clear();
    this.downed = false;
    this.dead = false;
    this.bleed.clear();
    this._standUp();
    this.game.wakeAt(spot);
    this._checkpointWake = new Set([this.playerId, ...this.remotes.keys()]);
    for (const remote of this.remotes.values()) {
      remote.downed = false;
      remote.dead = false;
      remote.moveTo(spot.x, spot.z, { holdPose: true });
    }

    if (this.game.monster?.kind === 'patientzero') {
      seedInfected(this.game.infected, this.game.level, { coop: true, seed: (this.seed ?? 1) ^ 0xC0C0 });
    }
    this.net.state(this.nextSnapshot());
    this._checkpointWake = null;
  }

  _checkTeamWipe(reason) {
    this._checkOutcome(reason);
  }

  _finish(outcome) {
    if (this.resolved) return;
    this.teamWipeKill = false;
    this.resolved = true;
    const recaps = {};
    for (const [id, recap] of Object.entries(this.deathRecaps)) {
      const n = Number(id);
      const dead = n === this.playerId ? this.dead : !!this.remotes.get(n)?.dead;
      if (dead && recap) recaps[id] = recap;
    }
    const localRecap = recaps[this.playerId] ?? recaps[String(this.playerId)] ?? null;
    const result = {
      ...outcome,
      seconds: this.game.seconds,
      coop: true,
      teamTainted: !!this.game.runStats?.teamTainted,
      recap: localRecap,
      recaps,
      identifiedUnknown: !!(this.game.unknownMode && this.game.identifyCorrect),
      unknown: !!this.game.unknownMode,
    };
    this.game.setMode('over');
    this.net.state(this.nextSnapshot()); // so the others' end screens show who got out
    this.net.gameOver(result);
    this.onEnded?.(result);
  }

  /** Works out who [E] would revive. The host does the timing, for its own player too. */
  _updateReviveHold(keys) {
    this.reviveCandidate = null;
    this.reviveTarget = null;
    if (this.out || this.game.player.locker) return null;
    let nearest = null;
    for (const remote of this.remotes.values()) {
      if (!remote.downed) continue;
      const distance = between(this.game.player, remote.at);
      if (distance <= REVIVE_RANGE && (!nearest || distance < between(this.game.player, nearest.at))) nearest = remote;
    }
    if (this.possess && nearest?.id === this.possess.id) nearest = null;
    this.reviveCandidate = nearest;
    if (!nearest) return null;
    if (!keys.has('KeyE')) return `[E] Revive ${nearest.name}`;
    this.reviveTarget = nearest;
    const left = Math.max(0, 1 - this.reviveProgress) * this.reviveSeconds();
    return `Reviving ${nearest.name}… ${Math.ceil(left)}s`;
  }

  /** Host: a revive takes REVIVE_SECONDS of holding on, on the clock, without the helper walking off. */
  _tickRevives(now) {
    // A pause in the host's own frames is not time anyone spent holding.
    const pause = now - this.reviveTickAt;
    this.reviveTickAt = now;
    if (pause > HOLD_TIMEOUT_MS) for (const hold of this.revives.values()) hold.startedAt += pause;

    const { player } = this.game;
    const helpers = [
      { id: this.playerId, at: player, able: !this.out && !player.locker, targetId: this.reviveTarget?.id ?? null },
      ...[...this.remotes.values()].map((remote) => ({
        id: remote.id,
        at: remote.at,
        able: remote.living && !remote.hidden && now - remote.poseAt < HOLD_TIMEOUT_MS,
        targetId: remote.revivingId,
      })),
    ];
    for (const id of this.revives.keys()) if (!helpers.some((helper) => helper.id === id)) this.revives.delete(id);
    for (const { id, at, able, targetId } of helpers) {
      const place = able ? this._downedPlace(targetId) : null;
      if (!place || between(at, place) > REVIVE_RANGE) {
        this.revives.delete(id);
        continue;
      }
      let hold = this.revives.get(id);
      if (hold?.targetId !== targetId) {
        hold = { targetId, startedAt: now };
        this.revives.set(id, hold);
      }
      if ((now - hold.startedAt) / 1000 >= this.reviveSeconds(targetId)) this._revive(targetId);
    }
    const own = this.revives.get(this.playerId);
    this.reviveProgress = own ? (now - own.startedAt) / 1000 / this.reviveSeconds() : 0;
    for (const remote of this.remotes.values()) {
      const hold = this.revives.get(remote.id);
      remote.reviveProgress = hold ? (now - hold.startedAt) / 1000 / this.reviveSeconds(hold.targetId) : 0;
    }
    this._markHelpedFromRevives();
  }

  /** Host: the revive map is the authority for which downed body is being helped up. */
  _markHelpedFromRevives() {
    const helped = new Set([...this.revives.values()].map((hold) => hold.targetId));
    this.helped = this.downed && helped.has(this.playerId);
    for (const remote of this.remotes.values()) remote.helped = !!remote.downed && helped.has(remote.id);
  }

  /**
   * Guest, including a late join or reconnect: the snapshot carries the helper's target
   * and, on newer hosts, a helped flag on the downed body. Either one is enough.
   */
  _applyReviveTargets(players) {
    const targets = reviveTargetsFromPlayers(players);
    const self = players.find((member) => member.id === this.playerId);
    this.helped = !!this.downed && (self?.helped === true || targets.has(this.playerId));
    for (const remote of this.remotes.values()) {
      const member = players.find((row) => row.id === remote.id);
      remote.helped = !!remote.downed && (member?.helped === true || targets.has(remote.id));
    }
  }

  /** Host: where a teammate is holding [E] on this thing, or null. Their word counts only if they could really reach it. */
  holderOf(thing) {
    const now = performance.now();
    for (const remote of this.remotes.values()) {
      const { at, holding } = remote;
      if (!holding || holding.what !== thing.kind || holding.index !== (thing.index ?? 0)) continue;
      if (!remote.living || remote.hidden || now - remote.poseAt > HOLD_TIMEOUT_MS) continue;
      if (between(at, thing) > (thing.reach ?? REACH) + REACH_SLACK || !this.game.level.canSee(at.x, at.z, thing.x, thing.z)) continue;
      return at;
    }
    return null;
  }

  /** Where a downed player lies, or null if that player isn't down. */
  _downedPlace(id) {
    if (id === this.playerId) return this.downed ? this.game.player : null;
    const remote = this.remotes.get(id);
    return remote?.downed ? remote.at : null;
  }

  _revive(id) {
    let helperId = null;
    for (const [helper, hold] of this.revives) {
      if (hold.targetId === id) helperId = helper;
      if (hold.targetId === id) this.revives.delete(helper);
    }
    if (helperId) noteRevive(this.game, helperId);
    this.bleed.delete(id);
    const place = this._downedPlace(id);
    const n = this.downCounts.get(id) ?? 1;
    if (id === this.playerId) {
      this.downed = false;
      this._standUp();
      this.tellAll(`${this.localName} is back up.`, 3);
    } else {
      const remote = this.remotes.get(id);
      remote.downed = false;
      this._sayToAll(`${remote.name} is back up.`, 3);
    }
    if (place) this.game.makeNoise(place.x, place.z, downedNoiseRadius(n));
  }

  // ---------------------------------------------------------------- per frame

  /** Runs every frame of a round, also for someone who is down or out: the host's world must not stop with them. */
  update(dt, keys) {
    if (!this.active || this.game.mode !== 'playing') return;
    const now = performance.now();
    for (const remote of this.remotes.values()) {
      const before = { x: remote.x, z: remote.z };
      remote.update(dt);
      remote.tickDeathRagdoll(dt, this.game);
      const dist = Math.hypot(remote.x - this.game.player.x, remote.z - this.game.player.z);
      setTrophyLod(remote.root, dist > trophyLodDistance());
      this._remoteSounds(remote, Math.hypot(remote.x - before.x, remote.z - before.z), dt);
    }
    this.game._coopPrompt = this._updateReviveHold(keys);

    if (this.isHost) {
      this._tickGrab(dt);
      this._tickBleed(dt);
      this._tickRevives(now);
      this._hostCheckExit();
      tickUnknownMode(this.game, revealUnknownLoot);
      if (this.teamWipeKill) this._tickTeamWipeKill(dt);
      if (this.possess) this._tickPossess(dt);
      this._clearInterrogateVictim();
      if (this.game.mode !== 'playing') return;
      this._tickLocalClip(dt);
      // Wall-clock cadence: a slow frame (dt is clamped) must not slow the snapshots down as well.
      if (now - this.stateSentAt >= 1000 / SNAPSHOT_HZ - 1) {
        this.stateSentAt = now;
        this.net.state(this.nextSnapshot());
      }
    } else {
      this._tickLocalClip(dt);
      if (now - this.poseSentAt >= 1000 / POSE_HZ - 1) {
        this.poseSentAt = now;
        this._sendPose(keys);
      }
      this._followMonster(dt);
      this.game.objectives.follow(dt);
      if (now - this.stateAt > HOST_QUIET_MS) this.game.hud.say('Waiting for the host…', 0.5);
    }
    if (this.out) this._updateSpectate(keys);
  }

  _sendPose(keys) {
    const { player } = this.game;
    const held = this.game.objectives.heldTarget(keys)
      ?? (keys.has('KeyE') && this.game.target?.kind === 'infectedBody' ? this.game.target : null);
    this.net.pose({
      x: round(player.x),
      z: round(player.z),
      yaw: round(player.yaw),
      pitch: round(player.pitch),
      eye: round(player.eye),
      flashlightOn: player.flashlightOn,
      burst: round(player.burst),
      isStill: player.isStill,
      fidget: Math.round(player.fidget),
      stamina: round(player.stamina),
      battery: round(player.battery),
      sliding: player.slideFor > 0,
      crouching: player.crouching === true,
      sprinting: !player.crouching && (!!player.sprinting || Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0) > 3.8 || player.adrenaline > 0),
      holdingBreath: !!player.holdingBreath,
      selected: player.inventory.selected,
      revivingId: this.reviveTarget?.id ?? null,
      holding: held && { what: held.kind, index: held.index ?? 0 },
      ...this._clipFields(this._localClip),
    });
  }

  /** Client: glides threats between snapshots, and gives the same moment of grace up close as the host does. */
  _followMonster(dt) {
    const { monster, player, wildcards } = this.game;
    this._blendThreat(monster, this.monsterTarget, dt, true);
    for (const wild of wildcards ?? []) {
      if (wild.banished) continue;
      this._blendThreat(wild, this.wildcardTargets.get(wild.kind), dt, false);
    }
    if ('lastPlayerDistance' in monster) monster.lastPlayerDistance = monster.distanceTo(player);
    this.closeFor = monster.isInEarshot(player) ? this.closeFor + dt : 0;
    if (this.closeFor < GRACE_SECONDS) player.fidget = 0;
  }

  _blendThreat(monster, target, dt, footsteps) {
    if (!target || monster.banished) return;
    const blend = 1 - Math.exp(-14 * dt);
    if (this.game.level.storeys) monster.x = this.game.level.fold(monster, target.x).x;
    const step = { x: (target.x - monster.x) * blend, z: (target.z - monster.z) * blend };
    monster.x += step.x;
    monster.z += step.z;
    if (footsteps) this._monsterFootsteps(Math.hypot(step.x, step.z));
    const turn = target.heading - monster.heading;
    monster.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
  }

  /** What a teammate can be heard doing, from where they are: footsteps, the flashlight squeal and locker doors. */
  _remoteSounds(remote, moved, dt) {
    const { audio } = this.game;
    const at = { x: remote.x, z: remote.z };
    if (remote.burst > 0.5 && !remote.squealed) audio.squeal(at);
    remote.squealed = remote.burst > 0.5;
    // The host already hears the door when it opens it for them.
    const door = remote.locker ?? null;
    const last = remote.heardLocker ?? null;
    if (!this.isHost && door !== last) audio.lockerDoor(door ?? last);
    remote.heardLocker = door;

    if (!remote.living || remote.hidden || moved > 1) return; // a metre in one frame is a correction, not a step
    const speed = moved / dt;
    if (!(speed > 0.3)) return;
    remote.stride = (remote.stride ?? 0) + moved;
    const gait = speed > 3.8 ? GAITS.sprint : speed > 2 ? GAITS.walk : GAITS.crouch;
    if (remote.stride < gait.stride) return;
    remote.stride = 0;
    audio.footstep(gait.volume, at);
  }

  /** Client: the monster's own footsteps come from its walking code, which only runs on the host. */
  _monsterFootsteps(moved) {
    const { monster } = this.game;
    const running = monster.speed > MONSTER_RUN_SPEED;
    this.monsterStride += moved;
    if (this.monsterStride < (running ? 1.5 : 0.95)) return;
    this.monsterStride = 0;
    monster.stepSound?.(running ? 1 : 0.6);
  }

  _hostCheckExit() {
    const { level, objectives } = this.game;
    for (const remote of this.remotes.values()) {
      if (!remote.living || level.cellAt(remote.at.x, remote.at.z)?.char !== 'X') continue;
      if (objectives.canEscape(remote.at)) this.markEscaped(remote.id);
    }
  }

  _updateSpectate(keys) {
    const living = [...this.remotes.values()].filter((r) => r.living);
    const count = Math.max(living.length, 1);
    const step = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft'));
    if (step && !this._specTap) this.spectateIndex = (this.spectateIndex + step + count) % count;
    this._specTap = step !== 0;

    const target = living[this.spectateIndex % count];
    const { camera, player, level } = this.game;
    if (this._specHide && this._specHide !== target) this._specHide._spectateCam = false;
    this._specHide = target || null;
    if (target) {
      target._spectateCam = true;
      const placed = spectateCameraOffset(target, level, this.game.ragdolls);
      camera.near = Math.min(camera.near ?? 0.1, 0.12);
      camera.position.set(placed.x, placed.y, placed.z);
      camera.rotation.set(placed.pitch, placed.yaw, 0);
      if (target.root) target.root.visible = !placed.hideMesh && !target.hidden && !target.escaped;
    } else {
      camera.position.set(player.x, player.ground + 0.6, player.z);
    }
    this.spectating = target?.name ?? null;
  }
}

/** Pick which survivor the monster should focus on this frame. */
export function focusSurvivor(survivors, monster) {
  if (!survivors.length) return null;
  let best = survivors[0];
  let bestScore = -Infinity;
  for (const s of survivors) {
    const dist = Math.hypot(monster.x - s.x, monster.z - s.z);
    let score = 100 - dist;
    if (!s.isStill) score += 40;
    if (s.fidget > 30) score += 20;
    if (s.locker) score -= 15;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}
