// Gore prop GLBs and runtime spawn during kill cinematics.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { skinTexture } from '../textures.js';
import { blenderToThree, gorePropAssetPath } from './goreMapping.js';

const isBrowser = typeof location !== 'undefined' && location.protocol.startsWith('http');
const loader = new GLTFLoader();

/** @type {Map<string, { scene: THREE.Object3D, animations: THREE.AnimationClip[] }>} */
const propTemplates = new Map();
const loadingProps = new Map();

function assetUrl(file) {
  return isBrowser ? `/assets/models/${file}` : new URL(`../../assets/models/${file}`, import.meta.url);
}

function preparePropMesh(object) {
  const map = isBrowser ? skinTexture() : null;
  object.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const src = node.material;
    const mats = Array.isArray(src) ? src : [src];
    node.material = mats.map((m) => new THREE.MeshStandardMaterial({
      color: m.color?.clone?.() ?? new THREE.Color(0xaa4444),
      map: m.map ?? map,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
    }));
    if (!Array.isArray(src)) node.material = node.material[0];
  });
  return object;
}

async function loadPropFile(authoringPath) {
  const file = gorePropAssetPath(authoringPath);
  if (propTemplates.has(file)) return propTemplates.get(file);
  if (loadingProps.has(file)) {
    await loadingProps.get(file);
    return propTemplates.get(file);
  }
  const job = (async () => {
    let gltf;
    if (isBrowser) {
      gltf = await loader.loadAsync(assetUrl(file));
    } else {
      const { readFile } = await import('node:fs/promises');
      const data = await readFile(assetUrl(file));
      gltf = await loader.parseAsync(data.buffer, assetUrl(file).pathname);
    }
    const scene = preparePropMesh(gltf.scene.clone(true));
    propTemplates.set(file, { scene, animations: gltf.animations ?? [] });
  })();
  loadingProps.set(file, job);
  try {
    await job;
  } finally {
    loadingProps.delete(file);
  }
  return propTemplates.get(file);
}

export async function preloadGorePropFiles(authoringPaths) {
  const unique = [...new Set(authoringPaths ?? [])];
  await Promise.all(unique.map((p) => loadPropFile(p)));
}

export function isGorePropLoaded(authoringPath) {
  return propTemplates.has(gorePropAssetPath(authoringPath));
}

function findBone(root, name) {
  if (!root || !name) return null;
  let found = null;
  root.traverse((node) => {
    if (found) return;
    if (node.name === name) found = node;
  });
  return found;
}

function hideSurvivorBone(root, boneName) {
  const bone = findBone(root, boneName);
  if (!bone) return;
  bone.traverse((n) => {
    if (n.isMesh) n.visible = false;
  });
  bone.scale.set(0.0001, 0.0001, 0.0001);
}

/**
 * Drives mapped gore props for one kill row from gore_mapping.json.
 */
const FPS_FLOOR_PROP_OFFSET = Object.freeze({
  BloodDecal_Pool: { x: 0.05, y: -0.42, z: -0.95 },
  BloodSpray_Burst: { x: 0, y: 0.08, z: -0.75 },
});

export class GoreKillEffects {
  constructor({
    entry, model, scene, survivorMesh = null, attachRoot = null, camera = null, fpsKill = false, fps = 24,
  }) {
    this.entry = entry;
    this.model = model;
    this.scene = scene;
    this.camera = camera;
    this.fpsKill = fpsKill;
    this.survivorMesh = survivorMesh ?? model?.mesh;
    this.attachRoot = attachRoot ?? model?.root;
    this.fps = entry.fps ?? fps;
    this.events = [...(entry.prop_events ?? [])].sort((a, b) => (a.frame ?? 0) - (b.frame ?? 0));
    this._propPaths = this.events.map((e) => e.file).filter(Boolean);
    this._spawned = [];
    this._next = 0;
    this._hiddenBones = new Set();
    this._ready = this._propPaths.every((p) => isGorePropLoaded(p));
    void scene;
  }

  async prepare() {
    if (this._ready) return;
    await preloadGorePropFiles(this._propPaths);
    this._ready = true;
    if (this._pendingTime != null) this.update(this._pendingTime);
  }

  /** @param {number} killTime seconds on monster kill clip */
  update(killTime) {
    if (!this._ready) {
      this._pendingTime = killTime;
      return;
    }
    const frame = killTime * this.fps;
    while (this._next < this.events.length && (this.events[this._next].frame ?? 0) <= frame + 0.01) {
      this._spawn(this.events[this._next]);
      this._next += 1;
    }
    for (const inst of this._spawned) {
      if (inst.mixer) inst.mixer.update(1 / 60);
      if (inst.releaseFrame != null && frame >= inst.releaseFrame && inst.boneParent) {
        const worldPos = new THREE.Vector3();
        const worldQuat = new THREE.Quaternion();
        const worldScale = new THREE.Vector3();
        inst.root.updateMatrixWorld(true);
        inst.root.matrixWorld.decompose(worldPos, worldQuat, worldScale);
        inst.boneParent.remove(inst.root);
        this.attachRoot.add(inst.root);
        this.attachRoot.updateMatrixWorld(true);
        this.attachRoot.worldToLocal(worldPos);
        inst.root.position.copy(worldPos);
        inst.root.quaternion.copy(worldQuat);
        inst.boneParent = null;
      }
      if (inst.endFrame != null && frame >= inst.endFrame) {
        inst.root.visible = false;
      }
    }
  }

  _spawn(event) {
    if (event.spawn === false && event.event !== 'detach') return;
    const tpl = propTemplates.get(gorePropAssetPath(event.file));
    if (!tpl) return;
    const root = tpl.scene.clone(true);
    const mixer = new THREE.AnimationMixer(root);
    const clip = tpl.animations.find((c) => c.name === event.prop_animation)
      ?? tpl.animations[0];
    if (clip) {
      const action = mixer.clipAction(clip);
      action.reset();
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
    }
    const attach = event.attachment ?? {};
    let boneParent = null;
    if (this.fpsKill && this.camera && (attach.type === 'floor' || event.prop === 'BloodSpray_Burst')) {
      const off = FPS_FLOOR_PROP_OFFSET[event.prop] ?? { x: 0, y: -0.35, z: -0.85 };
      this.camera.add(root);
      root.position.set(off.x, off.y, off.z);
      if (attach.type === 'floor') root.rotation.x = -Math.PI / 2;
      root.rotation.order = 'YXZ';
    } else if (attach.type === 'floor') {
      this.attachRoot.add(root);
      const [lx, ly, lz] = blenderToThree(event.position_world ?? [0, 0, 0]);
      root.position.set(lx, ly, lz);
      root.rotation.x = -Math.PI / 2;
    } else {
      const boneName = attach.bone;
      const rig = attach.type === 'monster' ? this.model.mesh : this.survivorMesh;
      boneParent = findBone(rig, boneName) ?? findBone(this.model.root, boneName);
      if (boneParent) {
        boneParent.add(root);
        const off = event.attachment_offset_world ?? [0, 0, 0];
        const [ox, oy, oz] = blenderToThree(off);
        root.position.set(ox, oy, oz);
      } else {
        this.attachRoot.add(root);
        const [lx, ly, lz] = blenderToThree(event.position_world ?? [0, 0, 0]);
        root.position.set(lx, ly, lz);
      }
    }
    if (event.hide_survivor_bone && !this._hiddenBones.has(event.hide_survivor_bone)) {
      hideSurvivorBone(this.survivorMesh, event.hide_survivor_bone);
      this._hiddenBones.add(event.hide_survivor_bone);
    }
    this._spawned.push({
      root,
      mixer,
      releaseFrame: event.release_frame ?? null,
      boneParent,
      endFrame: event.end_frame ?? null,
    });
  }

  dispose() {
    for (const inst of this._spawned) {
      inst.mixer?.stopAllAction();
      inst.root.removeFromParent();
    }
    this._spawned.length = 0;
    for (const boneName of this._hiddenBones) {
      const bone = findBone(this.survivorMesh, boneName);
      if (bone) {
        bone.scale.set(1, 1, 1);
        bone.traverse((n) => { if (n.isMesh) n.visible = true; });
      }
    }
    this._hiddenBones.clear();
  }
}