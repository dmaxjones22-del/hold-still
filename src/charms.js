import { getSenseMul } from './senses.js';
import { maxStaminaOf } from './stamina.js';
import { listCharmSpots, setCharmSpotProvider } from './charmSpots.js';

export { listCharmSpots, setCharmSpotProvider };

/** Passive, no downside. Found in a match; escaping unlocks forever. Not sold. */
export const CHARM_IDS = [
  'rabbitsFoot',
  'owlFeather',
  'driedLavender',
  'crackedLens',
  'emberStone',
  'leadCoin',
  'veiledLocket',
  'duskCloak',
  'lastBreath',
  'nightwatchBead',
  'saltKnot',
  'stillwaterToken',
];

export const CHARMS = {
  rabbitsFoot: {
    id: 'rabbitsFoot',
    name: "Rabbit's Foot",
    idea: 'luck',
    blurb: 'Slightly better container loot.',
    weight: 100,
    depth: 0.15,
  },
  owlFeather: {
    id: 'owlFeather',
    name: 'Owl Feather',
    idea: 'hearing',
    blurb: 'Sound-hunters hear you a little less.',
    weight: 80,
    depth: 0.22,
  },
  driedLavender: {
    id: 'driedLavender',
    name: 'Dried Lavender',
    idea: 'scent',
    blurb: 'Scent and blood trackers lose your trail faster.',
    weight: 70,
    depth: 0.28,
  },
  crackedLens: {
    id: 'crackedLens',
    name: 'Cracked Lens',
    idea: 'deception',
    blurb: 'Fakes show their tell sooner.',
    weight: 55,
    depth: 0.38,
  },
  emberStone: {
    id: 'emberStone',
    name: 'Ember Stone',
    idea: 'cold',
    blurb: 'Cold slows and chills you less.',
    weight: 45,
    depth: 0.45,
  },
  leadCoin: {
    id: 'leadCoin',
    name: 'Lead Coin',
    idea: 'physical',
    blurb: 'Metal, movement and vibration sense you from closer.',
    weight: 35,
    depth: 0.55,
  },
  veiledLocket: {
    id: 'veiledLocket',
    name: 'Veiled Locket',
    idea: 'soul',
    blurb: 'Spirits struggle to feel your soul.',
    weight: 22,
    depth: 0.68,
  },
  duskCloak: {
    id: 'duskCloak',
    name: 'Dusk Cloak',
    idea: 'sight',
    blurb: 'Sight-hunters take longer to spot you. Worn on your back.',
    weight: 14,
    depth: 0.78,
    worn: true,
  },
  lastBreath: {
    id: 'lastBreath',
    name: 'The Last Breath',
    idea: 'fate',
    blurb: 'Once per match, a killing grab misses (before the kill animation).',
    weight: 6,
    depth: 0.92,
  },
  nightwatchBead: {
    id: 'nightwatchBead',
    name: 'Nightwatch Bead',
    idea: 'gauntlet',
    blurb: 'Sight-hunters and listeners notice you a little later. Same in every mode.',
    weight: 0,
    depth: 1,
    gauntletOnly: true,
  },
  saltKnot: {
    id: 'saltKnot',
    name: 'Salt Knot',
    idea: 'gauntlet',
    blurb: 'Spirits and cold have a harder time finding you. Same in every mode.',
    weight: 0,
    depth: 1,
    gauntletOnly: true,
  },
  stillwaterToken: {
    id: 'stillwaterToken',
    name: 'Stillwater Token',
    idea: 'gauntlet',
    blurb: 'Fakes show sooner and scent trails fade faster. Same in every mode.',
    weight: 0,
    depth: 1,
    gauntletOnly: true,
  },
};

export function cleanCharmId(value) {
  return typeof value === 'string' && CHARMS[value] ? value : null;
}

export function charmSlotsForLevel(level, unlockAll = false) {
  if (unlockAll) return 2;
  return level >= 15 ? 2 : 1;
}

const emptyCharmMods = () => ({
  lootQualityMul: 1,
  lastBreath: false,
  wornCloak: false,
  sense: {
    sight: 1, hearing: 1, scent: 1, soul: 1, cold: 1, physical: 1, deception: 1,
  },
  trailFadeMul: 1,
  maxStaminaMul: 1,
});

/** Per-player (not team-merged). */
export function buildCharmModifiers(ids) {
  const mods = emptyCharmMods();
  for (const raw of ids ?? []) {
    const id = cleanCharmId(raw);
    if (!id) continue;
    switch (id) {
      case 'rabbitsFoot':
        mods.lootQualityMul *= 1.12;
        break;
      case 'owlFeather':
        mods.sense.hearing *= 0.86;
        break;
      case 'driedLavender':
        mods.sense.scent *= 0.72;
        mods.trailFadeMul *= 1.55;
        break;
      case 'crackedLens':
        mods.sense.deception *= 0.62;
        break;
      case 'emberStone':
        mods.sense.cold *= 0.68;
        break;
      case 'leadCoin':
        mods.sense.physical *= 0.72;
        break;
      case 'veiledLocket':
        mods.sense.soul *= 0.58;
        break;
      case 'duskCloak':
        mods.sense.sight *= 0.7;
        mods.wornCloak = true;
        break;
      case 'lastBreath':
        mods.lastBreath = true;
        break;
      case 'nightwatchBead':
        mods.sense.sight *= 0.94;
        mods.sense.hearing *= 0.9;
        break;
      case 'saltKnot':
        mods.sense.soul *= 0.78;
        mods.sense.cold *= 0.82;
        break;
      case 'stillwaterToken':
        mods.sense.deception *= 0.78;
        mods.sense.scent *= 0.85;
        mods.trailFadeMul *= 1.25;
        break;
      default:
        break;
    }
  }
  return mods;
}

export function applyCharmsToPlayer(player, charmIds) {
  const ids = [...new Set((charmIds ?? []).map(cleanCharmId).filter(Boolean))];
  const mods = buildCharmModifiers(ids);
  if (!player) return mods;
  player.charmIds = ids;
  player.charmMods = mods;
  player.lastBreathLeft = mods.lastBreath ? 1 : 0;
  const max = maxStaminaOf(player);
  if ((player.stamina ?? 0) > max) player.stamina = max;
  else if (player.stamina == null) player.stamina = max;
  return mods;
}

/** True if this grab was cancelled before a kill animation. */
export function tryLastBreath(player, game) {
  if (!player?.lastBreathLeft) return false;
  player.lastBreathLeft -= 1;
  player.fidget = 0;
  player.velocity = { x: 0, z: 0 };
  game?.hud?.say?.('The Last Breath — it missed. Once only.', 3.6);
  return true;
}

export function charmLabel(id) {
  return CHARMS[id]?.name ?? id;
}

/**
 * Pick a charm by hidden spawn weight given spot difficulty (0..1) and run risk (0..1).
 * Rarer charms need harder/deeper spots. Containers PR can pass container.difficulty here.
 */
export function pickCharmForSpot({ difficulty = 0.4, risk = 0.3, rng = Math.random, forceId = null } = {}) {
  const forced = cleanCharmId(forceId);
  if (forced) return forced;
  const depth = Math.max(0, Math.min(1, difficulty));
  const pool = [];
  for (const charm of Object.values(CHARMS)) {
    if (charm.gauntletOnly) continue;
    const depthOk = depth + 0.08 >= charm.depth || charm.depth < 0.25;
    const riskOk = risk + 0.15 >= charm.depth * 0.7 || charm.weight >= 50;
    if (!depthOk && !riskOk) continue;
    const boost = depth >= charm.depth ? 1 + (depth - charm.depth) : 0.28;
    pool.push({ id: charm.id, w: charm.weight * boost });
  }
  const list = pool.length ? pool : Object.values(CHARMS).filter((c) => !c.gauntletOnly).map((c) => ({ id: c.id, w: c.weight }));
  const total = list.reduce((s, x) => s + x.w, 0);
  let n = rng() * total;
  for (const row of list) {
    n -= row.w;
    if (n <= 0) return row.id;
  }
  return list[0].id;
}

/** @deprecated use pickCharmForSpot */
export function rollCharmId({ depth = 0.4, risk = 0.3, rng = Math.random } = {}) {
  return pickCharmForSpot({ difficulty: depth, risk, rng });
}

/** Register a pickup (mesh optional — charmWorld.js attaches the placeholder). */
export function spawnCharmPickup(game, { x, y = 0.12, z, charmId, kind = 'hidden', mesh = null, containerIndex } = {}) {
  const id = cleanCharmId(charmId);
  if (!game || !id || !Number.isFinite(x + z)) return null;
  const pickup = {
    id: `charm-${(game.charmPickups?.length ?? 0)}-${id}`,
    kind: 'charm',
    charmId: id,
    hideKind: kind,
    x, y, z,
    mesh,
    taken: false,
    pendingSearch: false,
    containerIndex: Number.isInteger(containerIndex) ? containerIndex : undefined,
    phase: Math.random() * 6,
    reach: 1.6,
  };
  game.charmPickups = [...(game.charmPickups ?? []), pickup];
  return pickup;
}

export function disposeCharmPickups(game) {
  for (const p of game?.charmPickups ?? []) {
    game.scene?.remove(p.mesh);
    p.mesh?.traverse?.((n) => {
      n.geometry?.dispose?.();
      n.material?.dispose?.();
    });
  }
  game.charmPickups = [];
}

export function pickupCharm(game, pickup) {
  const player = game?.player;
  if (!player || !pickup || pickup.taken) return false;
  const id = cleanCharmId(pickup.charmId);
  if (!id) return false;
  pickup.taken = true;
  if (pickup.mesh) pickup.mesh.visible = false;
  player.runFoundCharms = [...new Set([...(player.runFoundCharms ?? []), id])];
  player.heldCharmIds = [...new Set([...(player.heldCharmIds ?? []), id])];
  const next = [...new Set([...(player.charmIds ?? []), id])];
  applyCharmsToPlayer(player, next);
  game.hud?.say?.(`Charm found: ${charmLabel(id)}`, 3.4);
  game.audio?.tone?.({ type: 'sine', from: 660, to: 880, duration: 0.28, gain: 0.28, echo: 0.2 });
  return id;
}

/** Escape: keep every charm held this run. Death: newly found ones are not persisted. */
export function charmsKeptOnEscape(player) {
  return [...new Set([...(player?.heldCharmIds ?? []), ...(player?.runFoundCharms ?? [])])].filter(cleanCharmId);
}

export function charmsLostOnDeath(player) {
  return [...new Set(player?.runFoundCharms ?? [])].filter(cleanCharmId);
}

export { getSenseMul };
