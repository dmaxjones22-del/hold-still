// Apply weekly challenge modifiers to a live run. Generation-time effects (Crowded) live in generate.js.

export function weeklyModifierSet(game) {
  return new Set(game?.gauntletRun?.modifiers ?? game?.weeklyModifiers ?? []);
}

/** Fold weekly handicap changes into `game.handicap` before applyHandicapToGame. */
export function applyWeeklyHandicap(game) {
  if (!game?.handicap) return game?.handicap;
  const mods = weeklyModifierSet(game);
  if (!mods.size) return game.handicap;
  const next = { ...game.handicap };
  if (mods.has('thinShelves')) next.lootMul *= 0.8;
  if (mods.has('restless')) next.speedMul = Math.min(1.25, next.speedMul * 1.08);
  if (mods.has('heavyRescue')) {
    if ((next.players ?? 1) <= 1) next.lootMul *= 0.9;
    else next.reviveSeconds = +(next.reviveSeconds * 1.2).toFixed(4);
  }
  game.handicap = next;
  return next;
}

/** Player / perk flags that applyHandicapToGame does not cover. */
export function applyWeeklyPlayerMods(game) {
  const mods = weeklyModifierSet(game);
  if (!mods.size || !game) return;
  const perk = game.perkMods ?? (game.perkMods = {});
  if (mods.has('sharpEars')) perk.hearingMul = (Number(perk.hearingMul) > 0 ? perk.hearingMul : 1) * 1.15;
  if (mods.has('watchingEyes')) perk.sightMul = (Number(perk.sightMul) > 0 ? perk.sightMul : 1) * 1.15;
  if (mods.has('creakingFloors')) {
    perk.outgoingNoiseMul = (Number(perk.outgoingNoiseMul) > 0 ? perk.outgoingNoiseMul : 1) * 1.2;
    perk.footstepNoiseMul = (Number(perk.footstepNoiseMul) > 0 ? perk.footstepNoiseMul : 1) * 1.2;
  }
  if (!game.player) return;
  if (mods.has('fadingLight')) game.player.batteryDrainMul = (game.player.batteryDrainMul ?? 1) * 1.3;
  if (mods.has('blackout')) {
    game.player.flashlightLocked = true;
    game.player.flashlightOn = false;
  }
}
