// Maps threat / survivor state to rigged clip names (fallbacks handled in riggedBody).
import { isAnimatedTemplate } from './glbCache.js';
import { animatedPathForKey, animatedKeyForKind, KIND_ANIMATED_KEY } from './animatedKeys.js';
import { inheritKind, parentOf } from '../monsters/families.js';
import {
  resolveAnimatedMonsterClip,
  resolveAnimatedSurvivorClip,
  resolveAnimatedRescueSurvivorClip,
} from './animatedClips.js';

const WALK_AT = 0.45;
const RUN_AT = 3.2;

function stunnedPose(threat) {
  if (threat.state === 'stunned') return { name: 'stunned' };
  // Still One: thrown items pin without always entering `stunned` state.
  if ((threat.pinned ?? 0) > 0) return { name: 'stunned' };
  return null;
}

function locomotion(threat, idle = 'idle', walk = 'walk', run = 'run') {
  const stun = stunnedPose(threat);
  if (stun) return stun;
  if ((threat.snareHold ?? 0) > 0) return { name: 'snared' };
  if ((threat.frenzyFor ?? 0) > 0) return { name: 'frenzy' };
  const spd = threat.speed ?? 0;
  if (spd > RUN_AT) return { name: run, speed: Math.min(2, spd / 4.2) };
  if (spd > WALK_AT) return { name: walk, speed: Math.min(2, spd / 2.5) };
  return { name: idle };
}

export function resolveMonsterClip(kind, threat) {
  const look = inheritKind(kind);
  const animatedKey = animatedKeyForKind(kind, parentOf);
  if (isAnimatedTemplate(kind) || isAnimatedTemplate(look) || isAnimatedTemplate(animatedKey) || animatedPathForKey(kind) || animatedPathForKey(look) || animatedPathForKey(animatedKey)) {
    return resolveAnimatedMonsterClip(look, threat);
  }
  if (threat._playKill) return { name: 'kill', once: true, speed: 1, duration: 1.3 };
  if ((kind === 'faceless' || look === 'faceless') && threat._playReveal) {
    return { name: 'reveal_shriek', once: true, speed: 1 };
  }
  const stun = stunnedPose(threat);
  if (stun) return stun;
  const st = threat.state;
  if ((threat.snareHold ?? 0) > 0) return { name: 'snared' };
  if ((threat.frenzyFor ?? 0) > 0) return { name: 'frenzy' };

  switch (look) {
    case 'watcher':
      if (st === 'listen' || st === 'peek' || st === 'alert') return { name: 'search' };
      if (st === 'hunt') return locomotion(threat, 'idle', 'walk', 'run');
      return locomotion(threat);
    case 'hollow':
      if (st === 'listen' || st === 'entranced') return { name: st === 'entranced' ? 'calmed' : 'listen' };
      if (st === 'hunt' || st === 'charge') return locomotion(threat, 'idle', 'walk', 'run');
      return locomotion(threat);
    case 'still': {
      const frozen = threat.model?.frozen ?? threat.frozen ?? 1;
      if (frozen > 0.5) {
        const n = (threat._frozenPose ?? 0) % 3;
        return { name: `frozen_${n + 1}` };
      }
      return { name: 'move', speed: locomotion(threat, 'move', 'move', 'move').speed ?? 1 };
    }
    case 'crawler': {
      if (threat.surface === 'wall') return { name: 'wall_crawl', speed: Math.min(2, (threat.speed ?? 1) / 2.8) };
      if (threat.surface === 'ceiling') return { name: 'ceiling_crawl', speed: Math.min(2, (threat.speed ?? 1) / 2.8) };
      if (st === 'vent' || threat.retreat) return { name: 'retreat' };
      if (st === 'drop') return { name: 'drop' };
      if (st === 'chase' || st === 'climb') return { name: 'scurry', speed: Math.min(2.2, (threat.speed ?? 1) / 3.5) };
      return { name: 'crawl', speed: Math.min(1.8, (threat.speed ?? 1) / 2.2) };
    }
    case 'mimic':
      if (threat.revealed || threat.model?.revealed) return { name: 'reveal' };
      return locomotion(threat);
    case 'tally':
      if (st === 'listen' || st === 'alert') return { name: 'sniff' };
      if (st === 'hunt') return locomotion(threat, 'idle', 'walk', 'run');
      return locomotion(threat);
    case 'moth':
      if (st === 'dive') return { name: 'dive' };
      if (st === 'drawn') return { name: 'circle_light' };
      if ((threat.speed ?? 0) > 1.2) return { name: 'fly', speed: Math.min(2, threat.speed / 3) };
      return { name: 'hover' };
    case 'lullaby':
      if (st === 'dormant' || st === 'calm') return { name: 'idle_dormant' };
      if (st === 'wake' || st === 'alert') return { name: 'wake' };
      if (st === 'entranced') return { name: 'calmed' };
      return locomotion(threat);
    case 'anesthetist':
      if (st === 'release') return { name: 'Release gas' };
      if (st === 'stalk' || st === 'hunt') return { name: 'Stalk' };
      if (st === 'alert' || st === 'search') return { name: 'Investigate' };
      return locomotion(threat, 'Idle', 'Patrol', 'Stalk');
    case 'taxidermist':
      if ((threat.speed ?? 0) > 0.35 || st === 'lunge' || st === 'relocate') {
        return { name: 'snap_move', speed: Math.min(2, threat.speed / 3) };
      }
      return { name: 'pose_hold' };
    case 'grinner': {
      if (st === 'lunge' || st === 'stalk') return { name: 'lunge' };
      if (st === 'recoil') return { name: 'recoil' };
      if (threat.model?.grin > 0.5) return { name: 'lean' };
      return { name: 'idle_peek' };
    }
    case 'collector':
      if (threat.nest?.smashed) return { name: 'nest_destroyed' };
      if (st === 'watch') return { name: 'watch' };
      if (st === 'snatch') return { name: 'snatch' };
      if (st === 'retreat') return { name: 'retreat' };
      if (st === 'bait') return { name: 'prowl' };
      return { name: st === 'prowl' ? 'prowl' : 'idle' };
    case 'puppeteer':
      if (st === 'snatch' || st === 'grab') return { name: 'grab' };
      if (threat.cutProgress > 0) return { name: 'string_cut' };
      if (st === 'call' || st === 'lure') return { name: 'call' };
      return locomotion(threat, 'idle', 'dangle_walk', 'dangle_walk');
    case 'hunger':
      if (threat.sated > 0 || st === 'dormant') return { name: 'dormant' };
      if (st === 'reach') return { name: 'spread' };
      if (threat._feeding) return { name: 'feed' };
      return { name: threat.hunger > 0.5 ? 'pulse' : 'idle' };
    case 'faceless':
      if (threat.revealed && (st === 'charge' || st === 'attack')) {
        return { name: 'charge', speed: Math.min(2, (threat.speed ?? 5) / 4) };
      }
      if (!threat.revealed) {
        if ((threat.stillFor ?? 0) < 4.5) return { name: 'idle' };
        return { name: 'drift', speed: Math.min(1.4, (threat.speed ?? 0.8) / 1.2) };
      }
      return { name: 'attack' };
    case 'tenant':
      if (threat.banished) return { name: 'trapped' };
      if (threat._playLock) return { name: 'lock', once: true };
      if (st === 'ambush') return { name: 'ambush_run', speed: Math.min(2, (threat.speed ?? 3.5) / 3) };
      if (st === 'attack') return { name: 'attack' };
      return locomotion(threat, 'idle', 'walk', 'walk');
    case 'hostess':
      if (st === 'resetting') return { name: 'reset' };
      if (st === 'flee') return { name: 'flee', speed: Math.min(2, (threat.speed ?? 3) / 2.8) };
      if (st === 'stalk') return { name: 'stalk', speed: Math.min(2, (threat.speed ?? 2.5) / 2.5) };
      if (st === 'attack' || st === 'caught') return { name: 'attack' };
      return { name: 'glide', speed: Math.min(1.6, (threat.speed ?? 1.5) / 2) };
    case 'echo':
      if (st === 'attack') return { name: 'attack' };
      if ((threat.speed ?? 0) > RUN_AT) return { name: 'run', speed: Math.min(2, threat.speed / 4) };
      if ((threat.speed ?? 0) > WALK_AT) {
        return { name: 'walk_trail', speed: Math.min(2, threat.speed / 2.5) };
      }
      return { name: 'idle' };
    case 'hush':
      if (threat.banished) return { name: 'banished', once: true };
      if (threat._playOverload) return { name: 'overload', once: true };
      if ((threat.speed ?? 0) > WALK_AT) {
        return { name: 'drift', speed: Math.min(1.5, (threat.speed ?? 0.8) / 1.2) };
      }
      return { name: 'float_idle' };
    case 'shadow':
      if (threat.banished) return { name: 'dissolve', once: true };
      if (threat._playDetach) return { name: 'detach', once: true };
      if (threat._grabbing) return { name: 'grab' };
      if (!threat.detached) return { name: 'attached' };
      if (threat._shadowLit) {
        return { name: 'stalk_fast', speed: Math.min(2, (threat.speed ?? 3) / 3.2) };
      }
      return { name: 'creep', speed: Math.min(1.4, (threat.speed ?? 0.8) / 1.5) };
    default:
      if (st === 'hunt' || st === 'attack') return { name: 'attack' };
      return locomotion(threat);
  }
}

export function resolveSurvivorClip(remote, variantKey = 'survivor') {
  const key = typeof variantKey === 'number'
    ? ['survivor', 'survivor-grey', 'survivor-olive', 'survivor-rust'][variantKey % 4]
    : variantKey;
  if (isAnimatedTemplate(key)) return resolveAnimatedSurvivorClip(remote, key);
  if (remote.sliding) return { name: 'slide' };
  if (remote.downed) return { name: 'downed' };
  if (remote.reviveProgress > 0) return { name: 'revive' };
  if (remote.hidden) return { name: 'hide' };
  if (remote.holdingBreath) return { name: 'hold_breath' };
  const spd = Number.isFinite(remote.moveSpeed)
    ? remote.moveSpeed
    : Math.hypot((remote._tx ?? remote.x) - remote.x, (remote._tz ?? remote.z) - remote.z) / 0.05;
  const crouch = (remote.eye ?? 1.65) < 1.2;
  if (crouch) {
    if (spd > 0.5) return { name: 'crouch_walk', speed: Math.min(1.8, spd / 2) };
    return { name: 'crouch_idle' };
  }
  if (remote.sprinting || spd > 4) return { name: 'run', speed: Math.min(2, Math.max(spd, 4.2) / 5) };
  if (spd > 0.35) return { name: 'walk', speed: Math.min(1.8, spd / 2.7) };
  return { name: 'idle' };
}

export function resolveRescueSurvivorClip(state, variantKey = 'survivor') {
  if (isAnimatedTemplate(variantKey)) return resolveAnimatedRescueSurvivorClip(state);
  if (!state.following) return { name: 'downed' };
  if (state.moving) {
    const spd = state.speed ?? 0;
    if (spd > 3.5) return { name: 'run', speed: Math.min(1.8, spd / 4) };
    return { name: 'walk', speed: Math.min(1.6, spd / 2.5) };
  }
  return { name: 'idle' };
}