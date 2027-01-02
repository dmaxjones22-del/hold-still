// Game threat state → human-readable animated GLB clip names.
import { inheritKind, lookupInherited } from '../monsters/families.js';
import { clipDurationOf, reviveClipName } from '../net/animSync.js';

const GET_UP = 'Revive Get Up';
const GET_UP_SECONDS = 1;
const reviveMemory = new Map();

/** Drop remembered revive endings. Tests share the local slot, which has no player id. */
export function resetReviveClipMemory() {
  reviveMemory.clear();
}

function reviveMemoryKey(remote) {
  return Number.isInteger(remote?.id) ? `p${remote.id}` : 'local';
}

function clipNow(remote) {
  if (Number.isFinite(remote?.clipNow)) return remote.clipNow;
  return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
}

/** Remember a finished tend so the reviver can stand up for the length of Get Up. */
function noteReviveEnding(remote) {
  const key = reviveMemoryKey(remote);
  const mem = reviveMemory.get(key) ?? { tending: false, getUpUntil: 0 };
  const tending = remote.reviveProgress > 0 && !remote.downed;
  const now = clipNow(remote);
  if (mem.tending && !tending && !remote.downed && !remote._playDeath) {
    const duration = clipDurationOf(GET_UP) || GET_UP_SECONDS;
    mem.getUpUntil = now + duration;
  }
  if (tending || remote.downed || remote._playDeath) mem.getUpUntil = 0;
  mem.tending = tending;
  reviveMemory.set(key, mem);
  return mem;
}

const WALK_AT = 0.45;
const RUN_AT = 3.2;
const IDLE = 'Idle';
const WALK = 'Walk';
const RUN = 'Run';
const STUNNED = 'Stunned';
const NOTICE = 'Notice';
const ATTACK = 'Attack';

function stunClip(threat) {
  const actions = threat.model?.actions;
  if (actions?.[STUNNED]) return STUNNED;
  if (actions?.Stun) return 'Stun';
  return STUNNED;
}

function stunned(threat) {
  if (threat.state === 'stunned' || (threat.pinned ?? 0) > 0) {
    return { name: stunClip(threat) };
  }
  return null;
}

function snared(threat) {
  if ((threat.snareHold ?? 0) > 0) {
    const name = stunClip(threat);
    return { name };
  }
  return null;
}

const FRENZY_CLIP = {
  still: 'Rush',
  moth: 'Fly',
  anesthetist: 'Stalk',
  puppeteer: 'Dragged',
  hunger: 'Hungry',
  hostess: 'Stalk',
  hush: 'Drift fast',
  shadow: 'Hunt',
  swarm: 'Drift',
  rot: 'Sway',
};

const NO_STUN_IDLE = {
  anesthetist: IDLE,
  hunger: IDLE,
  rot: 'Sway',
};

function frenzy(threat, kind) {
  if ((threat.frenzyFor ?? 0) > 0) return { name: FRENZY_CLIP[kind] ?? RUN, speed: 1.5 };
  return null;
}

function move(threat, idle = IDLE, walk = WALK, run = RUN) {
  const spd = threat.speed ?? 0;
  if (spd > RUN_AT) return { name: run, speed: Math.min(2, spd / 4.2) };
  if (spd > WALK_AT) return { name: walk, speed: Math.min(2, spd / 2.5) };
  return { name: idle };
}

/** Clip for each creature whose GLB has no Stunned clip. Its kill falls back to `attack` until it has kill clips. */
const BASIC_SETS = {
  wraith: { attack: 'Lunge', run: 'Fly', walk: 'Drift' },
  mourner: { attack: ATTACK, run: RUN },
  cold: { attack: ATTACK, run: RUN },
  inquisitor: { attack: ATTACK, run: RUN },
  caller: { attack: ATTACK, run: RUN },
  reflection: { attack: ATTACK, run: RUN },
  sleeper: { attack: ATTACK, run: 'Sprint' },
  illusioner: { attack: ATTACK, run: 'Rush', walk: 'Glide' },
  wendigo: { attack: ATTACK, run: 'Sprint' },
  shuck: { attack: 'Lunge', run: 'Run', walk: 'Prowl', idle: 'Watch' },
  gashadokuro: { attack: 'Grab', run: 'Walk', walk: 'Walk' },
  llorona: { attack: 'Attack', run: 'Rush', walk: 'Drift', idle: 'Weeping idle' },
  kuchisake: { attack: ATTACK, run: 'Stalk', walk: 'Stalk' },
  domovoi: { attack: 'Smother', run: 'Angry walk', walk: 'Scurry' },
  hungryghost: { attack: 'Reach and drain', run: 'Drift', walk: 'Drift', idle: 'Floating idle' },
  banshee: { attack: 'Wail', run: 'Drift', walk: 'Drift', idle: 'Drifting idle' },
  krasue: { attack: ATTACK, run: 'Dart', walk: 'Dart', idle: 'Hovering idle' },
  jorogumo: { attack: ATTACK, run: 'Scuttle', walk: 'Scuttle', idle: IDLE },
  kappa: { attack: 'Lunge and grab', run: 'Walk', walk: 'Walk' },
  lantern: { attack: 'Lunge', run: 'Walk', walk: 'Walk', idle: IDLE },
  twins: { attack: 'Sprint', run: 'Sprint', walk: 'Crawl', idle: 'Crawl' },
  'twins-watch': { attack: 'Head Snap', run: 'Head Snap', walk: IDLE, idle: IDLE },
  understudy: { attack: 'Ambush', run: 'Walk Smooth', walk: 'Walk Awkward', idle: IDLE },
  warden: { attack: 'Walk', run: 'Walk', walk: 'Walk', idle: IDLE },
  patientzero: { attack: 'Grab', run: 'Shamble', walk: 'Shamble', idle: IDLE },
};

export const fallbackKillClip = (kind) => lookupInherited(BASIC_SETS, kind, null)?.attack ?? 'kill';

function resolveBasicClip(kind, threat) {
  const { attack, run, walk = WALK, idle = IDLE } = BASIC_SETS[kind];
  const st = threat.state;
  const speed = threat.speed ?? 0;
  if (threat._playKill) return { name: attack, once: true };
  const effectiveRun = kind === 'llorona' && !threat.angry ? 'Drift' : run;
  if ((threat.frenzyFor ?? 0) > 0) return { name: effectiveRun, speed: 1.5 };
  if (st === 'stunned' || (threat.snareHold ?? 0) > 0) {
    if (kind === 'lantern') return { name: 'Flinch Light', once: true };
    if (kind === 'twins') return { name: 'Crawl', speed: 0.3 };
    if (threat.model?.actions?.Stun) return { name: 'Stun' };
    return { name: idle, speed: 0.35 };
  }
  switch (kind) {
    case 'wraith':
      if (st === 'windup') return { name: 'Wind-up', once: true };
      if (st === 'fly') return { name: 'Fly' };
      if (st === 'lunge') return { name: 'Lunge', once: true };
      if (threat.inWall) return { name: 'Through a wall' };
      return speed > 0.2 ? { name: 'Drift' } : { name: IDLE };
    case 'mourner':
      if (st === 'sniff' || st === 'search') return { name: 'Sniff' };
      break;
    case 'cold':
      if (speed > 2.2) return { name: RUN, speed: speed / 2.8 };
      if (speed > 0.2) return { name: WALK, speed: Math.max(0.6, speed / 1.3) };
      return { name: IDLE };
    case 'inquisitor':
      if (st === 'interrogate') return { name: 'Interrogate', once: true };
      break;
    case 'lantern':
      if (st === 'stunned' || (threat.snareHold ?? 0) > 0) return { name: 'Flinch Light', once: true };
      if (st === 'hunt' && speed > 3.2) return { name: 'Lunge', once: true };
      break;
    case 'twins':
      if (st === 'stunned') return { name: 'Crawl', speed: 0.3 };
      if (speed > 2.4) return { name: 'Sprint', speed: Math.min(1.4, speed / 3.2) };
      return { name: 'Crawl', speed: speed > 0.2 ? Math.max(0.6, speed / 1.4) : 0.35 };
    case 'twins-watch':
      if (st === 'look') return { name: 'Head Snap', once: true };
      return { name: IDLE };
    case 'understudy':
      if (st === 'ambush' && (threat.reach ?? 0) > 0.2) return { name: 'Ambush', once: true };
      if (threat._checkingHide) return { name: 'Check Hiding Spot', once: true };
      if ((threat.skill?.() ?? threat.skill ?? 0) > 0.45) {
        if (speed > 0.2) return { name: 'Walk Smooth', speed: Math.max(0.6, speed / 1.6) };
        return { name: IDLE };
      }
      if (speed > 0.2) return { name: 'Walk Awkward', speed: Math.max(0.5, speed / 1.4) };
      return { name: IDLE };
    case 'warden':
      if (threat._sealClip) return { name: threat._sealClip, once: true };
      break;
    case 'patientzero':
      if (st === 'stunned' || (threat.snareHold ?? 0) > 0) return { name: 'Knocked back', once: true };
      if (st === 'raise') return { name: 'Kneel and raise', once: true };
      if (st === 'windup') return { name: IDLE };
      if (st === 'lunge') return { name: 'Lunge', once: true };
      if (threat._playKill) return { name: 'Grab', once: true };
      return speed > 0.2 ? { name: 'Shamble', speed: Math.max(0.7, speed / 1.6) } : { name: IDLE };
    case 'caller':
      if (st === 'call') return { name: 'Call', once: true };
      break;
    case 'reflection':
      if (st === 'step-out' || threat.grinning) return speed > WALK_AT ? move(threat) : { name: 'Grin', once: true };
      break;
    case 'sleeper':
      if (st === 'asleep') return { name: 'Asleep' };
      if (st === 'stirring') return { name: 'Stirring', once: true };
      if (st === 'rise') return { name: 'Rise', once: true };
      if (st === 'chase') return speed > 0.4 ? { name: 'Sprint', speed: Math.min(1.4, speed / 5) } : { name: IDLE };
      break;
    case 'illusioner':
      if (st === 'windup') return { name: attack, once: true };
      if (st === 'haze') return threat.model?.exposed ? { name: IDLE } : { name: 'Haze drops', once: true };
      if (st === 'stalk') return speed > 0.3 ? { name: 'Rush' } : { name: IDLE };
      if (st === 'wander') return speed > 0.2 ? { name: 'Glide' } : { name: IDLE };
      break;
    case 'wendigo':
      if (st === 'perch') return { name: 'Perch' };
      if (st === 'climb') return { name: 'Climb' };
      if (st === 'drop' || st === 'hunt') return speed > 2 ? { name: 'Sprint' } : { name: ATTACK, once: st === 'drop' };
      break;
    case 'shuck':
      if (st === 'hunt') return { name: 'Run' };
      if (st === 'prowl') return speed > 0.3 ? { name: 'Prowl' } : { name: 'Watch' };
      return { name: 'Watch' };
    case 'gashadokuro':
      if (st === 'loom') return { name: 'Loom' };
      if (st === 'peer') return { name: 'Peer' };
      if (st === 'reach' || st === 'grab') return { name: 'Reach in' };
      break;
    case 'llorona':
      if (st === 'pleased') return { name: 'Pleased' };
      if (threat.angry || st === 'rush' || st === 'angry') return speed > 0.4 ? { name: threat.angry ? 'Rush' : 'Drift' } : { name: threat.angry ? 'Angry idle' : 'Weeping idle' };
      if (st === 'weep') return speed > 0.2 ? { name: 'Drift' } : { name: 'Weeping idle' };
      return speed > 0.2 ? { name: 'Drift' } : { name: 'Weeping idle' };
    case 'kuchisake':
      if (st === 'ask') return { name: 'Asks her question', once: true };
      if (st === 'reveal') return { name: 'Reveal', once: true };
      if (st === 'admire') return { name: 'Admires herself' };
      if (st === 'stalk') return { name: 'Stalk' };
      break;
    case 'domovoi':
      if (st === 'sit') return { name: 'Sits by the hearth' };
      if (st === 'accepts') return { name: 'Accepts the salt', once: true };
      if (st === 'grows') return { name: 'Grows angry', once: true };
      if (st === 'angry') return speed > 0.3 ? { name: 'Angry walk' } : { name: 'Angry idle' };
      break;
    case 'hungryghost':
      if (st === 'calmed') return { name: 'Calmed by the candle' };
      if (st === 'drain') return { name: 'Reach and drain' };
      return speed > 0.2 ? { name: 'Drift' } : { name: 'Floating idle' };
    case 'banshee':
      if (st === 'wail') return { name: 'Wail', once: true };
      if (st === 'point') return { name: 'Points at you', once: true };
      if (st === 'wrap') return { name: 'Wraps in the sheet', once: true };
      return speed > 0.2 ? { name: 'Drift' } : { name: 'Drifting idle' };
    case 'krasue':
      if (st === 'dart') return { name: 'Dart' };
      if (st === 'feed') return { name: 'Feeding' };
      return { name: 'Hovering idle' };
    case 'jorogumo':
      if (st === 'disguise') return { name: 'Disguised' };
      if (st === 'rise') return { name: 'Rises up', once: true };
      if (st === 'dying') return { name: 'Dies as the nest burns', once: true };
      if (st === 'scuttle') return { name: 'Scuttle' };
      break;
    case 'kappa':
      if (st === 'lurk') return { name: 'Lurking' };
      if (st === 'lunge') return { name: 'Lunge and grab', once: true };
      if (st === 'spill') return { name: 'Dish spills', once: true };
      if (st === 'retreat') return { name: 'Retreat', once: true };
      break;
  }
  return move(threat, idle, walk, run);
}

export function resolveAnimatedMonsterClip(kind, threat) {
  const look = inheritKind(kind);
  if (threat._playKill && threat._killClipName) {
    return { name: threat._killClipName, once: true, speed: 1 };
  }
  if (BASIC_SETS[look]) return resolveBasicClip(look, threat);
  if (look === 'rot') {
    if (threat.state === 'attack' || threat.state === 'grab') return { name: 'Grab' };
    if (threat.state === 'rise') return { name: 'Rise', once: true };
    if (threat.state === 'retract') return { name: 'Retract', once: true };
    return { name: 'Sway' };
  }
  const stun = stunned(threat) ?? snared(threat);
  if (stun) return NO_STUN_IDLE[look] ? { name: NO_STUN_IDLE[look], speed: 0.35 } : stun;
  const fr = frenzy(threat, look);
  if (fr) return fr;

  const st = threat.state;

  switch (look) {
    case 'watcher':
      if (threat._frozenWatch || threat.watched) return { name: 'Frozen (being watched)' };
      if (st === 'listen' || st === 'peek' || st === 'alert') return { name: NOTICE };
      if (st === 'attack' || st === 'hunt') return st === 'attack' ? { name: ATTACK } : move(threat);
      return move(threat);
    case 'hollow':
      if (st === 'entranced') return { name: 'Music Box' };
      if (st === 'listen' || st === 'alert') return { name: 'Hears you' };
      if (st === 'attack') return { name: ATTACK };
      return move(threat);
    case 'still': {
      const frozen = threat.model?.frozen ?? threat.frozen ?? 0;
      if (frozen > 0.5) return { name: 'Standing still' };
      if (st === 'rush' || (threat.speed ?? 0) > RUN_AT) return { name: 'Rush', speed: 1.2 };
      if ((threat.speed ?? 0) > WALK_AT) return { name: 'Move' };
      return { name: 'Head open' };
    }
    case 'crawler':
      if (threat.surface === 'ceiling') {
        return { name: 'Ceiling crawl', speed: Math.min(2, (threat.speed ?? 1) / 2.5) };
      }
      if (st === 'drop' || st === 'pounce') return { name: 'Pounce', once: true };
      if (st === 'charge' || st === 'chase') return { name: 'Run', speed: Math.min(2, (threat.speed ?? 3) / 3.5) };
      if (st === 'listen' || st === 'alert') return { name: 'Scream', once: true };
      if ((threat.speed ?? 0) > WALK_AT) return { name: 'Stalk' };
      return { name: IDLE };
    case 'mimic':
      if (threat.revealed || threat.model?.revealed) {
        if (threat._playReveal) return { name: 'Reveal', once: true };
        if (st === 'attack') return { name: ATTACK };
        if ((threat.speed ?? 0) > RUN_AT) {
          return { name: 'Run (true form)', speed: Math.min(2, (threat.speed ?? 3) / 4) };
        }
        if ((threat.speed ?? 0) > WALK_AT) return { name: 'Walk (true form)' };
        return { name: 'Idle (true form)' };
      }
      return move(threat);
    case 'tally':
      if (st === 'listen' || st === 'alert') return { name: 'Listens for breath' };
      if (st === 'attack') return { name: ATTACK };
      return move(threat);
    case 'moth':
      if (st === 'dive') return { name: 'Dive' };
      if (threat.surface === 'wall' || st === 'crawl') return { name: 'Crawl' };
      if ((threat.speed ?? 0) > 1.2) return { name: 'Fly', speed: Math.min(2, threat.speed / 3) };
      return { name: 'Hover' };
    case 'lullaby':
      if (st === 'dormant' || st === 'calm') return { name: IDLE };
      if (st === 'windDown') return { name: 'Winds down' };
      if (st === 'entranced') return { name: 'Dance' };
      return move(threat, IDLE, WALK, RUN);
    case 'anesthetist':
      if (threat._playKill) return { name: 'Kill', once: true };
      if (st === 'release') return { name: 'Release gas', once: true };
      if (st === 'stunned') return { name: IDLE, speed: 0.35 };
      if (st === 'stalk' || st === 'hunt') {
        return { name: 'Stalk', speed: Math.min(2, (threat.speed ?? 1.4) / 1.39) };
      }
      if (st === 'alert' || st === 'search') return { name: 'Investigate', once: true };
      if ((threat.speed ?? 0) > WALK_AT) return { name: 'Patrol', speed: Math.min(2, (threat.speed ?? 1.6) / 0.28) };
      return { name: IDLE };
    case 'taxidermist':
      if (st === 'work' || threat.working) return { name: 'Working' };
      if (st === 'attack') return { name: ATTACK };
      return move(threat);
    case 'grinner':
    case 'twins':
      if (st === 'recoil') return { name: 'Eyes open' };
      if (st === 'attack') return { name: ATTACK };
      if (threat.model?.grin > 0.5 || st === 'stalk') return { name: 'Staring' };
      return move(threat);
    case 'collector':
      if (st === 'snatch' || st === 'attack') return { name: 'Snatch' };
      if (st === 'stash') return { name: 'Stash in sack' };
      if (st === 'watch' || st === 'listen') return { name: NOTICE };
      return move(threat);
    case 'puppeteer':
      if (st === 'grab' || st === 'snatch') return { name: 'Grab (not a kill)' };
      if (threat.cutProgress > 0) return { name: 'Strings cut' };
      if (st === 'call' || st === 'lure') return { name: 'Calling' };
      return { name: 'Dragged', speed: Math.min(1.5, (threat.speed ?? 1) / 2) };
    case 'hunger':
      if (threat.sated > 0 || st === 'dormant') return { name: 'Fed asleep' };
      if (threat._feeding) return { name: 'Fed' };
      if (st === 'wake') return { name: 'Wakes' };
      if (threat.hunger > 0.3) return { name: 'Hungry' };
      return { name: IDLE };
    case 'faceless':
      if (threat._playReveal) return { name: 'Reveal scream', once: true };
      if (st === 'attack' || st === 'charge') return { name: ATTACK };
      return move(threat);
    case 'tenant':
      if (threat._playLock) return { name: 'Lock a locker', once: true };
      if (st === 'attack' || st === 'ambush') return { name: ATTACK };
      return move(threat);
    case 'warden':
      if (threat._playLock) return { name: 'Lock Door', once: true };
      return move(threat, IDLE, WALK, WALK);
    case 'hostess':
      if (st === 'resetting') return { name: 'Reset' };
      if (st === 'interrupt') return { name: 'Interrupted' };
      if (st === 'curtsy') return { name: 'Curtsy' };
      if (st === 'flee') return { name: 'Flee', speed: Math.min(2, (threat.speed ?? 3) / 2.8) };
      if (st === 'stalk') return { name: 'Stalk', speed: Math.min(2, (threat.speed ?? 2.5) / 2.5) };
      if (st === 'attack' || st === 'caught') return { name: ATTACK };
      return { name: 'Glide', speed: Math.min(1.6, (threat.speed ?? 1.5) / 2) };
    case 'echo':
      if (st === 'attack') return { name: ATTACK };
      return move(threat);
    case 'hush':
      if (threat.banished) return { name: 'Banished', once: true };
      if (threat._playOverload) return { name: 'Overload', once: true };
      if ((threat.speed ?? 0) > RUN_AT) {
        return { name: 'Drift fast', speed: Math.min(1.5, (threat.speed ?? 2) / 2.5) };
      }
      return { name: 'Drift' };
    case 'shadow':
      if (threat.banished) return { name: 'Banished', once: true };
      if (threat._playDetach) return { name: 'Peels off', once: true };
      if (threat._grabbing) return { name: 'Draining you' };
      if (!threat.detached) return { name: 'Attached to you' };
      if (threat._shadowLit) return { name: 'Slowed by the dark' };
      if (st === 'hunt' || (threat.speed ?? 0) > WALK_AT) {
        return { name: 'Hunt', speed: Math.min(2, (threat.speed ?? 3) / 3.2) };
      }
      return { name: 'Drift' };
    case 'swarm':
      if (threat._flareHits === 1) return { name: 'First flare', once: true };
      if (threat._flareHits >= 2) return { name: 'Second flare', once: true };
      if (st === 'call') return { name: 'Calling monsters' };
      if (st === 'surround') return { name: 'Around you' };
      if ((threat.speed ?? 0) > WALK_AT) return { name: 'Drift', speed: 1.2 };
      return { name: 'Hover' };
    default:
      if (st === 'attack') return { name: ATTACK };
      return move(threat);
  }
}

export function resolveAnimatedSurvivorClip(remote, variantKey = 'survivor') {
  void variantKey;
  if (remote._possessedClip) {
    const name = remote._possessedClip;
    const loop = name === 'Possessed Idle' || name === 'Possessed Walk';
    return { name, once: !loop, pairedPossessed: true };
  }
  if (remote._pairedKillClip) {
    return { name: remote._pairedKillClip, once: !remote._pairedKillLoop, pairedCoop: true, loop: !!remote._pairedKillLoop };
  }
  if (remote._playDeath) {
    noteReviveEnding(remote);
    return { name: 'Death', once: true };
  }
  const reviveMem = noteReviveEnding(remote);
  if (remote.sliding) return { name: 'Hurt', speed: 0.35 };
  const spd = Number.isFinite(remote.moveSpeed)
    ? remote.moveSpeed
    : Math.hypot((remote._tx ?? remote.x) - remote.x, (remote._tz ?? remote.z) - remote.z) / 0.05;
  if (remote.downed) {
    const helped = reviveClipName({ downed: true, helped: remote.helped === true });
    if (helped) return { name: helped, speed: 0.2 };
    if (spd > 0.2) return { name: 'Crouch walk', speed: 0.45 };
    return { name: 'Hurt', speed: 0.2 };
  }
  if (remote.reviveProgress > 0) return { name: 'Revive Tend' };
  if (reviveMem.getUpUntil > clipNow(remote)) return { name: GET_UP, once: true };
  if (remote.hidden) return { name: 'Hide in locker' };
  if (remote.asleep) return { name: 'Hold still' };
  if (remote.holdingBreath) return { name: 'Hold still' };
  const holdingTorch = remote.selected === (remote.inventory?.length ?? 3);
  const crouch = remote.crouching === true || (remote.eye ?? 1.65) < 1.2;
  if (crouch) {
    if (spd > 0.25) return { name: 'Crouch walk', speed: Math.min(1.8, spd / 1.4) };
    return { name: 'Crouch' };
  }
  // Survivor bodies have Run as the sprint gait; there is no separate Sprint clip.
  if (remote.sprinting || spd > 4) return { name: 'Run', speed: Math.min(2, Math.max(spd, 4.2) / 5) };
  if (spd > 0.35) return { name: 'Walk', speed: Math.min(1.8, spd / 2.7) };
  if (holdingTorch) return { name: 'Flashlight' };
  return { name: IDLE };
}

export function resolveAnimatedRescueSurvivorClip(state) {
  if (!state.following) return { name: 'Hurt', speed: 0.2 };
  if (state.moving) {
    const spd = state.speed ?? 0;
    if (spd > 3.5) return { name: 'Run', speed: Math.min(1.8, spd / 4) };
    return { name: 'Walk', speed: Math.min(1.6, spd / 2.5) };
  }
  return { name: IDLE };
}

export function resolveHungerPatchClip(threat) {
  if (threat.asleep || threat.sated > 0) return { name: 'Fed asleep' };
  if (threat._spread) return { name: 'Spreads in', once: true };
  if (threat.hunger > 0.4) return { name: 'Hungry' };
  return { name: IDLE };
}