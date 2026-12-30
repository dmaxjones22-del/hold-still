// Create character models: GLB when preloaded, otherwise procedural fallback.
import * as THREE from 'three';
import { GlbBody, attachFaceAnchor } from './glbBody.js';
import { RiggedBody } from './riggedBody.js';
import { resolveRescueSurvivorClip, resolveSurvivorClip } from './animClips.js';
import {
  attachProp, cloneInstance, cloneTaxidermyPose, cloneTemplate, hasTemplate,
  isRiggedTemplate, isAnimatedTemplate, FACELESS_VARIANTS, MIMIC_VARIANTS, SURVIVOR_VARIANTS,
} from './glbCache.js';
import { WatcherModel } from '../monsters/watcherModel.js';
import {
  StillOneModel, HollowModel, CrawlerModel, MimicModel, TallyModel, MothModel,
  LullabyModel, TaxidermistModel, TaxidermyDummy, GrinnerModel,
  HungerModel, CollectorModel, PuppeteerModel,
  FacelessModel, TenantModel, HostessModel, EchoModel,
  HushModel, ShadowModel, SwarmModel,
} from '../monsters/models.js';
import { SwarmRiggedModel } from './swarmRigged.js';
import { SurvivorModel } from '../survivor.js';
import { skinTexture } from '../textures.js';

const CROSSFADE = 0.2;

function withFallback(glbKey, Procedural, options = {}) {
  const kind = options.kind ?? glbKey;
  if (hasTemplate(glbKey) && (isRiggedTemplate(glbKey) || isAnimatedTemplate(glbKey))) {
    return new RiggedBody(glbKey, { kind, Procedural, ...options });
  }
  if (hasTemplate(glbKey)) return new GlbBody(glbKey, options);
  console.warn(`[models] falling back to procedural for ${glbKey}`);
  return new Procedural();
}

function playSurvivorClip(avatar, clip) {
  if (!avatar?.actions || !clip?.name) return;
  if (avatar._clipName === clip.name) {
    if (clip.speed != null && avatar._current) avatar._current.timeScale = clip.speed;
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
  action.fadeIn(CROSSFADE).play();
  action.timeScale = clip.speed ?? 1;
  if (prev && prev !== action) action.crossFadeFrom(prev, CROSSFADE, false);
  avatar._current = action;
}

export function createWatcherModel() {
  if (!hasTemplate('watcher')) return new WatcherModel();
  const body = withFallback('watcher', WatcherModel);
  if (!body.usesGlb) return body;
  const clouded = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.93, 0.84), fog: false });
  const pupil = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.16, 0.14), fog: false });
  const face = body.face;
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 1), clouded);
    eye.scale.set(0.85, 1.1, 0.6);
    eye.position.set(side * 0.045, face.position.y + 0.02, 0.11);
    const pin = new THREE.Mesh(new THREE.IcosahedronGeometry(0.008, 0), pupil);
    pin.position.z = 0.014;
    eye.add(pin);
    body.root.add(eye);
  }
  return body;
}

export const createMonsterModel = createWatcherModel;

export function createStillOneModel() {
  return withFallback('still', StillOneModel);
}
export function createHollowModel() {
  return withFallback('hollow', HollowModel);
}
export function createCrawlerModel() {
  return withFallback('crawler', CrawlerModel, { crawler: true });
}
export function createTallyModel() {
  return withFallback('tally', TallyModel);
}
export function createMothModel() {
  return withFallback('moth', MothModel, { hover: true });
}
export function createLullabyModel() {
  return withFallback('lullaby', LullabyModel);
}
export function createGrinnerModel() {
  return withFallback('grinner', GrinnerModel);
}

export function createTaxidermistModel() {
  if (!hasTemplate('taxidermist')) return new TaxidermistModel();
  const body = new GlbBody('taxidermist');
  body.frozen = 1;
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
  if (!hasTemplate('taxidermist') && !cloneTaxidermyPose(poseIndex)) {
    const dummy = new TaxidermyDummy();
    dummy.setPose(poseIndex);
    return dummy;
  }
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
    super(SURVIVOR_VARIANTS[0], { kind: 'mimic', Procedural: MimicModel });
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
    this.rig.clear();
    this.assetKey = key;
    const inst = hasTemplate(key) ? cloneInstance(key) : null;
    if (inst?.root) {
      this.mesh = inst.root;
      this.rig.add(this.mesh);
      this.mixer = inst.mixer;
      this.actions = inst.actions ?? {};
      this._lastClipName = null;
    } else {
      this.mesh = null;
      this.mixer = null;
      this.actions = {};
    }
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
    if (hasTemplate(key)) this._swap(key);
    this.blank = on ? 1 : 0;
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
    if (this._flicker <= 0) {
      this._flicker = 0.2 + Math.random() * 0.8;
      this.label.visible = Math.random() > 0.25;
    }
  }
}

export function createMimicModel() {
  if (!hasTemplate('mimic') && !hasTemplate('survivor')) return new MimicModel();
  return new GlbMimicModel();
}

export class GlbSurvivorModel {
  constructor(variantIndex = 0) {
    const key = SURVIVOR_VARIANTS[variantIndex % SURVIVOR_VARIANTS.length];
    if (!hasTemplate(key)) {
      this._inner = new SurvivorModel();
      this.group = this._inner.group;
      return;
    }
    this._inner = null;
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
  }

  update(dt, state = {}) {
    if (this._inner) return this._inner.update(dt, state);
    this.mixer?.update(dt);
    const clip = resolveRescueSurvivorClip(state);
    playSurvivorClip(this, clip);
  }
}

export function createSurvivorModel(variantIndex = 0) {
  return new GlbSurvivorModel(variantIndex);
}

export class GlbRemoteBody {
  constructor(variantIndex = 0) {
    const key = SURVIVOR_VARIANTS[variantIndex % SURVIVOR_VARIANTS.length];
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.variant = variantIndex;
    const inst = hasTemplate(key) ? cloneInstance(key) : null;
    this.mesh = inst?.root ?? null;
    this.mixer = inst?.mixer ?? null;
    this.actions = inst?.actions ?? {};
    this._clipName = null;
    this._current = null;
    if (this.mesh) {
      this.body.add(this.mesh);
    } else {
      const cloth = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.92, flatShading: true });
      const skin = new THREE.MeshStandardMaterial({ color: 0xb8a990, roughness: 0.92, map: skinTexture(), flatShading: true });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.24), cloth);
      torso.position.y = 1.15;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skin);
      head.position.y = 1.6;
      this.body.add(torso, head);
    }
    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    this.body.add(this.legL, this.legR);
  }

  animate(dt, remote) {
    if (this.mixer) {
      this.mixer.update(dt);
      const key = SURVIVOR_VARIANTS[this.variant % SURVIVOR_VARIANTS.length];
      playSurvivorClip(this, resolveSurvivorClip(remote, key));
    }
  }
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
  if (hasTemplate('collector') && isRiggedTemplate('collector')) {
    return new CollectorRiggedBody('collector', { kind: 'collector', Procedural: CollectorModel });
  }
  if (hasTemplate('collector')) return new GlbBody('collector');
  return new CollectorModel();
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
  if (hasTemplate('puppeteer') && isRiggedTemplate('puppeteer')) {
    return new PuppeteerRiggedBody('puppeteer', { kind: 'puppeteer', Procedural: PuppeteerModel });
  }
  if (hasTemplate('puppeteer')) return new GlbBody('puppeteer');
  return new PuppeteerModel();
}

export class HungerRiggedBody extends RiggedBody {
  constructor() {
    super('hunger', { kind: 'hunger', Procedural: HungerModel });
    this._patchRoot = new THREE.Group();
    this._patchMeshes = new Map();
    this._dormant = false;
    this._bodySwap = null;
  }

  setDormant(on) {
    if (this._fallback || !hasTemplate('hunger-fed')) return;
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
    if (!scene || !level || this._fallback) return;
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
      // simple: replace mesh if type changed
      void patchKey;
    }
  }
}

export function createHungerModel() {
  if (hasTemplate('hunger') && isRiggedTemplate('hunger')) {
    return new HungerRiggedBody();
  }
  if (hasTemplate('hunger')) return new GlbBody('hunger');
  return new HungerModel();
}

export class FacelessRiggedBody extends RiggedBody {
  constructor() {
    super(FACELESS_VARIANTS[0], { kind: 'faceless', Procedural: FacelessModel });
    this.variant = 0;
    this.revealed = false;
    this.label = makeNameSprite('Stranger');
    this.root.add(this.label);
  }

  _swap(key) {
    this.rig.clear();
    this.assetKey = key;
    const inst = hasTemplate(key) ? cloneInstance(key) : null;
    if (inst?.root) {
      this.mesh = inst.root;
      this.rig.add(this.mesh);
      this.mixer = inst.mixer;
      this.actions = inst.actions ?? {};
      this._lastClipName = null;
    }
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
  if (hasTemplate('faceless') && isRiggedTemplate('faceless')) {
    return new FacelessRiggedBody();
  }
  if (hasTemplate('faceless')) return new GlbBody('faceless');
  const m = new FacelessModel();
  return m;
}

export function createTenantModel() {
  return withFallback('tenant', TenantModel);
}

export function createHostessModel() {
  return withFallback('hostess', HostessModel);
}

export function createEchoModel() {
  return withFallback('echo', EchoModel);
}

export class HushRiggedBody extends RiggedBody {
  constructor() {
    super('hush', { kind: 'hush', Procedural: HushModel });
    this._hoverBase = 0.72;
  }

  update(dt, pose = {}) {
    super.update(dt, pose);
    if (this._fallback) return;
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
  if (hasTemplate('hush') && isRiggedTemplate('hush')) return new HushRiggedBody();
  if (hasTemplate('hush')) return new GlbBody('hush');
  return new HushModel();
}

export class ShadowRiggedBody extends RiggedBody {
  constructor() {
    super('shadow', { kind: 'shadow', Procedural: ShadowModel });
    this._upright = 0;
  }

  update(dt, pose = {}) {
    if (this._fallback) {
      this._fallback.update(dt, pose);
      return;
    }
    const threat = pose.threat ?? this._animThreat;
    const detached = threat?.detached ?? false;
    const targetUp = detached ? 1 : 0;
    this._upright += (targetUp - this._upright) * (1 - Math.exp(-6 * dt));
    const flat = 1 - this._upright;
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
    void flat;
  }
}

export function createShadowModel() {
  if (hasTemplate('shadow') && (isRiggedTemplate('shadow') || isAnimatedTemplate('shadow'))) {
    return new ShadowRiggedBody();
  }
  if (hasTemplate('shadow')) return new GlbBody('shadow');
  return new ShadowModel();
}

export function createSwarmModel() {
  if (hasTemplate('swarm') && (isRiggedTemplate('swarm') || isAnimatedTemplate('swarm'))) {
    return new RiggedBody('swarm', { kind: 'swarm', hover: true, Procedural: SwarmModel });
  }
  if (hasTemplate('swarm-bug') && isRiggedTemplate('swarm-bug')) {
    const rigged = new SwarmRiggedModel();
    if (rigged.usesGlb) return rigged;
  }
  return new SwarmModel();
}

/** Small key-ring pickup (~0.34 m), slow spin + subtle point light. */
export function createTenantKeysPickup() {
  const group = new THREE.Group();
  const mesh = cloneTemplate('tenant-keys');
  if (mesh) group.add(mesh);
  const light = new THREE.PointLight(0xffe2a0, 0.55, 2.2, 2);
  light.position.set(0, 0.12, 0);
  group.add(light);
  group.userData.spin = true;
  return group;
}