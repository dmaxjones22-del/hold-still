// Create character models from preloaded GLBs only (load via glbCache before use).
import * as THREE from 'three';
import { GlbBody, attachFaceAnchor } from './glbBody.js';
import { RiggedBody } from './riggedBody.js';
import { resolveRescueSurvivorClip, resolveSurvivorClip } from './animClips.js';
import {
  attachProp, cloneInstance, cloneTaxidermyPose, cloneTemplate, hasTemplate,
  isRiggedTemplate, isAnimatedTemplate, FACELESS_VARIANTS, MIMIC_VARIANTS, REFLECTION_VARIANTS, SURVIVOR_VARIANTS,
} from './glbCache.js';
import { SwarmRiggedModel } from './swarmRigged.js';
import { playPairedKillOnAvatar } from './coopPairedKills.js';
import { playGoreKillOnAvatar } from './coopGoreKills.js';
import { inheritKind } from '../monsters/families.js';
import { playPossessedOnAvatar } from './coopPossessed.js';
import {
  applyActionTime, clipNameOf, dequantiseClipTime, reviveClipName, survivorClipCatalog,
  survivorClipFallback,
} from '../net/animSync.js';

const CROSSFADE = 0.2;

function requireTemplate(key) {
  if (!hasTemplate(key)) throw new Error(`GLB not loaded: ${key}`);
}

function createBody(key, options = {}) {
  requireTemplate(key);
  const kind = options.kind ?? key;
  if (isRiggedTemplate(key) || isAnimatedTemplate(key)) {
    return new RiggedBody(key, { kind, ...options });
  }
  return new GlbBody(key, options);
}

function playSurvivorClip(avatar, clip) {
  if (avatar?._ragdollLock) return;
  if (!avatar?.mixer || !clip?.name) return;
  if (clip.pairedPossessed) {
    if (avatar._clipName !== clip.name) playPossessedOnAvatar(avatar, clip.name, { loop: !clip.once });
    if (clip.netTime != null) applyActionTime(avatar._current, clip.netTime, { loop: !clip.once, baseRate: 1 });
    return;
  }
  if (clip.pairedCoop) {
    if (avatar._clipName !== clip.name) {
      const tryGore = clip.name?.startsWith('Surv Gore');
      const played = tryGore
        ? playGoreKillOnAvatar(avatar, clip.name)
        : playPairedKillOnAvatar(avatar, clip.name, { loop: clip.loop });
      if (!played) playSurvivorClip(avatar, { name: 'Death', once: true });
    }
    if (clip.netTime != null) applyActionTime(avatar._current, clip.netTime, { loop: !!clip.loop, baseRate: 1 });
    return;
  }
  if (!avatar?.actions) return;
  const resolvedName = survivorClipFallback(clip.name, avatar.actions);
  if (resolvedName !== clip.name) clip = { ...clip, name: resolvedName, netTime: undefined };
  if (avatar._clipName === clip.name) {
    if (clip.netTime != null && avatar._current) {
      applyActionTime(avatar._current, clip.netTime, { loop: !clip.once, baseRate: clip.speed ?? 1 });
    } else if (clip.speed != null && avatar._current) {
      avatar._current.timeScale = clip.speed;
    }
    return;
  }
  avatar._clipName = clip.name;
  const action = avatar.actions[clip.name]
    ?? Object.values(avatar.actions).find((a) => a._clip.name.toLowerCase().includes(clip.name));
  if (!action) return;
  const prev = avatar._current;
  action.reset();
  action.setLoop(clip.once ? THREE.LoopOnce : THREE.LoopRepeat, clip.once ? 1 : Infinity);
  action.clampWhenFinished = !!clip.once;
  action.timeScale = clip.speed ?? 1;
  if (clip.netTime != null) action.time = clip.netTime;
  if (prev && prev !== action) action.crossFadeFrom(prev, CROSSFADE, false);
  else action.fadeIn(CROSSFADE);
  action.play();
  avatar._current = action;
}

function networkedSurvivorClip(remote) {
  if (!Number.isInteger(remote?.netClipI)) return null;
  const name = clipNameOf(survivorClipCatalog(), remote.netClipI);
  if (!name) return null;
  const once = remote.netClipO === 1
    || name === 'Death'
    || name.startsWith('Surv Gore')
    || name.startsWith('Coop ')
    || name === 'Possessed Rise'
    || name === 'Possessed Attack'
    || name === 'Revive Get Up';
  // Revive and sprint flags arrive with the pose. Use them for the first samples,
  // before the authority clip index has caught up.
  if (!once && remote.downed && remote.helped) {
    const helped = reviveClipName({ downed: true, helped: true });
    if (helped && name !== helped) return { name: helped, once: false, speed: 0.2 };
  }
  if (!once && remote.reviveProgress > 0) {
    const tend = reviveClipName({ reviveProgress: remote.reviveProgress }) ?? 'Use';
    if (name !== tend) return { name: tend, once: false, speed: 0.9 };
  }
  const crouching = remote.crouching === true || (remote.eye ?? 1.65) < 1.2;
  if (!once && crouching && !remote.sliding && !remote.downed && (name === 'Idle' || name === 'Walk' || name === 'Flashlight' || name === 'Hurt')) {
    return { name: (remote.moveSpeed ?? 0) > 0.25 ? 'Crouch walk' : 'Crouch', once: false, speed: 1 };
  }
  if (!once && remote.sprinting && !remote.sliding && !crouching && (name === 'Walk' || name === 'Idle')) {
    return { name: 'Run', once: false, speed: 1 };
  }
  return {
    name,
    once,
    netTime: Number.isFinite(remote._netClipSec) ? remote._netClipSec : dequantiseClipTime(remote.netClipT ?? 0),
    pairedPossessed: name.startsWith('Possessed '),
    pairedCoop: name.startsWith('Surv Gore') || name.startsWith('Coop '),
    loop: name === 'Possessed Idle' || name === 'Possessed Walk' || !!remote._pairedKillLoop,
  };
}

export function createWatcherModel() {
  const body = createBody('watcher', { kind: 'watcher' });
  const clouded = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.93, 0.84), fog: false });
  const pupil = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.16, 0.14), fog: false });
  // Painted eyes sit on the Head bone; keep the glow in that bone's local space so it tracks animation.
  const head = body.mesh?.getObjectByName('Head');
  if (!head) throw new Error('Watcher Head bone missing');
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 1), clouded);
    eye.name = side < 0 ? 'WatcherEyeL' : 'WatcherEyeR';
    eye.scale.set(0.85, 1.1, 0.6);
    eye.position.set(side * 0.045, 0.084, 0.152);
    const pin = new THREE.Mesh(new THREE.IcosahedronGeometry(0.008, 0), pupil);
    pin.position.z = 0.014;
    eye.add(pin);
    head.add(eye);
  }
  return body;
}

export const createMonsterModel = createWatcherModel;

export function createStillOneModel() { return createBody('still'); }
export function createHollowModel() { return createBody('hollow'); }

function hideTornCord(root) {
  root?.traverse((node) => {
    if (node.name === 'TornCord') node.visible = false;
  });
}

export function createLanternManModel() { return createBody('lantern-man', { kind: 'lantern' }); }

export function createTwinsHunterModel() {
  const body = createBody('twins-hunter', { kind: 'twins', crawler: true });
  hideTornCord(body.root);
  return body;
}

export function createTwinsWatcherModel() {
  const body = createBody('twins-watcher', { kind: 'twins-watch' });
  hideTornCord(body.root);
  return body;
}

const _cordPos = new THREE.Vector3();

export function createTwinsCord() {
  requireTemplate('twins-cord');
  const inst = cloneInstance('twins-cord');
  const root = inst.root;
  let endWatcher = null;
  let endHunter = null;
  root.traverse((node) => {
    if (node.name === 'End_Watcher') endWatcher = node;
    if (node.name === 'End_Hunter') endHunter = node;
  });
  const place = (bone, socket) => {
    if (!bone || !socket) return;
    socket.updateWorldMatrix(true, false);
    socket.getWorldPosition(_cordPos);
    if (bone.parent) {
      bone.parent.updateWorldMatrix(true, false);
      bone.parent.worldToLocal(_cordPos);
    }
    bone.position.copy(_cordPos);
  };
  return {
    root,
    follow(watchRoot, huntRoot) {
      place(endWatcher, watchRoot?.getObjectByName('CordSocket'));
      place(endHunter, huntRoot?.getObjectByName('CordSocket'));
    },
  };
}

export function createUnderstudyModel() { return createBody('understudy', { kind: 'understudy' }); }
export function createWardenModel() { return createBody('warden', { kind: 'warden' }); }

export function createWardenKeyringPickup() {
  requireTemplate('warden-keyring');
  const group = new THREE.Group();
  const mesh = cloneTemplate('warden-keyring');
  if (mesh) group.add(mesh);
  const light = new THREE.PointLight(0xffe2a0, 0.55, 2.2, 2);
  light.position.set(0, 0.12, 0);
  group.add(light);
  group.userData.spin = true;
  return group;
}
export function createCrawlerModel() { return createBody('crawler', { crawler: true }); }
export function createTallyModel() { return createBody('tally'); }
export function createMothModel() { return createBody('moth', { hover: true }); }
export function createLullabyModel() { return createBody('lullaby'); }
export function createAnesthetistModel() { return createBody('anesthetist', { kind: 'anesthetist' }); }
export function createGrinnerModel() { return createBody('grinner'); }

export function createTaxidermistModel() {
  const body = createBody('taxidermist', { kind: 'taxidermist' });
  body.setPose = () => {};
  return body;
}

export class GlbTaxidermyDummy extends GlbBody {
  constructor(poseIndex = 0) {
    super('taxidermist');
    this.rig.clear();
    this.poseIndex = poseIndex;
    this.poseMesh = cloneTaxidermyPose(poseIndex) ?? cloneTemplate('taxidermist');
    if (this.poseMesh) this.rig.add(this.poseMesh);
    this.wetStitches = 0;
    this.lookYaw = 0;
  }
  setPose(id) {
    this.poseIndex = id ?? 0;
    this.rig.clear();
    this.poseMesh = cloneTaxidermyPose(this.poseIndex) ?? cloneTemplate('taxidermist');
    if (this.poseMesh) this.rig.add(this.poseMesh);
  }
}

export function createTaxidermyDummy(poseIndex) {
  requireTemplate('taxidermist');
  return new GlbTaxidermyDummy(poseIndex);
}

function makeNameSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(28, 12, 200, 40);
  ctx.fillStyle = '#d9d2c0';
  ctx.font = 'bold 28px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(name || 'Survivor').slice(0, 16), 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.y = 2.05;
  return sprite;
}

export class GlbMimicModel extends RiggedBody {
  constructor() {
    super(SURVIVOR_VARIANTS[0], { kind: 'mimic' });
    this.variant = 0;
    this.revealed = false;
    this.limp = 1;
    this.hasLight = false;
    this.blank = 0;
    this.label = makeNameSprite('Survivor');
    this.root.add(this.label);
    this._flicker = 0;
  }

  _swap(key) {
    requireTemplate(key);
    this.rig.clear();
    this.assetKey = key;
    const inst = cloneInstance(key);
    this.mesh = inst.root;
    this.rig.add(this.mesh);
    this.mixer = inst.mixer;
    this.actions = inst.actions ?? {};
    this._playerCamera = inst.root.userData._playerCamera ?? null;
    this._eyelids = inst.root.userData._eyelids ?? null;
    this._gore = inst.root.userData._gore ?? null;
    this._current = null;
    this._lastClipName = null;
    if (this._face) this.root.remove(this._face);
    this._face = attachFaceAnchor(this.root, key);
  }

  setVariant(index = 0) {
    this.variant = index % SURVIVOR_VARIANTS.length;
    if (!this.revealed) this._swap(SURVIVOR_VARIANTS[this.variant]);
  }

  setRevealed(on = true) {
    this.revealed = on;
    const key = on ? MIMIC_VARIANTS[this.variant] : SURVIVOR_VARIANTS[this.variant];
    this._swap(key);
    this.blank = on ? 1 : 0;
    this.label.visible = !on;
  }

  setDisguise({ name, variant = 0 }) {
    this.setVariant(variant);
    this.root.remove(this.label);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.label = makeNameSprite(name);
    this.root.add(this.label);
  }

  update(dt, pose) {
    super.update(dt, { ...pose, limp: this.limp ? 0.7 : 1 });
    this._flicker -= dt;
    if (this.revealed) {
      this.label.visible = false;
    } else if (this._flicker <= 0) {
      this._flicker = 0.2 + Math.random() * 0.8;
      this.label.visible = Math.random() > 0.25;
    }
  }
}

export function createMimicModel() {
  for (const key of [...MIMIC_VARIANTS, ...SURVIVOR_VARIANTS]) requireTemplate(key);
  return new GlbMimicModel();
}

export class GlbSurvivorModel {
  constructor(variantIndex = 0) {
    const key = SURVIVOR_VARIANTS[variantIndex % SURVIVOR_VARIANTS.length];
    requireTemplate(key);
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const inst = cloneInstance(key);
    this.mesh = inst?.root ?? null;
    this.mixer = inst?.mixer ?? null;
    this.actions = inst?.actions ?? {};
    if (this.mesh) this.body.add(this.mesh);
    this._clipName = null;
    this._current = null;
    this._variantKey = key;
  }

  update(dt, state = {}) {
    this.mixer?.update(dt);
    const clip = resolveRescueSurvivorClip(state, this._variantKey);
    playSurvivorClip(this, clip);
  }
}

export function createSurvivorModel(variantIndex = 0) {
  return new GlbSurvivorModel(variantIndex);
}

export class GlbRemoteBody {
  constructor(variantIndex = 0) {
    const key = SURVIVOR_VARIANTS[variantIndex % SURVIVOR_VARIANTS.length];
    requireTemplate(key);
    this.variantIndex = variantIndex % SURVIVOR_VARIANTS.length;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.variant = variantIndex;
    const inst = cloneInstance(key);
    this.mesh = inst.root;
    // Survivor GLB faces +Z; RemotePlayer root faces -Z (camera yaw=0).
    this.mesh.rotation.y = Math.PI;
    this.mixer = inst.mixer;
    this.actions = inst.actions ?? {};
    this._clipName = null;
    this._current = null;
    this.body.add(this.mesh);
    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    this.body.add(this.legL, this.legR);
  }

  animate(dt, remote) {
    if (remote?.ragdoll || this._ragdollLock) return;
    // Downed bodies are laid on their back. A helped body has to stand in the clip.
    if (remote?.downed && remote?.helped) {
      this.body.rotation.x = 0;
      if (Number.isFinite(remote.ground)) this.root.position.y = remote.ground;
    }
    this.mixer?.update(dt);
    const key = SURVIVOR_VARIANTS[this.variant % SURVIVOR_VARIANTS.length];
    const special = remote?._pairedKillClip || remote?._possessedClip || remote?._playDeath;
    playSurvivorClip(this, special ? resolveSurvivorClip(remote, key) : (networkedSurvivorClip(remote) ?? resolveSurvivorClip(remote, key)));
  }
}

/** A survivor who isn't there, beckoning. Null unless the survivor models are loaded, which they are in co-op. */
export function createSurvivorDecoy(name) {
  if (!SURVIVOR_VARIANTS.every((key) => hasTemplate(key))) return null;
  const body = new GlbRemoteBody([...String(name)].reduce((sum, char) => sum + char.charCodeAt(0), 0));
  body.root.add(makeNameSprite(name));
  const beckon = body.actions.Use ?? Object.values(body.actions)[0];
  beckon?.reset().play();
  return { root: body.root, update: (dt) => body.mixer?.update(dt) };
}

export class CollectorRiggedBody extends RiggedBody {
  attachNest(scene, nest) {
    this._nestProp?.removeFromParent?.();
    this._nestProp = null;
    if (!scene || !nest || nest.smashed) return;
    this._nestProp = attachProp(scene, 'collector-nest', { x: nest.x, z: nest.z });
  }
}

export function createCollectorModel() {
  requireTemplate('collector');
  if (isRiggedTemplate('collector') || isAnimatedTemplate('collector')) {
    return new CollectorRiggedBody('collector', { kind: 'collector' });
  }
  return new GlbBody('collector');
}

export class PuppeteerRiggedBody extends RiggedBody {
  attachPerch(scene, knot) {
    this._perchProp?.removeFromParent?.();
    this._perchProp = null;
    if (!scene || !knot) return;
    this._perchProp = attachProp(scene, 'puppeteer-perch', { x: knot.x, z: knot.z, y: knot.y ?? 3.4 });
  }
}

export function createPuppeteerModel() {
  requireTemplate('puppeteer');
  if (isRiggedTemplate('puppeteer') || isAnimatedTemplate('puppeteer')) {
    return new PuppeteerRiggedBody('puppeteer', { kind: 'puppeteer' });
  }
  return new GlbBody('puppeteer');
}

export class HungerRiggedBody extends RiggedBody {
  constructor() {
    super('hunger', { kind: 'hunger' });
    this._patchRoot = new THREE.Group();
    this._patchMeshes = new Map();
    this._dormant = false;
    this._bodySwap = null;
  }

  setDormant(on) {
    if (!hasTemplate('hunger-fed')) return;
    if (Boolean(on) === this._dormant) return;
    this._dormant = on;
    if (on) {
      if (!this._bodySwap) this._bodySwap = cloneTemplate('hunger-fed');
      if (this._bodySwap) {
        this.mesh.visible = false;
        if (!this._bodySwap.parent) this.rig.add(this._bodySwap);
        this._bodySwap.visible = true;
      }
    } else if (this._bodySwap) {
      this._bodySwap.visible = false;
      this.mesh.visible = true;
    }
  }

  syncPatches(scene, level, infected, swallowedKeys = new Set()) {
    if (!scene || !level) return;
    if (!this._patchRoot.parent) scene.add(this._patchRoot);
    const want = new Set();
    let n = 0;
    for (const key of infected) {
      if (n > 48) break;
      want.add(key);
      n += 1;
    }
    for (const key of [...this._patchMeshes.keys()]) {
      if (!want.has(key)) {
        this._patchMeshes.get(key)?.removeFromParent();
        this._patchMeshes.delete(key);
      }
    }
    for (const key of want) {
      if (this._patchMeshes.has(key)) continue;
      const [row, col] = key.split(',').map(Number);
      const cell = level.at(row, col);
      if (!cell) continue;
      const patchKey = swallowedKeys.has(key) ? 'hunger-patch-swallowed' : 'hunger-patch-tongues';
      const mesh = cloneTemplate(patchKey);
      if (!mesh) continue;
      mesh.position.set(cell.x, level.heightAt(cell.x, cell.z) + 0.02, cell.z);
      this._patchRoot.add(mesh);
      this._patchMeshes.set(key, mesh);
    }
    for (const [key, mesh] of this._patchMeshes) {
      const patchKey = swallowedKeys.has(key) ? 'hunger-patch-swallowed' : 'hunger-patch-tongues';
      void patchKey;
      void mesh;
    }
  }
}

export function createHungerModel() {
  requireTemplate('hunger');
  if (isRiggedTemplate('hunger') || isAnimatedTemplate('hunger')) return new HungerRiggedBody();
  return new GlbBody('hunger');
}

export class FacelessRiggedBody extends RiggedBody {
  constructor() {
    super(FACELESS_VARIANTS[0], { kind: 'faceless' });
    this.variant = 0;
    this.revealed = false;
    this.label = makeNameSprite('Stranger');
    this.root.add(this.label);
  }

  _swap(key) {
    requireTemplate(key);
    this.rig.clear();
    this.assetKey = key;
    const inst = cloneInstance(key);
    this.mesh = inst.root;
    this.rig.add(this.mesh);
    this.mixer = inst.mixer;
    this.actions = inst.actions ?? {};
    this._lastClipName = null;
    if (this._face) this.root.remove(this._face);
    this._face = attachFaceAnchor(this.root, key);
  }

  setVariant(index = 0) {
    this.variant = index % FACELESS_VARIANTS.length;
    if (!this.revealed) this._swap(FACELESS_VARIANTS[this.variant]);
  }

  setDisguise({ name, variant = 0 }) {
    this.setVariant(variant);
    this.root.remove(this.label);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.label = makeNameSprite(name);
    this.root.add(this.label);
  }

  update(dt, pose) {
    super.update(dt, pose);
    this.label.visible = !this.revealed && (pose.blank ?? 0) < 0.5;
  }
}

export function createFacelessModel() {
  for (const key of FACELESS_VARIANTS) requireTemplate(key);
  if (isRiggedTemplate('faceless') || isAnimatedTemplate('faceless')) return new FacelessRiggedBody();
  return new GlbBody('faceless');
}

export function createTenantModel() { return createBody('tenant'); }
export function createHostessModel() { return createBody('hostess'); }
export function createEchoModel() { return createBody('echo'); }

export class HushRiggedBody extends RiggedBody {
  constructor() {
    super('hush', { kind: 'hush' });
    this._hoverBase = 0.72;
  }

  update(dt, pose = {}) {
    super.update(dt, pose);
    const threat = pose.threat ?? this._animThreat;
    const mute = pose.hush ?? threat?.mute ?? 0;
    this.rig.position.y = this._hoverBase + Math.sin(this.time * 1.5) * 0.05;
    if (this.mesh) {
      this.mesh.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        node.material.transparent = true;
        node.material.opacity = 0.22 + mute * 0.38;
      });
    }
    if (threat?.banished && this._onceClip === 'banished' && this._current && !this._current.isRunning()) {
      this.root.visible = false;
    }
  }
}

export function createHushModel() {
  requireTemplate('hush');
  if (isRiggedTemplate('hush') || isAnimatedTemplate('hush')) return new HushRiggedBody();
  return new GlbBody('hush');
}

export class ShadowRiggedBody extends RiggedBody {
  constructor() {
    super('shadow', { kind: 'shadow' });
    this._upright = 0;
  }

  update(dt, pose = {}) {
    const threat = pose.threat ?? this._animThreat;
    const detached = threat?.detached ?? false;
    const targetUp = detached ? 1 : 0;
    this._upright += (targetUp - this._upright) * (1 - Math.exp(-6 * dt));
    this.rig.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2 + 0.12, 0, this._upright);
    this.rig.position.y = THREE.MathUtils.lerp(0.03, 0.55, this._upright);
    this.rig.scale.set(1, THREE.MathUtils.lerp(0.28, 1, this._upright), THREE.MathUtils.lerp(1.08, 1, this._upright));
    if (this.mesh) {
      this.mesh.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        node.material.transparent = true;
        node.material.opacity = 0.5 + this._upright * 0.35;
      });
    }
    super.update(dt, pose);
    if (threat?.banished && this._onceClip === 'dissolve' && this._current && !this._current.isRunning()) {
      this.root.visible = false;
    }
  }
}

export function createShadowModel() {
  requireTemplate('shadow');
  if (isRiggedTemplate('shadow') || isAnimatedTemplate('shadow')) return new ShadowRiggedBody();
  return new GlbBody('shadow');
}

export function createSwarmModel() {
  if (hasTemplate('swarm') && (isRiggedTemplate('swarm') || isAnimatedTemplate('swarm'))) {
    return new RiggedBody('swarm', { kind: 'swarm', hover: true });
  }
  requireTemplate('swarm-bug');
  return new SwarmRiggedModel();
}

/** Small key-ring pickup (~0.34 m), slow spin + subtle point light. */
export function createTenantKeysPickup() {
  requireTemplate('tenant-keys');
  const group = new THREE.Group();
  const mesh = cloneTemplate('tenant-keys');
  if (mesh) group.add(mesh);
  const light = new THREE.PointLight(0xffe2a0, 0.55, 2.2, 2);
  light.position.set(0, 0.12, 0);
  group.add(light);
  group.userData.spin = true;
  return group;
}

export function createPatientZeroModel() { return createBody('patientzero'); }
export function createWraithModel() { return createBody('wraith'); }
export function createMournerModel() { return createBody('mourner'); }
export function createInquisitorModel() { return createBody('inquisitor'); }

/** The Caller. Its jaw stays unhinged for as long as it is running someone down, over whatever clip is playing. */
export class CallerRiggedBody extends RiggedBody {
  update(dt, pose = {}) {
    super.update(dt, pose);
    if ((pose.threat ?? this._animThreat)?.state !== 'rush') return;
    this.mesh.traverse((node) => {
      const index = node.morphTargetDictionary?.Unhinge;
      if (index != null) node.morphTargetInfluences[index] = 1;
    });
  }
}

export function createCallerModel() {
  requireTemplate('caller');
  return new CallerRiggedBody('caller', { kind: 'caller' });
}

const ILLUSIONER_MASKS = {
  blank: 'animated/illusioner/mask-blank.png',
  doorway: 'animated/illusioner/mask-doorway.png',
  wall: 'animated/illusioner/mask-wall.png',
  teammate: 'animated/illusioner/mask-teammate.png',
};
const MASK_FADE_SECONDS = 1.4;

function assetUrl(file) {
  return typeof location !== 'undefined' && location.protocol.startsWith('http')
    ? `/assets/models/${file}`
    : new URL(`../../assets/models/${file}`, import.meta.url);
}

/** TextureLoader needs a real DOM; Node unit tests only stub `document`. */
const canLoadTextures = typeof document !== 'undefined' && typeof document.createElementNS === 'function';

function maskKeyForProp(prop) {
  if (!prop) return 'blank';
  if (prop.kind === 'mate') return 'teammate';
  if (prop.kind === 'wall') return 'wall';
  if (prop.kind === 'door' || prop.kind === 'vent' || prop.kind === 'exit') return 'doorway';
  return 'blank';
}

/** The Illusioner's see-through copies, mask picture, heat haze, and the real face it drops to when found out. */
export class IllusionerRiggedBody extends RiggedBody {
  constructor() {
    super('illusioner', { kind: 'illusioner' });
    this.exposed = false;
    this._maskMats = [];
    this._maskMaps = new Map();
    this._maskKey = 'blank';
    this._maskNext = 'blank';
    this._maskFade = 1;
    this._ripple = null;
    this._bindIllusionerLook(this.mesh);
  }

  _bindIllusionerLook(root) {
    this._maskMats = [];
    root?.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of mats) {
        const name = material.name ?? '';
        if (name === 'Mask face' || / mask$/.test(name)) {
          material.userData.uMaskFade = { value: 1 };
          material.userData.uMaskB = { value: null };
          material.onBeforeCompile = (shader) => {
            shader.uniforms.uMaskFade = material.userData.uMaskFade;
            shader.uniforms.uMaskB = material.userData.uMaskB;
            shader.fragmentShader = shader.fragmentShader
              .replace('uniform float opacity;', 'uniform float opacity;\nuniform float uMaskFade;\nuniform sampler2D uMaskB;')
              .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
  vec4 maskB = texture2D(uMaskB, vMapUv);
  diffuseColor = mix(diffuseColor, maskB, clamp(uMaskFade, 0.0, 1.0));
#endif`);
          };
          material.needsUpdate = true;
          this._maskMats.push(material);
        } else if (canLoadTextures && (name === 'Illusioner' || /^Copy \d$/.test(name))) {
          if (!this._ripple) {
            const loader = new THREE.TextureLoader();
            this._ripple = loader.load(assetUrl('animated/illusioner/shimmer-ripple.png'));
            this._ripple.wrapS = this._ripple.wrapT = THREE.RepeatWrapping;
            this._ripple.repeat.set(2.5, 2.5);
          }
          material.normalMap = this._ripple;
          material.normalScale = new THREE.Vector2(0.22, 0.22);
          material.needsUpdate = true;
        }
      }
    });
    if (canLoadTextures) void this._ensureMask('blank');
  }

  async _ensureMask(key) {
    if (!canLoadTextures) return null;
    if (this._maskMaps.has(key)) return this._maskMaps.get(key);
    const file = ILLUSIONER_MASKS[key] ?? ILLUSIONER_MASKS.blank;
    const map = await new THREE.TextureLoader().loadAsync(assetUrl(file));
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    this._maskMaps.set(key, map);
    return map;
  }

  /** Slowly fades the mask picture toward what this fake is pretending to be. */
  async setMaskPicture(key) {
    if (!canLoadTextures) return;
    const next = ILLUSIONER_MASKS[key] ? key : 'blank';
    if (next === this._maskNext) return;
    const from = await this._ensureMask(this._maskKey);
    const to = await this._ensureMask(next);
    this._maskNext = next;
    this._maskFade = 0;
    for (const material of this._maskMats) {
      material.map = from;
      material.userData.uMaskB.value = to;
      material.userData.uMaskFade.value = 0;
      material.needsUpdate = true;
    }
  }

  setExposed() {
    if (this.exposed || !hasTemplate('illusioner-exposed')) return;
    this.exposed = true;
    this.rig.clear();
    this.assetKey = 'illusioner-exposed';
    const inst = cloneInstance('illusioner-exposed');
    this.mesh = inst.root;
    this.rig.add(this.mesh);
    this.mixer = inst.mixer;
    this.actions = inst.actions ?? {};
    this._playerCamera = inst.root.userData._playerCamera ?? null;
    this._eyelids = inst.root.userData._eyelids ?? null;
    this._gore = inst.root.userData._gore ?? null;
    this._current = null;
    this._lastClipName = null;
    this._maskMats = [];
    this._ripple = null;
    // The exposed body has no Haze drops clip. Start Idle so the mixer is never empty
    // and the clip catalog matches what the host will send.
    if (this.actions.Idle) this.playClip('Idle', { fade: 0 });
  }

  update(dt, pose = {}) {
    super.update(dt, pose);
    const threat = pose.threat ?? this._animThreat;
    if (this._ripple) this._ripple.offset.x = (this._ripple.offset.x + dt * 0.08) % 1;
    if (this._maskFade < 1 && this._maskMats.length) {
      this._maskFade = Math.min(1, this._maskFade + dt / MASK_FADE_SECONDS);
      for (const material of this._maskMats) material.userData.uMaskFade.value = this._maskFade;
      if (this._maskFade >= 1) {
        this._maskKey = this._maskNext;
        const map = this._maskMaps.get(this._maskKey);
        for (const material of this._maskMats) {
          if (map) material.map = map;
          material.userData.uMaskB.value = map;
        }
      }
    }
    if (!this.exposed && threat?.props?.length) {
      const near = threat.props.reduce((best, prop) => {
        const d = Math.hypot(prop.x - threat.x, prop.z - threat.z);
        return !best || d < best.d ? { prop, d } : best;
      }, null);
      void this.setMaskPicture(maskKeyForProp(near?.prop));
    }
    if (threat?.state === 'haze' && threat.stateTime > 1.05) this.setExposed();
    this.mesh.traverse((node) => {
      const index = node.morphTargetDictionary?.['Haze gone'];
      if (index == null) return;
      if (!threat?._playKill) node.morphTargetInfluences[index] = 0;
    });
  }
}

export function createIllusionerModel() {
  requireTemplate('illusioner');
  return new IllusionerRiggedBody();
}

/** The Cold One. Its 'Frost' floor patch and 'Mist' are skinned to the body, so they are spread in the shader. */
export class ColdRiggedBody extends RiggedBody {
  constructor() {
    super('cold', { kind: 'cold' });
    this.frost = 0;
    this._spread = { value: 0.3 };
    this._veils = [];
    this.mesh.traverse((node) => {
      if (!node.isMesh || !['Frost', 'Mist'].includes(node.material?.name)) return;
      node.castShadow = false;
      node.material = node.material.clone();
      node.material.onBeforeCompile = (shader) => {
        shader.uniforms.uSpread = this._spread;
        shader.vertexShader = `uniform float uSpread;\n${shader.vertexShader}`
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= uSpread;');
      };
      this._veils.push(node.material);
    });
  }

  update(dt, pose = {}) {
    this.frost += ((pose.frost ?? 0) - this.frost) * (1 - Math.exp(-1.5 * dt));
    this._spread.value = 0.3 + this.frost * 1.3;
    for (const material of this._veils) material.opacity = material.name === 'Frost' ? 0.35 + this.frost * 0.65 : 0.2 + this.frost * 0.6;
    super.update(dt, pose);
  }
}

export function createColdModel() {
  requireTemplate('cold');
  return new ColdRiggedBody();
}

/** The Reflection, in whichever of the four jackets it rolled for the match. */
export class ReflectionRiggedBody extends RiggedBody {
  constructor() {
    super(REFLECTION_VARIANTS[0], { kind: 'reflection' });
    this.variant = 0;
  }

  setVariant(index = 0) {
    const next = ((index % REFLECTION_VARIANTS.length) + REFLECTION_VARIANTS.length) % REFLECTION_VARIANTS.length;
    if (next === this.variant) return;
    this.variant = next;
    const key = REFLECTION_VARIANTS[next];
    requireTemplate(key);
    this.rig.clear();
    this.assetKey = key;
    const inst = cloneInstance(key);
    this.mesh = inst.root;
    this.rig.add(this.mesh);
    this.mixer = inst.mixer;
    this.actions = inst.actions ?? {};
    this._playerCamera = inst.root.userData._playerCamera ?? null;
    this._eyelids = inst.root.userData._eyelids ?? null;
    this._gore = inst.root.userData._gore ?? null;
    this._current = null;
    this._lastClipName = null;
    this._saltsMats = null;
  }

  update(dt, pose = {}) {
    super.update(dt, pose);
    const smile = (pose.threat ?? this._animThreat)?.grinning;
    if (!smile) return;
    // Walking and running clips hold the face blank, so the late smile is kept on over them.
    this.mesh.traverse((node) => {
      const index = node.morphTargetDictionary?.Grin;
      if (index != null) node.morphTargetInfluences[index] = 1;
    });
  }
}

export function createReflectionModel() {
  requireTemplate('reflection');
  return new ReflectionRiggedBody();
}

/** The Sleeper. Its clips already drive the morphs; Lid twitch is turned up on its own while it is still down. */
export class SleeperRiggedBody extends RiggedBody {
  constructor() {
    super('sleeper', { kind: 'sleeper' });
  }

  update(dt, pose = {}) {
    super.update(dt, pose);
    const threat = pose.threat ?? this._animThreat;
    if (threat?.state !== 'asleep') return;
    const twitch = Math.min(1, (threat.wake ?? 0) * 1.4);
    this.mesh.traverse((node) => {
      const index = node.morphTargetDictionary?.['Lid twitch'];
      if (index != null) node.morphTargetInfluences[index] = twitch;
    });
  }
}

export function createSleeperModel() {
  requireTemplate('sleeper');
  return new SleeperRiggedBody();
}

/** Floor tiles are the Rot in play; rot.glb is the tendril body for its kill camera. */
export class RotKillBody extends RiggedBody {
  constructor() {
    super('rot', { kind: 'rot' });
    this.root.visible = false;
  }

  setKillView(show, goreOn = false) {
    this.root.visible = !!show;
    super.setKillView(show, goreOn);
  }

  update(dt, pose = {}) {
    const threat = pose.threat ?? this._animThreat;
    this.root.visible = !!threat?._playKill;
    super.update(dt, pose);
  }
}

function swapRigged(body, key) {
  if (!hasTemplate(key) || body.assetKey === key) return;
  body.rig.clear();
  body.assetKey = key;
  const inst = cloneInstance(key);
  body.mesh = inst.root;
  body.rig.add(body.mesh);
  body.mixer = inst.mixer;
  body.actions = inst.actions ?? {};
  body._playerCamera = inst.root.userData._playerCamera ?? null;
  body._eyelids = inst.root.userData._eyelids ?? null;
  body._gore = inst.root.userData._gore ?? null;
  body._current = null;
  body._lastClipName = null;
}

export class WendigoRiggedBody extends RiggedBody {
  constructor() {
    super('wendigo-stage-1', { kind: 'wendigo' });
    this.stage = 1;
  }
  setStage(stage) {
    const next = Math.min(3, Math.max(1, stage | 0));
    if (next === this.stage) return;
    this.stage = next;
    swapRigged(this, `wendigo-stage-${next}`);
  }
}

export function createWendigoModel() {
  requireTemplate('wendigo-stage-1');
  return new WendigoRiggedBody();
}

export class BlackShuckRiggedBody extends RiggedBody {
  constructor() {
    super('shuck-half', { kind: 'shuck' });
    this.faint = true;
  }
  setFaint(faint) {
    const next = !!faint;
    if (next === this.faint) return;
    this.faint = next;
    swapRigged(this, next ? 'shuck-half' : 'shuck');
  }
  setGlow(amount) {
    this.mesh?.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const name = node.material.name ?? node.name ?? '';
      if (/glow|eye/i.test(name)) {
        node.material.emissive ??= new THREE.Color(0x220000);
        node.material.emissiveIntensity = 0.4 + amount * 2.2;
      }
    });
  }
}

export function createBlackShuckModel() {
  requireTemplate('shuck-half');
  return new BlackShuckRiggedBody();
}

export function createGashadokuroModel() { return createBody('gashadokuro', { kind: 'gashadokuro' }); }

export class LaLloronaRiggedBody extends RiggedBody {
  constructor() {
    super('llorona', { kind: 'llorona' });
    this.angry = false;
  }
  update(dt, pose = {}) {
    const angry = !!(pose.threat ?? this._animThreat)?.angry;
    if (angry !== this.angry && hasTemplate('llorona-angry')) {
      this.angry = angry;
      swapRigged(this, angry ? 'llorona-angry' : 'llorona');
    }
    super.update(dt, pose);
  }
}

export function createLaLloronaModel() {
  requireTemplate('llorona');
  return new LaLloronaRiggedBody();
}

export function createKuchisakeModel() { return createBody('kuchisake', { kind: 'kuchisake' }); }
export function createDomovoiModel() { return createBody('domovoi', { kind: 'domovoi' }); }
export function createHungryGhostModel() { return createBody('hungryghost', { kind: 'hungryghost' }); }
export function createBansheeModel() { return createBody('banshee', { kind: 'banshee' }); }

export class KrasueRiggedBody extends RiggedBody {
  constructor() {
    super('krasue', { kind: 'krasue', hover: true });
    this.bodyMesh = hasTemplate('krasue-body') ? cloneTemplate('krasue-body') : null;
    if (this.bodyMesh) this.root.parent; // attached in setBody
  }
  setBody(spot) {
    if (!this.bodyMesh || !spot) return;
    if (!this.bodyMesh.parent) this.root.parent?.add(this.bodyMesh) ?? this.root.add(this.bodyMesh);
    this.bodyMesh.position.set(spot.x, 0, spot.z);
  }
}

export function createKrasueModel() {
  requireTemplate('krasue');
  return new KrasueRiggedBody();
}

export function createJorogumoModel() { return createBody('jorogumo', { kind: 'jorogumo' }); }
export function createKappaModel() { return createBody('kappa', { kind: 'kappa' }); }

const MODEL_FACTORIES = {
  watcher: createWatcherModel,
  still: createStillOneModel,
  hollow: createHollowModel,
  crawler: createCrawlerModel,
  mimic: createMimicModel,
  tally: createTallyModel,
  moth: createMothModel,
  lullaby: createLullabyModel,
  anesthetist: createAnesthetistModel,
  taxidermist: createTaxidermistModel,
  grinner: createGrinnerModel,
  lantern: createLanternManModel,
  twins: createTwinsHunterModel,
  understudy: createUnderstudyModel,
  warden: createWardenModel,
  collector: createCollectorModel,
  puppeteer: createPuppeteerModel,
  hunger: createHungerModel,
  faceless: createFacelessModel,
  tenant: createTenantModel,
  hostess: createHostessModel,
  echo: createEchoModel,
  hush: createHushModel,
  shadow: createShadowModel,
  swarm: createSwarmModel,
  wraith: createWraithModel,
  patientzero: createPatientZeroModel,
  mourner: createMournerModel,
  cold: createColdModel,
  inquisitor: createInquisitorModel,
  sleeper: createSleeperModel,
  rot: createRotModel,
  caller: createCallerModel,
  reflection: createReflectionModel,
  illusioner: createIllusionerModel,
  wendigo: createWendigoModel,
  shuck: createBlackShuckModel,
  gashadokuro: createGashadokuroModel,
  llorona: createLaLloronaModel,
  kuchisake: createKuchisakeModel,
  domovoi: createDomovoiModel,
  hungryghost: createHungryGhostModel,
  banshee: createBansheeModel,
  krasue: createKrasueModel,
  jorogumo: createJorogumoModel,
  kappa: createKappaModel,
};

/** Variant kinds reuse the parent factory until they have their own model. */
export function createModelForKind(kind) {
  const factory = MODEL_FACTORIES[kind] ?? MODEL_FACTORIES[inheritKind(kind)];
  if (!factory) return createBody(inheritKind(kind), { kind });
  const model = factory();
  if (model && kind) model.kind = kind;
  return model;
}

export function createRotModel() {
  if (hasTemplate('rot') && (isRiggedTemplate('rot') || isAnimatedTemplate('rot'))) {
    return new RotKillBody();
  }
  const root = new THREE.Group();
  return {
    root, bodiless: true, frozen: 0, update() {}, alignFace() {}, putFaceAt() {}, setKillView() {}, setDisguise() {},
    facePosition: () => root.getWorldPosition(new THREE.Vector3()),
  };
}
