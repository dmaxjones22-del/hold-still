import { countObjectiveSteps } from './objectiveSteps.js';

export function createRunStats() {
  return {
    monstersStunned: 0,
    revivesByPlayer: new Map(),
    straysRemoved: 0,
    straysPleased: 0,
    teamTainted: false,
  };
}

export function noteMonsterStun(game) {
  if (!game?.runStats) return;
  const coop = game.coop;
  if (coop?.active && !coop.isHost) return;
  game.runStats.monstersStunned += 1;
}

export function noteRevive(game, helperId) {
  if (!game?.runStats || !helperId) return;
  const map = game.runStats.revivesByPlayer;
  map.set(helperId, (map.get(helperId) || 0) + 1);
}

export function noteStrayRemoved(game) {
  if (!game?.runStats) return;
  if (game.coop?.active && !game.coop.isHost) return;
  game.runStats.straysRemoved += 1;
}

export function noteStrayPleased(game) {
  if (!game?.runStats) return;
  if (game.coop?.active && !game.coop.isHost) return;
  game.runStats.straysPleased += 1;
}

export function buildRunSummary(game, { escaped, seconds, coopPlayerId } = {}) {
  const stats = game?.runStats ?? createRunStats();
  const wildcardCount = game?.wildcardIds?.length ?? (game?.wildcard ? 1 : 0);
  const settings = game.coop?.settings ?? {};
  const wildcardMax = settings.wildcardMax ?? game.wildcardMax ?? 1;
  const wildcardChance = settings.wildcardChance ?? (game.wildcardChance <= 1 ? game.wildcardChance * 100 : game.wildcardChance);

  const playerId = coopPlayerId ?? game.coop?.playerId ?? 'solo';
  const teammatesRevived = stats.revivesByPlayer?.get(playerId) || 0;
  const player = game?.player;
  const charmsHeld = [...new Set([
    ...(player?.heldCharmIds ?? []),
    ...(player?.runFoundCharms ?? []),
    ...(player?.charmIds ?? []),
  ])];

  return {
    escaped: !!escaped,
    seconds: seconds ?? game.seconds ?? 0,
    objectiveSteps: countObjectiveSteps(game),
    monstersStunned: stats.monstersStunned || 0,
    teammatesRevived,
    wildcardCount,
    wildcardMax,
    wildcardChance,
    monsterKind: game?.monster?.kind ?? null,
    straysRemoved: stats.straysRemoved || 0,
    straysPleased: stats.straysPleased || 0,
    charmsHeld,
    escapedWithCharm: !!escaped && charmsHeld.length > 0,
    unknownMode: !!game?.unknownMode,
    identifiedUnknown: !!(game?.unknownMode && game?.identifyCorrect),
  };
}
