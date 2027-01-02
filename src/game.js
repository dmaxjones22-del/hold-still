// Rules of the game: ties the world, player and monster together, and decides when a run ends.
import * as THREE from 'three';
import { Level } from './level.js';
import { FIDGET_LIMIT, Monster } from './monster.js';
import { createPlaceholderBody } from './models/placeholderBody.js';
import { Player } from './player.js';
import { ActiveItems, stockSpecials, useSelectedItem } from './items.js';
import { tickSwings } from './itemUse.js';
import { WorldEffects } from './worldEffects.js';
import { ITEMS, isInventoryItem } from './inventory.js';
import { fillStamina, staminaRatio } from './stamina.js';
import { HeldView } from './heldView.js';
import { FUSES_NEEDED, World } from './world.js';
import { Objectives } from './objectives.js';
import { setWildcards, clearWildcards, applyRunModelsLoaded } from './monsters/index.js';
import {
  ensureRunModels, isKeyLoaded, keysForRun, loadKeys, ModelLoadError,
} from './models/glbCache.js';
import { fallbackKillClip } from './models/animatedClips.js';
import { ensureKillClipCatalog, monsterHasKillClips, pickKillClip } from './models/killClips.js';
import { GoreKillEffects } from './models/goreProps.js';
import { ensureGoreAssetsLoaded, goreSettingOn, preloadGoreAssets } from './models/goreAssets.js';
import { rollWildcards, WILDCARD_POOL } from './monsters/wildcard.js';
import { announceBanish, silenceWildcard, BANISH_NAMES } from './monsters/banish.js';
import { tryHitThreats } from './monsters/hits.js';
import { updateTells, clearTells } from './monsters/tells.js';
import { clearSaltsClouds, tickSalts, tickSaltsClouds, tickSaltsThreat, trySelfRevive } from './salts.js';
import { tickSnarePin } from './snareTrap.js';
import { broadcastNoise } from './monsters/hearing.js';
import { applyPerksToGame, BURST_SEAL_HINT, trySecondWind } from './perks.js';
import { revealContainer, stockContainers, stockStrayCounters } from './loot/stock.js';
import { getCharmSpawnSpots } from './loot/hidden.js';
import { applyCharmsToPlayer, pickupCharm, resolveCharmSwap, teamLootCharms, tryLastBreath, trySlipFree, charmLabel } from './charms.js';
import { charmEquipSlots } from './progression/unlocks.js';
import { COSMETICS, cleanEquippedCosmetics } from './cosmetics.js';
import { tintFlashlight } from './flashlightEffects.js';
import { setHeldFlashlightSkin } from './heldView.js';
import { loadFlashlightSkin } from './flashlightSkin.js';
import { disposeCharmPickups, spawnCharmPickups, tickCharmGlint } from './charmWorld.js';
import { setCharmSpotProvider } from './charmSpots.js';
import { getSenseMul } from './senses.js';
import { createRunStats, noteStrayRemoved } from './progression/runStats.js';
import { taintCleanEscape } from './trophies.js';
import { SLIDE_NOISE } from './slide.js';
import { clearCameraFromRagdolls } from './models/ragdollCam.js';
import { FloorGates, needsFaceless } from './minigames/index.js';
import { createFacelessModel } from './models/modelFactories.js';
import { applyHandicapToGame, startingPlayerCount, handicapForPlayers } from './campaign/handicaps.js';
import { strayPolicyForChapter } from './campaign/strays.js';
import { chapterById, isChapterReady } from './campaign/chapters.js';
import { unlockedStrayPool } from './campaign/progress.js';
import { applyDifficultyToHandicap, loadDifficulty } from './playFlow.js';
import { InfectedView } from './models/infectedView.js';
import {
  burnNearBodies, createInfectedState,
  resetInfected, saltNearBodies, seedInfected, tickBodies, tickZombies, tickConversions, weighBody,
  WEIGH_SECONDS, BODY_REACH,
} from './monsters/infected.js';
import { applyWeeklyHandicap, applyWeeklyPlayerMods } from './weekly/apply.js';
import { captureKillContext, recapPayload } from './deathRecap.js';
import { isJournalMonster } from './journal.js';
import { tickUnknownMode, identifyGuess, applyWrongIdentifyPenalty } from './unknownMode.js';
import { ensureUnknownLoot, hideUnknownLoot, revealUnknownLoot } from './unknownLoot.js';
import { twistOf, sideEncountersForParent, parentOf } from './monsters/families.js';
import { unlockedStrayVariants } from './campaign/strays.js';
import { homeMonsterForMap } from './maps.js';
import { campaignUnion } from './campaign/progress.js';
import { SignalBoard, aimPoint, isSignalKind, signalLabel } from './signals.js';
import { DROP_REACH, DropBoard, canShareItem, dropPlace, nearestHandTarget, putSlot, takeSlot } from './share.js';
import { MIC_MAX_RADIUS, MIC_REPORT_MS, MicMonitor, micNoiseRadius } from './micNoise.js';
import { ensureRemoteLightPool } from './net/remoteLights.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (current, target, rate, dt) => lerp(current, target, 1 - Math.exp(-rate * dt));

const DARKNESS = 0x020303;
const REACH = 2.1;
/** The flashlight's squeal deafens the monster if it is this close, and calls it over if it isn't. */
const SQUEAL_RANGE = 9;
// How far each sound carries, in metres. Footsteps are in player.js.
const NOISE = { click: 4, pickUp: 6, locker: 10, fuse: 25, squeal: 45, glass: 45, generator: 70 };
/** Enough to fill the noise meter: a running footstep. */
const LOUD = 35;
const KILL_H_FOV = 82;
const _killLightPos = new THREE.Vector3();
const _killLightDir = new THREE.Vector3();
const _killLightRight = new THREE.Vector3();

function verticalFovFromHorizontal(horizontalDeg, aspect) {
  const h = (horizontalDeg * Math.PI) / 180;
  const v = 2 * Math.atan(Math.tan(h / 2) / Math.max(0.2, aspect));
  return (v * 180) / Math.PI;
}

// Title screen: it stands down this corridor, and is closer each time the lights cut out.
const TITLE_VIEW = { x: 18.4, y: 1.5, z: 27 };
const TITLE_STOPS = [34, 31, 28.2, 25.6, 23.4, 21.4];
const TITLE_BEAT = 3.4;

export class Game {
  /** `onEnd` receives { escaped, reason, seconds }. */
  constructor({ audio, hud, onEnd }) {
    Object.assign(this, { audio, hud, onEnd });
    this.scene = new THREE.Scene();
    ensureRemoteLightPool(this.scene);
    this.scene.background = new THREE.Color(DARKNESS);
    this.scene.fog = new THREE.FogExp2(DARKNESS, 0.055);
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.05, 90);

    this.level = new Level();
    this.world = new World(this.scene, this.level, (at) => {
      this.audio.shatter(at);
      this.makeNoise(at.x, at.z, NOISE.glass);
      this.monster?.hitByBottle?.(at);
      for (const monster of this.threats()) {
        monster?.feed?.('bottle', at.x, at.z);
        monster?.hitByBottle?.(at);
      }
    }, (at) => Boolean(tryHitThreats(this, 'bottle', at)));
    this.world.doors.game = this;
    this.player = new Player({
      scene: this.scene,
      camera: this.camera,
      level: this.level,
      audio,
      onNoise: (x, z, radius) => this.playerNoise(radius),
    });
    this.monster = new Monster({ level: this.level, model: createPlaceholderBody(), audio, onCatch: (reason) => this.caught(reason) });
    this.monster.kind = 'hollow';
    this.wildcards = [];
    this.wildcardInfos = [];
    this.wildcardIds = [];
    this.wildcard = null;
    this.wildcardInfo = null;
    this.wildcardId = null;
    this.wildcardMax = 1;
    this.wildcardChance = 0.35;
    this.campaignChapter = 0;
    this.extraMainIds = [];
    this.gauntletLevel = null;
    this.gauntletRun = null;
    this.weekly = false;
    this.playMode = '';
    this.freePlay = false;
    this.daily = false;
    this.dailyPlan = null;
    this.pendingPhoto = false;
    this.handicap = handicapForPlayers(1);
    this.wildcardRevealed = false;
    this.banished = [];
    this.unknownMode = false;
    this.monsterIdentified = false;
    this.identifyCorrect = false;
    this.identifyAttempts = 0;
    this.lootPhase = false;
    this.deathRecap = null;
    this.journalNotes = { met: new Set(), tells: new Set(), deaths: [] };
    // Monsters only know about x and z; this carries whichever one is out there up stairs and onto platforms.
    this.monsterLift = new THREE.Group();
    this.monsterLift.add(this.monster.model.root);
    this.scene.add(this.monsterLift);

    this.bindInteractables();
    this.infected = createInfectedState();
    this.infectedView = new InfectedView(this.scene);
    this.activeItems = new ActiveItems(this);
    this.worldEffects = new WorldEffects(this);
    this.heldView = new HeldView(this);
    this.look = { fear: 0, fade: 0, tint: new THREE.Color(1, 1, 1), tintAmount: 0 };
    this.shownHints = new Set();
    this.tutorialHints = true;
    this.time = 0;
    this.objectives = new Objectives(this);
    this.gates = new FloorGates(this);
    /** Set by main.js when a co-op session is active. */
    this.coop = null;
    this._coopPrompt = null;
    this.teamPerks = [];
    this.perkMods = null;
    this.charmPickups = [];
    this.ragdolls = [];
    this.signals = new SignalBoard(this.scene);
    this.drops = new DropBoard(this.world);
    this.mic = new MicMonitor();
    this.micAttract = false;
    this.micSensitivity = 55;
    this._micReadyAt = 0;
    this.showTitle();
  }

  // ---------------------------------------------------------------- flow

  setMode(mode) {
    this.mode = mode;
    this.modeTime = 0;
  }

  showTitle() {
    if (this.mode) this.clearRun();
    this.monster.reset();
    this.setMode('title');
  }

  /** Puts the building back as it was before a run, for the title view. */
  clearRun() {
    this.world.reset();
    this.activeItems.reset();
    this.signals.reset();
    this.drops.reset();
    clearSaltsClouds(this);
    this.objectives.heldRadio?.removeFromParent();
    this.player.light.intensity = 0;
    this._coopPrompt = null;
    this.audio.hush();
    clearWildcards(this);
    this.banished = [];
    resetInfected(this.infected);
    this.infectedView?.clear();
    Object.assign(this.look, { fade: 0, tintAmount: 0, blink: 0, frost: 0 });
  }

  /** Main monster plus any wildcards still in play. */
  threats() {
    return [this.monster, ...(this.wildcards ?? [])].filter((m) => m && !m.banished);
  }

  /** Banishes a wildcard for the rest of the round (host/solo). Guests apply via snapshot. */
  banishWildcard(kind, { silent = false } = {}) {
    if (!kind || this.banished.includes(kind)) return false;
    const monster = (this.wildcards ?? []).find((m) => m.kind === kind) ?? (this.wildcard?.kind === kind ? this.wildcard : null);
    if (monster) silenceWildcard(monster);
    this.banished = [...this.banished, kind];
    if (!silent) announceBanish(this, kind);
    noteStrayRemoved(this);
    return true;
  }

  applyBanished(list) {
    for (const kind of list ?? []) {
      if (this.banished.includes(kind)) continue;
      this.banishWildcard(kind, { silent: true });
    }
  }

  banishLabel() {
    return this.banished.map((id) => BANISH_NAMES[id] ?? id);
  }

  /** Clears first-person kill camera/light if a run restarts mid-cinematic. */
  _resetKillCameraState() {
    const wasKill = this._fpKill || this._killFillLight || this._killCameraInScene || this._cameraNearBefore != null;
    if (!wasKill) return;
    const { camera } = this;
    if (this._killFillLight) {
      this._killFillLight.removeFromParent();
      this._killFillLight = null;
    }
    if (this.scene.children.includes(camera)) this.scene.remove(camera);
    this._killCameraInScene = false;
    if (this._cameraNearBefore != null) {
      camera.near = this._cameraNearBefore;
      camera.fov = this._cameraFovBefore ?? camera.fov;
      camera.updateProjectionMatrix();
    }
    this._cameraNearBefore = null;
    this._cameraFovBefore = null;
    this._fpKill = false;
    this._disposeGoreKillFx?.();
    for (const monster of new Set([this.monster, this.killer ?? this.monster])) {
      monster._playKill = false;
      monster.model?.setKillView?.(false, false);
    }
  }

  async start() {
    // Co-op start is requested by both the session hook and the page that is waiting on it.
    // Share one run so a second caller does not rebuild the world while figures are still loading.
    if (this._startRun) return this._startRun;
    this._startRun = this._beginRun().finally(() => { this._startRun = null; });
    return this._startRun;
  }

  async _beginRun() {
    this._resetKillCameraState();
    this.ragdolls = [];
    this.killer = null;
    this.deathRecap = null;
    this.journalNotes = { met: new Set(), tells: new Set(), deaths: [] };
    this.identifyAttempts = 0;
    this.identifyCorrect = false;
    this.lootPhase = false;
    const seed = this.coop?.seed ?? null;
    this.runStats = createRunStats();
    this.pendingPhoto = false;
    this.world.reset(seed);
    if (this.world.doors) this.world.doors.game = this;
    this.activeItems.reset();
    this.signals.reset();
    this.drops.reset();
    clearSaltsClouds(this);
    const index = this.coop?.active ? this.coop.roster.findIndex((p) => p.id === this.coop.playerId) : 0;
    const { spot, yaw } = this.spawnFor(Math.max(0, index));
    this.player.reset(spot, yaw);
    this.heldView.reset();
    const perkIds = this.coop?.active
      ? (this.coop.settings?.teamPerks ?? [])
      : (this.soloPerks ?? []);
    applyPerksToGame(this, perkIds);
    const uiForCharms = typeof window !== 'undefined' ? window.holdStillUI : null;
    const equippedCharms = this.coop?.active
      ? (this.coop.roster?.find((p) => p.id === this.coop.playerId)?.charmIds
        ?? this.coop.settings?.localCharms
        ?? uiForCharms?.equippedCharms
        ?? [])
      : (uiForCharms?.equippedCharms ?? []);
    const charmProfile = (typeof window !== 'undefined' ? (window.holdStillProfile ?? window.holdStillUI?.profile) : null)?.get?.() ?? {};
    this.player.charmSlots = charmEquipSlots(charmProfile.level ?? 1);
    applyCharmsToPlayer(this.player, this.weekly ? [] : equippedCharms);
    fillStamina(this.player);
    const look = cleanEquippedCosmetics(
      uiForCharms?.equippedCosmetics ?? uiForCharms?.profile?.get?.()?.equippedCosmetics,
      uiForCharms?.profile?.get?.(),
    );
    const torchId = look.torch;
    const torch = COSMETICS[torchId];
    if (this.player?.light) tintFlashlight(this.player.light, torch?.beam_color ?? null);
    setHeldFlashlightSkin(torchId);
    void loadFlashlightSkin(torchId);
    this.player.runFoundCharms = [];
    this.player.heldCharmIds = [...(this.player.charmIds ?? [])];
    const chapterRaw = this.coop?.settings?.campaignChapter ?? this.campaignChapter ?? 0;
    this.campaignChapter = isChapterReady(chapterRaw) ? (chapterById(chapterRaw)?.id ?? 0) : 0;
    const coopMode = this.coop?.settings?.playMode;
    if (coopMode) this.playMode = coopMode;
    this.freePlay = this.playMode === 'freeplay' || this.coop?.settings?.freePlay === true;
    if (this.coop?.settings?.weekly) this.weekly = true;
    if (this.monster?.kind === 'hollow') this.monster.applyCampaignSoftening?.(this.campaignChapter);
    if (this.monster?.kind === 'patientzero') {
      seedInfected(this.infected, this.level, {
        coop: !!this.coop?.active,
        seed: (seed ?? this.level.map?.seed ?? 1) ^ 0x2701,
      });
    } else {
      resetInfected(this.infected);
      this.infectedView?.clear();
    }
    this.handicap = handicapForPlayers(startingPlayerCount(this));
    if (this.gauntletLevel?.difficulty) {
      const d = this.gauntletLevel.difficulty;
      this.handicap = {
        ...this.handicap,
        speedMul: Math.min(1.25, this.handicap.speedMul * d.speedMul),
        senseMul: this.handicap.senseMul * d.senseMul,
        lootMul: this.handicap.lootMul * d.lootMul,
      };
    }
    const uiDifficulty = typeof window !== 'undefined' ? window.holdStillUI?.selection?.difficulty : null;
    const difficulty = this.coop?.settings?.difficulty
      ?? uiDifficulty
      ?? (typeof localStorage !== 'undefined' ? loadDifficulty(localStorage) : 'normal');
    this.handicap = applyDifficultyToHandicap(this.handicap, difficulty);
    applyWeeklyHandicap(this);
    applyHandicapToGame(this, this.handicap);
    applyWeeklyPlayerMods(this);
    stockContainers(this.world, seed, this.perkMods, teamLootCharms(this), {
      main: this.monster.kind,
    });
    stockSpecials(this.world, this.monster.kind);
    this.unknownMode = !!(this.coop?.settings?.unknown
      || (typeof window !== 'undefined' && window.holdStillUI?.selection?.unknown)
      || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('unknown')));
    if (this.campaignChapter || this.gauntletRun || this.weekly) this.unknownMode = false;
    this.monsterIdentified = !this.unknownMode;
    hideUnknownLoot(this);
    ensureUnknownLoot(this, seed ?? this.coop?.seed ?? 1);
    hideUnknownLoot(this);
    this.gates.start(seed ?? this.level.map?.seed ?? 1);
    this.bindInteractables();
    setCharmSpotProvider((level) => getCharmSpawnSpots(level, this.world.containers ?? []));
    disposeCharmPickups(this);
    if (!this.freePlay) spawnCharmPickups(this, { seed });
    this.world.nightAmbientBoost = this.perkMods?.nightAmbientBoost ?? 0;
    for (const locker of this.level.lockers) {
      locker.open = false;
      locker.locked = false;
    }
    this.installed = 0;
    this.seconds = 0;
    this.loudness = 0; // 0..1, for the noise meter
    this.target = null;
    this.wildcardRevealed = false;
    this.banished = [];
    Object.assign(this.look, {
      fear: 0, fade: 1, tintAmount: 0, echoIgnore: 0,
      hush: 0, desaturate: 0, shadowMerge: 0, cutStrings: 0, blink: 0, frost: 0,
    });
    // Hold the round until figures load so snapshots and co-op hooks stay aligned.
    if (this.mode === 'playing') this.setMode('loading');
    this.hud.say('No power, no way out. Find 3 fuses for the generator.', 7);
    this.objectives.reset(); // picks the mission, and replaces the opening line for the new ones
    if (this.unknownMode) this.hud.say('Something is down here. You do not know what yet. Identify it from its tells.', 6);
    else this.noteJournalMeet(this.monster?.kind);
    this.rollWildcard(seed); // after mission so home affinities can match
    if (!this.coop?.active || this.coop.isHost) {
      stockContainers(this.world, seed, this.perkMods, teamLootCharms(this), {
        main: this.monster.kind,
        strays: this.wildcardIds ?? [],
        extraMains: this.extraMainIds ?? [],
      });
      stockStrayCounters(this.world, this.wildcardIds ?? []);
    }
    const ui = typeof window !== 'undefined' ? window.holdStillUI : null;
    ui?.setLoading?.({ progress: 0.12, label: 'Loading figures…' });
    await ensureRunModels(this, (p) => ui?.setLoading?.({ progress: 0.12 + p * 0.35, label: 'Loading figures…' }));
    if (needsFaceless(this.level.map)) {
      await loadKeys(['faceless']);
      await this.gates.showFigures();
    }
    await ensureKillClipCatalog();
    if (goreSettingOn()) {
      await ensureGoreAssetsLoaded(this.monster?.kind ?? 'watcher');
      for (const id of this.extraMainIds ?? []) await ensureGoreAssetsLoaded(id);
    }
    this.objectives.setupMissionProps();
    applyRunModelsLoaded(this);
    if (this.monster?.kind === 'hollow') this.monster.applyCampaignSoftening?.(this.campaignChapter);
    this.coop?.onRunStart();
    await this.coop?.prepareRemotes?.();
    this.setMode('playing');
  }

  /** Host/solo: maybe spawn quiet second threats (Strays). Guests apply from the host snapshot. */
  rollWildcard(seed) {
    const gLevel = this.gauntletLevel;
    if (gLevel && Array.isArray(gLevel.strays)) {
      this.wildcardIds = [...gLevel.strays];
      this.extraMainIds = [...(gLevel.extraMains ?? [])];
      this.wildcards = [];
      this.wildcard = null;
      this.wildcardInfo = null;
      this.wildcardInfos = [];
      return;
    }
    if (this.coop?.active && !this.coop.isHost) return;
    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    // ?stray= / ?strays= are aliases for ?wildcard= / ?wildcards= (internal ids unchanged).
    const urlOverride = params?.get('wildcard') ?? params?.get('stray') ?? null;
    const urlMaxRaw = params?.get('wildcards') ?? params?.get('strays');
    const urlChanceRaw = params?.get('wildcardChance');
    const coopSettings = this.coop?.active ? this.coop.settings : null;
    const storeForUnlocks = typeof window !== 'undefined' ? (window.holdStillProfile ?? window.holdStillUI?.profile) : null;
    const campaign = this.campaignChapter
      ? strayPolicyForChapter(this.campaignChapter, campaignUnion(storeForUnlocks?.get?.() ?? {}))
      : null;
    const max = campaign
      ? campaign.max
      : (coopSettings?.wildcardMax ?? this.wildcardMax ?? 1);
    const chancePct = campaign
      ? campaign.chance * 100
      : (coopSettings?.wildcardChance ?? (this.wildcardChance <= 1 ? this.wildcardChance * 100 : this.wildcardChance));
    const rollSeed = (seed ?? ((Math.random() * 1e9) | 0)) ^ 0xA5A5;
    const mapId = this.level.map?.id ?? 'original';
    const missionId = this.objectives?.mission ?? 'fuses';
    const strayMul = this.handicap?.strayChanceMul ?? 1;
    const unlockProfile = storeForUnlocks?.get?.() ?? {};
    const unlockedStrays = unlockedStrayVariants(campaignUnion(unlockProfile));
    // Weekly ignores profiles so every player gets the same stray pool.
    const rawPool = campaign?.pool
      ?? (this.weekly ? WILDCARD_POOL : unlockedStrayPool(unlockProfile));
    const baseStrays = rawPool.filter((id) => !parentOf(id) || unlockedStrays.includes(id));
    if (campaign?.forced && !urlOverride) {
      this.wildcardIds = [campaign.forced];
      this.extraMainIds = [];
      this.wildcards = [];
      this.wildcard = null;
      this.wildcardInfo = null;
      this.wildcardInfos = [];
      return;
    }
    const { ids } = rollWildcards({
      mainId: this.monster.kind,
      mapId,
      missionId,
      max,
      chance: Math.min(1, Math.max(0, Number(chancePct) / 100)),
      urlOverride,
      urlMax: urlMaxRaw != null ? Number(urlMaxRaw) : null,
      urlChance: urlChanceRaw != null ? Number(urlChanceRaw) : null,
      seed: rollSeed,
      allowedPool: [...baseStrays, ...unlockedStrays.filter((id) => !baseStrays.includes(id))],
      chanceMul: strayMul,
      maxCap: gLevel ? (gLevel.strayCap ?? 3) : 3,
    });
    // Store ids for ensureRunModels; spawn after GLBs load (applyRunModelsLoaded).
    this.wildcardIds = ids;
    this.extraMainIds = gLevel ? [...(gLevel.extraMains ?? [])] : [];
    if (!gLevel) {
      const store = typeof window !== 'undefined' ? (window.holdStillProfile ?? window.holdStillUI?.profile) : null;
      const profile = store?.get?.() ?? {};
      const parent = homeMonsterForMap(mapId);
      const sides = sideEncountersForParent(parent, campaignUnion(profile), { role: 'main' });
      if (sides.length) this.extraMainIds = [...this.extraMainIds, sides[0]];
    }
    this.wildcards = [];
    this.wildcard = null;
    this.wildcardInfo = null;
    this.wildcardInfos = [];
  }

  async applyWildcardIds(ids) {
    const list = Array.isArray(ids) ? ids.filter(Boolean) : (ids ? [ids] : []);
    const extras = [...(this.extraMainIds ?? [])];
    const spawnedExtras = (this.extraMains ?? []).map((m) => m.kind).join();
    const cur = this.wildcardIds ?? [];
    if (list.join() === cur.join() && extras.join() === spawnedExtras) return;
    const ui = typeof window !== 'undefined' ? window.holdStillUI : null;
    const wasPlaying = this.mode === 'playing';
    const keys = keysForRun({
      monsterId: this.monster?.kind ?? 'watcher',
      wildcardIds: list,
      extraMainIds: extras,
      coop: Boolean(this.coop?.active),
      missionId: this.objectives?.mission ?? null,
    });
    const needLoad = keys.some((key) => !isKeyLoaded(key));
    this.wildcardIds = list;
    if (needLoad) {
      if (wasPlaying) this.setMode('loading');
      ui?.clearLoadingError?.();
      ui?.setLoading?.({ progress: 0.2, label: 'Loading figures…' });
      try {
        await loadKeys(keys, (p) => ui?.setLoading?.({ progress: 0.2 + p * 0.5, label: 'Loading figures…' }));
      } catch (error) {
        if (error instanceof ModelLoadError || error?.name === 'ModelLoadError') {
          ui?.setLoadingError?.({ message: error.message, failedKeys: error.failedKeys });
        } else {
          ui?.setLoadingError?.({ message: 'Could not load character models.' });
        }
        if (wasPlaying) this.setMode('playing');
        return;
      }
    }
    setWildcards(this, list);
    for (const w of this.wildcards ?? []) {
      w.game = this;
      w.world = this.world;
      if (w.kind === 'collector') w.model?.attachNest?.(this.scene, w.nest);
      if (w.kind === 'puppeteer') w.model?.attachPerch?.(this.scene, w.knot ?? w.perch);
    }
    if (wasPlaying) {
      this.setMode('playing');
      if (ui?.screen === 'loading') ui.show('hud');
    }
  }

  /** @deprecated Prefer applyWildcardIds. */
  applyWildcardId(id) {
    this.applyWildcardIds(id ? [id] : []);
  }

  /** Where the player at this place in the roster starts. Spread a little so nobody starts inside someone else. */
  spawnFor(index) {
    const [start] = this.level.find('S');
    const yaw = this.level.map?.startYaw ?? Math.PI;
    const side = (index % 2 === 0 ? 1 : -1) * Math.ceil(index / 2) * 0.7;
    return { spot: { x: start.x + Math.cos(yaw) * side, z: start.z - Math.sin(yaw) * side }, yaw };
  }

  update(dt, keys) {
    this.time += dt;
    this.modeTime += dt;
    if (this.mode === 'title') this.updateTitle(dt);
    else if (this.mode === 'playing') {
      this.updatePlaying(dt, keys);
    } else if (this.mode === 'caught') this.updateCaught(dt);
    else if (this.monster?._playKill && this.monster.model?._current) {
      this.coop?.tickRemoteGoreFx?.(this.monster.model._current.time ?? 0);
    }
    else if (this.mode === 'escaped') this.updateEscaped(dt, keys);
    this.liftMonster(dt);
    this.applyEyeLift(dt);
    this.world.eyeAdjustment = this.mode === 'playing' ? this.player.tuck : 0;
    this.world.update(dt, this.time, this.monster, this.tellFx);
    if (this.mode !== 'playing' && (this.tellFx || this._tellDust)) clearTells(this);
  }

  liftMonster(dt) {
    const { position } = this.monsterLift;
    position.y = damp(position.y, this.level.standHeightAt(this.monster.x, this.monster.z), 12, dt);
  }

  /**
   * A monster shorter than the player's eye never rises off the floor to meet it. Instead, while it
   * stares up close (or kills), the player's camera is lifted toward its face, then eased back.
   * The lift comes from the synced faceHeight and the model pose, so host and guest agree.
   */
  applyEyeLift(dt) {
    let want = 0;
    let bestDist = Infinity;
    if (this.mode === 'playing' && !this._killCameraInScene) {
      for (const threat of this.threats()) {
        const model = threat?.model;
        if (!model || !Number.isFinite(model.eyeLiftFaceY)) continue;
        if (threat.faceHeight == null && !threat._playKill) continue;
        const dist = Math.hypot(threat.x - this.player.x, threat.z - this.player.z);
        if (dist > 3.2 || dist >= bestDist) continue;
        bestDist = dist;
        const minCamY = (this.player.ground ?? 0) + 0.45;
        want = Math.max(minCamY, model.eyeLiftFaceY) - this.camera.position.y;
      }
    }
    want = Math.max(-1.2, Math.min(1.2, want));
    this._eyeLift = (this._eyeLift ?? 0) + (want - (this._eyeLift ?? 0)) * (1 - Math.exp(-7 * dt));
    if (Math.abs(this._eyeLift) > 0.001 && !this._killCameraInScene) this.camera.position.y += this._eyeLift;
  }

  /** Strays and extra mains are parented to the scene, so their feet have to sit on this storey's floor. */
  standThreat(threat) {
    const root = threat?.model?.root;
    if (!root || root.parent === this.monsterLift) return;
    if (threat.kind === 'crawler' || threat.kind === 'krasue' || threat.kind === 'wendigo') return;
    root.position.y = this.level.standHeightAt(threat.x, threat.z);
  }

  updateTitle(dt) {
    const { monster, camera } = this;
    if (this.level.map) {
      this.updateMapTitle(dt);
      return;
    }
    const beat = Math.floor(this.modeTime / TITLE_BEAT);
    this.world.blackout = !this.player.reduceFlashing && this.modeTime % TITLE_BEAT < 0.4;
    monster.x = TITLE_STOPS[beat % TITLE_STOPS.length];
    monster.z = TITLE_VIEW.z;
    monster.heading = -Math.PI / 2;
    monster.animate(dt);
    camera.position.set(TITLE_VIEW.x, TITLE_VIEW.y + Math.sin(this.time * 0.8) * 0.015, TITLE_VIEW.z + Math.sin(this.time * 0.5) * 0.03);
    // Turned slightly away from the corridor, which leaves room for the title text.
    camera.rotation.set(0, -Math.PI / 2 + 0.24 + Math.sin(this.time * 0.35) * 0.012, 0);
    this.look.fear = damp(this.look.fear, (beat % TITLE_STOPS.length) / 8, 4, dt);
  }

  updateMapTitle(dt) {
    const { monster, camera } = this;
    const { row, col } = this.level.map.title;
    const beat = Math.floor(this.modeTime / TITLE_BEAT);
    const view = { x: (col + 0.5) * 2, z: (row + 0.5) * 2 };
    view.y = this.level.heightAt(view.x, view.z) + 1.5;
    this.world.blackout = !this.player.reduceFlashing && this.modeTime % TITLE_BEAT < 0.4;
    monster.x = view.x + TITLE_STOPS[beat % TITLE_STOPS.length] - TITLE_VIEW.x;
    monster.z = view.z;
    monster.heading = -Math.PI / 2;
    monster.animate(dt);
    camera.position.set(view.x, view.y + Math.sin(this.time * 0.8) * 0.015, view.z + Math.sin(this.time * 0.5) * 0.03);
    camera.rotation.set(0, -Math.PI / 2 + 0.24 + Math.sin(this.time * 0.35) * 0.012, 0);
    this.look.fear = damp(this.look.fear, (beat % TITLE_STOPS.length) / 8, 4, dt);
  }

  updatePlaying(dt, keys) {
    const { player, monster, look } = this;
    this._keys = keys;
    this.seconds += dt;
    this.world.blackout = false;

    const coop = this.coop;
    if (!coop?.out) {
      player.holdingBreath = keys.has('HoldBreath');
      player.update(dt, keys);
      player.webSlow = 1;
      this.heldView.update(dt);
      tickSalts(player, dt);
      if (coop?.active && coop.isHost) {
        for (const remote of coop.remotes?.values() ?? []) tickSalts(remote, dt);
      }
      if (player.mirrorFor > 0) this.updateMirror(dt);
      if (keys?.has('KeyE')) this._tickHoldInteract(dt, keys);
    }
    // A guest can hold [E] on a floor station (crank, barricade) without the host holding [E] too.
    if (coop?.active && coop.isHost && (coop.out || !keys?.has('KeyE') || player.locker || coop.reviveCandidate)) {
      const step = this.interactStep(dt);
      for (const thing of this.gates.interactables()) {
        if (!this.gates.holding(thing)) continue;
        const holder = coop.holderOf(thing);
        if (holder) this.gates.hold(thing, step, holder);
      }
    }
    this.signals.setViewer(this.coop?.playerId ?? null);
    this.signals.tick(dt, this.level);
    this._tickMic(dt);

    // Host (or solo) runs monster AI. Clients render monster from snapshots.
    const isAuthority = !coop?.active || coop.isHost;
    if (isAuthority) {
      const survivors = coop?.livingSurvivors?.() ?? [player];
      tickSwings(this, dt);
      this.objectives.beforeMonster();
      this.worldEffects.beginThreatStep(survivors);
      this.world.doors?.beginMonsters();
      for (const threat of this.threats()) {
        if (threat.model) threat.model._animThreat = threat;
        for (const s of survivors) {
          if (threat.kind === 'tally' && typeof threat.breathe === 'function') {
            threat.breathe(dt, s, { holdingBreath: s === player ? player.holdingBreath : !!s.holdingBreath, fear: look.fear });
          }
        }
        threat.game = this;
        threat.world = this.world;
        if (coop?.teamWipeKill) { // nobody is left to hunt, and the killer is moved on by the co-op session
          if (threat !== coop.lastKiller) threat.animate?.(dt);
          this.standThreat(threat);
          continue;
        }
        if (coop?.grab && threat === coop.lastKiller) {
          continue;
        }
        if (tickSnarePin(threat, dt)) {
          threat.animate?.(dt);
          this.standThreat(threat);
          continue;
        }
        // Salts stun → frenzy takes over AI while active.
        if (tickSaltsThreat(threat, dt, survivors, this)) {
          if (threat.banished) continue;
          continue;
        }
        this.world.doors?.pushDoors(threat);
        this.level.doorThreat = threat;
        if (typeof threat.updateParty === 'function') threat.updateParty(dt, survivors, player);
        else threat.update(dt, survivors[0] || player, survivors);
        this.level.doorThreat = null;
        this.world.doors?.pushDoors(threat);
        this.standThreat(threat);
        if (threat.banished) continue;
        if (threat.hint && threat.hint !== this._lastMonsterHint) {
          this._lastMonsterHint = threat.hint;
          this.hud.say(threat.hint, 3.5);
        }
        if (threat.wildcard && threat.notice && !this.wildcardRevealed) {
          this.wildcardRevealed = true;
          this.hud.say(threat.notice, 3);
        }
        if (threat.banishProgress != null && threat.banishProgress > 0 && threat.banishProgress < 1) {
          look.echoIgnore = threat.kind === 'echo' ? threat.banishProgress : look.echoIgnore;
          if (threat.kind === 'shadow') look.shadowMerge = threat.banishProgress;
          if (threat.kind === 'puppeteer') look.cutStrings = threat.banishProgress;
        }
      }
      this.tickInfected(dt, survivors);
      for (const zombie of this.infected?.zombies ?? []) this.world.doors?.pushDoors(zombie);
      this.world.doors?.endMonsters();
      this.worldEffects.endThreatStep();
      this.objectives.afterMonster();
    } else {
      tickSwings(this, dt);
      for (const threat of this.threats()) {
        if (threat.model) threat.model._animThreat = threat;
        tickSaltsThreat(threat, dt, [player], this);
        if (threat.banishProgress != null && threat.banishProgress > 0 && threat.banishProgress < 1) {
          look.echoIgnore = threat.kind === 'echo' ? threat.banishProgress : look.echoIgnore;
          if (threat.kind === 'shadow') look.shadowMerge = threat.banishProgress;
          if (threat.kind === 'puppeteer') look.cutStrings = threat.banishProgress;
        }
        if (threat._playKill && threat._killClipName) coop.stepKill(threat, dt);
        else threat.animate?.(dt);
        this.standThreat(threat);
      }
      this.infectedView?.sync(this.infected, dt);
    }
    // Taxidermist drives flicker blackouts after its update.
    this.world.blackout = Boolean(this.monster?.flickering);
    if (this.mode !== 'playing') return; // caught during that step

    // Before the downed check, so a flare or snare keeps working while the host waits for a revive.
    this.activeItems.update(dt);
    this.worldEffects.update(dt);
    tickSaltsClouds(this, dt);
    coop?.update(dt, keys);
    if (this.mode !== 'playing') return; // the team's round ended during that step
    if (isAuthority) this.objectives.update(dt, keys);
    this.gates.update(dt);
    this.gates.poseFigures(dt);
    if (this.mode !== 'playing') return;
    look.fade = damp(look.fade, 0, 1.6, dt);
    if (coop) this.player.downed = !!coop.downed;
    this._applyCoopVictimKillCamera();
    if (coop?.out) {
      const waiting = coop.escaped
        ? 'You are out — waiting for the team'
        : coop.dead
          ? 'You are gone'
          : 'You are down — wait for a revive';
      this.hud.update(dt, {
        battery: player.battery,
        stamina: staminaRatio(player),
        noise: this.loudness,
        installed: this.installed,
        carried: player.fuses,
        bottles: player.bottles,
        player,
        prompt: coop.spectating ? `${waiting} · watching ${coop.spectating} · A/D to switch` : waiting,
        holdStill: false,
        fidget: 0,
      });
      if (this.tellFx || this._tellDust) clearTells(this);
      return;
    }

    const distance = monster.distanceTo(player);
    const chased = monster.isComingFor(player);
    const inEarshot = monster.isInEarshot(player);
    let fear = clamp(1 - (distance - 2) / 13, 0, 1) * 0.6;
    if (chased) fear = Math.max(fear, 0.8);
    if (inEarshot) fear = 1;
    const fearRate = fear > look.fear ? 2.5 * (player.perkMods?.fearBuildMul ?? 1) : 2.5;
    look.fear = damp(look.fear, fear, fearRate, dt);
    look.tintAmount = damp(look.tintAmount, 0, 5, dt);
    player.interference = clamp(1 - distance / 7, 0, 1);
    player.subjectDistance = this.isInFront(monster) ? distance : Infinity;
    this.loudness = Math.max(0, this.loudness - dt * 1.4);

    const seesYou = monster.weakSight && typeof monster.seesPlayer === 'function' && monster.seesPlayer(player);
    if (chased && monster.chaseHint) this.hint(monster.kind, monster.chaseHint);
    const twist = twistOf(monster.kind);
    if (chased && twist) this.hint(monster.kind + '-twist', twist);
    else if (chased && monster.blind) this.hint('heard', 'It heard you, but it can’t see you. Hold still.');
    else if (chased && monster.weakSight) {
      this.hint('watcher', seesYou
        ? 'It spotted you. Go dark, break line of sight, or lure it away.'
        : 'It heard you. Stay still in the dark and it may not see you.');
    } else if (chased) this.hint('seen', 'It has seen you. Holding still won’t help. Get into a locker, or break a bottle somewhere else.');
    for (const locker of this.level.lockers) if (locker.open && player.tuck === (player.locker ? 1 : 0)) locker.open = false;

    this.target = this.findTarget();
    // Locker occupancy: one player each.
    if (this.target?.kind === 'locker' && coop && this._lockerTaken(this.target.locker)) this.target = null;
    const prompt = this._coopPrompt || (inEarshot ? '' : this.promptFor(this.target));
    this.hud.update(dt, {
      battery: player.battery,
      stamina: staminaRatio(player),
      noise: this.loudness,
      installed: this.installed,
      carried: player.fuses,
      bottles: player.bottles,
      player,
      prompt,
      holdStill: inEarshot
        || (chased && monster.blind && distance < 9)
        || (chased && monster.weakSight && !seesYou && player.isStill && distance < 9),
      fidget: inEarshot ? player.fidget / FIDGET_LIMIT : 0,
    });
    this.audio.monsterHearMul = (player.perkMods?.monsterHearMul ?? 1) * (player.charmMods?.monsterHearMul ?? 1);
    tickCharmGlint(this.charmPickups, this.seconds);
    this.audio.update(dt, {
      camera: this.camera,
      forward: player.forward(),
      monster,
      fear: look.fear,
      siren: this.world.powered ? this.world.generator : null,
    });
    updateTells(this, dt);
    this.noteExperiencedTells();
    tickUnknownMode(this, revealUnknownLoot);
    if (this.objectives.active) this.objectives.drawCarrying();
    if (this.level.cellAt(player.x, player.z).char === 'X' && this.objectives.canEscape()) this.escape();
  }

  noteJournalMeet(kind) {
    if (!isJournalMonster(kind)) return;
    if (this.unknownMode && kind === this.monster?.kind && !this.monsterIdentified) return;
    this.journalNotes.met.add(kind);
    this.flushJournal();
  }

  noteExperiencedTells() {
    const player = this.player;
    if (!player) return;
    for (const threat of this.threats()) {
      const kind = threat?.kind;
      if (!isJournalMonster(kind)) continue;
      const dist = typeof threat.distanceTo === 'function'
        ? threat.distanceTo(player)
        : Math.hypot((threat.x ?? 0) - player.x, (threat.z ?? 0) - player.z);
      if (!(dist < 20)) continue;
      if (this.unknownMode && kind === this.monster?.kind && !this.monsterIdentified) {
        this.journalNotes.tells.add(kind);
        continue;
      }
      this.journalNotes.met.add(kind);
      this.journalNotes.tells.add(kind);
    }
    this.flushJournal();
  }

  noteJournalDeath(kind, reason) {
    if (!isJournalMonster(kind)) return;
    this.journalNotes.met.add(kind);
    this.journalNotes.deaths.push({ kind, reason });
    this.flushJournal({ revealUnknown: true });
  }

  flushJournal({ revealUnknown = false } = {}) {
    const store = typeof window !== 'undefined' ? (window.holdStillProfile ?? window.holdStillUI?.profile) : null;
    if (!store?.unlockJournal) return;
    const stamp = JSON.stringify({
      met: [...this.journalNotes.met].sort(),
      tells: [...this.journalNotes.tells].sort(),
      deaths: this.journalNotes.deaths,
      revealUnknown,
      identified: this.monsterIdentified,
    });
    if (!revealUnknown && stamp === this._journalStamp) return;
    this._journalStamp = stamp;
    if (revealUnknown && this.unknownMode) {
      this.journalNotes.met.add(this.monster?.kind);
      this.monsterIdentified = this.monsterIdentified || this.identifyCorrect;
    }
    for (const kind of this.journalNotes.met) store.unlockJournal({ monsterId: kind });
    for (const kind of this.journalNotes.tells) {
      if (this.unknownMode && kind === this.monster?.kind && !this.monsterIdentified && !revealUnknown) continue;
      store.unlockJournal({ monsterId: kind, tell: true });
    }
    for (const row of this.journalNotes.deaths) store.unlockJournal({ monsterId: row.kind, death: row.reason });
  }

  tryIdentify(guessId) {
    const result = identifyGuess(this, guessId);
    if (!result.ok) return result;
    if (result.correct) {
      this.hud.say('You named it. Extra Marks if you get out.', 4);
      this.noteJournalMeet(this.monster?.kind);
      this.flushJournal({ revealUnknown: true });
    } else {
      applyWrongIdentifyPenalty(this);
      this.hud.say('Wrong. It heard that.', 3);
    }
    return result;
  }

  /** Host stores the victim on the threat. Guests already receive it on the snapshot. */
  _coopKillVictimId(threat) {
    if (threat?._killVictimId != null) return threat._killVictimId;
    const state = threat === this.monster
      ? this.coop?.latestState?.monster
      : (this.coop?.latestState?.wildcardBodies ?? []).find((body) => body.kind === threat?.kind);
    return state?.killVictim ?? null;
  }

  /** Co-op victim stays in play mode, so the kill view has to follow PlayerCamera here. */
  _applyCoopVictimKillCamera() {
    const coop = this.coop;
    if (!coop?.active || coop.out || coop.playerId == null) {
      this._endCoopVictimKillCamera();
      return;
    }
    const killer = this.threats().find((threat) => (
      threat?._playKill
      && this._coopKillVictimId(threat) === coop.playerId
      && threat.model?.usesAnimated
      && threat.model._playerCamera
    ));
    if (!killer) {
      this._endCoopVictimKillCamera();
      return;
    }
    if (!this._coopVictimCam) {
      this._cameraNearBefore = this.camera.near;
      this.camera.near = 0.03;
      this._coopVictimCam = true;
      this._fpKill = true;
    }
    killer.model.root.rotation.y = killer.heading;
    killer.model.mesh?.updateMatrixWorld?.(true);
    killer.model.applyKillCamera(this.camera);
    if ((killer.kind ?? '') === 'watcher') {
      this.camera.translateZ(-0.12);
      this.camera.translateY(0.07);
    }
    this.camera.updateProjectionMatrix();
  }

  _endCoopVictimKillCamera() {
    if (!this._coopVictimCam) return;
    this._coopVictimCam = false;
    this._fpKill = false;
    if (this._cameraNearBefore != null) {
      this.camera.near = this._cameraNearBefore;
      this._cameraNearBefore = null;
      this.camera.updateProjectionMatrix();
    }
  }

  _lockerTaken(locker) {
    if (this.player.locker === locker) return false;
    return this.coop?.active ? this.coop.lockerTaken(locker) : false;
  }

  // ---------------------------------------------------------------- interaction

  bindInteractables() {
    this.interactables = [
      ...this.world.items,
      ...(this.world.containers ?? []),
      ...this.level.lockers.map((locker) => ({ kind: 'locker', locker, x: locker.x + locker.dirX * 0.1, z: locker.z + locker.dirZ * 0.1 })),
      { kind: 'generator', x: this.world.generator.x, z: this.world.generator.z, reach: 2.5 },
      { kind: 'exit', x: this.world.exit.x, z: this.world.exit.z - 0.1 },
    ];
  }

  /** The thing closest to where the player is facing, within reach. */
  findTarget() {
    const { player, level } = this;
    if (player.locker) return { kind: 'leave' };
    let best = null;
    let bestScore = 0.45;
    const pickup = (thing) => isInventoryItem(thing?.kind) || thing?.kind === 'drop';
    for (const thing of this.allInteractables()) {
      if (this.objectives.hidesFuseThings(thing.kind)) continue;
      if (thing.pendingSearch) continue;
      const spot = thing.kind === 'drop' && level.toward ? level.toward(thing, player) : thing;
      const dx = spot.x - player.x;
      const dz = spot.z - player.z;
      const distance = thing.kind === 'drop' && level.gap ? level.gap(player, thing) : Math.hypot(dx, dz);
      if (thing.taken || distance > (thing.reach ?? REACH)) continue;
      if (thing.kind !== 'drop' && Math.abs(level.heightAt(thing.x, thing.z) - level.heightAt(player.x, player.z)) > 1.6) continue; // on another storey
      if (thing.kind === 'drop' && level.storeys && level.storeyOf(thing.x) !== level.storeyOf(player.x) && !(level.gap(player, thing) < DROP_REACH + 0.4)) continue;
      // Ignores pitch, so things on the floor don't need aiming at.
      const facing = distance < 0.5 ? 1 : (-dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / distance;
      const score = facing - distance * 0.12;
      if (thing.kind !== 'generator' && !level.canSee(player.x, player.z, thing.x, thing.z)) continue;
      if (pickup(best) && !pickup(thing)) continue;
      if (pickup(thing) && !pickup(best)) {
        if (score <= 0.12) continue;
      } else if (score < bestScore) continue;
      best = thing;
      bestScore = score;
    }
    return best ?? this.world?.doors?.target(player) ?? null;
  }

  allInteractables() {
    const extras = [];
    for (const threat of this.wildcards ?? []) {
      if (threat.banished) continue;
      if (threat.kind === 'tenant' && threat.keys && !threat.keys.taken) {
        extras.push({ kind: 'tenantKeys', x: threat.keys.x, z: threat.keys.z, threat });
      }
      if (threat.hasKeys && threat.prison) {
        extras.push({
          kind: 'tenantDoor',
          x: threat.prison.front?.x ?? threat.prison.x,
          z: threat.prison.front?.z ?? threat.prison.z,
          locker: threat.prison,
          threat,
          reach: 2.4,
        });
      }
      if (threat.nest && !threat.nest.smashed) {
        extras.push({ kind: 'collectorNest', x: threat.nest.x, z: threat.nest.z, threat, reach: 1.8 });
      }
      if (threat.interactables) extras.push(...threat.interactables());
      if (threat.kind === 'puppeteer' && threat.knot && !threat.banished) {
        extras.push({ kind: 'puppetPerch', x: threat.knot.x, z: threat.knot.z, threat, reach: 2.4 });
      }
    }
    for (const charm of this.charmPickups ?? []) {
      if (!charm.taken && !charm.pendingSearch) extras.push(charm);
    }
    extras.push(...(this.drops?.interactables() ?? []));
    if (this.monster?.kind === 'patientzero') {
      for (const body of this.infected?.bodies ?? []) {
        if (!['lying', 'raising', 'covered'].includes(body.status)) continue;
        extras.push({ kind: 'infectedBody', id: body.id, index: body.id, x: body.x, z: body.z, reach: BODY_REACH, body });
      }
    }
    return [
      ...this.interactables.filter((thing) => !thing.disabled),
      ...this.objectives.interactables(),
      ...(this.gates?.interactables() ?? []),
      ...extras,
    ];
  }

  promptFor(target) {
    const custom = this.objectives.promptFor(target);
    if (custom !== undefined) return custom;
    const gate = this.gates.prompt(target);
    if (gate !== undefined) return gate;
    const { player } = this;
    for (const threat of this.threats()) {
      if (threat?.boxPrompt) return '[E] Wind the music box';
      if (threat?.promptNear && threat.kind === 'hunger' && threat.sated <= 0) return 'Drop an item to feed it';
    }
    const missing = FUSES_NEEDED - this.installed;
    switch (target?.kind) {
      case 'roomDoor': return target.closed ? '[E] Open door' : '[E] Close door';
      case 'tenantKeys': return '[E] Take the keys';
      case 'tenantDoor': return '[E] Lock it in';
      case 'wardenKeys': return player.inventory.slots[player.inventory.selected] === 'crowbar' ? '[E] Smash the key ring' : 'Needs a crowbar';
      case 'collectorNest': return '[E] Smash the stash (hold)';
      case 'puppetPerch': return '[E] Cut the strings (hold)';
      case 'battery':
      case 'bottle':
      case 'adrenaline':
      case 'soundgrenade':
      case 'musicbox':
      case 'flare':
      case 'snare':
      case 'salts':
      case 'mirror':
      case 'worklamp':
      case 'salt':
      case 'crowbar':
      case 'soulcandle':
      case 'handwarmer':
      case 'airfreshener':
      case 'walkietalkie':
      case 'sheet':
      case 'ducttape':
      case 'smokebomb':
      case 'bandage':
        return player.inventory.prompt(target.kind);
      case 'container':
        if (target.disabled) return '';
        if (target.searched) return target.slots?.some((s) => s.kind && !s.taken) ? '' : 'Already searched';
        if (target.hold?.active) return `Searching… ${Math.ceil(target.hold.left)}s`;
        return `Hold [E] Search ${target.label ?? 'container'}`;
      case 'charm': return `[E] Take ${charmLabel(target.charmId)}`;
      case 'drop': return this.drops.prompt(target);
      case 'illusion': return ['fuse', 'keycard'].includes(target.looksLike) ? `[E] Take ${target.looksLike}` : player.inventory.prompt(target.looksLike);
      case 'fuse': return '[E] Take fuse';
      case 'locker':
        if (target.locker?.locked) return '[E] Force the lock';
        return '[E] Hide';
      case 'leave': return '[E] Get out';
      case 'infectedBody':
        if (target.body?.weighT > 0) return `Weighing it down… ${Math.ceil(WEIGH_SECONDS - target.body.weighT)}s`;
        return 'Hold [E] Weigh the body down';
      case 'generator':
        if (missing === 0) return '';
        return player.fuses > 0 ? `[E] Fit ${player.fuses === 1 ? 'fuse' : `${player.fuses} fuses`}` : `Needs ${missing} more ${missing === 1 ? 'fuse' : 'fuses'}`;
      case 'exit': return this.world.powered ? '' : 'The door has no power';
      default: return '';
    }
  }

  interactStep(dt = 1 / 30) {
    const mul = this.player.perkMods?.interactSpeedMul ?? 1;
    return dt * mul;
  }

  /** Hold-[E] progress while the key stays down (nest smash, puppet strings, music-box wind, forced locks). */
  _tickHoldInteract(dt, keys) {
    const { player, coop, objectives } = this;
    if (player.locker || coop?.out || coop?.reviveCandidate) return;
    if (coop?.active && !coop.isHost) return;
    const step = this.interactStep(dt);
    for (const threat of this.threats()) {
      if (threat?.boxPrompt && threat.wind && threat.distanceTo(player) < 2.8) {
        threat.wind(step);
      }
    }
    const tenant = this.threats().find((m) => m?.forceLock);
    for (const thing of this.allInteractables()) {
      const holder = objectives.holderOf(thing, keys);
      if (!holder) continue;
      const actor = holder === player ? player : holder;
      if (thing.kind === 'collectorNest') thing.threat?.smashNest?.(step, actor);
      else if (thing.kind === 'puppetPerch') thing.threat?.cutAtPerch?.(step, actor);
      else if (thing.kind === 'locker' && thing.locker?.locked && tenant) tenant.forceLock(thing.locker, step);
      else if (thing.kind === 'container' && !thing.searched && !thing.disabled) {
        if (thing.hold.tick(step, actor, this)) this._finishSearch(thing);
      } else if (this.gates.holding(thing)) {
        this.gates.hold(thing, step, actor);
      } else if (thing.kind === 'infectedBody') {
        const local = actor === player && this.target?.kind === 'infectedBody' && this.target.id === thing.id;
        const remoteHold = actor !== player && actor.holding?.what === 'infectedBody' && actor.holding.index === thing.id;
        if (local || remoteHold) this.weighInfectedBody(thing.body ?? thing, step);
      }
    }
  }

  _finishSearch(box) {
    revealContainer(this.world, box, this);
    const got = box.slots.filter((s) => s.kind && !s.taken);
    const names = got.map((s) => ITEMS[s.kind]?.label ?? s.kind).join(', ');
    const charm = (this.charmPickups ?? []).find((c) => !c.pendingSearch && c.containerIndex === box.index && !c.taken);
    const label = charm ? [names, charmLabel(charm.charmId)].filter(Boolean).join(', ') : names;
    this.hud.say(got.length || charm ? `Inside: ${label}` : 'Empty.', 2.8);
    this.audio.burst({ at: { x: box.x, y: 1, z: box.z }, duration: 0.18, freq: 420, type: 'bandpass', gain: 0.7, echo: 0.4 });
  }

  act(action) {
    if (this.mode !== 'playing') return;
    const { player, coop } = this;
    if (coop?.active && (coop.out || coop.downed || coop.grabs?.has(coop.playerId) || coop.grab?.victimId === coop.playerId)) return;
    if (player.pendingCharm) {
      if (action === 'drop') {
        if (coop?.active && !coop.isHost) coop.reportCharmSwap('leave');
        else resolveCharmSwap(player, 'leave', this);
        return;
      }
      if (typeof action === 'string' && action.startsWith('slot:')) {
        const index = Number(action.slice(5));
        if (coop?.active && !coop.isHost) coop.reportCharmSwap(index);
        else resolveCharmSwap(player, index, this);
        return;
      }
    }
    if (player.inventory.handleAction(action)) return;
    if (action === 'interact') {
      if (coop?.active && coop.reviveCandidate) return; // holding E to revive
      if (coop?.interceptInteract(this.target)) return;
      if (this.target?.kind === 'collectorNest' || this.target?.kind === 'puppetPerch') return;
      if (this.target?.kind === 'container' && !this.target.searched) return;
      if (this.gates.holding(this.target)) return;
      if (this.target?.kind === 'minigame') {
        this.gates.interact(this.target);
        return;
      }
      this.interact();
    } else if (action === 'crouch') {
      const keys = this._keys ?? new Set();
      const forward = keys.has('KeyW') - keys.has('KeyS');
      const sprinting = player.adrenaline > 0 || (keys.has('ShiftLeft') && forward > 0 && !player.exhausted);
      if (player.trySlide(keys, sprinting)) {
        this.audio.burst({ duration: 0.22, freq: 420, type: 'bandpass', q: 0.6, gain: 1.1, echo: 0.5 });
        const outMul = player.perkMods?.outgoingNoiseMul ?? 1;
        this.makeNoise(player.x, player.z, SLIDE_NOISE * outMul);
      } else player.toggleCrouch();
    }
    else if (action === 'flashlight') this.toggleFlashlight();
    else if (action === 'burst') this.fireBurst();
    else if (action === 'identify') {
      if (this.unknownMode && !this.monsterIdentified) {
        const ui = typeof window !== 'undefined' ? window.holdStillUI : null;
        ui?.openIdentify?.();
      }
    }
    else if (action === 'ping:monster' || action === 'ping:freeze' || action === 'ping:come') {
      this.ping(action.slice(5));
    } else if (action === 'drop') this.dropSelected();
    else if (action === 'hand') this.handSelected();
    else if (action === 'throw' || action === 'use') {
      // Camera flash: host applies the photo for guests via reportUse (slot is not cleared).
      if (this.objectives.handleUse()) {
        this.heldView.use();
        if (player.inventory.current === 'camera' && this.objectives.flashedAt === this.objectives.time) {
          this.requestPhoto();
        }
        if (player.inventory.current === 'camera' && coop?.active && !coop.isHost) {
          coop.reportUse(player.inventory.selected, 'camera');
        }
        return;
      }
      const { selected, current } = player.inventory;
      if (useSelectedItem(this)) {
        this.heldView.use();
        if (current !== 'flashlight') {
          coop?.reportUse(selected, current);
          this.noteItemUse(player);
        }
      }
    }
  }

  /** Queue a frame grab after the next render. Evidence camera shots go to the gallery. */
  requestPhoto() {
    this.pendingPhoto = true;
  }

  /** Host or solo: anyone using anything, for whatever is woken by it. */
  noteItemUse(at) {
    if (this.coop?.active && !this.coop.isHost) return;
    for (const threat of this.threats()) threat.onItemUse?.(at);
  }

  toggleFlashlight() {
    const { player } = this;
    if (!player.toggleFlashlight()) {
      this.audio.denied();
      return false;
    }
    this.audio.click();
    this.playerNoise(NOISE.click);
    return true;
  }

  interact() {
    const { player, world, audio, target } = this;
    for (const threat of this.threats()) {
      if (threat?.boxPrompt && threat.wind) {
        // Hold-to-wind continues while E is held via repeated act; one tap still helps.
        threat.wind(0.35 * (player.perkMods?.interactSpeedMul ?? 1));
        return;
      }
    }
    if (this.objectives.interact(target)) return;
    switch (target?.kind) {
      case 'roomDoor':
        if (this.world.doors?.use(target, player)) this.makeNoise(target.x, target.z, 6);
        break;
      case 'tenantKeys':
        if (target.threat?.takeKeys()) this.hud.say('Keys. Find the marked door.', 3);
        else audio.denied();
        break;
      case 'tenantDoor':
        if (target.threat?.useKeysOnPrison()) this.hud.say('Locked in. The latches open.', 3.5);
        else audio.denied();
        break;
      case 'wardenKeys':
        if (target.threat?.smashKeys(player)) this.hud.say('The seals lift.', 3);
        else audio.denied();
        break;
      case 'collectorNest':
      case 'puppetPerch':
        break;
      case 'battery':
      case 'bottle':
      case 'adrenaline':
      case 'soundgrenade':
      case 'musicbox':
      case 'flare':
      case 'snare':
      case 'salts':
      case 'mirror':
      case 'worklamp':
      case 'salt':
      case 'crowbar':
      case 'soulcandle':
      case 'handwarmer':
      case 'airfreshener':
      case 'walkietalkie':
      case 'sheet':
      case 'ducttape':
      case 'smokebomb':
      case 'bandage':
        if ((player.pickupLag ?? 0) > 0) {
          audio.denied();
          return;
        }
        if (!isInventoryItem(target.kind) || !player.inventory.add(target.kind)) {
          audio.denied();
          this.hud.say('Inventory full. Use an item to free a slot.', 2.5);
          return;
        }
        this.take(target);
        const pickupDelay = player.perkMods?.pickupDelay ?? 0;
        if (pickupDelay > 0) player.pickupLag = pickupDelay;
        audio.pickUp();
        this.hintItem(target.kind);
        break;
      case 'illusion': target.threat.grabFake(target.index, player); break;
      case 'charm':
        pickupCharm(this, target);
        break;
      case 'drop':
        this.pickDrop(target);
        break;
      case 'fuse':
        if ((player.pickupLag ?? 0) > 0) { audio.denied(); return; }
        this.take(target);
        if (player.perkMods?.pickupDelay) player.pickupLag = player.perkMods.pickupDelay;
        player.fuses++;
        audio.pickUpFuse();
        this.hintFuse();
        break;
      case 'locker':
        if (target.locker?.locked) {
          const held = player.inventory.slots[player.inventory.selected];
          const warden = this.threats().find((m) => m?.pryDoor);
          if (held === 'crowbar' && warden?.pryDoor(target.locker)) {
            this.hud.say('Pried open.', 2);
            this.makeNoise(target.locker.front.x, target.locker.front.z, 10);
            return;
          }
          if (held === 'ducttape' && warden?.wedgeDoor(target.locker)) {
            this.hud.say('Wedged. It cannot reseal this door.', 2.5);
            this.makeNoise(target.locker.front.x, target.locker.front.z, 8);
            return;
          }
          const tenant = this.threats().find((m) => m?.forceLock);
          if (tenant) tenant.forceLock(target.locker, 0.4);
          else audio.denied();
          this.makeNoise(target.locker.front.x, target.locker.front.z, 12);
          return;
        }
        this.hide(target.locker);
        break;
      case 'leave': this.leaveLocker(); break;
      case 'generator': this.fitFuses(); break;
      case 'exit': if (!world.powered) audio.denied(); break;
      case 'infectedBody':
        break;
    }
  }

  hintItem(kind) {
    const hint = ITEMS[kind]?.hint;
    if (hint) this.hint(kind, hint);
  }

  /** Co-op only. Places a short-lived marker; never makes noise. */
  ping(kind) {
    const { coop, player } = this;
    if (!coop?.active || !isSignalKind(kind)) return;
    const fromId = coop.playerId;
    if (!this.signals.canSend(fromId)) return;
    this.signals.markSent(fromId);
    if (coop.isHost) this._placeSignal(fromId, kind, player, coop.localName);
    else coop.reportPing(kind);
  }

  /** Host: plant a ping from a known pose. Guests never choose the world point. */
  _placeSignal(fromId, kind, who, name) {
    if (!isSignalKind(kind) || !who) return null;
    let at = { x: who.x, z: who.z };
    if (kind === 'monster') {
      at = aimPoint({
        x: who.x, z: who.z, yaw: who.yaw ?? 0, pitch: who.pitch ?? 0, eye: who.eye ?? 1.65,
      }, this.level);
    }
    const signal = this.signals.add({ from: fromId, kind, x: at.x, z: at.z, name });
    if (fromId !== this.coop?.playerId) {
      this.hud.say(`${name || 'Teammate'}: ${signalLabel(kind)}`, 1.8);
    }
    return signal;
  }

  dropSelected() {
    const { player, coop } = this;
    if (player.locker) {
      this.audio.denied();
      return;
    }
    if (coop?.active && !coop.isHost) {
      const slot = player.inventory.selected;
      const kind = player.inventory.slots[slot];
      if (!canShareItem(kind) || player.inventory.holdingFlashlight) {
        this.audio.denied();
        return;
      }
      player.inventory.takeSelected();
      coop.reportDrop(slot, kind);
      return;
    }
    this._dropFrom(player, player.inventory, player.inventory.selected);
  }

  handSelected() {
    const { player, coop } = this;
    if (!coop?.active) {
      this.audio.denied();
      return;
    }
    const target = nearestHandTarget(player, [...coop.remotes.values()], undefined, this.level);
    if (!target) {
      this.hud.say('No teammate close enough to hand that to.', 2);
      this.audio.denied();
      return;
    }
    if (!coop.isHost) {
      const slot = player.inventory.selected;
      const kind = player.inventory.slots[slot];
      if (!canShareItem(kind) || player.inventory.holdingFlashlight) {
        this.audio.denied();
        return;
      }
      player.inventory.takeSelected();
      coop.reportHand(target.id, slot, kind);
      return;
    }
    this._handFrom(player, player.inventory, player.inventory.selected, target);
  }

  pickDrop(target) {
    const { player, coop, audio } = this;
    if ((player.pickupLag ?? 0) > 0) {
      audio.denied();
      return;
    }
    if (coop?.active && !coop.isHost) return;
    const drop = this.drops.get(target.dropId ?? target.id);
    if (!drop || drop.taken) return;
    if (!player.inventory.add(drop.itemKind, drop.charges)) {
      audio.denied();
      this.hud.say('Inventory full. Use an item to free a slot.', 2.5);
      return;
    }
    this.drops.take(drop.id);
    const pickupDelay = player.perkMods?.pickupDelay ?? 0;
    if (pickupDelay > 0) player.pickupLag = pickupDelay;
    audio.pickUp();
    this.hintItem(drop.itemKind);
    const mul = player.perkMods?.interactNoiseMul ?? 1;
    this.makeNoise(player.x, player.z, NOISE.pickUp * mul);
  }

  /** Host/solo: remove a pocket and leave the item on the floor, unless Hunger eats it. */
  _dropFrom(who, bag, slot) {
    const slots = bag.slots ?? bag.inventory ?? bag;
    const charges = bag.charges;
    const held = takeSlot(slots, charges, slot);
    if (!held) {
      this.audio?.denied?.();
      return null;
    }
    const at = dropPlace(who, this.level);
    for (const threat of this.threats()) {
      if (threat?.feed?.(held.kind, at.x, at.z)) {
        this.hud.say('The growth takes it.', 2.2);
        return held;
      }
    }
    const drop = this.drops.spawn({ ...held, ...at, from: who.id ?? this.coop?.playerId ?? 0 });
    this.makeNoise(who.x, who.z, 6);
    return drop;
  }

  _handFrom(giver, bag, slot, receiver) {
    const slots = bag.slots ?? bag.inventory ?? bag;
    const charges = bag.charges;
    const recvSlots = receiver.inventory?.slots ?? receiver.inventory;
    const recvCharges = receiver.inventory?.charges ?? receiver.charges;
    if (!recvSlots || recvSlots.indexOf(null) < 0) {
      this.coop?.tell?.(receiver.id, 'Their hands are full.', 2, true);
      this.hud.say('Their hands are full.', 2);
      return false;
    }
    const held = takeSlot(slots, charges, slot);
    if (!held) return false;
    if (receiver.inventory?.add) receiver.inventory.add(held.kind, held.charges);
    else putSlot(recvSlots, recvCharges, held.kind, held.charges);
    this.hud.say(`Handed ${ITEMS[held.kind]?.label ?? held.kind}.`, 1.8);
    if (receiver.id) this.coop?.tell?.(receiver.id, `Received ${ITEMS[held.kind]?.label ?? held.kind}.`, 2);
    return true;
  }

  _tickMic() {
    if (!this.micAttract || this.mode !== 'playing') return;
    const level = this.mic.sample();
    const radius = micNoiseRadius(level, this.micSensitivity);
    if (!(radius > 0)) return;
    const now = performance.now();
    if (now < this._micReadyAt) return;
    this._micReadyAt = now + MIC_REPORT_MS;
    const mul = (this.player.perkMods?.outgoingNoiseMul ?? 1) * getSenseMul(this.player, 'hearing');
    const loud = radius * mul;
    this.makeNoise(this.player.x, this.player.z, loud);
    // Report the gated loudness after this client's sensitivity, never samples.
    const gated = Math.min(1, radius / MIC_MAX_RADIUS);
    this.coop?.reportMic(gated);
  }

  hintFuse() {
    this.hint('fuse', this.level.map?.generatorHint ?? 'The generator is in the middle of the building.');
  }

  /** `at` is where the person taking it stands. */
  take(item, at = this.player) {
    this.world.setTaken(item, true);
    const mul = this.player.perkMods?.interactNoiseMul ?? 1;
    this.makeNoise(at.x, at.z, NOISE.pickUp * mul);
  }

  hide(locker) {
    if (this._lockerTaken(locker)) {
      this.audio.denied();
      this.hud.say('Someone is already in there.', 2);
      return;
    }
    const { player } = this;
    player.hideIn(locker);
    this.lockerNoise(locker);
  }

  /** Hand Mirror: watch behind / periphery for Grinner, Mimic, Still One. */
  updateMirror(dt) {
    const { player, monster } = this;
    if (!player.mirrorFor) {
      player.mirrorWatch = null;
      return;
    }
    // Mirror holds the Still One as if watched, even while you walk away.
    if (monster?.kind === 'still') {
      monster.watched = true;
      monster.model && (monster.model.frozen = 1);
      player.mirrorWatch = monster;
    }
    if (typeof monster?.onMirror === 'function') monster.onMirror(player, dt);
    for (const threat of this.wildcards ?? []) {
      if (!threat.banished && typeof threat.onMirror === 'function') threat.onMirror(player, dt);
    }
  }

  lockerNoise(locker) {
    locker.open = true;
    this.audio.lockerDoor(locker);
    this.makeNoise(locker.front.x, locker.front.z, NOISE.locker);
  }

  leaveLocker() {
    const { player } = this;
    if (this.monster.isInEarshot(player)) {
      this.caught('moved');
      return;
    }
    this.lockerNoise(player.locker);
    player.leaveLocker();
  }

  /** `carrier` is whoever has the fuses, standing at `at`. */
  fitFuses(carrier = this.player, at = carrier) {
    const { world, monster, audio } = this;
    if (carrier.fuses === 0) return;
    this.installed += carrier.fuses;
    carrier.fuses = 0;
    world.setInstalledFuses(this.installed);
    monster.anger = this.installed / FUSES_NEEDED;
    audio.installFuse(world.generator);
    const powered = this.installed === FUSES_NEEDED;
    if (powered) {
      world.restorePower();
      audio.powerUp(world.generator);
      // The generator roars from now on, so that is where it goes whenever it hears nothing better.
      monster.lure = world.generator;
      this.announce('The door is open, and it heard that. GO.', 5);
    }
    this.makeNoise(at.x, at.z, powered ? NOISE.generator : NOISE.fuse);
  }

  /** Overloads the flashlight. The flare is only for show; the squeal is what hurts something that lives by sound. */
  fireBurst() {
    const { player, look } = this;
    if (player.burstSealed) {
      this.audio.denied();
      this.hud.say(BURST_SEAL_HINT, 3);
      return;
    }
    if (!player.fireBurst()) {
      this.audio.denied();
      return;
    }
    this.audio.squeal();
    look.tint.setRGB(1, 0.98, 0.92);
    look.tintAmount = 0.75;

    if (!this.coop?.reportBurst()) this.squeal(player);
  }

  /** What the squeal does to the monster. `from` is where it came from, and `who` set it off. */
  squeal(from, who = from) {
    const { monster } = this;
    if ('lastPlayer' in monster) monster.lastPlayer = who;
    if (monster.distanceTo(from) < SQUEAL_RANGE) monster.stun();
    else this.makeNoise(from.x, from.z, NOISE.squeal);
  }

  /** True if it is roughly centred in view with nothing in the way. */
  isInFront({ x, z }) {
    const { player } = this;
    const forward = player.forward();
    const distance = Math.hypot(x - player.x, z - player.z) || 1;
    const facing = ((x - player.x) * forward.x + (z - player.z) * forward.z) / distance;
    return facing > 0.72 && this.level.canSee(player.x, player.z, x, z);
  }

  throwBottle() {
    return useSelectedItem(this);
  }

  /** Host: throws an item for another player, from their eyes and the way they are facing. */
  throwFor(remote, kind) {
    const { position, quaternion } = remote.camera;
    const origin = new THREE.Vector3(position.x, position.y, position.z);
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
    this.audio.throwBottle({ x: origin.x, z: origin.z });
    if (kind === 'bottle') this.world.throwBottle(origin, direction, remote);
    else this.activeItems.throwItem(kind, origin, direction);
  }

  /** A sound the local player makes by moving about. A co-op client has to tell the host, which runs the monster. */
  playerNoise(radius) {
    const mul = (this.player.perkMods?.outgoingNoiseMul ?? 1) * getSenseMul(this.player, 'hearing');
    const loud = radius * mul;
    this.makeNoise(this.player.x, this.player.z, loud);
    this.coop?.reportNoise(loud);
  }

  /** `loudness` is how far the Watcher would hear it, in metres. Other ears: monsters/hearing.js. */
  makeNoise(x, z, loudness, sound = null) {
    if (this.mode !== 'playing') return;
    // The meter only shows noise coming from the player, not glass breaking down the hall.
    if (Math.hypot(x - this.player.x, z - this.player.z) < 1) {
      this.loudness = Math.max(this.loudness, Math.min(1, loudness / LOUD));
    }
    if (this.coop?.active && !this.coop.isHost) return;
    broadcastNoise(this.threats(), x, z, loudness, sound);
  }

  /** Shows a line to the whole team. */
  announce(text, seconds) {
    this.hud.say(text, seconds);
    this.coop?.tellAll(text, seconds);
  }

  /** Shows a tip the first time it becomes relevant. */
  hint(key, text) {
    if (!this.tutorialHints || this.shownHints.has(key)) return;
    this.shownHints.add(key);
    this.hud.say(text, 5);
  }

  // ---------------------------------------------------------------- endings

  /** `by` is whoever did it, which is a Stray now and then. */
  caught(reason, by = this.monster) {
    taintCleanEscape(this);
    if (this.objectives.protects(this.player)) return;
    if (trySecondWind(this)) return;
    if (tryLastBreath(this.player, this)) return;
    // Smelling salts: one self-save per match if a vial is carried.
    if (trySelfRevive(this)) return;
    // Slip Free only if nothing above stopped the catch. See trySlipFree.
    if (trySlipFree(this.player, this)) return;
    // Co-op: downed + revive instead of an instant solo death cinematic.
    if (this.coop?.active && this.coop.onLocalCaught(reason, by === this.monster ? null : by)) return;
    const spot = this.objectives.recover();
    if (spot) {
      this.audio.caught();
      this.wakeAt(spot);
      if (this.monster?.kind === 'patientzero') this.clearInfectedConversions();
      return;
    }
    this.reason = reason;
    this.killer = by;
    this.deathRecap = recapPayload(captureKillContext(this, { reason, by, victim: this.player }));
    this.noteJournalDeath(by?.kind ?? this.monster?.kind, reason);
    this.lungeFrom = clamp(by.distanceTo(this.player) - 0.6, 1.1, 2.4);
    this._caughtEye = this.camera.position.y;
    if (this.player.locker) this.player.locker.open = true;
    const { killer: monster, camera } = this;
    const kind = monster.kind ?? monster.wildcard?.kind ?? 'watcher';
    const model = monster.model;
    const ui = typeof window !== 'undefined' ? window.holdStillUI : null;
    const goreOn = ui?.settings?.values?.gore !== false;
    this._fpKill = false;
    this._killVictimRemoteId = null;
    this._disposeGoreKillFx?.();
    if (model?.usesAnimated && monsterHasKillClips(kind)) {
      const pick = pickKillClip(kind, monster._killClipIndex, goreOn, model.actions, model.assetKey);
      if (pick) {
        monster._playKill = true;
        monster._killClipIndex = pick.index;
        monster._killClipName = pick.name;
        monster._goreKillEntry = pick.goreEntry ?? null;
        this._fpKill = true;
        this._killShowGore = pick.showGore;
        this._cameraNearBefore = camera.near;
        this._cameraFovBefore = camera.fov;
        this._cameraAspect = camera.aspect;
        camera.near = 0.03;
        camera.fov = verticalFovFromHorizontal(KILL_H_FOV, camera.aspect);
        camera.updateProjectionMatrix();
        model.setKillView(true, pick.showGore);
        model.playClip(pick.name, { once: true, fade: 0.08 });
        if (pick.showGore && pick.goreEntry) {
          const fx = new GoreKillEffects({
            entry: pick.goreEntry, model, scene: this.scene, camera, fpsKill: true,
          });
          this._goreKillFx = fx;
          void fx.prepare();
        }
        this.coop?.syncKillClip?.(pick.index, pick.name, pick.showGore, this.coop?.playerId ?? null);
      }
    }
    if (!this._fpKill) {
      monster._playKill = true;
      // Without a clip of its own yet, it plays its attack, which the body picks for itself while `_playKill` is set.
      if (fallbackKillClip(kind) === 'kill') model?.playClip?.('kill', { once: true, fade: 0.08 });
      else model._lastClipName = null;
    }
    this.audio.caught();
    this.setMode('caught');
  }

  /** Comes round somewhere else, out of the dark. */
  wakeAt({ x, z }) {
    const { player } = this;
    if (player.locker) player.leaveLocker();
    Object.assign(player, { x, z, velocity: { x: 0, z: 0 }, fidget: 0 });
    this.look.fade = 1;
  }

  clearInfectedConversions() {
    if (!this.infected) return;
    seedInfected(this.infected, this.level, {
      coop: !!this.coop?.active,
      seed: (this.coop?.seed ?? this.level.map?.seed ?? 1) ^ 0xC0C0,
    });
    this.infectedView?.sync(this.infected, 0);
  }

  infectedSalt(spot) {
    if (this.monster?.kind !== 'patientzero' || !this.infected) return 0;
    return saltNearBodies(this.infected, spot);
  }

  weighInfectedBody(body, dt) {
    if (!body || !this.infected) return false;
    const done = weighBody(this.infected, body, dt);
    if (done) this.hud.say('Weighed down. It will not rise.', 2.5);
    else this.hud.say('Hold still. You are exposed.', 1.2);
    this.makeNoise(body.x, body.z, 12);
    return done;
  }

  tickInfected(dt, survivors) {
    if (this.monster?.kind !== 'patientzero' || !this.infected) return;
    const authority = !this.coop?.active || this.coop.isHost;
    if (authority) {
      tickBodies(this.infected, dt);
      tickConversions(this.infected, dt);
      for (const item of this.activeItems?.active ?? []) {
        if (!item.landed || item.kind !== 'flare') continue;
        const at = item.mesh?.position ?? item;
        if (burnNearBodies(this.infected, at)) this.hud.say('The flare takes the body.', 2.2);
      }
      const grabs = tickZombies(this.infected, dt, survivors, this);
      for (const { prey } of grabs) {
        if (this.coop?.active && prey?.id != null && prey.id !== this.coop.playerId) this.coop.downRemote(prey.id, 'zombie', this.monster);
        else this.caught('zombie', this.monster);
      }
    }
    this.infectedView?.sync(this.infected, dt);
  }

  _disposeGoreKillFx() {
    this._goreKillFx?.dispose();
    this._goreKillFx = null;
    this.coop?.disposeRemoteGoreFx?.();
  }

  /** Clip-driven first-person kill, or legacy procedural lunge. */
  updateCaught(dt) {
    const { camera, player, killer: monster, look } = this;
    if (monster.bodiless && !this._fpKill) {
      this.updateSinking();
      return;
    }
    if (this._fpKill && monster.model?.usesAnimated) {
      const { model } = monster;
      const face = Math.atan2(player.x - monster.x, player.z - monster.z);
      model.root.rotation.y = face;
      model.update(dt, { threat: monster, jaw: 1, reach: 1 });
      model.applyKillCamera?.(camera);
      const cleared = clearCameraFromRagdolls(camera.position, this.ragdolls);
      camera.position.set(cleared.x, cleared.y, cleared.z);
      const kind = monster.kind ?? 'watcher';
      if (kind === 'watcher') {
        camera.translateZ(-0.12);
        camera.translateY(0.07);
      }
      if (!this._killCameraInScene) {
        this.scene.add(camera);
        this._killCameraInScene = true;
      }
      player.light.intensity = 0;
      if (!this._killFillLight) {
        const fill = player.reduceFlashing ? 2.0 : 2.4;
        this._killFillLight = new THREE.PointLight(0xffe8d0, fill, 9, 1.2);
        this.scene.add(this._killFillLight);
      }
      _killLightDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _killLightRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _killLightPos.copy(camera.position)
        .addScaledVector(_killLightRight, 0.15)
        .addScaledVector(camera.up, 0.05)
        .addScaledVector(_killLightDir, -0.35);
      this._killFillLight.position.copy(_killLightPos);
      const killTime = model._current?.time ?? 0;
      this._goreKillFx?.update(killTime);
      camera.updateProjectionMatrix();
      look.fear = 1;
      look.tint.setRGB(0.35, 0, 0);
      look.tintAmount = 0.15;
      if (model.killClipFinished?.()) {
        model.setKillView(false, false);
        this._disposeGoreKillFx?.();
        if (this._killFillLight) {
          this._killFillLight.removeFromParent();
          this._killFillLight = null;
        }
        if (this._killCameraInScene) {
          this.scene.remove(camera);
          this._killCameraInScene = false;
        }
        if (this._cameraNearBefore != null) {
          camera.near = this._cameraNearBefore;
          camera.fov = this._cameraFovBefore ?? camera.fov;
          camera.updateProjectionMatrix();
        }
        look.fade = 1;
        this._fpKill = false;
        monster._playKill = false;
        monster._goreKillEntry = null;
        this.finish({ escaped: false });
      }
      return;
    }
    const t = this.modeTime;
    const away = new THREE.Vector3(monster.x - camera.position.x, 0, monster.z - camera.position.z).normalize();
    const turn = 1 - Math.exp(-16 * dt);
    const facing = Math.atan2(-away.x, -away.z);
    player.yaw += Math.atan2(Math.sin(facing - player.yaw), Math.cos(facing - player.yaw)) * turn;
    player.pitch = lerp(player.pitch, 0, turn);

    const shake = 0.05 * player.cameraMotion * (1 - smoothstep(t, 0.9, 1.5));
    const jitter = () => (Math.random() - 0.5) * shake;
    camera.rotation.set(player.pitch + jitter(), player.yaw + jitter(), jitter() * 2);

    const { model } = monster;
    model.root.rotation.y = Math.atan2(-away.x, -away.z);
    model.update(dt, { jaw: 1, reach: 1, threat: monster });
    if (model.playClip && fallbackKillClip(monster.kind) !== 'kill') this.bringFaceToFace(model, away, smoothstep(t, 0, 0.2));
    if (!model.playClip) {
      const gap = lerp(this.lungeFrom, 0.42, smoothstep(t, 0.05, 0.28)) + jitter();
      model.putFaceAt(camera.position.clone().addScaledVector(away, gap).setY(camera.position.y - 0.02));
    }

    player.lightFromBelow(player.reduceFlashing ? 4 : Math.random() < 0.2 ? 1.2 : 7);

    look.fear = 1;
    look.tint.setRGB(0.35, 0, 0);
    look.tintAmount = 0.22 * (1 - smoothstep(t, 0, 0.5));
    look.fade = smoothstep(t, 1.05, 1.4);
    if (t > 1.8) this.finish({ escaped: false });
  }

  /** Stands the body so its face, wherever the attack has swung it, ends up in front of the camera. */
  bringFaceToFace(model, away, arrived) {
    const { camera, player, level } = this;
    const gap = lerp(this.lungeFrom, 0.8, arrived);
    const { position } = model.root;
    const lifted = model.root.parent === this.monsterLift ? this.monsterLift.position.y : 0;
    position.set(camera.position.x + away.x * gap, level.standHeightAt(player.x, player.z) - lifted, camera.position.z + away.z * gap);
    // The head bone, since the face anchor stays put while a lunge carries the body on.
    const head = model.mesh?.getObjectByName('Head');
    model.root.updateMatrixWorld(true);
    const face = head ? head.getWorldPosition(new THREE.Vector3()) : model.facePosition();
    const height = clamp(face.y - camera.position.y, -0.4, 0.3);
    position.x += (camera.position.x + away.x * gap - face.x) * arrived;
    // Never move the body vertically to meet the eye: the root stays on the floor.
    // Taller than the eye: bend the upper body down. Shorter: lift the camera toward the face.
    if (face.y > camera.position.y + 0.03) model.meetKillFace?.(face.y - camera.position.y, arrived);
    else if (face.y < camera.position.y - 0.03) camera.position.y += (face.y - camera.position.y) * arrived;
    position.z += (camera.position.z + away.z * gap - face.z) * arrived;
    camera.rotation.x += Math.atan2(height, gap) * arrived;
  }

  /** Taken by something with no body: down through the floor. */
  updateSinking() {
    const { camera, look, modeTime: t } = this;
    const depth = smoothstep(t, 0, 1.5);
    camera.position.y = this._caughtEye - depth * 1.5;
    camera.rotation.x = lerp(this.player.pitch, 0.9, depth);
    camera.rotation.z = Math.sin(t * 3) * 0.05 * this.player.cameraMotion;
    look.fear = 1;
    look.tint.setRGB(0.05, 0.1, 0.03);
    look.tintAmount = 0.3 + depth * 0.5;
    look.fade = smoothstep(t, 1.2, 1.7);
    if (t > 2) this.finish({ escaped: false });
  }

  escape() {
    if (this.coop?.active) {
      this.coop.markEscaped(); // the team's round ends in CoopSession, once nobody is left inside
      return;
    }
    this.audio.escaped();
    this.look.tint.setRGB(0.93, 0.96, 1);
    this.setMode('escaped');
  }

  updateEscaped(dt, keys) {
    this.player.update(dt, keys);
    this.look.fear = damp(this.look.fear, 0, 3, dt);
    this.look.tintAmount = smoothstep(this.modeTime, 0, 1.8);
    if (this.modeTime > 2.4) this.finish({ escaped: true });
  }

  finish({ escaped }) {
    this.setMode('over');
    this.flushJournal({ revealUnknown: true });
    this.onEnd({
      escaped, reason: this.reason, seconds: this.seconds,
      ending: this.objectives.ending(escaped, this.reason),
      recap: escaped ? null : this.deathRecap,
      identifiedUnknown: !!(this.unknownMode && this.identifyCorrect),
    });
  }
}
