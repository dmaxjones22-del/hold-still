// Co-op session glue: host-authoritative sync, downed/revive, remote players, shared win/lose.
import { NetClient } from './client.js';
import { POSE_HZ, REVIVE_SECONDS, SNAPSHOT_HZ, roomLink } from './protocol.js';
import { ITEMS, isInventoryItem } from '../inventory.js';
import { DEPLOYABLE } from '../items.js';
import { RemotePlayer, makeAvatarProxy } from './remotePlayer.js';

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class CoopSession {
  constructor({ game, onLobby, onStarted, onEnded, onChat, onError }) {
    this.game = game;
    this.onLobby = onLobby;
    this.onStarted = onStarted;
    this.onEnded = onEnded;
    this.onChat = onChat;
    this.onError = onError;
    this.net = new NetClient();
    this.active = false;
    this.isHost = false;
    this.playerId = null;
    this.players = [];
    this.settings = null;
    this.remotes = new Map();
    this.latestState = null;
    this.poseAcc = 0;
    this.stateAcc = 0;
    this.reviveTarget = null;
    this.reviveProgress = 0;
    this.spectateIndex = 0;
    this.downed = false;
    this.escaped = false;
    this.localName = 'Survivor';
    this.granted = 0; // number of the last grant this guest has applied
    this._bindNet();
  }

  _bindNet() {
    const { net } = this;
    net.on('welcome', (msg) => { this.playerId = msg.playerId; });
    net.on('hello', (msg) => { this.playerId = msg.playerId; });
    net.on('lobby', (msg) => {
      this.active = true;
      this.isHost = msg.hostId === this.playerId;
      this.players = msg.players;
      this.settings = msg.settings;
      this.code = msg.code;
      this.invite = roomLink(msg.code);
      this.onLobby?.(msg);
    });
    net.on('started', (msg) => {
      this.isHost = msg.hostId === this.playerId;
      this.settings = msg.settings;
      this.roster = msg.players;
      this.seed = msg.seed ?? null;
      this.downed = false;
      this.escaped = false;
      this.latestState = null;
      this.granted = 0;
      this._ensureRemotes(msg.players);
      for (const remote of this.remotes.values()) {
        remote.granted = 0;
        remote.grants = [];
      }
      this.onStarted?.(msg);
    });
    net.on('pose', (msg) => {
      if (!this.isHost) return;
      const remote = this.remotes.get(msg.from);
      if (!remote || !msg.pose) return;
      const { pose } = msg;
      remote.grants = (remote.grants ?? []).filter((grant) => grant.n > (pose.granted ?? 0));
      // Until the guest has applied every grant, its own count of what it carries is out of date.
      if (remote.grants.length) {
        pose.inventory = remote.inventory;
        pose.fuses = remote.fuses;
      }
      remote.applyPose(pose);
    });
    net.on('action', (msg) => {
      if (!this.isHost) return;
      this._hostHandleAction(msg.from, msg.action, msg.data);
    });
    net.on('state', (msg) => {
      if (this.isHost) return;
      this.latestState = msg.state;
      this._applyRemotePoses(msg.state);
    });
    net.on('gameOver', (msg) => {
      this.game.setMode('over');
      // Host already fired onEnded locally when it decided the outcome.
      if (!this.isHost) this.onEnded?.(msg.result);
    });
    net.on('ended', (msg) => {
      this.active = false;
      this._clearRemotes();
      this.onError?.(msg.reason === 'host_left' ? 'Host left. Session ended.' : 'Session ended.');
      this.onEnded?.({ escaped: false, reason: msg.reason, coop: true, title: 'Session ended', note: 'The connection to the host was lost.' });
    });
    net.on('playerLeft', (msg) => {
      const remote = this.remotes.get(msg.id);
      if (remote) {
        remote.dispose(this.game.scene);
        this.remotes.delete(msg.id);
      }
      this.onChat?.({ from: 0, name: 'System', text: `${msg.name} disconnected.` });
    });
    net.on('chat', (msg) => this.onChat?.(msg));
    net.on('error', (msg) => this.onError?.(msg.message || 'Network error'));
    net.on('left', () => {
      this.active = false;
      this._clearRemotes();
    });
  }

  connect() {
    this.net.connect();
  }

  hostGame({ name, map, monster, mission }) {
    this.localName = name;
    this.connect();
    this.net.send('hello', { name });
    this.net.create({ name, map, monster, mission });
  }

  joinGame({ code, name }) {
    this.localName = name;
    this.connect();
    this.net.send('hello', { name });
    this.net.join({ code, name });
  }

  setSettings(settings) {
    if (this.isHost) this.net.setSettings(settings);
  }

  start() {
    if (this.isHost) this.net.start();
  }

  leave() {
    this.net.leave();
    this.active = false;
    this._clearRemotes();
  }

  chat(text) {
    this.net.chat(text);
  }

  _ensureRemotes(roster) {
    for (const info of roster) {
      if (info.id === this.playerId) continue;
      if (this.remotes.has(info.id)) {
        this.remotes.get(info.id).setName(info.name);
        continue;
      }
      this.remotes.set(info.id, new RemotePlayer(this.game.scene, info));
    }
  }

  _clearRemotes() {
    for (const remote of this.remotes.values()) remote.dispose(this.game.scene);
    this.remotes.clear();
  }

  _applyRemotePoses(state) {
    if (!state?.players) return;
    for (const pose of state.players) {
      if (pose.id === this.playerId) {
        if (pose.downed && !this.downed) this._enterDownedLocal();
        if (!pose.downed && this.downed) {
          this.downed = false;
          this.game.hud.say('You are back up.', 3);
        }
        this.downed = !!pose.downed;
        this.escaped = !!pose.escaped;
        this._applyGrants(pose.grants);
        continue;
      }
      let remote = this.remotes.get(pose.id);
      if (!remote) {
        remote = new RemotePlayer(this.game.scene, { id: pose.id, name: pose.name });
        this.remotes.set(pose.id, remote);
      }
      remote.applyPose(pose);
    }
  }

  /** Host: hand a guest an item or fuse, or take the fuses it just fitted. */
  _grant(remote, grant) {
    remote.granted = (remote.granted ?? 0) + 1;
    (remote.grants ??= []).push({ n: remote.granted, ...grant });
  }

  /** Guest: snapshots repeat a grant until the host sees it acknowledged, so each is applied once by number. */
  _applyGrants(grants) {
    const { game } = this;
    for (const { n, kind, fuses } of grants ?? []) {
      if (n <= this.granted) continue;
      this.granted = n;
      if (fuses) {
        game.player.fuses = Math.max(0, game.player.fuses + fuses);
        if (fuses > 0) game.audio.pickUpFuse();
      } else if (game.player.inventory.add(kind)) {
        game.audio.pickUp();
        game.hint(kind, ITEMS[kind].hint);
      }
    }
  }

  livingSurvivors() {
    const list = [];
    const local = this.game.player;
    if (!this.downed && !this.escaped) {
      list.push({
        id: this.playerId,
        x: local.x,
        z: local.z,
        yaw: local.yaw,
        pitch: local.pitch,
        eye: local.eye,
        flashlightOn: local.flashlightOn,
        burst: local.burst,
        isStill: local.isStill,
        fidget: local.fidget,
        locker: local.locker,
        camera: local.camera,
        stamina: local.stamina,
        battery: local.battery,
        name: this.localName,
        downed: false,
        escaped: false,
        living: true,
      });
    }
    for (const remote of this.remotes.values()) {
      if (remote.living) list.push(makeAvatarProxy(remote));
    }
    return list;
  }

  allMemberStates() {
    const states = [];
    const local = this.game.player;
    states.push({
      id: this.playerId,
      name: this.localName,
      x: local.x,
      z: local.z,
      yaw: local.yaw,
      pitch: local.pitch,
      eye: local.eye,
      flashlightOn: local.flashlightOn,
      burst: local.burst,
      isStill: local.isStill,
      fidget: local.fidget,
      locker: !!local.locker,
      stamina: local.stamina,
      battery: local.battery,
      fuses: local.fuses,
      inventory: local.inventory?.slots?.slice?.() ?? [],
      downed: this.downed,
      escaped: this.escaped,
    });
    for (const remote of this.remotes.values()) {
      states.push({
        id: remote.id,
        name: remote.name,
        x: remote.x,
        z: remote.z,
        yaw: remote.yaw,
        pitch: remote.pitch,
        eye: remote.eye,
        flashlightOn: remote.flashlightOn,
        burst: remote.burst || 0,
        isStill: remote.isStill,
        fidget: remote.fidget,
        locker: remote.hidden,
        stamina: remote.stamina,
        battery: remote.battery,
        fuses: remote.fuses,
        inventory: remote.inventory,
        grants: remote.grants ?? [],
        downed: remote.downed,
        escaped: remote.escaped,
      });
    }
    return states;
  }

  /** Host: build a compact world snapshot. */
  buildSnapshot() {
    const { game } = this;
    const items = game.world.items.map((item, i) => ({ i, taken: !!item.taken, kind: item.kind }));
    const lockers = game.level.lockers.map((locker, i) => ({
      i,
      open: !!locker.open,
      occupant: this._lockerOccupant(locker),
    }));
    const monster = {
      x: game.monster.x,
      z: game.monster.z,
      heading: game.monster.heading,
      state: game.monster.state,
      goal: game.monster.goal ? { x: game.monster.goal.x, z: game.monster.goal.z } : null,
      anger: game.monster.anger,
      watched: !!game.monster.watched,
      pinned: game.monster.pinned || 0,
      vent: game.monster.model?.vent || 0,
    };
    let objectives = null;
    if (game.objectives?.active) {
      const o = game.objectives;
      objectives = {
        mission: o.mission,
        hasCard: o.hasCard,
        notesFound: o.notesFound,
        carryingRadio: o.carryingRadio,
        radioPlaced: o.radioPlaced,
        exitUnlocked: o.exitUnlocked,
        survivor: o.survivor ? {
          x: o.survivor.x,
          z: o.survivor.z,
          following: o.survivor.following,
          moving: o.survivor.moving,
        } : null,
        failed: o.failed,
      };
    }
    return {
      t: performance.now(),
      seconds: game.seconds,
      mode: game.mode,
      installed: game.installed,
      powered: !!game.world.powered,
      players: this.allMemberStates(),
      monster,
      items,
      activeItems: game.activeItems.snapshot(),
      lockers,
      objectives,
      loudness: game.loudness,
    };
  }

  _lockerOccupant(locker) {
    if (this.game.player.locker === locker) return this.playerId;
    for (const remote of this.remotes.values()) {
      if (remote.hidden && between(remote, locker.front || locker) < 0.8) return remote.id;
    }
    return null;
  }

  applySnapshot(state) {
    if (!state || this.isHost) return;
    const { game } = this;
    const m = state.monster;
    if (m) {
      game.monster.x = m.x;
      game.monster.z = m.z;
      game.monster.heading = m.heading;
      game.monster.state = m.state;
      game.monster.goal = m.goal ?? null;
      game.monster.anger = m.anger ?? 0;
      if ('watched' in m) game.monster.watched = m.watched;
      if ('pinned' in m) game.monster.pinned = m.pinned;
      game.monster.animate?.(0);
    }
    if (Array.isArray(state.items)) {
      for (const entry of state.items) {
        const item = game.world.items[entry.i];
        if (!item) continue;
        if (entry.taken !== item.taken) game.world.setTaken(item, entry.taken);
      }
    }
    if (Array.isArray(state.activeItems)) game.activeItems.mirror(state.activeItems);
    if (typeof state.installed === 'number' && state.installed !== game.installed) {
      game.installed = state.installed;
      game.world.setInstalledFuses(state.installed);
      if (state.powered && !game.world.powered) game.world.restorePower();
    }
    if (state.objectives && game.objectives?.active) {
      const o = game.objectives;
      const s = state.objectives;
      o.hasCard = s.hasCard;
      o.notesFound = s.notesFound;
      o.carryingRadio = s.carryingRadio;
      o.radioPlaced = s.radioPlaced;
      o.exitUnlocked = s.exitUnlocked;
      o.failed = s.failed;
      if (s.survivor && o.survivor) {
        o.survivor.x = s.survivor.x;
        o.survivor.z = s.survivor.z;
        o.survivor.following = s.survivor.following;
        o.survivor.moving = s.survivor.moving;
        o.survivorModel?.group.position.set(s.survivor.x, 0, s.survivor.z);
      }
      if (s.exitUnlocked && !game.world.powered && game.level) {
        // Mission exits unlock without the fuse generator.
        try { o.unlockExit?.(); } catch { /* already unlocked */ }
      }
    }
    if (state.mode === 'over' || state.mode === 'escaped' || state.mode === 'caught') {
      // Host drives endings via gameOver; ignore mid-animation modes on clients.
    }
  }

  _enterDownedLocal() {
    const { player } = this.game;
    if (player.locker) {
      player.locker.open = true;
      player.leaveLocker();
    }
    player.velocity = { x: 0, z: 0 };
    this.game.audio.caught();
    this.game.hud.say('You are down. A teammate can revive you — hold [E].', 5);
  }

  _hostHandleAction(fromId, action, data) {
    if (action === 'revive') {
      const helper = this.remotes.get(fromId);
      const targetId = data?.targetId;
      if (!helper || helper.downed || !targetId) return;
      // Host self can be revived too.
      if (targetId === this.playerId && this.downed) {
        helper._reviveAcc = (helper._reviveAcc || 0) + 0.25;
        if (helper._reviveAcc >= REVIVE_SECONDS) {
          this.downed = false;
          helper._reviveAcc = 0;
          this.game.hud.say('You are back up.', 3);
          this.game.makeNoise(this.game.player.x, this.game.player.z, 8);
        }
        return;
      }
      const target = this.remotes.get(targetId);
      if (!target?.downed) return;
      if (between(helper, target) > 2.4) return;
      helper._reviveAcc = (helper._reviveAcc || 0) + 0.25;
      if (helper._reviveAcc >= REVIVE_SECONDS) {
        target.downed = false;
        target.living = true;
        helper._reviveAcc = 0;
        this.game.hud.say(`${target.name} is back up.`, 3);
        this.game.makeNoise(target.x, target.z, 8);
      }
      return;
    }
    if (action === 'downed') {
      this.downRemote(fromId, data?.reason || 'chase');
      return;
    }
    if (action === 'interact') {
      // Non-host interact requests: host applies if that avatar is near a target.
      const remote = this.remotes.get(fromId);
      if (!remote || remote.downed) return;
      this._hostInteractFor(remote);
      return;
    }
    if (action === 'item') {
      this._hostDeployItem(this.remotes.get(fromId), data);
      return;
    }
    if (action === 'noise' && data) {
      this.game.makeNoise(data.x, data.z, data.radius);
    }
  }

  /** Puts a guest's item into play, if it is one they could really be holding and throwing from where they stand. */
  _hostDeployItem(remote, data) {
    if (!remote || remote.downed || !DEPLOYABLE.includes(data?.kind)) return;
    const { kind, x, y, z, velocity } = data;
    const numbers = [x, y, z, ...(kind === 'snare' ? [] : velocity ?? [NaN])];
    if (numbers.length !== (kind === 'snare' ? 3 : 6) || !numbers.every(Number.isFinite) || between(remote, { x, z }) > 4) return;
    this.game.activeItems.add({ kind, x, y, z, velocity: kind === 'snare' ? null : velocity });
  }

  _hostInteractFor(remote) {
    // Map remote pose onto a temporary player context for interactables near them.
    const { game } = this;
    const saved = { x: game.player.x, z: game.player.z, yaw: game.player.yaw };
    game.player.x = remote.x;
    game.player.z = remote.z;
    game.player.yaw = remote.yaw;
    const target = game.findTarget();
    // Only allow shared-world interactions from remotes (not their personal inventory).
    if (target && ['fuse', 'battery', 'bottle', 'noisemaker', 'adrenaline', 'soundgrenade', 'musicbox', 'flare', 'snare', 'generator', 'locker', 'keycard', 'note', 'radio', 'cradle', 'survivor', 'rescueExit', 'lockedExit'].includes(target.kind)) {
      // Inventory items go to the remote's virtual inventory tracked in pose; fuses/mission items are shared.
      if (isInventoryItem(target.kind)) {
        const inv = Array.isArray(remote.inventory) ? remote.inventory.slice() : [null, null, null];
        while (inv.length < 3) inv.push(null);
        const free = inv.indexOf(null);
        if (free < 0) {
          game.player.x = saved.x;
          game.player.z = saved.z;
          game.player.yaw = saved.yaw;
          return;
        }
        inv[free] = target.kind;
        remote.inventory = inv;
        this._grant(remote, { kind: target.kind });
        game.world.setTaken(target, true);
        game.makeNoise(remote.x, remote.z, 6);
        game.audio.pickUp();
      } else if (target.kind === 'fuse') {
        game.world.setTaken(target, true);
        remote.fuses = (remote.fuses || 0) + 1;
        this._grant(remote, { fuses: 1 });
        game.makeNoise(remote.x, remote.z, 6);
        game.audio.pickUpFuse();
      } else if (target.kind === 'generator' && (remote.fuses || 0) > 0) {
        game.installed += remote.fuses;
        this._grant(remote, { fuses: -remote.fuses });
        remote.fuses = 0;
        game.world.setInstalledFuses(game.installed);
        game.monster.anger = game.installed / 3;
        if (game.installed >= 3) {
          game.world.restorePower();
          game.monster.lure = game.world.generator;
          game.hud.say('The door is open, and it heard that. GO.', 5);
          game.makeNoise(remote.x, remote.z, 70);
        } else {
          game.makeNoise(remote.x, remote.z, 25);
        }
        game.audio.installFuse(game.world.generator);
      } else if (target.kind === 'locker' && !this._lockerOccupant(target.locker)) {
        remote.applyPose({ ...remote, locker: true, x: target.locker.front.x, z: target.locker.front.z });
        target.locker.open = true;
        game.makeNoise(remote.x, remote.z, 10);
      } else {
        game.objectives?.interact(target);
      }
    }
    game.player.x = saved.x;
    game.player.z = saved.z;
    game.player.yaw = saved.yaw;
  }

  /** Called from Game when the local player would be caught. */
  onLocalCaught(reason) {
    if (!this.active) return false;
    if (this.downed) return true;
    this.downed = true;
    this._enterDownedLocal();
    if (this.isHost) this._checkTeamWipe(reason);
    else this.net.action('downed', { reason });
    return true; // suppress solo death cinematic
  }

  _checkTeamWipe(reason) {
    const living = this.allMemberStates().filter((p) => !p.downed && !p.escaped);
    if (living.length === 0) {
      const result = {
        escaped: false,
        reason: reason || 'chase',
        seconds: this.game.seconds,
        coop: true,
        title: 'No one made it',
        note: 'Everyone was caught. It is still down there.',
      };
      this.game.setMode('over');
      this.net.gameOver(result);
      this.onEnded?.(result);
    }
  }

  /** Host marks a remote as downed when the monster catches them. */
  downRemote(id, reason) {
    const remote = this.remotes.get(id);
    if (!remote || remote.downed) return;
    remote.downed = true;
    remote.living = false;
    this.game.hud.say(`${remote.name} is down.`, 3);
    this._checkTeamWipe(reason);
  }

  markEscaped(id = this.playerId) {
    if (id === this.playerId) this.escaped = true;
    else {
      const remote = this.remotes.get(id);
      if (remote) {
        remote.escaped = true;
        remote.living = false;
      }
    }
    if (!this.isHost) return;
    const members = this.allMemberStates();
    const living = members.filter((p) => !p.downed && !p.escaped);
    const anyoneEscaped = members.some((p) => p.escaped);
    if (living.length === 0 && anyoneEscaped) {
      const time = `${Math.floor(this.game.seconds / 60)}:${String(Math.floor(this.game.seconds % 60)).padStart(2, '0')}`;
      const result = {
        escaped: true,
        seconds: this.game.seconds,
        coop: true,
        title: 'You got out',
        note: `The team escaped in ${time}.`,
      };
      this.game.setMode('over');
      this.net.gameOver(result);
      this.onEnded?.(result);
    }
  }

  tryRevive(dt, keys) {
    if (!this.active || this.downed || this.escaped) {
      this.reviveProgress = 0;
      this.reviveTarget = null;
      return null;
    }
    const holding = keys.has('KeyE');
    let nearest = null;
    let best = 2.2;
    for (const remote of this.remotes.values()) {
      if (!remote.downed || remote.escaped) continue;
      const d = between(this.game.player, remote);
      if (d < best) {
        best = d;
        nearest = remote;
      }
    }
    // Host also sees local-as-remote? Local downs are on remotes for others; host tracks remote downs.
    // Clients request revive via pose.revivingId; host applies.
    if (!nearest || !holding) {
      this.reviveProgress = 0;
      this.reviveTarget = null;
      return nearest ? `[E] Revive ${nearest.name}` : null;
    }
    this.reviveTarget = nearest;
    this.reviveProgress += dt;
    if (this.isHost && this.reviveProgress >= REVIVE_SECONDS) {
      nearest.downed = false;
      nearest.living = true;
      this.reviveProgress = 0;
      this.game.hud.say(`${nearest.name} is back up.`, 3);
      this.game.makeNoise(nearest.x, nearest.z, 8);
    }
    if (!this.isHost) {
      this.net.action('revive', { targetId: nearest.id, progress: this.reviveProgress });
    }
    const pct = Math.min(1, this.reviveProgress / REVIVE_SECONDS);
    return `Reviving ${nearest.name}… ${Math.ceil((1 - pct) * REVIVE_SECONDS)}s`;
  }

  /** Host processes incoming revive actions from clients. */
  hostTickRevives(posesFromClients) {
    // pose.revivingId handled via action messages accumulated — simplified: check remotes near downed.
    if (!this.isHost) return;
    for (const remote of this.remotes.values()) {
      if (remote.downed) continue;
      for (const other of this.remotes.values()) {
        if (!other.downed || other.id === remote.id) continue;
        if (between(remote, other) < 2.2 && remote._reviving === other.id) {
          remote._reviveAcc = (remote._reviveAcc || 0) + 1 / SNAPSHOT_HZ;
          if (remote._reviveAcc >= REVIVE_SECONDS) {
            other.downed = false;
            other.living = true;
            remote._reviveAcc = 0;
            this.game.hud.say(`${other.name} is back up.`, 3);
          }
        }
      }
    }
    void posesFromClients;
  }

  update(dt, keys) {
    if (!this.active || this.game.mode !== 'playing') return;

    for (const remote of this.remotes.values()) remote.update(dt);

    if (this.downed) {
      this._updateSpectate(keys);
      return;
    }

    const revivePrompt = this.tryRevive(dt, keys);
    if (revivePrompt) this.game._coopPrompt = revivePrompt;
    else this.game._coopPrompt = null;

    this.poseAcc += dt;
    if (this.poseAcc >= 1 / POSE_HZ) {
      this.poseAcc = 0;
      const p = this.game.player;
      this.net.pose({
        x: p.x,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        eye: p.eye,
        flashlightOn: p.flashlightOn,
        burst: p.burst,
        isStill: p.isStill,
        fidget: p.fidget,
        locker: !!p.locker,
        stamina: p.stamina,
        battery: p.battery,
        fuses: p.fuses,
        inventory: p.inventory?.slots?.slice?.() ?? [],
        granted: this.granted,
        downed: this.downed,
        escaped: this.escaped,
        revivingId: this.reviveTarget?.id || null,
        name: this.localName,
      });
    }

    if (this.isHost) {
      this._hostCatchRemotes();
      // Apply client revive holds from their pose.revivingId.
      for (const remote of this.remotes.values()) {
        const targetId = remote._poseReviving;
        if (!targetId) {
          remote._reviveAcc = 0;
          continue;
        }
        if (targetId === this.playerId && this.downed && between(remote, this.game.player) < 2.4) {
          remote._reviveAcc = (remote._reviveAcc || 0) + dt;
          if (remote._reviveAcc >= REVIVE_SECONDS) {
            this.downed = false;
            remote._reviveAcc = 0;
            this.game.hud.say('You are back up.', 3);
          }
        } else {
          const target = this.remotes.get(targetId);
          if (target?.downed && between(remote, target) < 2.4) {
            remote._reviveAcc = (remote._reviveAcc || 0) + dt;
            if (remote._reviveAcc >= REVIVE_SECONDS) {
              target.downed = false;
              target.living = true;
              remote._reviveAcc = 0;
              this.game.hud.say(`${target.name} is back up.`, 3);
            }
          }
        }
      }
      this.stateAcc += dt;
      if (this.stateAcc >= 1 / SNAPSHOT_HZ) {
        this.stateAcc = 0;
        try {
          this.net.state(this.buildSnapshot());
        } catch (err) {
          console.warn('coop snapshot failed', err);
        }
      }
    } else if (this.latestState) {
      this.applySnapshot(this.latestState);
    }
  }

  _hostCatchRemotes() {
    const { monster } = this.game;
    for (const remote of this.remotes.values()) {
      if (!remote.living) continue;
      const proxy = makeAvatarProxy(remote);
      // Reuse catch rules roughly: close + moving, or Still One grab, etc.
      if (typeof monster.catches === 'function') {
        const prevCatch = monster.onCatch;
        let caught = false;
        monster.onCatch = () => { caught = true; };
        const result = monster.catches(0, proxy);
        monster.onCatch = prevCatch;
        if (result || caught) this.downRemote(remote.id, 'chase');
      } else if (monster.distanceTo(proxy) < 1.25 && !proxy.isStill && monster.state === 'chase') {
        this.downRemote(remote.id, 'chase');
      }
    }
  }

  _updateSpectate(keys) {
    const living = [...this.remotes.values()].filter((r) => r.living);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) {
      if (!this._specTap) {
        this.spectateIndex = (this.spectateIndex - 1 + Math.max(living.length, 1)) % Math.max(living.length, 1);
        this._specTap = true;
      }
    } else if (keys.has('KeyD') || keys.has('ArrowRight')) {
      if (!this._specTap) {
        this.spectateIndex = (this.spectateIndex + 1) % Math.max(living.length, 1);
        this._specTap = true;
      }
    } else this._specTap = false;

    const target = living[this.spectateIndex % Math.max(living.length, 1)];
    const { camera, player } = this.game;
    if (target) {
      camera.position.set(target.x, target.eye || 1.65, target.z);
      camera.rotation.set(0, target.yaw, 0);
      this.game.hud.say(`Spectating ${target.name}  ·  A/D cycle  ·  wait for revive`, 0.3);
    } else {
      // Face the monster while waiting.
      camera.position.set(player.x, 0.6, player.z);
    }
  }

  interceptInteract() {
    if (!this.active || this.isHost || this.downed) return false;
    this.net.action('interact', {});
    return true; // client defers shared interact to host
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
