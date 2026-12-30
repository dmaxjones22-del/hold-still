// Survivor perks: upside + downside, merged for the whole team in co-op.

export const PERK_IDS = [
  'lightFeet',
  'deepLungs',
  'strongArm',
  'nightEyes',
  'quickHands',
  'fieldMedic',
  'keenEars',
  'secondWind',
];

export const PERKS = {
  lightFeet: {
    id: 'lightFeet',
    name: 'Light Feet',
    upside: 'Footsteps −35% noise',
    downside: 'Sprint speed −10%',
  },
  deepLungs: {
    id: 'deepLungs',
    name: 'Deep Lungs',
    upside: 'Hold breath ~60% longer',
    downside: 'Stamina drains faster',
  },
  strongArm: {
    id: 'strongArm',
    name: 'Strong Arm',
    upside: 'Throws farther; stuns +40%',
    downside: 'Picking up items is slower',
  },
  nightEyes: {
    id: 'nightEyes',
    name: 'Night Eyes',
    upside: 'See better in the dark',
    downside: 'Flashlight beam dimmer/shorter',
  },
  quickHands: {
    id: 'quickHands',
    name: 'Quick Hands',
    upside: 'Hold-[E] interactions ~40% faster',
    downside: 'Interactions are louder',
  },
  fieldMedic: {
    id: 'fieldMedic',
    name: 'Field Medic',
    upside: 'Revives 2× faster',
    downside: 'One fewer inventory slot',
  },
  keenEars: {
    id: 'keenEars',
    name: 'Keen Ears',
    upside: 'Monster sounds +50% range',
    downside: 'Monsters hear you +15% farther',
  },
  secondWind: {
    id: 'secondWind',
    name: 'Second Wind',
    upside: 'Survive one down/catch',
    downside: '24% battery; flash burst locked until you use a Battery',
  },
};

export const SECOND_WIND_START_BATTERY = 0.24;
export const BURST_SEAL_HINT = 'Not enough charge to flash: find a battery';

const emptyMods = () => ({
  footstepNoiseMul: 1,
  sprintSpeedMul: 1,
  lungDrainMul: 1,
  staminaDrainMul: 1,
  throwSpeedMul: 1,
  stunMul: 1,
  pickupDelay: 0,
  nightAmbientBoost: 0,
  flashlightBeamMul: 1,
  flashlightRangeMul: 1,
  interactSpeedMul: 1,
  interactNoiseMul: 1,
  reviveSpeedMul: 1,
  inventorySlots: 3,
  monsterHearMul: 1,
  outgoingNoiseMul: 1,
  secondWind: false,
  startBattery: 1,
  lootQualityMul: 1,
  lootCountMul: 1,
  lucky: false,
  rabbitsFoot: false,
});

/** @param {string[]} ids */
export function buildPerkModifiers(ids) {
  const mods = emptyMods();
  for (const raw of ids ?? []) {
    const id = typeof raw === 'string' ? raw : '';
    if (!PERKS[id]) continue;
    switch (id) {
      case 'lightFeet':
        mods.footstepNoiseMul *= 0.65;
        mods.sprintSpeedMul *= 0.9;
        break;
      case 'deepLungs':
        mods.lungDrainMul *= 1 / 1.6;
        mods.staminaDrainMul *= 1.28;
        break;
      case 'strongArm':
        mods.throwSpeedMul *= 1.22;
        mods.stunMul *= 1.4;
        mods.pickupDelay = Math.max(mods.pickupDelay, 0.52);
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
      case 'fieldMedic':
        mods.reviveSpeedMul *= 2;
        mods.inventorySlots = Math.min(mods.inventorySlots, 2);
        break;
      case 'keenEars':
        mods.monsterHearMul *= 1.5;
        mods.outgoingNoiseMul *= 1.15;
        break;
      case 'secondWind':
        mods.secondWind = true;
        mods.startBattery = Math.min(mods.startBattery, SECOND_WIND_START_BATTERY);
        break;
      case 'lucky':
        mods.lucky = true;
        mods.lootQualityMul *= 1.28;
        mods.lootCountMul *= 1.18;
        break;
      default:
        break;
    }
  }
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

/** Apply merged team perks to a run. */
export function applyPerksToGame(game, perkIds) {
  const mods = buildPerkModifiers(perkIds);
  game.perkMods = mods;
  game.teamPerks = [...new Set((perkIds ?? []).filter((id) => PERKS[id]))];
  const { player } = game;
  player.perkMods = mods;
  player.secondWindLeft = mods.secondWind ? 1 : 0;
  player.burstSealed = !!mods.secondWind;
  player.battery = Math.min(player.battery, mods.startBattery);
  const slots = mods.inventorySlots;
  if (player.inventory.slots.length !== slots) {
    const cur = player.inventory.slots.slice(0, slots);
    while (cur.length < slots) cur.push(null);
    player.inventory.slots = cur;
    if (player.inventory.selected >= slots) player.inventory.selected = 0;
  }
}

/** @returns {boolean} true if a catch/down was prevented */
export function trySecondWind(game) {
  if (!game?.player?.secondWindLeft) return false;
  game.player.secondWindLeft -= 1;
  const { player } = game;
  player.fidget = 0;
  player.velocity = { x: 0, z: 0 };
  player.stamina = Math.max(player.stamina, 0.4);
  player.exhausted = false;
  game.hud?.say?.('Second wind — you shrug it off. Once only.', 3.5);
  return true;
}