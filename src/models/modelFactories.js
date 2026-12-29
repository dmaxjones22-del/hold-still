// Create character models: GLB when preloaded, otherwise procedural fallback.
import * as THREE from 'three';
import { GlbBody, attachFaceAnchor } from './glbBody.js';
import {
  cloneTaxidermyPose, cloneTemplate, hasTemplate, MIMIC_VARIANTS, SURVIVOR_VARIANTS,
} from './glbCache.js';
import { WatcherModel } from '../monsters/watcherModel.js';
import {
  StillOneModel, HollowModel, CrawlerModel, MimicModel, TallyModel, MothModel,
  LullabyModel, TaxidermistModel, TaxidermyDummy, GrinnerModel,
} from '../monsters/models.js';
import { SurvivorModel } from '../survivor.js';
import { skinTexture } from '../textures.js';

function withFallback(glbKey, Procedural, options = {}) {
  if (hasTemplate(glbKey)) return new GlbBody(glbKey, options);
  console.warn(`[models] falling back to procedural for ${glbKey}`);
  return new Procedural();
}

export function createWatcherModel() {
  if (!hasTemplate('watcher')) return new WatcherModel();
  const body = new GlbBody('watcher');
  const clouded = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.93, 0.84), fog: false });
  const pupil = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.16, 0.14), fog: false });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 1), clouded);
    eye.scale.set(0.85, 1.1, 0.6);
    eye.position.set(side * 0.045, body.face.position.y + 0.02, 0.11);
    const pin = new THREE.Mesh(new THREE.IcosahedronGeometry(0.008, 0), pupil);
    pin.position.z = 0.014;
    eye.add(pin);
    body.root.add(eye);
  }
  return body;
}

export const createMonsterModel = createWatcherModel;

export function createStillOneModel() {
  return withFallback('still', GlbBody, StillOneModel);
}
export function createHollowModel() {
  return withFallback('hollow', GlbBody, HollowModel);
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
  return withFallback('lullaby', GlbBody, LullabyModel);
}
export function createGrinnerModel() {
  return withFallback('grinner', GlbBody, GrinnerModel);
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

export class GlbMimicModel extends GlbBody {
  constructor() {
    super(SURVIVOR_VARIANTS[0]);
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
    this.mesh = cloneTemplate(key);
    if (this.mesh) this.rig.add(this.mesh);
    this.root.remove(this.face);
    this.face = attachFaceAnchor(this.root, key);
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
    this.mesh = cloneTemplate(key);
    if (this.mesh) this.body.add(this.mesh);
    this.time = 0;
    this.stand = 0;
    this.stride = 0;
  }

  update(dt, state = {}) {
    if (this._inner) return this._inner.update(dt, state);
    this.time += dt;
    const targetStand = state.following ? 1 : 0;
    if (this.stand < targetStand) this.stand = Math.min(1, this.stand + dt * 1.15);
    else if (this.stand > targetStand) this.stand = targetStand;
    const s = this.stand * this.stand * (3 - 2 * this.stand);
    const speed = state.speed ?? 0;
    if (state.moving) this.stride += dt * (speed > 3.5 ? 8.2 : 6.0);
    const swing = Math.sin(this.stride) * (state.moving ? 0.35 : 0);
    const curl = 1 - s;
    this.body.position.y = curl * 0.1;
    this.body.rotation.x = curl * 1.05 + s * (0.1 + swing * 0.15);
    this.body.rotation.z = Math.sin(this.time * 1.8) * 0.06 * curl + swing * 0.08;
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
    this.mesh = hasTemplate(key) ? cloneTemplate(key) : null;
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
}