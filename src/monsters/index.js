// The monster roster and the picker.
//
// Selectable (?monster=): patientzero | hollow | still | crawler | mimic | twins | moth | lullaby | anesthetist | taxidermist | grinner
//   | wraith | mourner | lantern | inquisitor | sleeper | rot | echo | wendigo | understudy | gashadokuro
// Cut but still loadable: tally, cold, shuck, watcher.  Legacy: listener → hollow.  Wildcard ids as ?monster= → hollow
// Wildcards (not in the picker): hunger, faceless, warden, collector, hostess,
//   hush, puppeteer, swarm, caller, reflection, illusioner,
//   llorona, kuchisake, hungryghost, banshee, krasue, jorogumo, kappa
// Cut but still loadable as ?wildcard=: tenant, domovoi, shadow
// Testing: ?wildcard=<id>|off  and  ?wildcards=<n>&wildcardChance=<0-100>
//
import { DISABLED_MAINS, DISABLED_STRAYS, mapRetiredId } from './disabledRoster.js';
import { applyHandicapToGame } from '../campaign/handicaps.js';
import { StillOne } from './stillOne.js';
import { Hollow } from './hollow.js';
import { LanternMan } from './lantern.js';
import { Twins } from './twins.js';
import { Understudy } from './understudy.js';
import { Warden } from './warden.js';
import { Crawler } from './crawler.js';
import { Watcher } from './watcher.js';
import {
  createWatcherModel, createStillOneModel, createHollowModel, createCrawlerModel,
  createMimicModel, createTallyModel, createMothModel, createLullabyModel,
  createTaxidermistModel, createGrinnerModel, createAnesthetistModel,
  createCollectorModel, createPuppeteerModel, createHungerModel,
  createFacelessModel, createTenantModel, createHostessModel, createEchoModel,
  createHushModel, createShadowModel, createSwarmModel,
  createWraithModel, createMournerModel, createColdModel, createInquisitorModel, createSleeperModel, createRotModel,
  createLanternManModel, createTwinsHunterModel, createTwinsWatcherModel, createTwinsCord, createUnderstudyModel, createWardenModel,
  createCallerModel, createReflectionModel, createIllusionerModel,
  createWendigoModel, createBlackShuckModel, createGashadokuroModel,
  createLaLloronaModel, createKuchisakeModel, createDomovoiModel, createHungryGhostModel,
  createBansheeModel, createKrasueModel, createJorogumoModel, createKappaModel,
  createPatientZeroModel,
} from '../models/modelFactories.js';
import { ensureRunModels } from '../models/glbCache.js';
import { Mimic } from './mimic.js';
import { Hunger } from './hunger.js';
import { Tally } from './tally.js';
import { Hostess } from './hostess.js';
import { Moth } from './moth.js';
import { Echo } from './echo.js';
import { Collector } from './collector.js';
import { Lullaby } from './lullaby.js';
import { Anesthetist } from './anesthetist.js';
import { Tenant } from './tenant.js';
import { Faceless } from './faceless.js';
import { Hush } from './hush.js';
import { SecondShadow } from './shadow.js';
import { Puppeteer } from './puppeteer.js';
import { Swarm } from './swarm.js';
import { Taxidermist } from './taxidermist.js';
import { Grinner } from './grinner.js';
import { Wraith } from './wraith.js';
import { Mourner } from './mourner.js';
import { ColdOne } from './cold.js';
import { Inquisitor } from './inquisitor.js';
import { Sleeper } from './sleeper.js';
import { Rot } from './rot.js';
import { Caller } from './caller.js';
import { Reflection } from './reflection.js';
import { Illusioner } from './illusioner.js';
import { Wendigo } from './wendigo.js';
import { BlackShuck } from './blackShuck.js';
import { Gashadokuro } from './gashadokuro.js';
import { LaLlorona } from './llorona.js';
import { KuchisakeOnna } from './kuchisake.js';
import { Domovoi } from './domovoi.js';
import { HungryGhost } from './hungryGhost.js';
import { Banshee } from './banshee.js';
import { Krasue } from './krasue.js';
import { Jorogumo } from './jorogumo.js';
import { Kappa } from './kappa.js';
import { PatientZero } from './patientZero.js';
import { AFFINITY, WILDCARD_POOL, wildcardScale } from './wildcard.js';
import { memberOf, parentOf, twistOf } from './families.js';
import { Monster as LegacyMonster } from '../monster.js';

const DEFAULT_ID = 'hollow';

/** Old or wildcard ids that must not be chosen as the main monster. */
const ALIASES = { listener: 'hollow' };
const FALLBACK_TO_DEFAULT = new Set(WILDCARD_POOL);

export const ROSTER = [
  {
    id: 'watcher',
    name: 'The Watcher',
    blurb: 'Half-blind, and listening — the original. It sees poorly and hunts mostly by sound. Hold still in the dark and it may pass you by. Sound grenades deafen it.',
    disabled: true,
    make: (options) => new Watcher({ ...options, model: createWatcherModel() }),
  },
  {
    id: 'still',
    name: 'The Still One',
    blurb: 'It only moves when you aren’t looking. Keep your eyes and your light on it. Flares hold it still.',
    make: (options) => new StillOne({ ...options, model: createStillOneModel() }),
  },
  {
    id: 'patientzero',
    name: 'Patient Zero',
    blurb: 'Slow and shambling. It sees movement. Crouch in the dark and hold still. Stop bodies rising — salt, a flare, an old sheet, or hold E. A dead teammate rises.',
    make: (options) => new PatientZero({ ...options, model: createPatientZeroModel() }),
  },
  {
    id: 'hollow',
    name: 'The Hollow',
    blurb: 'Blind, and it hears further than anything. Hold still when it is close. The squeal only calls it. Use sound grenades, music boxes and bottles.',
    make: (options) => new Hollow({ ...options, model: createHollowModel() }),
  },
  {
    id: 'crawler',
    name: 'The Crawler',
    blurb: 'It travels through the vents and walls. Listen for the rattling. Glass pulls it away, snares hold it.',
    make: (options) => new Crawler({ ...options, model: createCrawlerModel() }),
  },
  {
    id: 'mimic',
    name: 'The Mimic',
    blurb: 'It wears your friends’ faces. Watch the gait and the name tag. A hand mirror shows it has no reflection.',
    make: (options) => new Mimic({ ...options, model: createMimicModel() }),
  },
  {
    id: 'tally',
    name: 'The Tally',
    blurb: 'It counts your breaths. Hold your breath to go quiet — but run out and the gasp gives you away.',
    disabled: true,
    make: (options) => new Tally({ ...options, model: createTallyModel() }),
  },
  {
    id: 'twins',
    name: 'The Twins',
    blurb: 'Two bodies, one mind. Keep eyes on the Watcher so it cannot turn and spot you. The Hunter is blind until the Watcher sees you. A hand mirror or stun on the Watcher blinds the link.',
    make: (options) => {
      const twins = new Twins({ ...options, model: createTwinsHunterModel() });
      twins.attachWatchModel(() => createTwinsWatcherModel());
      twins.attachCord(() => createTwinsCord());
      return twins;
    },
  },
  {
    id: 'moth',
    name: 'The Moth',
    blurb: 'Drawn to light, not sound. Your beam is a beacon; darkness hides you. Trade sight for safety.',
    make: (options) => new Moth({ ...options, model: createMothModel() }),
  },
  {
    id: 'lullaby',
    name: 'The Lullaby',
    blurb: 'A music box somewhere keeps it calm. Wind the box before the tune dies — when the music stops, it hunts.',
    make: (options) => new Lullaby({ ...options, model: createLullabyModel() }),
  },
  {
    id: 'anesthetist',
    name: 'The Anesthetist',
    blurb: 'A masked doctor floods connected rooms with sleeping gas. Leave the haze. An Old Sheet slows the drowse; Smelling Salts wake anyone who falls asleep.',
    make: (options) => new Anesthetist({ ...options, model: createAnesthetistModel() }),
  },
  {
    id: 'taxidermist',
    name: 'The Taxidermist',
    blurb: 'Stuffed figures stand posed around the map — one of them moves only while the lights flicker. Listen for the buzz.',
    make: (options) => new Taxidermist({ ...options, model: createTaxidermistModel() }),
  },
  {
    id: 'grinner',
    name: 'The Grinner',
    blurb: 'It only appears in the corner of your eye. Look straight at it to push it back — every blink lets it jump closer.',
    make: (options) => new Grinner({ ...options, model: createGrinnerModel() }),
  },
  {
    id: 'wraith',
    name: 'The Wraith',
    blurb: 'Deaf and blind, and walls are nothing to it. It feels souls nearby and flies at them. Salt stops it; a soul candle fools it.',
    make: (options) => new Wraith({ ...options, model: createWraithModel() }),
  },
  {
    id: 'mourner',
    name: 'The Mourner',
    blurb: 'It follows the scent you leave along the way you walked. Double back, cross water, or wipe the air clean.',
    make: (options) => new Mourner({ ...options, model: createMournerModel() }),
  },
  {
    id: 'cold',
    name: 'The Cold One',
    blurb: 'It never stops walking towards you, and it is faster in rooms it has frozen. Keep warm: heat holds it off.',
    disabled: true,
    make: (options) => new ColdOne({ ...options, model: createColdModel() }),
  },
  {
    id: 'lantern',
    name: 'The Lantern Man',
    blurb: 'It only sees you in the dark. Flashlight, flares and work lamps hide you — a dead battery does not.',
    make: (options) => new LanternMan({ ...options, model: createLanternManModel() }),
  },
  {
    id: 'inquisitor',
    name: 'The Inquisitor',
    blurb: 'Blind, but it feels iron move and runs to where you will be. Hold still, and carry less metal.',
    make: (options) => new Inquisitor({ ...options, model: createInquisitorModel() }),
  },
  {
    id: 'sleeper',
    name: 'The Sleeper',
    blurb: 'Asleep, for now. Noise, light and every item used nearby wakes it. Once it is up, nothing outruns it.',
    make: (options) => new Sleeper({ ...options, model: createSleeperModel() }),
  },
  {
    id: 'rot',
    name: 'The Rot',
    blurb: 'It doesn’t chase. It spreads, towards warmth and noise, and drags under whoever stands in it. Salt holds it; flares burn it back.',
    make: (options) => new Rot({ ...options, model: createRotModel() }),
  },
  {
    id: 'echo',
    name: 'The Echo',
    blurb: 'A copy of you, a few seconds behind. Do not double back. A stun only freezes it; it cannot be driven off.',
    make: (options) => new Echo({ ...options, model: createEchoModel() }),
  },
  {
    id: 'wendigo',
    name: 'The Wendigo',
    blurb: 'It grows as it feeds, and it hunts from above. Do not stand under its perch.',
    make: (options) => new Wendigo({ ...options, model: createWendigoModel() }),
  },
  {
    id: 'shuck',
    name: 'Black Shuck',
    blurb: 'A huge black dog at the edge of your vision. Each glimpse marks you; enough marks and it hunts you down.',
    disabled: true,
    make: (options) => new BlackShuck({ ...options, model: createBlackShuckModel() }),
  },
  {
    id: 'understudy',
    name: 'The Understudy',
    blurb: 'It studies how you hide and the paths you take. Clumsy at first, then waiting on your routes. Change lockers each round.',
    make: (options) => new Understudy({ ...options, model: createUnderstudyModel() }),
  },
  {
    id: 'gashadokuro',
    name: 'The Gashadokuro',
    blurb: 'A giant skeleton, too big to come indoors. It reaches in through windows and roofs. Listen for the teeth.',
    make: (options) => new Gashadokuro({ ...options, model: createGashadokuroModel() }),
  },
];

/** Full definitions for wildcards (and tests). Not shown in the picker. */
export const WILDCARD_ROSTER = [
  {
    id: 'hunger',
    name: 'The Hunger',
    blurb: 'Creeping wet growth that eats what you throw it. Feed it to buy time.',
    make: (options) => new Hunger({ ...options, model: createHungerModel() }),
  },
  {
    id: 'faceless',
    name: 'The Faceless',
    blurb: 'Looks like a survivor until a light hits its face.',
    make: (options) => new Faceless({ ...options, model: createFacelessModel() }),
  },
  {
    id: 'tenant',
    name: 'The Tenant',
    blurb: 'It locks and unlocks doors, herding you toward it.',
    disabled: true,
    make: (options) => new Tenant({ ...options, model: createTenantModel() }),
  },
  {
    id: 'warden',
    name: 'The Warden',
    blurb: 'It seals rooms: doors, vents, lights. Pry with the crowbar, wedge with tape. Smash its key ring with the crowbar to banish it.',
    make: (options) => new Warden({ ...options, model: createWardenModel() }),
  },
  {
    id: 'collector',
    name: 'The Collector',
    blurb: 'It steals from still survivors, then baits you with what it took.',
    make: (options) => new Collector({ ...options, model: createCollectorModel() }),
  },
  {
    id: 'hostess',
    name: 'The Hostess',
    blurb: 'It tidies the dark behind you: doors, lights, progress.',
    make: (options) => new Hostess({ ...options, model: createHostessModel() }),
  },
  {
    id: 'hush',
    name: 'The Hush',
    blurb: 'It steals sound nearby. Overload it with a music box or sound grenade — twice, up close.',
    make: (options) => new Hush({ ...options, model: createHushModel() }),
  },
  {
    id: 'shadow',
    name: 'The Second Shadow',
    blurb: 'A shadow that peels off and hunts you through light. Stand in the dark until it fades back.',
    disabled: true,
    make: (options) => new SecondShadow({ ...options, model: createShadowModel() }),
  },
  {
    id: 'puppeteer',
    name: 'The Puppeteer',
    blurb: 'It never shows itself — only a puppet on strings. Follow the glint up and cut them at the perch.',
    make: (options) => new Puppeteer({ ...options, model: createPuppeteerModel() }),
  },
  {
    id: 'swarm',
    name: 'The Swarm',
    blurb: 'A dark cloud that makes noise and draws the main threat. Burn it with a flare — twice.',
    make: (options) => new Swarm({ ...options, model: createSwarmModel() }),
  },
  {
    id: 'caller',
    name: 'The Caller',
    blurb: 'It calls one of you away in a voice you know. Check it on a walkie-talkie, or bring a friend.',
    make: (options) => new Caller({ ...options, model: createCallerModel() }),
  },
  {
    id: 'reflection',
    name: 'The Reflection',
    blurb: 'It steps out of mirrors you aren’t watching. Cover them, smash them, or show it its own face.',
    make: (options) => new Reflection({ ...options, model: createReflectionModel() }),
  },
  {
    id: 'illusioner',
    name: 'The Illusioner',
    blurb: 'It fills the dark with things that aren’t there. A hand mirror shows what is real; mirror or salt finds it out.',
    make: (options) => new Illusioner({ ...options, model: createIllusionerModel() }),
  },
  {
    id: 'llorona',
    name: 'La Llorona',
    blurb: 'She weeps as she wanders. A music box or salt pleases her. Ignore her and she comes angry.',
    make: (options) => new LaLlorona({ ...options, model: createLaLloronaModel() }),
  },
  {
    id: 'kuchisake',
    name: 'Kuchisake-onna',
    blurb: 'She asks if she is pretty. Show her a hand mirror and she leaves. The wrong answer is fatal.',
    make: (options) => new KuchisakeOnna({ ...options, model: createKuchisakeModel() }),
  },
  {
    id: 'domovoi',
    name: 'The Domovoi',
    blurb: 'A house spirit by the hearth. Offer salt. Neglect it and it grows and smothers.',
    disabled: true,
    make: (options) => new Domovoi({ ...options, model: createDomovoiModel() }),
  },
  {
    id: 'hungryghost',
    name: 'The Hungry Ghost',
    blurb: 'It drifts and drains. A soul candle calms it.',
    make: (options) => new HungryGhost({ ...options, model: createHungryGhostModel() }),
  },
  {
    id: 'banshee',
    name: 'The Banshee',
    blurb: 'It wails and points at someone. Give it the old sheet, or the one it marked is next.',
    make: (options) => new Banshee({ ...options, model: createBansheeModel() }),
  },
  {
    id: 'krasue',
    name: 'The Krasue',
    blurb: 'A flying head. Its headless body hides on the map — salt that body to end her.',
    make: (options) => new Krasue({ ...options, model: createKrasueModel() }),
  },
  {
    id: 'jorogumo',
    name: 'The Jorogumo',
    blurb: 'Disguised until she rises. Webs slow you. Burn the nest with a flare.',
    make: (options) => new Jorogumo({ ...options, model: createJorogumoModel() }),
  },
  {
    id: 'kappa',
    name: 'The Kappa',
    blurb: 'It lurks by water and drags you under. Throw a glass bottle to spill the dish on its head.',
    make: (options) => new Kappa({ ...options, model: createKappaModel() }),
  },
];

for (const entry of [...ROSTER, ...WILDCARD_ROSTER]) {
  const spec = memberOf(entry.id);
  if (!spec) continue;
  entry.family = spec.family;
  entry.parent = spec.parent ?? null;
  entry.twist = spec.twist ?? null;
}

const ALL = [...ROSTER, ...WILDCARD_ROSTER];
const STORE_KEY = 'holdStill.monster';

export const ACTIVE_ROSTER = ROSTER.filter((e) => !e.disabled && !DISABLED_MAINS.includes(e.id));

export function resolveMonsterId(id) {
  if (!id) return DEFAULT_ID;
  const resolved = ALIASES[id] ?? id;
  if (ROSTER.some((entry) => entry.id === resolved)) return resolved;
  const spec = memberOf(resolved);
  if (spec?.role === 'main' && spec.parent && ROSTER.some((entry) => entry.id === spec.parent)) return resolved;
  if (FALLBACK_TO_DEFAULT.has(resolved)) return DEFAULT_ID;
  return DEFAULT_ID;
}

function variantEntry(id, base) {
  if (!base) return null;
  return {
    ...base,
    id,
    parent: parentOf(id),
    twist: twistOf(id),
    family: memberOf(id)?.family ?? base.family,
    make: (options) => {
      const monster = base.make(options);
      monster.kind = id;
      monster.variantTwist = twistOf(id);
      return monster;
    },
  };
}

export function rosterEntry(id) {
  const resolved = resolveMonsterId(id);
  const direct = ROSTER.find((item) => item.id === resolved);
  if (direct) return direct;
  const parent = parentOf(resolved);
  return variantEntry(resolved, ROSTER.find((item) => item.id === parent)) ?? ROSTER[0];
}

export function anyEntry(id) {
  const direct = ALL.find((item) => item.id === id);
  if (direct) return direct;
  const parent = parentOf(id);
  const base = parent ? ALL.find((item) => item.id === parent) : null;
  return variantEntry(id, base);
}

export function chosenId() {
  const asked = new URLSearchParams(location.search).get('monster');
  if (asked) return resolveMonsterId(asked);
  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch {}
  const mapped = mapRetiredId(saved);
  if (mapped && mapped !== saved) {
    try { localStorage.setItem(STORE_KEY, mapped); } catch {}
  }
  return resolveMonsterId(mapped ?? DEFAULT_ID);
}

function wireMonster(monster, game) {
  monster.game = game;
  monster.world = game.world;
  return monster;
}

/** Swaps the game's main monster. Wildcard ids fall back to The Hollow. */
export function setMonster(game, id, { force = false } = {}) {
  const entry = rosterEntry(id);
  const previous = game.monster;
  const legacyPlaceholder = previous instanceof LegacyMonster && entry.id === 'hollow';
  if (!force && previous?.kind === entry.id && !previous.wildcard && !legacyPlaceholder) return previous;
  previous?.clearDecoys?.();
  if (previous?.model?.root) game.monsterLift.remove(previous.model.root);
  const monster = entry.make({ level: game.level, audio: game.audio, onCatch: (reason) => game.caught(reason) });
  monster.kind = entry.id;
  monster.anger = previous?.anger ?? 0;
  if (previous?.onCatchRemote) monster.onCatchRemote = previous.onCatchRemote;
  if (previous?.onCry) monster.onCry = previous.onCry;
  wireMonster(monster, game);
  game.monster = monster;
  game.monsterLift.add(monster.model.root);
  game.monsterInfo = entry;
  return monster;
}

function spawnWildcardMonster(game, id, { extraMain = false } = {}) {
  const entry = anyEntry(id);
  if (!entry) return null;
  // Cut strays stay out of the random pool, but ?wildcard= still has to spawn them.
  if (!extraMain && !WILDCARD_POOL.includes(entry.id) && !DISABLED_STRAYS.includes(entry.id) && !Object.hasOwn(AFFINITY, entry.id)) return null;
  // Those with `ownKill` are shown doing it themselves. The rest leave the kill view to the main monster.
  const monster = entry.make({
    level: game.level, audio: game.audio, onCatch: (reason) => game.caught(reason, monster.ownKill ? monster : undefined),
  });
  monster.onCatchRemote = (id, reason) => {
    if (game.coop?.active && game.coop.isHost) game.coop.downRemote(id, reason, monster.ownKill ? monster : null);
  };
  monster.kind = entry.id;
  monster.wildcard = !extraMain;
  monster.extraMain = extraMain;
  monster.anger = 0;
  monster.scale = extraMain ? 1 : wildcardScale(entry.id);
  wireMonster(monster, game);
  monster.onCry = (kind, strength) => game.coop?.passOnCry(kind, strength, monster);
  if (typeof monster.applyWildcardScale === 'function') monster.applyWildcardScale(monster.scale);
  game.scene.add(monster.model.root);
  return { monster, entry };
}

/** Spawns reduced-strength wildcard threats alongside the main monster. */
export function setWildcards(game, ids = []) {
  clearWildcards(game);
  const list = [];
  const infos = [];
  const seen = new Set();
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const spawned = spawnWildcardMonster(game, id);
    if (!spawned) continue;
    list.push(spawned.monster);
    infos.push(spawned.entry);
  }
  game.wildcards = list;
  game.wildcardInfos = infos;
  game.wildcardIds = list.map((m) => m.kind);
  game.wildcard = list[0] ?? null;
  game.wildcardInfo = infos[0] ?? null;
  game.wildcardId = list[0]?.kind ?? null;
  const extras = [];
  for (const id of game.extraMainIds ?? []) {
    const spawned = spawnWildcardMonster(game, id, { extraMain: true });
    if (spawned) extras.push(spawned.monster);
  }
  game.extraMains = extras;
  game.wildcards = [...list, ...extras];
  return list;
}

/** @deprecated Prefer setWildcards. */
export function setWildcard(game, id) {
  return setWildcards(game, id ? [id] : [])[0] ?? null;
}

/** Rebuild monster meshes after GLB load (same kinds). */
export function refreshRunModels(game) {
  const mainId = game.monster?.kind;
  const wildIds = [...(game.wildcardIds ?? [])];
  if (mainId) setMonster(game, mainId, { force: true });
  if (wildIds.length) setWildcards(game, wildIds);
}

/** After GLBs load, rebuild actors and re-hook wildcard props. */
export function applyRunModelsLoaded(game) {
  refreshRunModels(game);
  game.monster.game = game;
  game.monster.world = game.world;
  game.monster.reset();
  for (const w of game.wildcards ?? []) {
    w.game = game;
    w.world = game.world;
    w.reset?.();
    if (w.kind === 'collector') w.model?.attachNest?.(game.scene, w.nest);
    if (w.kind === 'puppeteer') w.model?.attachPerch?.(game.scene, w.knot ?? w.perch);
    if (w.kind === 'jorogumo') w.animate?.(0);
  }
  if (game.handicap) applyHandicapToGame(game, game.handicap);
}

export async function prepareRunModels(game, onProgress) {
  await ensureRunModels(game, onProgress);
  applyRunModelsLoaded(game);
}

export function clearWildcards(game) {
  for (const monster of game.wildcards ?? []) {
    monster?.clearDecoys?.();
    if ((monster?.kind === 'tenant' || monster?.kind === 'warden') && monster._keysPickup) {
      game.scene.remove(monster._keysPickup);
      monster._keysPickup = null;
    }
    if (monster?.model?.root) game.scene.remove(monster.model.root);
  }
  if (game.wildcard?.model?.root && !(game.wildcards ?? []).includes(game.wildcard)) {
    game.wildcard.clearDecoys?.();
    game.scene.remove(game.wildcard.model.root);
  }
  game.wildcards = [];
  game.wildcardInfos = [];
  game.wildcardIds = [];
  game.wildcard = null;
  game.wildcardInfo = null;
  game.wildcardId = null;
}

/** @deprecated Prefer clearWildcards. */
export function clearWildcard(game) {
  clearWildcards(game);
}

function buildPicker(game, current) {
  const box = document.createElement('div');
  box.id = 'monster-picker';
  box.innerHTML = '<span class="picker-label">What’s down there</span><div class="picker-options"></div><p class="picker-blurb"></p>';
  const options = box.querySelector('.picker-options');
  const blurb = box.querySelector('.picker-blurb');
  const buttons = ACTIVE_ROSTER.map((entry) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pick';
    button.dataset.monster = entry.id;
    button.textContent = entry.name;
    button.onclick = () => select(entry.id);
    options.append(button);
    return button;
  });

  function select(id, remember = true) {
    const entry = rosterEntry(id);
    setMonster(game, entry.id);
    for (const button of buttons) button.classList.toggle('chosen', button.dataset.monster === entry.id);
    blurb.textContent = entry.blurb;
    if (!remember) return;
    try { localStorage.setItem(STORE_KEY, entry.id); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('monster', entry.id);
    history.replaceState(null, '', url);
  }

  const start = document.querySelector('#start');
  start?.before(box);
  select(current, false);

  const style = document.createElement('style');
  style.textContent = `
    #monster-picker { display: flex; flex-direction: column; gap: 4px; max-width: 600px; }
    .picker-label { color: var(--dim); font-size: 12px; letter-spacing: .16em; text-transform: uppercase; }
    .picker-options { display: flex; flex-wrap: wrap; gap: 6px; }
    .pick { padding: 5px 12px; border: 1px solid rgba(217, 210, 192, .35); border-radius: 2px; background: rgba(0, 0, 0, .48);
      color: var(--dim); font: inherit; font-size: 14px; cursor: pointer; }
    .pick:hover, .pick:focus-visible { border-color: var(--bone); color: var(--bone); outline: none; }
    .pick.chosen { border-color: var(--blood); background: rgba(163, 23, 15, .38); color: #fff; }
    .picker-blurb { color: var(--dim); font-size: 13px; min-height: 1.4em; line-height: 1.35; }
  `;
  document.head.append(style);
}

export function installMonsterPicker(game) {
  game.monster.kind = 'hollow';
  buildPicker(game, chosenId());
  game.monsterId = () => game.monster.kind;
}
