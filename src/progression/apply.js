import { computePayout, unlocksBetweenLevels } from './payouts.js';
import { buildRunSummary } from './runStats.js';
import { consumeEquippedForRun } from './purchases.js';
import { isFlashlight, isInventoryItem, itemInPlay, stripFlashlightFromList } from '../inventory.js';
import { evaluateChallenges } from './challenges.js';
import { charmsKeptOnEscape, charmsLostOnDeath } from '../charms.js';
import { applyCleanEscapes, isCleanEscape, matchThreatKinds } from '../trophies.js';
import { chapterById, shouldUnlockChapterOnResult } from '../campaign/progress.js';
import { CAMPAIGN_FINALE } from '../campaign/limits.js';
import { boardForPlayers, GAUNTLET_CONQUEROR } from '../gauntlet/config.js';
import { clearGauntletLevel, markGauntletCheckpoint, persistableGauntletSave } from '../gauntlet/run.js';
import { isFreePlayRun } from '../playFlow.js';
import { grantGauntletNightRewards } from '../gauntlet/rewards.js';
import { grantCampaignCompletion } from '../campaign/rewards.js';
import { DAILY_REWARDS, utcDateKey } from '../daily/day.js';
import { dailyAttemptForToday } from '../daily/attempt.js';

export function applyRunRewards(store, game, result, { coopPlayerId } = {}) {
  const summary = buildRunSummary(game, {
    escaped: result.escaped,
    seconds: result.seconds,
    coopPlayerId,
  });
  const player = game?.player;
  const profile = store.get();
  const freePlay = isFreePlayRun(game);
  summary.playerLevel = store.level;
  summary.freePlay = freePlay;
  if (result?.identifiedUnknown) summary.identifiedUnknown = true;
  summary.firstEscapeThreat = !freePlay && !!(summary.escaped && summary.monsterKind && !profile.firstEscapes?.[summary.monsterKind]);
  const chapterId = Number(game?.campaignChapter) || 0;
  const chapter = chapterById(chapterId);
  const teamWin = shouldUnlockChapterOnResult(result);
  const coopClear = !!(game?.coop?.active);
  const trackDone = coopClear ? (profile.campaignProgress?.coop ?? []) : (profile.campaignProgress?.solo ?? profile.completedChapters ?? []);
  summary.firstClearChapter = !freePlay && !!(teamWin && chapter && !trackDone.includes(chapter.id));
  if (!freePlay && teamWin && chapter) store.completeCampaignChapter(chapter.id, { coop: coopClear });
  if (!freePlay && teamWin && chapter?.id === CAMPAIGN_FINALE) {
    summary.campaignRewards = grantCampaignCompletion(store);
  }

  const skipChallengeRewards = freePlay || !!(game?.gauntletRun || game?.weekly);
  const dailyDate = game?.dailyPlan?.date || utcDateKey();
  const dailyAttempt = game?.daily ? dailyAttemptForToday(profile.dailyAttempt, dailyDate) : null;
  const dailyScored = !!(game?.daily && dailyAttempt && !dailyAttempt.scored);
  if (!freePlay && game?.gauntletRun) {
    const players = game.coop?.roster?.length || game.gauntletRun.players || 1;
    const board = game.gauntletRun.board || boardForPlayers(players);
    const deadIds = [];
    if (game.coop?.active) {
      if (game.coop.dead && game.coop.playerId != null) deadIds.push(game.coop.playerId);
      for (const remote of game.coop.remotes?.values?.() ?? []) {
        if (remote?.dead) deadIds.push(remote.id);
      }
    }
    const next = clearGauntletLevel(game.gauntletRun, {
      escaped: !!result.escaped,
      clean: isCleanEscape(game, result.escaped),
      deadIds,
      activeMs: Math.round((result.seconds || 0) * 1000),
    });
    next.board = board;
    next.players = players;
    if (game.coop?.roster?.length) {
      next.party = game.coop.roster.map((p) => ({ id: p.id, name: p.name || `Player ${p.id}` }));
      next.players = next.party.length;
    } else if (!next.party?.length) {
      next.party = [{ id: 0, name: 'solo' }];
    }
    if (game.player?.inventory?.slots) {
      next.inventory = stripFlashlightFromList(game.player.inventory.slots.filter(Boolean));
      next.inventorySlots = game.player.inventory.slots.length;
    }
    if (game.player?.battery != null) next.battery = game.player.battery;
    let nightRewards = null;
    next.rewardedDepth = result.escaped ? next.depth : (game.gauntletRun?.rewardedDepth || 0);
    const checkpointed = next.ended ? next : markGauntletCheckpoint(next);
    store.recordGauntletDepth(board, next.depth, !!next.won);
    if (result.escaped) {
      const selfDead = !!(game.coop?.active && game.coop.dead);
      nightRewards = grantGauntletNightRewards(store, {
        depth: next.depth,
        players: next.players || players,
        died: selfDead || deadIds.length > 0,
        won: !!next.won,
        paidThrough: game.gauntletRun?.rewardedDepth || 0,
      });
    }
    store.saveGauntletRun(next.ended ? null : persistableGauntletSave(checkpointed));
    summary.gauntlet = {
      depth: next.depth,
      ended: next.ended,
      won: next.won,
      weekly: !!next.weekly,
      board,
      modifiers: next.modifiers ?? [],
      conqueror: next.won ? GAUNTLET_CONQUEROR : null,
      nightRewards,
    };
    game.gauntletRun = next.ended ? null : checkpointed;
  }

  if (!freePlay && summary.escaped) {
    store.unlockCharms(charmsKeptOnEscape(player));
  } else if (!summary.escaped) {
    charmsLostOnDeath(player);
  }

  const payout = computePayout(summary);
  if (game?.daily) {
    summary.daily = {
      date: dailyDate,
      scored: dailyScored,
      practice: !dailyScored,
    };
    if (dailyScored) {
      payout.lines.push({
        key: 'daily',
        label: 'Daily run',
        xp: DAILY_REWARDS.scored.xp,
        marks: DAILY_REWARDS.scored.marks,
      });
      payout.xp += DAILY_REWARDS.scored.xp;
      payout.marks += DAILY_REWARDS.scored.marks;
      if (summary.escaped) {
        payout.lines.push({
          key: 'dailyEscape',
          label: 'Daily escape',
          xp: DAILY_REWARDS.escaped.xp,
          marks: DAILY_REWARDS.escaped.marks,
        });
        payout.xp += DAILY_REWARDS.escaped.xp;
        payout.marks += DAILY_REWARDS.escaped.marks;
      }
    }
    store.saveDailyAttempt({
      date: dailyDate,
      scored: true,
      practice: dailyScored ? (dailyAttempt?.practice || 0) : (dailyAttempt?.practice || 0) + 1,
    });
  }
  if (!freePlay && isCleanEscape(game, summary.escaped, result)) {
    const awarded = applyCleanEscapes(store.stored(), matchThreatKinds(game));
    const d = store.stored();
    d.cleanEscapes = awarded.cleanEscapes;
    d.unlockedCosmetics = awarded.unlockedCosmetics;
    store.save(d, { asStored: true });
    payout.lines.push(...awarded.lines);
  }
  const challenges = skipChallengeRewards ? [] : evaluateChallenges(store.get(), summary);
  const challengeReward = store.completeChallenges(challenges);
  if (challengeReward.marks) {
    payout.lines.push({
      key: 'challenges',
      label: challengeReward.newly.map((c) => c.label ?? c.id).join(', '),
      xp: 0,
      marks: challengeReward.marks,
    });
    payout.marks += challengeReward.marks;
  }

  const levelMeta = store.addRewards({ xp: payout.xp, marks: payout.marks }, {
    escaped: summary.escaped,
    seconds: summary.seconds,
    monstersStunned: summary.monstersStunned,
    teammatesRevived: summary.teammatesRevived,
    straysRemoved: summary.straysRemoved,
    straysPleased: summary.straysPleased,
    monsterKind: summary.monsterKind,
    skipFirstEscape: freePlay,
  });
  const unlocks = levelMeta.leveledUp
    ? unlocksBetweenLevels(levelMeta.beforeLevel, levelMeta.afterLevel)
    : [];
  const kept = !freePlay && summary.escaped ? charmsKeptOnEscape(player) : [];
  return { summary, payout, levelMeta, unlocks, challenges: challengeReward.newly, charmsKept: kept };
}

/** Place equipped stash items into inventory slots after perks adjusted slot count. */
export function applyStartingLoadout(game, itemKinds) {
  if (!itemKinds?.length || !game?.player?.inventory) return;
  const { inventory } = game.player;
  for (const kind of itemKinds) {
    if (isFlashlight(kind) || !isInventoryItem(kind) || !itemInPlay(kind)) continue;
    const i = inventory.slots.findIndex((s) => s === null);
    if (i < 0) break;
    inventory.slots[i] = kind;
    if (inventory.charges) inventory.charges[i] = null;
  }
  if (inventory.slots[inventory.selected] === null) {
    const first = inventory.slots.findIndex((s) => s !== null);
    if (first >= 0) inventory.select(first);
  }
}

export function prepareRunLoadout(store, equippedOverride = null) {
  const profile = store.get();
  const equipped = equippedOverride ?? profile.equippedLoadout ?? [];
  const consumed = consumeEquippedForRun(store, equipped, store.level);
  return consumed;
}

export function applyRemoteLoadout(remote, kinds) {
  if (!remote || !kinds?.length) return;
  for (const kind of kinds) {
    if (isFlashlight(kind) || !isInventoryItem(kind) || !itemInPlay(kind)) continue;
    const i = remote.inventory.findIndex((s) => s === null);
    if (i < 0) break;
    remote.inventory[i] = kind;
  }
}
