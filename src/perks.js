// Survivor perks: upside + downside. Team-merged in co-op via perkMods.
// Charms are separate (src/charms.js) and never merge.

import { getSenseMul } from './senses.js';
import { fillStamina, maxStaminaOf } from './stamina.js';

export const BURST_SEAL_HINT = 'Not enough charge to flash: find a battery';

export const PERK_IDS = [
  'lightFeet',
  'keenEars',
  'nightEyes',
  'quickHands',
  'deepLungs',
  'strongArm',
  'fieldMedic',
  'secondWind',
  'packRat',
  'featherweight',
  'faintSoul',
  'coldBlooded',
  'scentless',
  'sureSwing',
  'steadyHands',
  'lucky',
  'ironGut',
  'unbroken',
];

export const PERKS = {
  lightFeet: {
    id: 'lightFeet',
    name: 'Light Feet',
    upside: 'Quieter footsteps',
    downside: 'Slower sprint',
  },
  keenEars: {
    id: 'keenEars',
    name: 'Keen Ears',
    upside: 'Hear monsters farther',
    downside: 'They hear you farther',
  },
  nightEyes: {
    id: 'nightEyes',
    name: 'Night Eyes',
    upside: 'See better in the dark',
    downside: 'Dimmer flashlight',
  },
  quickHands: {
    id: 'quickHands',
    name: 'Quick Hands',
    upside: 'Faster interactions',
    downside: 'Louder interactions',
  },
  deepLungs: {
    id: 'deepLungs',
    name: 'Deep Lungs',
    upside: 'Hold breath longer',
    downside: 'Recovering breath is slower and louder',
  },
  strongArm: {
    id: 'strongArm',
    name: 'Strong Arm',
    upside: 'Throw farther and harder',
    downside: 'Less accurate aim',
  },
  fieldMedic: {
    id: 'fieldMedic',
    name: 'Field Medic',
    upside: 'Revive teammates 2× faster; a self-bandage also speeds stamina regen for 10 s',
    downside: 'Healing yourself is slower',
  },
  secondWind: {
    id: 'secondWind',
    name: 'Second Wind',
    upside: 'Get up once after a down, before a kill animation starts. In co-op the team shares one charge.',
    downside: 'Then you limp and leave a blood trail for the rest of the match',
  },
  packRat: {
    id: 'packRat',
    name: 'Pack Rat',
    upside: '+1 inventory slot',
    downside: 'Slower when carrying a full load',
  },
  featherweight: {
    id: 'featherweight',
    name: 'Featherweight',
    upside: 'Move faster',
    downside: '−1 inventory slot',
  },
  faintSoul: {
    id: 'faintSoul',
    name: 'Faint Soul',
    upside: 'Spirits sense your soul from ~30% closer',
    downside: 'Soul Candles burn out quicker for you',
  },
  coldBlooded: {
    id: 'coldBlooded',
    name: 'Cold Blooded',
    upside: 'Cold slows you less',
    downside: 'Heat helps you less',
  },
  scentless: {
    id: 'scentless',
    name: 'Scentless',
    upside: 'Walking trail fades fast',
    downside: 'Sprinting leaves a stronger trail',
  },
  sureSwing: {
    id: 'sureSwing',
    name: 'Sure Swing',
    upside: 'Wider Crowbar timing window',
    downside: 'Shorter stun',
  },
  steadyHands: {
    id: 'steadyHands',
    name: 'Steady Hands',
    upside: 'Hold-[E] interactions are much quieter',
    downside: 'Those interactions take a bit longer',
  },
  lucky: {
    id: 'lucky',
    name: 'Lucky',
    upside: 'Better container loot',
    downside: 'Fewer containers',
  },
  unbroken: {
    id: 'unbroken',
    name: 'Unbroken',
    upside: '+20% max stamina. Stamina regenerates 30% faster, and 50% faster while hidden. Fear builds 30% slower. Breath-holding lasts 50% longer.',
    downside: 'Gauntlet night 20 only',
  },
  ironGut: {
    id: 'ironGut',
    name: 'Iron Gut',
    upside: 'Adrenaline and Smelling Salts last longer',
    downside: 'Harder crash after',
  },
};

const emptyMods = () => ({
  footstepNoiseMul: 1,
  sprintSpeedMul: 1,
  walkSpeedMul: 1,
  lungDrainMul: 1,
  lungRefillMul: 1,
  breathNoiseMul: 1,
  staminaDrainMul: 1,
  maxStaminaMul: 1,
  throwSpeedMul: 1,
  throwSpread: 0,
  stunMul: 1,
  crowbarWindowMul: 1,
  crowbarStunMul: 1,
  pickupDelay: 0,
  nightAmbientBoost: 0,
  flashlightBeamMul: 1,
  flashlightRangeMul: 1,
  interactSpeedMul: 1,
  interactNoiseMul: 1,
  reviveSpeedMul: 1,
  selfHealSpeedMul: 1,
  fieldMedic: false,
  inventorySlots: 3,
  fullLoadSpeedMul: 1,
  monsterHearMul: 1,
  outgoingNoiseMul: 1,
  secondWind: false,
  startBattery: 1,
  lootQualityMul: 1,
  lootCountMul: 1,
  containerSpawnMul: 1,
  batteryDrainMul: 1,
  staminaRegenMul: 1,
  hiddenStaminaRegenMul: 1,
  fearBuildMul: 1,
  stimDurationMul: 1,
  stimCrashMul: 1,
  soulCandleDurationMul: 1,
  heatHelpMul: 1,
  walkTrailFadeMul: 1,
  sprintTrailMul: 1,
  sense: {
    sight: 1, hearing: 1, scent: 1, soul: 1, cold: 1, physical: 1, deception: 1,
  },
});

/** @param {string[]} ids */
export function buildPerkModifiers(ids) {
  const mods = emptyMods();
  let slots = 3;
  for (const raw of ids ?? []) {
    const id = typeof raw === 'string' ? raw : '';
    if (!PERKS[id]) continue;
    switch (id) {
      case 'lightFeet':
        mods.footstepNoiseMul *= 0.65;
        mods.sprintSpeedMul *= 0.9;
        break;
      case 'keenEars':
        mods.monsterHearMul *= 1.5;
        mods.outgoingNoiseMul *= 1.15;
        mods.sense.hearing *= 1.15;
        break;
      case 'nightEyes':
        mods.nightAmbientBoost += 0.14;
        mods.flashlightBeamMul *= 0.78;
        mods.flashlightRangeMul *= 0.86;
        break;
      case 'quickHands':
        mods.interactSpeedMul *= 1.4;
        mods.interactNoiseMul *= 1.35;
        break;
      case 'deepLungs':
        mods.lungDrainMul *= 1 / 1.6;
        mods.lungRefillMul *= 0.55;
        mods.breathNoiseMul *= 1.45;
        break;
      case 'strongArm':
        mods.throwSpeedMul *= 1.28;
        mods.stunMul *= 1.22;
        mods.throwSpread = Math.max(mods.throwSpread, 0.14);
        break;
      case 'fieldMedic':
        mods.reviveSpeedMul *= 2;
        mods.selfHealSpeedMul *= 0.5;
        mods.fieldMedic = true;
        break;
      case 'secondWind':
        mods.secondWind = true;
        break;
      case 'packRat':
        slots += 1;
        mods.fullLoadSpeedMul *= 0.82;
        break;
      case 'featherweight':
        slots -= 1;
        mods.walkSpeedMul *= 1.14;
        mods.sprintSpeedMul *= 1.08;
        break;
      case 'faintSoul':
        mods.sense.soul *= 0.7;
        mods.soulCandleDurationMul *= 0.62;
        break;
      case 'coldBlooded':
        mods.sense.cold *= 0.62;
        mods.heatHelpMul *= 0.80;
        break;
      case 'scentless':
        mods.walkTrailFadeMul *= 1.8;
        mods.sprintTrailMul *= 1.65;
        mods.sense.scent *= 0.85;
        break;
      case 'sureSwing':
        mods.crowbarWindowMul *= 1.4;
        mods.crowbarStunMul *= 0.7;
        break;
      case 'steadyHands':
        mods.interactSpeedMul *= 0.80;
        mods.interactNoiseMul *= 0.45;
        break;
      case 'lucky':
        mods.lootQualityMul *= 1.50;
        mods.containerSpawnMul *= 0.85;
        break;
      case 'ironGut':
        mods.stimDurationMul *= 1.45;
        mods.stimCrashMul *= 1.7;
        break;
      case 'unbroken':
        mods.maxStaminaMul *= 1.2;
        mods.staminaRegenMul *= 1.3;
        mods.hiddenStaminaRegenMul *= 1.5;
        mods.fearBuildMul *= 0.7;
        mods.lungDrainMul *= 1 / 1.5;
        break;
      default:
        break;
    }
  }
  mods.inventorySlots = Math.max(2, Math.min(5, slots));
  return mods;
}

export function cleanPerkId(value) {
  return typeof value === 'string' && PERKS[value] ? value : null;
}

/** Co-op: one perk per player, all unique. */
export function validateCoopPicks(players) {
  const seen = new Set();
  for (const p of players ?? []) {
    const id = cleanPerkId(p?.perkId);
    if (!id) return { ok: false, reason: 'missing' };
    if (seen.has(id)) return { ok: false, reason: 'duplicate' };
    seen.add(id);
  }
  return { ok: true, teamPerks: [...seen] };
}

export function teamPerksFromPlayers(players) {
  const out = [];
  const seen = new Set();
  for (const p of players ?? []) {
    const id = cleanPerkId(p?.perkId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function resizeInventory(player, slots) {
  if (!player?.inventory) return;
  const holdingFlashlight = player.inventory.holdingFlashlight
    || player.inventory.selected === player.inventory.slots.length;
  if (player.inventory.slots.length === slots) {
    if (holdingFlashlight) player.inventory.selected = slots;
    return;
  }
  const cur = player.inventory.slots.slice(0, slots);
  while (cur.length < slots) cur.push(null);
  player.inventory.slots = cur;
  player.inventory.charges = cur.map((_, i) => player.inventory.charges?.[i] ?? null);
  if (holdingFlashlight) player.inventory.selected = slots;
  else if (player.inventory.selected >= slots) player.inventory.selected = 0;
}

/** Apply merged team perks to a run. */
export function applyPerksToGame(game, perkIds) {
  const mods = buildPerkModifiers(perkIds);
  game.perkMods = mods;
  game.teamPerks = [...new Set((perkIds ?? []).filter((id) => PERKS[id]))];
  const { player } = game;
  if (!player) return mods;
  player.perkMods = mods;
  player.batteryDrainMul = mods.batteryDrainMul ?? 1;
  player.secondWindLeft = mods.secondWind ? 1 : 0;
  game.secondWindLeft = mods.secondWind ? 1 : 0;
  player.burstSealed = false;
  player.limp = false;
  player.bloodTrail = false;
  player.saltsSaveLeft = 1;
  resizeInventory(player, mods.inventorySlots);
  fillStamina(player);
  return mods;
}

function secondWindCharges(game, who) {
  if (game?.coop?.active) return game.secondWindLeft ?? 0;
  return who?.secondWindLeft ?? 0;
}

function spendSecondWind(game, who) {
  if (game?.coop?.active) {
    game.secondWindLeft = Math.max(0, (game.secondWindLeft ?? 0) - 1);
    if (game.player) game.player.secondWindLeft = game.secondWindLeft;
    for (const remote of game.coop.remotes?.values?.() ?? []) remote.secondWindLeft = game.secondWindLeft;
    return;
  }
  if (who) who.secondWindLeft = Math.max(0, (who.secondWindLeft ?? 0) - 1);
}

/** @returns {boolean} true if a catch/down was prevented (before kill animation) */
export function trySecondWind(game, who = game?.player) {
  if (!who || !secondWindCharges(game, who)) return false;
  spendSecondWind(game, who);
  who.fidget = 0;
  who.velocity = { x: 0, z: 0 };
  who.stamina = Math.max(who.stamina ?? 0, maxStaminaOf(who) * 0.35);
  who.exhausted = false;
  who.limp = true;
  who.bloodTrail = true;
  if (who === game?.player) game.hud?.say?.('Second wind — you get up. You limp, and you leave a blood trail.', 3.8);
  return true;
}

export { getSenseMul };
