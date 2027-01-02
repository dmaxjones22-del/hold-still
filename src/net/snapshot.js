// Checks what the host's browser sends before the game uses it. The host is another player, so nothing in it is trusted:
// every value that comes out of here is a number, a flag, a known word, or plain text of limited length.
import { INVENTORY_SIZE, MAX_GENERAL_SLOTS, isInventoryItem } from '../inventory.js';
import { isSignalKind } from '../signals.js';
import { canShareItem } from '../share.js';
import { DEPLOYABLE, THROWABLE } from '../items.js';
import { isCry } from '../monsters/sounds.js';
import { MAX_PLAYERS } from './protocol.js';
import { LAST_CHAPTER } from '../campaign/limits.js';
import {
  MAX_CLIP_INDEX, MAX_CLIP_TICKS, readClipState, threatClipCatalog, writeClipState,
} from './animSync.js';
import { readRecap, readRecapMap } from '../deathRecap.js';
import { readInfected } from '../monsters/infected.js';

const FAR = 1000; // metres, well past the edge of any map
const MONSTER_STATES = new Set([
  'patrol', 'alert', 'hunt', 'search', 'listen', 'peek', 'stunned', 'entranced', // Watcher and Hollow
  'frozen', 'stalking', // Still One
  'vent', 'lured', 'emerge', 'prowl', 'chase', // Crawler
  'stalk', 'ambush', 'mimic', // Mimic
  'seep', 'surge', 'feast', 'dormant', 'reach', // Hunger
  'drift', 'drawn', 'dive', 'roost', // Moth
  'roam', 'resetting', 'flee', // Hostess
  'follow', 'echo', // Echo
  'watch', 'snatch', 'bait', 'retreat', // Collector
  'wander', 'windDown', // Lullaby
  'release', // Anesthetist
  'herd', 'ambush', // Tenant (ambush shared)
  'idle', 'calm', 'revealed', 'charge', // Faceless
  'windup', 'fly', 'lunge', 'rest', // Wraith, Illusioner
  'sniff', 'track', // Mourner
  'wait', // Cold One
  'walk', 'pause', 'sprint', 'interrogate', // Inquisitor
  'asleep', 'stirring', 'rise', // Sleeper
  'spread', // Rot
  'lurk', 'call', 'rush', 'return', // Caller
  'step-out', // Reflection
  'perch', 'climb', 'drop', 'prowl', 'roam', 'loom', 'peer', 'reach', 'grab',
  'weep', 'pleased', 'angry', 'ask', 'reveal', 'admire', 'sit', 'accepts', 'grows',
  'calmed', 'point', 'wrap', 'hover', 'dart', 'feed', 'disguise', 'rise', 'scuttle', 'dying',
  'lurk', 'spill', 'retreat',
  'lost', 'boil', 'drag', 'haze', 'wail', // Lantern Man, Swarm, Puppeteer, Illusioner, Banshee
  'angry', 'posed', 'attach', 'study', 'wake', 'interrupt', 'curtsy', 'caught', 'work', 'surround', 'look',
  'raise', 'seek', 'lured', // Patient Zero
]);

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const object = (value) => (isObject(value) ? value : {});
const round3 = (value) => Math.round(value * 1000) / 1000;
const list = (value, limit) => (Array.isArray(value) ? value.slice(0, limit) : []);
const number = (value, min, max, fallback = 0) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
const whole = (value, min, max, fallback = 0) => (Number.isInteger(value) ? number(value, min, max) : fallback);
const text = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');
const place = (value) => ({ x: number(value.x, -FAR, FAR), z: number(value.z, -FAR, FAR) });

/** What `threat.netState()` sent for the kinds that have something to show beyond a pose. */
function readNet(raw) {
  const net = {};
  for (const key of ['frost', 'wake', 'meter']) if (key in raw) net[key] = number(raw[key], 0, 1);
  if ('variant' in raw) net.variant = whole(raw.variant, 0, 3);
  if ('at' in raw) net.at = whole(raw.at, 0, 40);
  if ('flag' in raw) net.flag = raw.flag === true;
  if ('cells' in raw) net.cells = list(raw.cells, 1400).filter((i) => Number.isInteger(i) && i >= 0);
  if (typeof raw.bits === 'string' && raw.bits.length > 0 && raw.bits.length <= 4096) net.bits = raw.bits;
  for (const key of ['off', 'smashed']) if (key in raw) net[key] = list(raw[key], 40).filter(Number.isInteger);
  if ('props' in raw) {
    net.props = list(raw.props, 16).filter((prop) => isObject(prop) && Number.isInteger(prop.id)).map((prop) => ({
      id: prop.id, kind: text(prop.kind, 12), item: text(prop.item, 18) || undefined, ...place(prop), yaw: number(prop.yaw, -10, 10),
    }));
  }
  if ('stage' in raw) net.stage = whole(raw.stage, 1, 3, 1);
  if ('height' in raw) net.height = number(raw.height, 0, 20);
  if ('glow' in raw) net.glow = number(raw.glow, 0, 3);
  if ('faint' in raw) net.faint = raw.faint === true;
  if ('body' in raw && isObject(raw.body)) net.body = place(raw.body);
  if ('nest' in raw && isObject(raw.nest)) net.nest = place(raw.nest);
  if ('webs' in raw) {
    net.webs = list(raw.webs, 12).filter((w) => isObject(w)).map((w) => ({
      id: whole(w.id, 0, 20), kind: text(w.kind, 16), ...place(w), yaw: number(w.yaw, -10, 10),
    }));
  }
  if ('marks' in raw) {
    net.marks = list(raw.marks, 8).filter((row) => isObject(row)).map((row) => ({
      id: text(String(row.id), 12), n: whole(row.n, 0, 9),
    }));
  }
  if ('marked' in raw) net.marked = text(String(raw.marked), 12);
  if ('glitch' in raw) net.glitch = number(raw.glitch, 0, 1);
  if ('shadows' in raw) {
    net.shadows = list(raw.shadows, 8).filter(isObject).map((shadow) => ({
      id: whole(shadow.id, 0, 2 ** 31),
      ...place(shadow),
      yaw: number(shadow.yaw, -10, 10),
      speed: number(shadow.speed, 0, 20),
      near: shadow.near === true,
    }));
  }
  return net;
}

function readMonster(raw) {
  const goal = isObject(raw.goal) ? place(raw.goal) : null;
  const known = MONSTER_STATES.has(raw.state) ? raw.state : 'patrol';
  const monster = {
    ...place(raw),
    heading: number(raw.heading, -1e4, 1e4),
    // Someone being hunted is measured against the goal, so there has to be one.
    state: !goal && (known === 'alert' || known === 'hunt') ? 'patrol' : known,
    speed: number(raw.speed, 0, 50),
    anger: number(raw.anger, 0, 10),
    faceHeight: Number.isFinite(raw.faceHeight) ? number(raw.faceHeight, 0, 3) : null,
    goal,
    inspecting: whole(raw.inspecting, -1, FAR, -1),
  };
  // Only some monsters have these, and the others must not be given them.
  if ('watched' in raw) monster.watched = !!raw.watched;
  if ('pinned' in raw) monster.pinned = number(raw.pinned, 0, 1e4);
  if ('alive' in raw) monster.alive = number(raw.alive, 0, 1e6);
  if ('seed' in raw) monster.seed = whole(raw.seed, 0, 2 ** 31);
  if ('ticks' in raw) monster.ticks = whole(raw.ticks, 0, 1e7);
  if ('delay' in raw) monster.delay = number(raw.delay, 0, 30);
  if ('disguiseName' in raw) monster.disguiseName = text(raw.disguiseName, 18);
  if ('hint' in raw) monster.hint = text(raw.hint, 80);
  if ('bait' in raw && isObject(raw.bait)) {
    monster.bait = { ...place(raw.bait), kind: text(raw.bait.kind, 24) };
  }
  if ('killI' in raw) monster.killI = whole(raw.killI, 0, 64);
  if ('killN' in raw) monster.killN = whole(raw.killN, 0, 1e6);
  if ('killVictim' in raw) monster.killVictim = whole(raw.killVictim, 0, 2 ** 31);
  if ('visible' in raw) monster.visible = raw.visible !== false;
  if ('frenzyFor' in raw) monster.frenzyFor = number(raw.frenzyFor, 0, 40);
  if ('stateTime' in raw) monster.stateTime = number(raw.stateTime, 0, 1e4);
  if ('exposed' in raw) monster.exposed = raw.exposed === true;
  if (isObject(raw.net)) monster.net = readNet(raw.net);
  const clip = readClipState(raw);
  if (clip) Object.assign(monster, clip);
  return monster;
}

function readWildcardBody(raw) {
  const body = readMonster(object(raw));
  body.kind = typeof raw.kind === 'string' && raw.kind.length <= 24 ? raw.kind : null;
  if ('banishProgress' in raw) body.banishProgress = number(raw.banishProgress, 0, 1);
  if ('visible' in raw) body.visible = raw.visible !== false;
  if ('frozen' in raw) body.frozen = number(raw.frozen, 0, 30);
  if ('frenzyFor' in raw) body.frenzyFor = number(raw.frenzyFor, 0, 30);
  if ('saltsStunFor' in raw) body.saltsStunFor = number(raw.saltsStunFor, 0, 10);
  if ('saltsImmuneFor' in raw) body.saltsImmuneFor = number(raw.saltsImmuneFor, 0, 40);
  if ('burnGlow' in raw) body.burnGlow = number(raw.burnGlow, 0, 10);
  if ('infectedN' in raw) body.infectedN = whole(raw.infectedN, 0, 500);
  if ('killI' in raw) body.killI = whole(raw.killI, 0, 64);
  if ('killN' in raw) body.killN = whole(raw.killN, 0, 1e6);
  if ('killVictim' in raw) body.killVictim = whole(raw.killVictim, 0, 2 ** 31);
  const clip = readClipState(raw);
  if (clip) Object.assign(body, clip);
  return body;
}

function threatClipSample(threat) {
  const model = threat?.model;
  const name = model?._lastClipName ?? model?._current?.getClip?.()?.name ?? threat?._killClipName;
  const time = model?._current?.time ?? 0;
  const once = !!(model?._onceClip || threat?._playKill);
  return writeClipState(name, time, threatClipCatalog(model), { once });
}

/** Host: compact pose/state for a threat (main monster or wildcard). */
export function writeThreatBody(threat, level) {
  const body = {
    x: round3(threat.x),
    z: round3(threat.z),
    heading: round3(threat.heading),
    state: threat.state,
    speed: round3(threat.speed),
    anger: round3(threat.anger ?? 0),
    faceHeight: threat.faceHeight,
    goal: threat.goal ? { x: round3(threat.goal.x), z: round3(threat.goal.z) } : null,
    inspecting: level?.lockers ? level.lockers.indexOf(threat.inspecting) : -1,
    seed: threat.seed,
    ticks: threat.ticks,
    delay: threat.delay,
    disguiseName: threat.disguiseName ?? threat.model?.disguise?.name,
    hint: threat.hint || undefined,
    bait: threat.bait ? { x: round3(threat.bait.x), z: round3(threat.bait.z), kind: text(threat.bait.kind, 24) } : undefined,
  };
  if (threat.wildcard && threat.kind) body.kind = threat.kind;
  if ('watched' in threat) body.watched = !!threat.watched;
  if ('pinned' in threat) body.pinned = round3(threat.pinned);
  if ('alive' in threat) body.alive = round3(threat.alive);
  if (threat.banishProgress != null) body.banishProgress = round3(threat.banishProgress);
  if ('visible' in threat) body.visible = threat.visible !== false;
  if ((threat.frozen ?? 0) > 0) body.frozen = round3(threat.frozen);
  if (threat.frenzyFor != null) body.frenzyFor = round3(threat.frenzyFor);
  if ((threat.saltsStunFor ?? 0) > 0) body.saltsStunFor = round3(threat.saltsStunFor);
  if ((threat.saltsImmuneFor ?? 0) > 0) body.saltsImmuneFor = round3(threat.saltsImmuneFor);
  if ((threat.burnGlow ?? 0) > 0) body.burnGlow = round3(threat.burnGlow);
  if (threat.infected?.size) body.infectedN = threat.infected.size;
  if (Number.isFinite(threat.stateTime)) body.stateTime = round3(threat.stateTime);
  if (threat.model?.exposed) body.exposed = true;
  if (threat.netState) body.net = threat.netState();
  if (threat._playKill && Number.isInteger(threat._killClipIndex)) {
    body.killI = threat._killClipIndex;
    if (threat._killVictimId != null) body.killVictim = whole(threat._killVictimId, 0, 2 ** 31);
  }
  if (Number.isInteger(threat._killSeq)) body.killN = whole(threat._killSeq, 0, 1e6);
  const clip = threatClipSample(threat);
  if (clip) Object.assign(body, clip);
  return body;
}

function readPlayer(raw) {
  const reviving = isObject(raw.reviving)
    ? { id: Number.isInteger(raw.reviving.id) ? whole(raw.reviving.id, 0, 2 ** 31) : undefined, p: number(raw.reviving.p, 0, 1) }
    : null;
  const player = {
    id: whole(raw.id, 0, 2 ** 31),
    ...place(raw),
    yaw: number(raw.yaw, -1e4, 1e4),
    pitch: number(raw.pitch, -1.6, 1.6),
    eye: number(raw.eye, 0, 3, 1.65),
    burst: number(raw.burst, 0, 1),
    battery: number(raw.battery, 0, 1),
    flashlightOn: raw.flashlightOn === true,
    isStill: raw.isStill === true,
    downed: raw.downed === true,
    dead: raw.dead === true,
    escaped: raw.escaped === true,
    sliding: raw.sliding === true,
    crouching: raw.crouching === true,
    sprinting: raw.sprinting === true,
    locker: whole(raw.locker, -1, FAR, -1),
    fuses: whole(raw.fuses, 0, 20),
    inventory: (() => {
      const incoming = list(raw.inventory, MAX_GENERAL_SLOTS);
      const size = Math.min(MAX_GENERAL_SLOTS, Math.max(INVENTORY_SIZE, incoming.length || INVENTORY_SIZE));
      return Array.from({ length: size }, (_, i) => {
        const kind = incoming[i];
        return typeof kind === 'string' && isInventoryItem(kind) ? kind : null;
      });
    })(),
    charges: (() => {
      const incoming = list(raw.inventory, MAX_GENERAL_SLOTS);
      const size = Math.min(MAX_GENERAL_SLOTS, Math.max(INVENTORY_SIZE, incoming.length || INVENTORY_SIZE));
      return Array.from({ length: size }, (_, i) => whole(list(raw.charges, MAX_GENERAL_SLOTS)[i], 1, 9, null));
    })(),
    selected: whole(raw.selected, 0, MAX_GENERAL_SLOTS),
    ack: whole(raw.ack, 0, Number.MAX_SAFE_INTEGER),
    reviving,
    helped: raw.helped === true,
    checkpointWake: raw.checkpointWake === true,
    sleepiness: number(raw.sleepiness, 0, 1),
    asleep: raw.asleep === true,
    snoring: raw.snoring === true,
  };
  const clip = readClipState(raw);
  if (clip) Object.assign(player, clip);
  return player;
}

export { MAX_CLIP_INDEX, MAX_CLIP_TICKS };

function readObjectives(raw) {
  if (!isObject(raw)) return null;
  const survivor = isObject(raw.survivor) ? {
    ...place(raw.survivor),
    yaw: number(raw.survivor.yaw, -1e4, 1e4),
    following: raw.survivor.following === true,
    moving: raw.survivor.moving === true,
    speed: number(raw.survivor.speed, 0, 50),
  } : null;
  return {
    mission: text(raw.mission, 32) || undefined,
    taken: list(raw.taken, 50).map((taken) => taken === true),
    exitUnlocked: raw.exitUnlocked === true,
    code: Array.from({ length: 3 }, (_, i) => whole(list(raw.code, 3)[i], 0, 9)),
    carryingRadio: raw.carryingRadio === true,
    carrierId: Number.isInteger(raw.carrierId) ? raw.carrierId : null,
    radioPlaced: raw.radioPlaced === true,
    wails: whole(raw.wails, 0, 1e6),
    survivor,
    dawnElapsed: number(raw.dawnElapsed, 0, 1e6),
    dawnDuration: number(raw.dawnDuration, 1, 1e6, 1),
    dawnWon: raw.dawnWon === true,
    fuelLoaded: whole(raw.fuelLoaded, 0, 10),
    keysLoaded: raw.keysLoaded === true,
    vehicleStarted: raw.vehicleStarted === true,
    startProgress: number(raw.startProgress, 0, 1),
    flashes: whole(raw.flashes, 0, 1e6),
    flashSpot: place(object(raw.flashSpot)),
    waitLeft: number(raw.waitLeft, 0, 1e6),
    waitStarted: raw.waitStarted === true,
    rescueArrived: raw.rescueArrived === true,
    holdProgress: list(raw.holdProgress, 10).map((progress) => number(progress, 0, 1)),
    delivered: whole(raw.delivered, 0, 20),
    checkpoint: raw.checkpoint === true,
    doorOpen: raw.doorOpen === true,
    blastProgress: number(raw.blastProgress, 0, 1),
    breakers: list(raw.breakers, 8).map(object).map((breaker) => ({
      order: Array.from({ length: 3 }, (_, i) => whole(list(breaker.order, 3)[i], 0, 2)),
      progress: whole(breaker.progress, 0, 3),
      solved: breaker.solved === true,
      revealed: breaker.revealed === true,
    })),
  };
}

/** Sound grenades, flares and the like that are lying about or in the air. */
function readActiveItem(raw) {
  return {
    id: raw.id,
    kind: raw.kind,
    ...place(raw),
    y: number(raw.y, -8, 20),
    landed: raw.landed === true,
    sprung: raw.sprung === true,
    snareVictimWildcard: raw.snareVictimWildcard === true,
    yaw: Number.isFinite(raw.yaw) ? number(raw.yaw, -10, 10) : undefined,
    vent: raw.vent === true || undefined,
  };
}

function readGates(raw) {
  if (!isObject(raw)) return null;
  return {
    open: list(raw.open, 8).map((n) => whole(n, 0, 8)).filter((n) => Number.isInteger(n)),
    runs: list(raw.runs, 8).filter(isObject).map((row) => ({
      id: text(row.id, 40),
      game: text(row.game, 24),
      solved: row.solved === true,
      state: isObject(row.state) ? row.state : {},
    })),
  };
}

/** The world as the host has it. */
export function readSnapshot(raw) {
  const state = object(raw);
  return {
    seconds: number(state.seconds, 0, 1e6),
    installed: whole(state.installed, 0, 20),
    powered: state.powered === true,
    players: list(state.players, MAX_PLAYERS).map((player) => readPlayer(object(player))),
    monster: readMonster(object(state.monster)),
    taken: list(state.taken, 500).filter(Number.isInteger),
    containers: list(state.containers, 80).filter(isObject).map((row) => ({
      i: whole(row.i, 0, 80),
      open: row.open === true,
      searched: row.searched === true,
      loot: list(row.loot, 3).map((kind) => (typeof kind === 'string' && kind.length <= 24 ? kind : null)),
      taken: list(row.taken, 3).map((t) => t === true),
    })),
    activeItems: list(state.activeItems, 40)
      .filter((item) => isObject(item) && Number.isInteger(item.id)
        && (DEPLOYABLE.includes(item.kind) || THROWABLE.includes(item.kind)))
      .map(readActiveItem),
    cries: list(state.cries, 8).filter((cry) => isObject(cry) && isCry(cry.kind))
      .map((cry) => ({ kind: cry.kind, strength: number(cry.strength, 0, 1.5, 1), at: isObject(cry.at) ? place(cry.at) : null })),
    hits: list(state.hits, 12).filter(isObject).map((hit) => ({
      kind: text(hit.kind, 24),
      monster: text(hit.monster, 24),
      wildcard: hit.wildcard === true,
      x: number(hit.x, -FAR, FAR),
      z: number(hit.z, -FAR, FAR),
      seconds: number(hit.seconds, 0, 30),
      frenzy: number(hit.frenzy, 0, 30),
      onWall: hit.onWall === true,
      salts: hit.salts === true,
    })),
    objectives: readObjectives(state.objectives),
    gates: readGates(state.gates),
    events: list(state.events, 50).filter(isObject).map((event) => ({
      to: Number.isInteger(event.to) ? event.to : null,
      text: text(event.text, 200),
      seconds: number(event.seconds, 0, 10),
      denied: event.denied === true,
      slipFree: event.slipFree === true,
    })),
    wildcard: typeof state.wildcard === 'string' && state.wildcard.length <= 24 ? state.wildcard : null,
    wildcards: list(state.wildcards, 24)
      .filter((id) => typeof id === 'string' && id.length <= 24)
      .slice(0, 24),
    banished: list(state.banished, 6)
      .filter((id) => typeof id === 'string' && id.length <= 24)
      .slice(0, 6),
    wildcardBodies: list(state.wildcardBodies, 24)
      .map((raw) => readWildcardBody(object(raw)))
      .filter((body) => body.kind),
    mapId: text(state.mapId, 24) || null,
    mapSeed: Number.isInteger(state.mapSeed) ? whole(state.mapSeed, 1, 1e9) : 0,
    teamTainted: state.teamTainted === true,
    extraMains: list(state.extraMains, 8)
      .filter((id) => typeof id === 'string' && id.length <= 24)
      .slice(0, 8),
    gauntlet: isObject(state.gauntlet) ? {
      seed: whole(state.gauntlet.seed, 0, 2 ** 32 - 1, 0),
      index: whole(state.gauntlet.index, 0, 20, 0),
      depth: whole(state.gauntlet.depth, 0, 20, 0),
      weekly: state.gauntlet.weekly === true,
    } : null,
    campaignChapter: whole(state.campaignChapter, 0, LAST_CHAPTER, 0),
    playMode: ['campaign', 'gauntlet', 'challenges', 'freeplay'].includes(state.playMode) ? state.playMode : '',
    freePlay: state.freePlay === true,
    handicap: isObject(state.handicap) ? {
      players: whole(state.handicap.players, 1, 4, 1),
      speedMul: number(state.handicap.speedMul, 0.5, 2, 1),
      senseMul: number(state.handicap.senseMul, 0.5, 2, 1),
      lootMul: number(state.handicap.lootMul, 0.5, 2, 1),
      salvageMul: number(state.handicap.salvageMul, 0.5, 2, 1),
      objectiveMul: number(state.handicap.objectiveMul, 0.5, 2, 1),
      reviveSeconds: number(state.handicap.reviveSeconds, 1, 10, 3.2),
      strayChanceMul: number(state.handicap.strayChanceMul, 0.5, 2, 1),
      evidenceNeeded: whole(state.handicap.evidenceNeeded, 1, 12, 5),
      supplyNeeded: whole(state.handicap.supplyNeeded, 1, 12, 4),
      dawnSeconds: whole(state.handicap.dawnSeconds, 60, 600, 420),
    } : null,
    unknown: state.unknown === true,
    identified: state.identified === true,
    identifyCorrect: state.identifyCorrect === true,
    lootPhase: state.lootPhase === true,
    signals: list(state.signals, 12).filter((row) => isObject(row) && isSignalKind(row.kind)).map((row) => ({
      id: whole(row.id, 1, 1e9, 1),
      from: whole(row.from, 0, 2 ** 31),
      kind: row.kind,
      ...place(row),
      name: text(row.name, 18),
      left: number(row.left, 0, 8),
    })),
    charmsTaken: list(state.charmsTaken, 8).filter((id) => typeof id === 'string' && id.length <= 40),
    foundCharms: isObject(state.foundCharms) ? Object.fromEntries(
      Object.entries(state.foundCharms).slice(0, 4).map(([id, ids]) => [id, list(ids, 8).filter((charm) => typeof charm === 'string' && charm.length <= 24)]),
    ) : undefined,
    charmIds: isObject(state.charmIds) ? Object.fromEntries(
      Object.entries(state.charmIds).slice(0, 4).map(([id, ids]) => [id, list(ids, 4).filter((charm) => typeof charm === 'string' && charm.length <= 24)]),
    ) : undefined,
    pendingCharm: isObject(state.pendingCharm) ? Object.fromEntries(
      Object.entries(state.pendingCharm).slice(0, 4).map(([id, charm]) => [id, typeof charm === 'string' ? charm.slice(0, 24) : null]),
    ) : undefined,
    drops: list(state.drops, 24).filter((row) => isObject(row) && Number.isInteger(row.id) && canShareItem(row.kind)).map((row) => ({
      id: whole(row.id, 1, 1e9, 1),
      kind: row.kind,
      charges: Number.isInteger(row.charges) ? whole(row.charges, 1, 9, null) : null,
      ...place(row),
      y: number(row.y, -5, 20, 0.12),
    })),
    possess: isObject(state.possess) ? {
      id: whole(state.possess.id, 0, 2 ** 31),
      phase: text(state.possess.phase, 12),
      t: number(state.possess.t, 0, 120),
      x: number(state.possess.x, -FAR, FAR),
      z: number(state.possess.z, -FAR, FAR),
      yaw: number(state.possess.yaw, -10, 10),
    } : null,
    infected: state.infected ? readInfected(state.infected) : null,
  };
}

/** How the round ended. */
export function readResult(raw) {
  const result = object(raw);
  return {
    escaped: result.escaped === true,
    reason: result.reason === 'survivor' ? 'survivor' : undefined,
    seconds: number(result.seconds, 0, 1e6),
    title: text(result.title, 80) || 'The round is over',
    note: text(result.note, 300),
    teamTainted: result.teamTainted === true,
    recap: readRecap(result.recap),
    recaps: readRecapMap(result.recaps),
    identifiedUnknown: result.identifiedUnknown === true,
    unknown: result.unknown === true,
  };
}
