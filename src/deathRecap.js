// Death recaps: snapshot what gave the player away at kill time, then turn that
// into results-screen lines. Pure data — no Three.js — so node tests can run it.

import { parentOf } from './monsters/families.js';
import { senseForKind as senseFromTable } from './senses.js';

const HEARING = new Set([
  'watcher', 'hollow', 'crawler', 'mimic', 'tally', 'lullaby', 'anesthetist', 'sleeper',
  'inquisitor', 'echo', 'understudy', 'twins',
]);
const SIGHT = new Set(['still', 'moth', 'lantern', 'grinner', 'taxidermist', 'patientzero']);
const SCENT = new Set(['mourner', 'wendigo']);
const SOUL = new Set(['wraith']);

const KIND_NAMES = {
  watcher: 'the Watcher',
  still: 'the Still One',
  hollow: 'the Hollow',
  crawler: 'the Crawler',
  mimic: 'the Mimic',
  twins: 'the Twins',
  moth: 'the Moth',
  lullaby: 'the Lullaby',
  anesthetist: 'the Anesthetist',
  taxidermist: 'the Taxidermist',
  grinner: 'the Grinner',
  wraith: 'the Wraith',
  mourner: 'the Mourner',
  lantern: 'the Lantern Man',
  inquisitor: 'the Inquisitor',
  sleeper: 'the Sleeper',
  rot: 'the Rot',
  echo: 'the Echo',
  wendigo: 'the Wendigo',
  understudy: 'the Understudy',
  gashadokuro: 'the Gashadokuro',
  tally: 'the Tally',
  cold: 'the Cold One',
  shuck: 'Black Shuck',
  patientzero: 'Patient Zero',
  zombie: 'a raised body',
};

export function monsterLabel(kind, { hidden = false } = {}) {
  if (hidden) return 'it';
  return KIND_NAMES[kind] ?? (kind ? `the ${kind}` : 'it');
}

export function senseForKind(kind) {
  if (SIGHT.has(kind)) return 'sight';
  if (SCENT.has(kind)) return 'scent';
  if (SOUL.has(kind)) return 'soul';
  if (HEARING.has(kind)) return 'hearing';
  if (kind === 'rot') return 'physical';
  const inherited = senseFromTable(kind, parentOf);
  if (inherited && inherited !== 'hearing') return inherited;
  const parent = parentOf(kind);
  if (parent) return senseForKind(parent);
  return inherited || 'hearing';
}

function speedOf(player) {
  const v = player?.velocity;
  if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) return Math.hypot(v.x, v.z);
  return 0;
}

function actionOf(player) {
  if (!player) return 'still';
  if (player.locker) return 'hiding';
  const speed = speedOf(player);
  if (player.adrenaline > 0 || speed > 3.3) return 'sprinted';
  if (player.crouching && speed > 0.2) return 'crept';
  if (speed > 0.2) return 'moved';
  if (!player.isStill && (player.fidget ?? 0) > 8) return 'looked';
  return 'still';
}

function distanceOf(killer, victim) {
  if (!killer || !victim) return null;
  if (typeof killer.distanceTo === 'function') {
    const d = killer.distanceTo(victim);
    if (Number.isFinite(d)) return d;
  }
  const ax = killer.x ?? killer.at?.x;
  const az = killer.z ?? killer.at?.z;
  const bx = victim.x ?? victim.at?.x;
  const bz = victim.z ?? victim.at?.z;
  if ([ax, az, bx, bz].every(Number.isFinite)) return Math.hypot(ax - bx, az - bz);
  return null;
}

/** Capture the triggering event at kill / down time. */
export function captureKillContext(game, { reason = 'chase', by = null, victim = null } = {}) {
  const killer = by ?? game?.killer ?? game?.monster ?? null;
  const player = victim ?? game?.player ?? null;
  const kind = killer?.kind ?? killer?.wildcard?.kind ?? game?.monster?.kind ?? 'hollow';
  const mainKind = game?.monster?.kind ?? kind;
  const distance = distanceOf(killer, player);
  const action = actionOf(player);
  const flashlightOn = !!(player?.flashlightOn);
  const sprinting = action === 'sprinted';
  const sense = senseForKind(kind);
  return {
    reason: String(reason || 'chase').slice(0, 24),
    killerKind: String(kind).slice(0, 24),
    mainKind: String(mainKind).slice(0, 24),
    sense,
    distance: Number.isFinite(distance) ? Math.round(distance * 10) / 10 : null,
    action,
    flashlightOn,
    sprinting,
    crouching: !!player?.crouching,
    holdingBreath: !!player?.holdingBreath,
    loudness: Number.isFinite(game?.loudness) ? Math.round(game.loudness * 100) / 100 : 0,
    hiddenIdentity: !!(game?.unknownMode && !game?.monsterIdentified),
  };
}

function metres(n) {
  if (!Number.isFinite(n)) return null;
  const rounded = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return `${rounded} m`;
}

/** Human-readable recap lines for the results screen. */
export function formatDeathRecap(ctx) {
  if (!ctx || typeof ctx !== 'object') return [];
  const name = monsterLabel(ctx.killerKind, { hidden: !!ctx.hiddenIdentity });
  const dist = metres(ctx.distance);
  const lines = [];

  if (ctx.reason === 'moved' && dist) {
    lines.push(`You moved ${dist} from ${name}.`);
  } else if (ctx.reason === 'moved') {
    lines.push(`You moved while ${name} was close.`);
  }

  if (ctx.flashlightOn && (ctx.sense === 'sight' || ctx.killerKind === 'watcher' || ctx.killerKind === 'moth' || ctx.killerKind === 'lantern')) {
    lines.push(`Your flashlight was on near ${name}.`);
  }

  if (ctx.sprinting || ctx.action === 'sprinted') {
    if (ctx.sense === 'scent' || ctx.killerKind === 'wendigo' || ctx.killerKind === 'mourner') {
      lines.push(`You sprinted and ${name} followed your trail.`);
    } else {
      lines.push(`You sprinted, and ${name} heard it.`);
    }
  } else if (ctx.action === 'moved' && ctx.reason !== 'moved') {
    if (dist) lines.push(`You moved ${dist} from ${name}.`);
    else lines.push(`You were moving when ${name} closed in.`);
  } else if (ctx.action === 'looked') {
    lines.push(`You looked around while ${name} was close.`);
  }

  if (ctx.holdingBreath === false && ctx.killerKind === 'tally' && (ctx.reason === 'gasp' || ctx.reason === 'breath')) {
    lines.push('Your breath ran out, and the Tally heard the gasp.');
  }

  if (ctx.reason === 'dark') lines.push(`You were in the dark, and ${name} saw you.`);
  if (ctx.reason === 'dive') lines.push(`${name[0].toUpperCase()}${name.slice(1)} dove on your light.`);
  if (ctx.reason === 'drop') lines.push(`${name[0].toUpperCase()}${name.slice(1)} dropped onto you.`);
  if (ctx.reason === 'bleed') lines.push('You bled out before anyone reached you.');
  if (ctx.reason === 'survivor') lines.push('It found the survivor.');
  if (ctx.reason === 'sleep') lines.push(`You fell asleep in the gas, and ${name} followed the snoring.`);
  if (ctx.reason === 'chase' && !lines.length) {
    if (dist) lines.push(`${name[0].toUpperCase()}${name.slice(1)} caught you ${dist} away.`);
    else lines.push(`${name[0].toUpperCase()}${name.slice(1)} caught you.`);
  }

  if (!lines.length) {
    if (dist) lines.push(`${name[0].toUpperCase()}${name.slice(1)} caught you ${dist} away.`);
    else lines.push('It caught you.');
  }

  const senseLine = {
    hearing: `${name[0].toUpperCase()}${name.slice(1)} hunts by sound.`,
    sight: `${name[0].toUpperCase()}${name.slice(1)} hunts by sight.`,
    scent: `${name[0].toUpperCase()}${name.slice(1)} hunts by scent.`,
    soul: `${name[0].toUpperCase()}${name.slice(1)} feels souls nearby.`,
    physical: `${name[0].toUpperCase()}${name.slice(1)} feels movement underfoot.`,
  }[ctx.sense];
  if (senseLine && lines.length < 3) lines.push(senseLine);

  return [...new Set(lines)].slice(0, 4);
}

export function recapPayload(ctx) {
  if (!ctx) return null;
  return {
    ...ctx,
    lines: formatDeathRecap(ctx),
  };
}

export function readRecap(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ctx = {
    reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 24) : 'chase',
    killerKind: typeof raw.killerKind === 'string' && /^[a-z0-9_-]{1,24}$/.test(raw.killerKind) ? raw.killerKind : 'hollow',
    mainKind: typeof raw.mainKind === 'string' ? raw.mainKind.slice(0, 24) : '',
    sense: typeof raw.sense === 'string' ? raw.sense.slice(0, 16) : 'hearing',
    distance: Number.isFinite(raw.distance) ? Math.max(0, Math.min(200, raw.distance)) : null,
    action: typeof raw.action === 'string' ? raw.action.slice(0, 16) : 'still',
    flashlightOn: raw.flashlightOn === true,
    sprinting: raw.sprinting === true,
    crouching: raw.crouching === true,
    holdingBreath: raw.holdingBreath === true,
    loudness: Number.isFinite(raw.loudness) ? Math.max(0, Math.min(1, raw.loudness)) : 0,
    hiddenIdentity: raw.hiddenIdentity === true,
  };
  const lines = Array.isArray(raw.lines)
    ? raw.lines.filter((line) => typeof line === 'string').map((line) => line.slice(0, 160)).slice(0, 4)
    : formatDeathRecap(ctx);
  return { ...ctx, lines: lines.length ? lines : formatDeathRecap(ctx) };
}

export function readRecapMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d{1,8}$/.test(String(key)) && key !== 'solo') continue;
    const recap = readRecap(value);
    if (recap) out[key] = recap;
  }
  return out;
}
