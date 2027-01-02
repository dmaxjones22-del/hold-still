// Simple humanoid figure for other survivors: PS1-ish blocks, flashlight cone, name tag.
import * as THREE from 'three';
import { INVENTORY_SIZE } from '../inventory.js';
import { BASE_MAX_STAMINA, STAMINA_POSE_MAX } from '../stamina.js';
import { AvatarHand, setHeldFlashlightSkin } from '../heldView.js';
import { setFlashlightLens, torchSpec } from '../flashlightSkin.js';
import { tintFlashlight, Embers } from '../flashlightEffects.js';
import { CELL } from '../level.js';
import { survivorVariantIndex } from '../models/glbCache.js';
import { GlbRemoteBody } from '../models/modelFactories.js';
import { jacketVariantIndex } from '../cosmetics.js';
import { applySurvivorLook } from '../cosmeticView.js';
import { borrowRemoteLight, releaseRemoteLight } from './remoteLights.js';
import { POSE_HZ } from './protocol.js';
import { dequantiseClipTime } from './animSync.js';
import {
  createRagdoll, sampleBoneWorld, shouldStartRagdoll, stepRagdoll, RAGDOLL_LINKS,
} from '../models/ragdoll.js';

const EYE_STANDING = 1.65;
const EYE_LOWEST = 1;
/** An adrenaline sprint is 6.4 m/s. The rest is slack for uneven frames and network delays. */
const TOP_SPEED = 8;
const POSE_INTERVAL = 1 / POSE_HZ;
/** Silence longer than this (seconds) doesn't earn any more movement. */
const MAX_POSE_GAP = 0.6;

function makeLabel(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = 'bold 28px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(28, 12, 200, 40);
  ctx.strokeStyle = 'rgba(217,210,192,0.45)';
  ctx.strokeRect(28.5, 12.5, 199, 39);
  ctx.fillStyle = '#d9d2c0';
  ctx.fillText(name.slice(0, 16), 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.y = 2.15;
  return sprite;
}

export class RemotePlayer {
  constructor(scene, { id, name, cosmetics, charmIds, hungTrophies, colors, cleanEscapes }, level, { roster = [] } = {}) {
    this.level = level;
    this.id = id;
    this.name = name || 'Survivor';
    const variant = cosmetics ? jacketVariantIndex(cosmetics) : survivorVariantIndex(roster, id);
    this.avatar = new GlbRemoteBody(variant);
    const avatar = this.avatar;
    this.root = avatar.root;
    this.body = avatar.body;
    this.legL = avatar.legL;
    this.legR = avatar.legR;

    this.hand = new AvatarHand(avatar.mesh);

    // Borrowed from the scene's fixed pool, so joining or leaving never changes the scene's light count.
    this.scene = scene;
    this._lightSlot = borrowRemoteLight(scene, this);
    this.light = this._lightSlot.light;
    this.lightTarget = this._lightSlot.target;
    this.light.intensity = 0;

    this.label = makeLabel(this.name);
    this.root.add(this.label);

    this.flashlightOn = false;
    this.stride = 0;
    this.reset({ x: 0, z: 0 }, 0);
    this.applyLook({ cosmetics, charmIds, colors, hungTrophies, profile: { cleanEscapes } });

    scene.add(this.root);
  }

  applyLook({ cosmetics, charmIds, colors, hungTrophies, profile } = {}) {
    setHeldFlashlightSkin(cosmetics?.torch ?? cosmetics?.flashlight);
    this.flashlightSkin = cosmetics?.torch ?? cosmetics?.flashlight ?? 'torch_standard';
    tintFlashlight(this.light, torchSpec(this.flashlightSkin)?.beam_color ?? null);
    this._lookPromise = applySurvivorLook(this.root, { cosmetics, charmIds, colors, hungTrophies, profile });
    return this._lookPromise;
  }

  /** Puts them at the start of a run, with nothing carried. */
  reset({ x, z }, yaw) {
    this.yaw = this._tyaw = yaw;
    this.pitch = 0;
    this.eye = EYE_STANDING;
    this.burst = 0;
    this.stamina = BASE_MAX_STAMINA;
    this.battery = 1;
    this.fidget = 0;
    this.selected = 0; // which pocket is in their hand; the host decides what is in it
    this.isStill = true;
    // The host decides everything below. Nothing a client sends can set it.
    this.downed = false;
    this.dead = false;
    this.escaped = false;
    this.killer = null;
    this._pairedKillClip = null;
    this._playDeath = false;
    this.ragdoll = null;
    this._ragdollPose = null;
    if (this.avatar) this.avatar._ragdollLock = false;
    this.locker = null;
    this.lockerIndex = -1;
    this.fuses = 0;
    this.inventory = Array(INVENTORY_SIZE).fill(null);
    this.charges = Array(INVENTORY_SIZE).fill(null);
    this.mirrorFor = 0;
    this.saltsFor = 0;
    this.adrenaline = 0;
    this.handWarmFor = 0;
    this.sheetFor = 0;
    this.swing = null;
    this.infection = 0;
    this.sleepiness = 0;
    this.asleep = false;
    this.snoring = false;
    this.ack = 0; // last action of theirs the host has dealt with
    this.revivingId = null;
    this.holding = null; // the mission thing they are holding [E] on, as { what, index }
    this.reviveProgress = 0;
    this.helped = false;
    this.poseAt = 0;
    this.travel = 0; // metres they may still move, which refills with time
    this.sliding = false;
    this.sprinting = false;
    this.crouching = false;
    this.moveSpeed = 0;
    this.holdingBreath = false;
    this.netClipI = null;
    this.netClipT = 0;
    this.netClipO = 0;
    this._netClipSec = null;
    this.secondWindLeft = 0;
    this.saltsSaveLeft = 1;
    this.medicRegenFor = 0;
    this._charmsReady = false;
    this._lastBreathGranted = false;
    this._slipFreeGranted = false;
    this.pendingCharm = null;
    this.charmSlots = 1;
    this.burstSealed = false;
    this.burstReadyAt = 0;
    this.noiseReadyAt = 0;
    this.moveTo(x, z);
    this.aimCamera();
  }

  get living() { return !this.downed && !this.dead && !this.escaped; }

  async startDeathRagdoll(game, dt = 1 / 20) {
    if (this.ragdoll || !this.dead) return null;
    const root = this.avatar?.mesh ?? this.root;
    if (!root) return null;
    if (this.avatar) this.avatar._ragdollLock = true;
    this.ragdoll = await createRagdoll({
      root,
      mixer: this.avatar?.mixer,
      prevSample: this._ragdollPose,
      dt,
      level: this.level,
      x: this.root.position.x,
      z: this.root.position.z,
    });
    game?.ragdolls?.push(this.ragdoll);
    return this.ragdoll;
  }

  tickDeathRagdoll(dt, game) {
    if (this.ragdoll) {
      stepRagdoll(this.ragdoll, dt);
      return;
    }
    const monster = game?.monster;
    const coop = game?.coop;
    if (!shouldStartRagdoll(this, {
      possess: coop?.possess,
      killPlaying: !!monster?._playKill,
      killVictimId: monster?._killVictimId,
    })) return;
    void this.startDeathRagdoll(game, dt).catch(() => {
      this.ragdoll = null;
      if (this.avatar) this.avatar._ragdollLock = false;
    });
  }
  get hidden() { return this.lockerIndex >= 0; }

  /** Jumps to a place, rather than gliding there. */
  moveTo(x, z, { holdPose = false } = {}) {
    this.x = this._tx = x;
    this.z = this._tz = z;
    this.ground = this.level.heightAt(x, z);
    this._holdPose = holdPose;
  }

  /** Where the host last accepted them to be, without the smoothing used for drawing. */
  get at() { return { x: this._tx, z: this._tz }; }

  /** Which way they last said they were facing, without the smoothing used for drawing. */
  get aim() { return this._tyaw; }

  setLocker(lockers, index) {
    this.lockerIndex = lockers[index] ? index : -1;
    this.locker = lockers[index] ?? null;
  }

  setName(name) {
    this.name = name;
    this.root.remove(this.label);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.label = makeLabel(name);
    this.root.add(this.label);
  }

  /** Clients: takes the host's word for everything. */
  applyState(state, lockers) {
    this._tx = state.x;
    this._tz = state.z;
    this._tyaw = state.yaw;
    this.pitch = state.pitch;
    this.eye = state.eye;
    this.flashlightOn = !!state.flashlightOn;
    this.isStill = !!state.isStill;
    this.burst = state.burst;
    this.battery = state.battery;
    this.downed = !!state.downed;
    this.dead = !!state.dead;
    this.escaped = !!state.escaped;
    this.sliding = !!state.sliding;
    this.sprinting = !!state.sprinting;
    this.crouching = state.crouching === true || (state.eye ?? EYE_STANDING) < 1.2;
    this.reviveProgress = state.reviving?.p ?? 0;
    this.helped = state.helped === true;
    this.sleepiness = Number.isFinite(state.sleepiness) ? state.sleepiness : 0;
    this.asleep = state.asleep === true;
    this.snoring = state.snoring === true || this.asleep;
    this.inventory = state.inventory;
    this.selected = state.selected;
    this.setLocker(lockers, state.locker);
    if (Number.isInteger(state.clipI)) {
      this.netClipI = state.clipI;
      this.netClipT = state.clipT ?? 0;
      this.netClipO = state.clipO ?? 0;
      this._netClipSec = dequantiseClipTime(this.netClipT);
    }
    this.aimCamera();
  }

  /**
   * Host: takes a pose sent by this player. Only where they stand and look is theirs to say, and only within what
   * the game allows. Anything else in the message is ignored.
   */
  acceptPose(pose, level, now) {
    const elapsed = this.poseAt ? Math.min(MAX_POSE_GAP, (now - this.poseAt) / 1000) : POSE_INTERVAL;
    this.poseAt = now;
    this._tyaw = number(pose.yaw, -1e4, 1e4, this._tyaw);
    this.pitch = number(pose.pitch, -1.45, 1.45, this.pitch);
    this.eye = number(pose.eye, EYE_LOWEST, EYE_STANDING, this.eye);
    this.burst = number(pose.burst, 0, 1, 0);
    this.stamina = number(pose.stamina, 0, STAMINA_POSE_MAX, this.stamina);
    this.battery = number(pose.battery, 0, 1, this.battery);
    this.fidget = number(pose.fidget, 0, 200, 0);
    this.flashlightOn = pose.flashlightOn === true && !this.hidden;
    this.revivingId = Number.isInteger(pose.revivingId) ? pose.revivingId : null;
    this.sliding = pose.sliding === true;
    this.sprinting = pose.sprinting === true;
    this.crouching = pose.crouching === true || this.eye < 1.2;
    this.holdingBreath = pose.holdingBreath === true;
    if (Number.isInteger(pose.clipI)) {
      this.netClipI = pose.clipI;
      this.netClipT = pose.clipT ?? 0;
      this.netClipO = pose.clipO ?? 0;
      this._netClipSec = dequantiseClipTime(this.netClipT);
    }
    this.selected = Number.isInteger(pose.selected) ? number(pose.selected, 0, this.inventory.length, 0) : this.selected;
    const { what, index } = pose.holding ?? {};
    this.holding = typeof what === 'string' && Number.isInteger(index) ? { what, index } : null;
    if (this._holdPose) {
      const away = Math.hypot((pose.x ?? this._tx) - this._tx, (pose.z ?? this._tz) - this._tz);
      if (away > 2.5) {
        this.aimCamera();
        return;
      }
      this._holdPose = false;
    }
    const moved = this.living && !this.hidden && !this.asleep ? this.stepTowards(pose, level, elapsed) : 0;
    // Someone who is visibly walking can't claim to be holding still.
    this.isStill = pose.isStill !== false && moved / elapsed < 0.6;
    this.aimCamera();
  }

  /** Moves as far towards the claimed spot as their top speed allows. Returns the distance moved. */
  stepTowards(pose, level, elapsed) {
    const { x, z } = level.toward?.(pose, { x: this._tx, z: this._tz }) ?? pose;
    this.travel = Math.min(TOP_SPEED * MAX_POSE_GAP, this.travel + TOP_SPEED * elapsed);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
    const dx = x - this._tx;
    const dz = z - this._tz;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-4) return 0;
    const share = Math.min(1, this.travel / distance);
    const spot = { x: this._tx + dx * share, z: this._tz + dz * share };
    // Took the stairs during a gap in the messages: allowed if there was time to walk there.
    if (level.storeys && level.storeyOf(x) !== level.storeyOf(this._tx)) {
      const walk = level.route(this._tx, this._tz, x, z).length * 2;
      if (!walk || walk > this.travel + 4 || !standable(level, { x, z })) return 0;
      this.travel = Math.max(0, this.travel - walk);
      this._tx = x;
      this._tz = z;
      return walk;
    }
    if (!standable(level, spot)) return 0;
    if (distance * share > 0.5 && !level.canSee(this._tx, this._tz, spot.x, spot.z)) return 0;
    this.travel -= distance * share;
    this._tx = spot.x;
    this._tz = spot.z;
    return distance * share;
  }

  chargeBattery(amount) {
    if (amount > 0) this.burstSealed = false;
    this.battery = Math.min(1, (this.battery ?? 0) + amount);
  }

  aimCamera() {
    this.camera = {
      position: { x: this._tx, y: this.level.heightAt(this._tx, this._tz) + this.eye, z: this._tz },
      quaternion: yawPitchQuat(this._tyaw, this.pitch),
      fov: 74,
      aspect: 16 / 9,
    };
  }

  update(dt) {
    const blend = 1 - Math.exp(-14 * dt);
    if (this.level.storeys) this.x = this.level.fold(this, this._tx).x; // glides up the stairs, not across the plan
    const dx = this._tx - this.x;
    const dz = this._tz - this.z;
    this.x += dx * blend;
    this.z += dz * blend;
    this.ground += (this.level.heightAt(this.x, this.z) - this.ground) * blend;
    let turn = this._tyaw - this.yaw;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    this.yaw += turn * blend;

    this.root.visible = !this.hidden && !this.escaped && !this._spectateCam;
    const slideDrop = this.sliding ? 0.42 : 0;
    // Both halves of a kill are drawn from the killer's own spot, so the victim's clip has to start there too.
    const killer = this._pairedKillClip ? this.killer : null;
    const possessed = !!this._possessedClip;
    const lying = this.downed && !killer && !possessed && !this.ragdoll;
    if (this.ragdoll) {
      // Physics owns the bones. Keep the group where the kill ended.
    } else if (killer) this.root.position.set(killer.x, this.level.heightAt(killer.x, killer.z), killer.z);
    else this.root.position.set(this.x, this.ground + (lying ? 0.14 : -slideDrop), this.z);
    if (!this.ragdoll) {
      this.root.rotation.y = killer?.heading ?? this.yaw;
      this.body.rotation.x = lying ? Math.PI / 2 : this.sliding ? 0.55 : 0;
      // Paired kills share the killer's +Z heading; normal play aligns +Z survivor mesh to -Z camera yaw.
      if (this.avatar?.mesh) this.avatar.mesh.rotation.y = killer ? 0 : Math.PI;
    }
    if (Number.isFinite(this._netClipSec) && this.netClipO !== 1) {
      this._netClipSec += dt;
    }

    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    this.moveSpeed = speed;
    const holdKillPose = this.dead && !this._possessedClip && !this._pairedKillClip && !this._playDeath;
    if (!this.ragdoll && !holdKillPose && typeof this.avatar?.animate === 'function') {
      this.avatar.animate(dt, this);
    } else if (!this.ragdoll && !holdKillPose) {
      this.stride += speed * dt;
      const swing = Math.sin(this.stride * 8) * Math.min(1, speed / 3) * (this.sliding ? 0.15 : 0.35);
      this.legL.rotation.x = this.sliding ? -0.9 : swing;
      this.legR.rotation.x = this.sliding ? 0.9 : -swing;
    }

    const held = this.selected === this.inventory.length ? 'flashlight' : this.inventory[this.selected];
    this.hand.update(this.living && !this.hidden && !this._pairedKillClip && !this.ragdoll ? held : null);
    if (held === 'flashlight') setFlashlightLens(this.hand.item, this.flashlightOn);
    this.#syncTorchFx(held === 'flashlight' && this.flashlightOn);
    // Only a death ragdoll reads this, and only for a body that is down or gone, so skip it while they are alive.
    if (this.downed || this.dead) this._ragdollPose = sampleBoneWorld(this.avatar?.mesh ?? this.root, this.#ragdollBones());

    // The light lives in the scene (pool), so its place and aim are worked out from `root` every frame.
    this.#placeLightFromRoot();
    const hand = this.eye - 0.15;
    this.lightTarget.position.set(0.22, hand + Math.sin(this.pitch) * 8, -Math.cos(this.pitch) * 8);
    this.root.localToWorld(this.lightTarget.position);
    this.light.intensity = this.flashlightOn && !this.downed && !this.hidden ? 55 : 0;
    this.label.visible = !this.hidden;
  }

  #syncTorchFx(on) {
    const spec = torchSpec(this.flashlightSkin);
    const item = this.hand.item ?? null;
    if (item !== this._lensItem) {
      this._lensItem = item;
      this._lens = item?.getObjectByName?.('lens') ?? null;
    }
    const lens = this._lens;
    if (lens) lens.getWorldPosition(this.light.position);
    else this.#placeLightFromRoot();
    const count = spec?.embers ?? 0;
    if (!on || count < 1 || !lens) {
      if (this.embers) this.embers.visible = false;
      return;
    }
    if (!this.embers || this.embers.userData.count !== count) {
      this.embers?.removeFromParent();
      this.embers?.dispose?.();
      this.embers = new Embers({ count });
      this.embers.userData.count = count;
      lens.add(this.embers);
    }
    this.embers.visible = true;
    this.embers.update(1 / 30);
  }

  dispose(scene) {
    scene.remove(this.root);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    releaseRemoteLight(this._lightSlot);
  }

  /** The 11 ragdoll bones, looked up once per avatar instead of by name every frame. */
  #ragdollBones() {
    const root = this.avatar?.mesh ?? this.root;
    if (!this._boneCache || this._boneCache.root !== root) {
      this._boneCache = { root, bones: RAGDOLL_LINKS.map((link) => [link.name, root?.getObjectByName?.(link.name) ?? null]) };
    }
    return this._boneCache.bones;
  }

  /** Where the flashlight sits when there is no lens to follow: the old spot on the body, in world space. */
  #placeLightFromRoot() {
    const hand = this.eye - 0.15;
    this.light.position.set(0.22, hand, 0);
    this.root.localToWorld(this.light.position);
  }
}

function yawPitchQuat(yaw, pitch) {
  const q = new THREE.Quaternion();
  q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  return q;
}

/** Inside the map, and not inside a wall or locker. Furniture is narrower than its cell, so that is left to collide(). */
function standable(level, spot) {
  const cell = level.cellAt(spot.x, spot.z);
  const inside = spot.x >= 0 && spot.z >= 0 && spot.x < level.cols * CELL && spot.z < level.rows * CELL;
  if (!cell || !inside || '#^v<>'.includes(cell.char) || (cell.char === 'X' && !level.exitOpen)) return false;
  level.collide(spot, 0.3);
  return true;
}

function number(value, min, max, fallback) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}
