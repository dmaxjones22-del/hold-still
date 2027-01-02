// First-person player: movement, stamina, flashlight and hiding. Reports the noise it makes through `onNoise`.
import * as THREE from 'three';
import { flashlightCookie } from './textures.js';
import { INVENTORY_SIZE, Inventory } from './inventory.js';
import {
  BASE_MAX_STAMINA, RECOVERY_SECONDS, STAMINA_SECONDS, applyStimCrash, maxStaminaOf,
} from './stamina.js';
import { canStartSlide, SLIDE_EYE, SLIDE_SPEED_MUL, SLIDE_TILT, startSlide, tickSlide } from './slide.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const RADIUS = 0.32;
const SENSITIVITY = 0.0021;
const EYE_STANDING = 1.65;
const EYE_CROUCHING = 1.0;
const EYE_IN_LOCKER = 1.55;

// `noise` is how far a footstep carries, in metres. Running can be heard across most of the building.
export const GAITS = {
  crouch: { speed: 1.4, stride: 1.1, noise: 4, volume: 0.05 },
  walk: { speed: 2.7, stride: 1.5, noise: 15, volume: 0.2 },
  sprint: { speed: 5.2, stride: 2.2, noise: 35, volume: 0.55 },
};
const ADRENALINE_GAIT = { ...GAITS.sprint, speed: 6.4 };
const BATTERY_SECONDS = 180;
const BEAM_INTENSITY = 95;
const BEAM_ANGLE = 0.62;
/** The beam runs at full power when whatever it hits is at least this far away, in metres. */
const BEAM_FULL_AT = 8;
const BURST_COST = 0.25;
const BURST_COOLDOWN = 1.2;

export const MAX_BOTTLES = INVENTORY_SIZE;

/** The view leans into a Crowbar swing and back. */
const swingTilt = (swing) => (swing && swing.t < 0.7 ? Math.sin((swing.t / 0.7) * Math.PI * 2) * 0.09 : 0);
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const damp = (current, target, rate, dt) => lerp(current, target, 1 - Math.exp(-rate * dt));

export class Player {
  constructor({ scene, camera, level, audio, onNoise }) {
    Object.assign(this, { camera, level, audio, onNoise });
    camera.rotation.order = 'YXZ';

    this.light = new THREE.SpotLight(0xffefd2, 0, 30, BEAM_ANGLE, 0.45, 1.25);
    this.light.map = flashlightCookie();
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.camera.near = 0.2;
    this.light.shadow.bias = -0.003;
    this.hand = new THREE.Group();
    this.hand.add(this.light, this.light.target);
    scene.add(this.hand);

    /** Comfort settings: how much the view bobs and shakes (0..1), and whether bright flashes are softened. */
    this.cameraMotion = 1;
    this.reduceFlashing = false;

    this.hidingSpot = new THREE.Vector3();
    this.reset({ x: 0, z: 0 }, 0);
  }

  reset({ x, z }, yaw) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.pitch = 0;
    this.velocity = { x: 0, z: 0 };
    this.eye = EYE_STANDING;
    this.ground = this.level.heightAt(x, z);
    this.bob = 0;
    this.sway = 0;
    this.stride = 0;
    this.crouching = false;
    this.stamina = BASE_MAX_STAMINA;
    this.exhausted = false;
    this.lungs = 1; // hold-breath meter for The Tally
    this.holdingBreath = false;
    this.gaspFor = 0;
    this.rotSlow = 1;
    this.webSlow = 1;
    this.rotExposure = 0;

    // Held low and to one side, so it throws shadows you can see.
    this.light.position.set(0.26, -0.24, 0.05);
    this.light.target.position.set(0, 0, -9);
    this.flashlightOn = true;
    this.flashlightLocked = false;
    this.batteryDrainMul = 1;
    this.battery = 1;
    this.beam = 0;
    this.burst = 0;
    this.burstCooldown = 0;
    this.exposure = 1;
    this.interference = 0; // 0..1, how badly the monster disturbs the flashlight
    this.subjectDistance = Infinity; // how far away the monster is, while it is in front of the player

    this.inventory ??= new Inventory();
    this.inventory.reset();
    this.adrenaline = 0;
    this.fuses = 0;
    this.locker = null;
    this.tuck = 0; // 0 = standing in the room, 1 = fully inside the locker
    this.lightBeforeHiding = false;
    this.stillFor = 0; // seconds since the last movement
    this.fidget = 0; // recent mouse movement, in pixels
    this.heldFor = 0; // Puppeteer string snatch / co-op grab lock
    this.mirrorFor = 0; // Hand Mirror raised
    this.mirrorWatch = null; // Still One held in the mirror while walking away
    this.saltsFor = 0; // Smelling Salts buff
    this.handWarmFor = 0; // Hand Warmer
    this.sheetFor = 0; // under the Old Sheet
    this.swing = null; // a Crowbar swing in progress, see itemUse.js
    this.infection = 0; // 0..1, how far the Rot has got into them
    this.sleepiness = 0; // 0..1, Anesthetist gas
    this.asleep = false;
    this.snoring = false;
    this.slowMul = 1; // set each frame by whatever is underfoot
    this.webSlow = 1;
    this._shadowDrainImmune = false;
    this.slideFor = 0;
    this.sprinting = false;
    this.slideCooldown = 0;
    this.pickupLag = 0;
    this.perkMods = null;
    this.charmMods = null;
    this.charmIds = [];
    this.runFoundCharms = [];
    this.heldCharmIds = [];
    this.secondWindLeft = 0;
    this.lastBreathLeft = 0;
    this.slipFreeLeft = 0;
    this.saltsSaveLeft = 1;
    this.medicRegenFor = 0;
    this._charmsReady = false;
    this._lastBreathGranted = false;
    this._slipFreeGranted = false;
    this.pendingCharm = null;
    this.slipFreeFor = 0;
    this.burstSealed = false;
    this.limp = false;
    this.downed = false;
    this.bloodTrail = false;
    this.scentTrail = [];
    this._adrenalineWas = 0;
  }

  /** Number of bottles carried, kept for anything that still reads the old counter. */
  get bottles() {
    return this.inventory.count('bottle');
  }

  /** Not walking, running or creeping, so not making a sound. */
  get isStill() {
    return this.stillFor > 0.15;
  }

  /** `rawDx` and `rawDy` are the movement before mouse sensitivity, which mustn't change how much the monster notices. */
  look(dx, dy, rawDx = dx, rawDy = dy) {
    if (this.asleep) return;
    if (this.locker && this.tuck < 1) return;
    this.yaw -= dx * SENSITIVITY;
    this.pitch = clamp(this.pitch - dy * SENSITIVITY, -1.45, 1.45);
    // Capped, because mice occasionally report one wild jump and that shouldn't kill anyone. Lockers muffle it.
    this.fidget += Math.min(25, Math.hypot(rawDx, rawDy)) * (this.locker ? 0.6 : 1);
    if (!this.locker) return;
    const outward = this.locker.yaw + Math.PI;
    this.yaw = outward + clamp(wrapAngle(this.yaw - outward), -0.55, 0.55);
    this.pitch = clamp(this.pitch, -0.3, 0.3);
  }

  update(dt, keys) {
    tickSlide(this, dt);
    this.pickupLag = Math.max(0, (this.pickupLag ?? 0) - dt);
    const stimWas = this.adrenaline;
    this.adrenaline = Math.max(0, this.adrenaline - dt);
    if (stimWas > 0 && this.adrenaline === 0) applyStimCrash(this);
    this.medicRegenFor = Math.max(0, (this.medicRegenFor ?? 0) - dt);
    this.burst = Math.max(0, this.burst - dt * 2.6);
    this.burstCooldown = Math.max(0, this.burstCooldown - dt);
    this.slipFreeFor = Math.max(0, (this.slipFreeFor ?? 0) - dt);
    this.fidget = Math.max(0, this.fidget - dt * 45);
    this.heldFor = Math.max(0, this.heldFor - dt);
    this.mirrorFor = Math.max(0, this.mirrorFor - dt);
    this.handWarmFor = Math.max(0, this.handWarmFor - dt);
    // Walking about shakes the sheet off sooner.
    this.sheetFor = Math.max(0, this.sheetFor - dt * (this.isStill ? 1 : 3));
    // saltsFor is ticked in game via tickSalts (also clears slows).
    if (this.flashlightLocked) this.flashlightOn = false;
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - (dt / BATTERY_SECONDS) * (this.batteryDrainMul ?? 1));
      if (this.battery === 0) this.flashlightOn = false;
    }
    this.stillFor += dt;
    this.slowMul = 1;
    if (this.locker) this.recover(dt);
    else if (this.heldFor > 0 || this.asleep) {
      this.velocity = { x: 0, z: 0 };
      this.recover(dt);
    } else this.move(dt, keys);
    this.updateCamera(dt);
    this.updateLight(dt);
  }

  // ---------------------------------------------------------------- movement

  move(dt, keys) {
    const forward = keys.has('KeyW') - keys.has('KeyS');
    const right = keys.has('KeyD') - keys.has('KeyA');
    const length = Math.hypot(forward, right) || 1;
    if (this.downed) {
      this.crouching = true;
      this.adrenaline = 0;
    }
    const boosted = !this.downed && this.adrenaline > 0 && !this.crouching && (forward !== 0 || right !== 0);
    const slipBurst = (this.slipFreeFor ?? 0) > 0 && !this.downed;
    const sprinting = !this.downed && (slipBurst || boosted || (keys.has('ShiftLeft') && forward > 0 && !this.exhausted));
    this.sprinting = sprinting;
    const sliding = this.slideFor > 0;
    if (sprinting && !sliding) this.crouching = false;
    if (sliding) this.crouching = true;
    let gait = this.downed
      ? { speed: 0.55, stride: 0.7, noise: 6, volume: 0.12 }
      : boosted ? ADRENALINE_GAIT : sprinting ? GAITS.sprint : this.crouching ? GAITS.crouch : GAITS.walk;
    const full = this.inventory?.full;
    const limpMul = this.limp ? 0.78 : 1;
    const loadMul = full ? (this.perkMods?.fullLoadSpeedMul ?? 1) : 1;
    const walkMul = this.perkMods?.walkSpeedMul ?? 1;
    const speedMul = (sprinting || boosted ? (this.perkMods?.sprintSpeedMul ?? 1) : walkMul)
      * limpMul * loadMul * (sliding ? SLIDE_SPEED_MUL : 1);
    const targetSpeed = gait.speed * speedMul;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const accel = sliding ? 6 : 11;
    this.velocity.x = damp(this.velocity.x, ((-sin * forward + cos * right) / length) * targetSpeed, accel, dt);
    this.velocity.z = damp(this.velocity.z, ((-cos * forward - sin * right) / length) * targetSpeed, accel, dt);

    const slow = (this.rotSlow ?? 1) * this.slowMul * (this.webSlow ?? 1);
    const from = { x: this.x, z: this.z };
    this.x += this.velocity.x * dt * slow;
    this.z += this.velocity.z * dt * slow;
    from.x += this.level.collide(this, RADIUS) || 0; // changing storey is not a step
    const travelled = Math.hypot(this.x - from.x, this.z - from.z);
    if (travelled / dt > 0.2) this.stillFor = 0;

    const staminaDrain = (this.perkMods?.staminaDrainMul ?? 1) / STAMINA_SECONDS;
    if ((sprinting || sliding) && !boosted && !(this.saltsFor > 0) && !slipBurst) {
      this.stamina = Math.max(0, this.stamina - dt * staminaDrain);
      if (this.stamina === 0) this.exhausted = true;
    } else if (!sliding) {
      this.recover(dt);
    }

    this.sway = damp(this.sway, Math.min(1, travelled / dt / 3), 8, dt);
    this.bob += (travelled / gait.stride) * Math.PI;
    this.stride += travelled;
    if (this.stride >= gait.stride) {
      this.stride = 0;
      this._lastStepVol = gait.volume;
      this.audio.footstep(gait.volume);
      let noiseMul = this.perkMods?.footstepNoiseMul ?? 1;
      if (sprinting) noiseMul *= this.charmMods?.sprintNoiseMul ?? 1;
      else if (this.crouching) noiseMul *= this.charmMods?.crouchNoiseMul ?? 1;
      this.onNoise(this.x, this.z, gait.noise * noiseMul);
    }
    const trail = this.scentTrail ?? (this.scentTrail = []);
    const fade = (this.perkMods?.walkTrailFadeMul ?? 1) * (this.charmMods?.trailFadeMul ?? 1);
    const keep = sprinting
      ? Math.min(80, Math.round(48 * (this.perkMods?.sprintTrailMul ?? 1)))
      : Math.max(8, Math.round(28 / fade));
    trail.push({ x: this.x, z: this.z, t: performance.now?.() ?? 0, sprint: !!sprinting, blood: !!this.bloodTrail });
    while (trail.length > keep) trail.shift();
  }

  trySlide(keys, sprinting) {
    if (!canStartSlide(this, { sprinting, keys })) return false;
    startSlide(this);
    return true;
  }

  recover(dt) {
    const hidden = !!this.locker;
    const regen = hidden
      ? (this.perkMods?.hiddenStaminaRegenMul ?? 1)
      : (this.perkMods?.staminaRegenMul ?? 1);
    const medic = (this.medicRegenFor ?? 0) > 0 ? 1.2 : 1;
    this.stamina = Math.min(maxStaminaOf(this), this.stamina + (dt / RECOVERY_SECONDS) * regen * medic);
    if (this.stamina > maxStaminaOf(this) * 0.35) this.exhausted = false;
  }

  toggleCrouch() {
    if (!this.locker) this.crouching = !this.crouching;
  }

  // ---------------------------------------------------------------- hiding

  hideIn(locker) {
    this.locker = locker;
    this.x = locker.front.x;
    this.z = locker.front.z;
    this.velocity = { x: 0, z: 0 };
    this.crouching = false;
    this.lightBeforeHiding = this.flashlightOn;
    this.flashlightOn = false;
    this.fidget = 0;
    const inside = locker.furniture?.anchors?.camera_inside;
    if (inside) {
      inside.updateWorldMatrix(true, false);
      inside.getWorldPosition(this.hidingSpot);
    } else {
      this.hidingSpot.set(locker.x - locker.dirX * 0.4, this.level.heightAt(locker.front.x, locker.front.z) + EYE_IN_LOCKER, locker.z - locker.dirZ * 0.4);
    }
  }

  leaveLocker() {
    this.locker = null;
    this.flashlightOn = this.lightBeforeHiding;
  }

  // ---------------------------------------------------------------- flashlight

  toggleFlashlight() {
    if (this.flashlightLocked || this.locker || (!this.flashlightOn && this.battery === 0)) return false;
    this.flashlightOn = !this.flashlightOn;
    return true;
  }

  /** Overloads the bulb in one flare. Returns false if it can't. */
  fireBurst() {
    if (this.burstSealed || this.locker || this.burstCooldown > 0 || this.battery < BURST_COST) return false;
    this.battery -= BURST_COST;
    this.burst = 1;
    this.burstCooldown = BURST_COOLDOWN;
    return true;
  }

  /** Points the light up from under your chin, at whatever has just grabbed you. */
  lightFromBelow(intensity) {
    this.hand.position.copy(this.camera.position);
    this.hand.quaternion.copy(this.camera.quaternion);
    this.light.position.set(0.1, -0.3, -0.02);
    this.light.target.position.set(0, 0.04, -0.5);
    this.light.angle = 0.85;
    this.light.intensity = intensity;
  }

  chargeBattery(amount) {
    if (amount > 0) this.burstSealed = false;
    this.battery = Math.min(1, this.battery + amount);
  }

  // ---------------------------------------------------------------- view

  forward() {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
  }

  updateCamera(dt) {
    const eyeTarget = this.slideFor > 0 ? SLIDE_EYE : this.crouching ? EYE_CROUCHING : EYE_STANDING;
    this.eye = damp(this.eye, eyeTarget, this.slideFor > 0 ? 16 : 9, dt);
    // Smoothed, so stepping down off a ledge isn't a jolt.
    this.ground = damp(this.ground, this.level.heightAt(this.x, this.z), 12, dt);
    this.tuck = clamp(this.tuck + (this.locker ? 1 : -1) * dt * 2.8, 0, 1);
    if (this.locker && this.tuck < 1) {
      // Turns around to face out while backing in.
      this.yaw += wrapAngle(this.locker.yaw + Math.PI - this.yaw) * (1 - Math.exp(-9 * dt));
      this.pitch = damp(this.pitch, 0, 9, dt);
    }

    const swing = Math.sin(this.bob) * this.sway * this.cameraMotion;
    this.camera.position.set(
      this.x + Math.cos(this.yaw) * swing * 0.025,
      this.ground + this.eye - Math.abs(Math.cos(this.bob)) * this.sway * 0.05 * this.cameraMotion,
      this.z - Math.sin(this.yaw) * swing * 0.025,
    );
    this.camera.position.lerp(this.hidingSpot, smoothstep(this.tuck, 0, 1));
    const slideTilt = this.slideFor > 0 ? SLIDE_TILT * (this.slideFor / 0.8) : 0;
    this.camera.rotation.set(this.pitch + slideTilt, this.yaw, swing * -0.006 - slideTilt * 0.35 + swingTilt(this.swing) * this.cameraMotion);
  }

  updateLight(dt) {
    this.hand.position.copy(this.camera.position);
    this.hand.quaternion.slerp(this.camera.quaternion, 1 - Math.exp(-15 * dt));

    // Dims when pointed at something close, the way eyes would adjust, so nothing nearby burns out to white.
    let clearance = 0.5;
    while (clearance < BEAM_FULL_AT && !this.level.hidesPoint(
      this.x - Math.sin(this.yaw) * clearance,
      this.z - Math.cos(this.yaw) * clearance,
    )) clearance += 0.25;
    clearance = Math.min(clearance, this.subjectDistance);
    if (this.pitch < 0) clearance = Math.min(clearance, this.eye / Math.sin(-this.pitch));
    // Angles in towards the crosshair, or the beam would slide off to one side up against a wall.
    const { position: aim } = this.light.target;
    aim.z = damp(aim.z, -Math.max(clearance, 0.7), 10, dt);
    this.exposure = damp(this.exposure, clamp((clearance / BEAM_FULL_AT) ** 1.2, 0.07, 1), 7, dt);

    const warnAt = 0.15 * (this.charmMods?.lowBatteryWarnMul ?? 1);
    const failing = Math.max(this.interference, this.battery < warnAt ? 0.6 : 0);
    const flicker = !this.reduceFlashing && Math.random() < failing * 0.3 ? 0.15 : 1;
    const beamMul = this.perkMods?.flashlightBeamMul ?? 1;
    const rangeMul = this.perkMods?.flashlightRangeMul ?? 1;
    this.beam = damp(this.beam, this.flashlightOn ? BEAM_INTENSITY * beamMul * flicker : 0, 24, dt);
    this.light.intensity = this.beam * this.exposure + this.burst ** 2 * (this.reduceFlashing ? 150 : 700);
    this.light.angle = (BEAM_ANGLE + this.burst * 0.35) * rangeMul;
    this.light.distance = 30 * rangeMul;
  }
}
