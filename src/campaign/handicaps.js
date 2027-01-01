// Co-op / party-size handicaps. ~5% per extra living player at level start.
// Solo uses the 1-player row. Deaths during a level do not lower these values.

import { DAWN_SECONDS_DEFAULT } from '../modes/logic.js';
import { REVIVE_SECONDS } from '../net/protocol.js';

export const HANDICAP_PER_EXTRA = 0.05;
export const SALVAGE_PER_EXTRA = 0.04;
export const SPEED_MUL_CAP = 1.25;

export function clampPlayerCount(n) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v < 1) return 1;
  return Math.min(4, v);
}

export function handicapForPlayers(count) {
  const players = clampPlayerCount(count);
  const extra = players - 1;
  const speedMul = Math.min(SPEED_MUL_CAP, 1 + HANDICAP_PER_EXTRA * extra);
  const senseMul = 1 + HANDICAP_PER_EXTRA * extra;
  const lootMul = 1 - HANDICAP_PER_EXTRA * extra;
  const objectiveMul = 1 + HANDICAP_PER_EXTRA * extra;
  const salvageMul = 1 + SALVAGE_PER_EXTRA * extra;
  const strayChanceMul = 1 + HANDICAP_PER_EXTRA * extra;
  const reviveSeconds = +(REVIVE_SECONDS * (1 + HANDICAP_PER_EXTRA * extra)).toFixed(4);
  return {
    players,
    speedMul,
    senseMul,
    lootMul,
    salvageMul,
    objectiveMul,
    reviveSeconds,
    strayChanceMul,
    evidenceNeeded: players >= 3 ? 6 : 5,
    supplyNeeded: players >= 4 ? 5 : 4,
    dawnSeconds: Math.round(DAWN_SECONDS_DEFAULT * objectiveMul),
  };
}

/** Living roster size at the start of a level (deaths later do not shrink this). */
export function startingPlayerCount(game) {
  // Gauntlet keeps the starting party size: dead teammates stay out, they do not make later nights easier.
  if (game?.gauntletRun?.players) return clampPlayerCount(game.gauntletRun.players);
  if (!game?.coop?.active) return 1;
  const roster = game.coop.roster ?? [];
  const living = roster.filter((p) => p && !p.dead && !p.gone);
  return clampPlayerCount(living.length || roster.length || 1);
}

export function applyHandicapToGame(game, handicap = game?.handicap) {
  if (!game || !handicap) return;
  game.handicap = handicap;
  const mods = game.perkMods ?? (game.perkMods = {});
  mods.containerSpawnMul = (Number(mods.containerSpawnMul) > 0 ? mods.containerSpawnMul : 1) * handicap.lootMul;
  mods.salvageMul = handicap.salvageMul;
  if (game.player) game.player.handicapSenseMul = handicap.senseMul;
  applyHandicapToThreat(game.monster, handicap);
  for (const stray of game.wildcards ?? []) applyHandicapToThreat(stray, handicap);
}

export function applyHandicapToThreat(threat, handicap) {
  if (!threat || !handicap) return;
  if (threat.kind === 'rot') {
    threat.handicapSpreadMul = handicap.speedMul;
    threat.handicapSpeedMul = 1;
  } else {
    threat.handicapSpeedMul = handicap.speedMul;
    threat.handicapSpreadMul = 1;
  }
}

export function scaleStrayChance(base, strayChanceMul) {
  const c = Number(base);
  if (!Number.isFinite(c)) return 0;
  const mul = Number(strayChanceMul);
  const m = Number.isFinite(mul) && mul > 0 ? mul : 1;
  return Math.min(1, Math.max(0, c * m));
}
