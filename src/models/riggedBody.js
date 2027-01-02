// Skinned GLB bodies with per-instance AnimationMixer and clip crossfades.
import * as THREE from 'three';
import { resolveMonsterClip } from './animClips.js';
import { cloneInstance, hasTemplate, setKillMeshVisible, templateFaceY } from './glbCache.js';
import { attachFaceAnchor } from './glbBody.js';
import { bodyMinY, clampGoreAboveFloor } from './floorClamp.js';
import {
  applyActionTime, clipNameOf, dequantiseClipTime, threatClipCatalog,
} from '../net/animSync.js';

const _camPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _boneY = new THREE.Vector3();
const _boneZ = new THREE.Vector3();
const _boneQuat = new THREE.Quaternion();

const CROSSFADE = 0.2;
const CLIP_ALIASES = {
  stunned: ['stunned', 'stun'],
  snared: ['snared', 'snare'],
  frenzy: ['frenzy', 'salt'],
  idle: ['idle', 'Idle'],
  walk: ['walk', 'Walk'],
  run: ['run', 'Run'],
  attack: ['attack', 'Attack'],
  kill: ['kill', 'Kill'],
};

function pickClip(actions, name) {
  if (!actions || !name) return null;
  if (actions[name]) return actions[name];
  const aliases = CLIP_ALIASES[name] ?? [name];
  for (const key of aliases) {
    if (actions[key]) return actions[key];
  }
  const lower = name.toLowerCase();
  for (const [key, action] of Object.entries(actions)) {
    if (key.toLowerCase() === lower || key.toLowerCase().includes(lower)) return action;
  }
  const fallbacks = ['Idle', 'idle', 'Walk', 'walk', 'Run', 'run', 'pose_hold', 'hover', 'idle_peek', 'Hover'];
  for (const fb of fallbacks) {
    if (actions[fb]) return actions[fb];
  }
  return Object.values(actions)[0] ?? null;
}

export class RiggedBody {
  constructor(key, {
    kind = key,
    hover = false,
    crawler = false,
    options = {},
  } = {}) {
    this.assetKey = key;
    this.kind = kind;
    this.hover = hover;
    this.crawler = crawler;
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.root.add(this.rig);

    if (!hasTemplate(key)) throw new Error(`GLB not loaded: ${key}`);
    const inst = cloneInstance(key);
    if (!inst?.root) throw new Error(`GLB clone failed: ${key}`);

    this.mesh = inst.root;
    this.rig.add(this.mesh);
    this._face = attachFaceAnchor(this.root, key);
    this.mixer = inst.mixer;
    this.actions = inst.actions ?? {};
    this.usesAnimated = Boolean(inst.animated);
    this._eyelids = inst.root.userData._eyelids ?? null;
    this._gore = inst.root.userData._gore ?? null;
    this._playerCamera = inst.root.userData._playerCamera ?? null;
    this._current = null;
    this._onceClip = null;
    this._requestedClipName = null;
    this._faceOffset = 0;
    this.phase = 0;
    this.time = 0;
    this.current = { speed: 0, reach: 0, jaw: 0, stunned: 0, crouch: 0, listen: 0 };
    this.vent = 0;
    this.headTwist = 0;
    this.frozen = 1;
    this.grin = 0;
    this.glow = 0;
    this.rear = 0;
    this.limp = 0;
    this.surface = 'floor';
    this._frozenPose = Math.floor(Math.random() * 3);
    const idleName = inst.animated && this.actions.Idle ? 'Idle' : 'idle';
    this.playClip(idleName, { fade: 0 });
    this.mixer?.update(0);
    this.mesh?.updateMatrixWorld?.(true);
    void options;
  }

  get usesGlb() {
    return Boolean(this.mesh);
  }

  setKillView(show, goreOn = false) {
    if (this.mesh) setKillMeshVisible(this.mesh, show, goreOn);
  }

  applyKillCamera(camera) {
    const bone = this._playerCamera;
    if (!bone?.updateMatrixWorld) return false;
    bone.updateMatrixWorld(true);
    bone.getWorldPosition(_camPos);
    bone.getWorldQuaternion(_boneQuat);
    _boneY.set(0, 1, 0).applyQuaternion(_boneQuat);
    _boneZ.set(0, 0, 1).applyQuaternion(_boneQuat);
    camera.position.copy(_camPos);
    camera.up.copy(_boneZ);
    _lookTarget.copy(_camPos).add(_boneY);
    camera.lookAt(_lookTarget);
    return true;
  }

  killClipFinished() {
    const act = this._current;
    if (!act) return false;
    const once = this._onceClip || act.loop === THREE.LoopOnce;
    if (!once) return false;
    const dur = act.getClip()?.duration ?? 0;
    if (dur <= 0) return !act.isRunning() && act.time > 0;
    if (act.time >= dur - 0.05) return true;
    // LoopOnce + clampWhenFinished pauses and may drop the mixer slot before time
    // sits in the 50ms finish window; still count it if we got through most of the clip.
    return !act.isRunning() && act.time > dur * 0.5;
  }

  playClip(name, { once = false, speed = 1, fade = CROSSFADE, mirror = false, restart = true } = {}) {
    const action = pickClip(this.actions, name);
    if (!action) return;
    const prev = this._current;
    if (!restart && prev === action && this._current) {
      action.timeScale = speed;
      this._requestedClipName = name;
      return;
    }
    action.reset();
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = once;
    action.timeScale = speed;
    action.enabled = true;
    if (mirror) action._clipEffective = action;
    this._mirror = mirror ? -1 : 1;
    if (prev && prev !== action && fade > 0) {
      action.crossFadeFrom(prev, fade, false);
    } else {
      action.fadeIn(fade > 0 ? fade : 0.01);
    }
    action.play();
    this._current = action;
    this._lastClipName = action.getClip()?.name ?? name;
    this._requestedClipName = name;
    this._onceClip = once ? name : null;
  }

  blend(dt, pose) {
    this.time += dt;
    this.phase += (pose.speed ?? 0) * dt * 2.6;
    const target = { speed: 0, reach: 0, jaw: 0, stunned: 0, crouch: 0, listen: 0, ...pose };
    for (const key of Object.keys(this.current)) {
      this.current[key] = THREE.MathUtils.lerp(this.current[key], target[key] ?? 0, 1 - Math.exp(-9 * dt));
    }
    if (pose.frozen != null) this.frozen = pose.frozen;
    if (pose.grin != null) this.grin = pose.grin;
    if (pose.glow != null) this.glow = pose.glow;
    if (pose.rear != null) this.rear = pose.rear;
    if (pose.limp != null) this.limp = pose.limp;
  }

  facePosition() {
    this.root.updateMatrixWorld(true);
    return this.face.getWorldPosition(new THREE.Vector3());
  }

  putFaceAt(point) {
    this.root.position.add(point.clone().sub(this.facePosition()));
  }

  alignFace(height, blend = 1) {
    // Keep monsters standing on the floor: never sink root.position.y below its floor base,
    // and never clobber world Y on non-monsterLift threats (wildcards/extraMains).
    if (height === null) {
      this._faceOffset = THREE.MathUtils.lerp(this._faceOffset ?? 0, 0, blend);
      return;
    }
    const delta = height - this.facePosition().y;
    // Only allow slight upward alignment; never sink feet underground.
    const target = Math.max(0, Math.min(0.35, (this._faceOffset ?? 0) + delta));
    this._faceOffset = THREE.MathUtils.lerp(this._faceOffset ?? 0, target, blend);
  }

  leaveKillClip() {
    this._onceClip = null;
    this._lastClipName = null;
    this._requestedClipName = null;
  }

  applyNetworkClip(threat, dt = 0) {
    if (!threat || !Number.isInteger(threat._netClipI)) return false;
    const name = clipNameOf(threatClipCatalog(this), threat._netClipI);
    if (!name) return false;
    const once = threat._netClipO === 1 || !!threat._playKill;
    if (this._lastClipName !== name) {
      this.playClip(name, { once, speed: 1, restart: true });
    }
    if (!Number.isFinite(threat._netClipSec)) {
      threat._netClipSec = dequantiseClipTime(threat._netClipT ?? 0);
    } else if (!once && dt > 0) {
      threat._netClipSec += dt;
    }
    applyActionTime(this._current, threat._netClipSec, { loop: !once, baseRate: 1 });
    return true;
  }

  syncAnimation(threat, pose = {}, dt = 0) {
    if (!threat) return;
    if (this.applyNetworkClip(threat, dt)) return;
    // Stay on the kill even after LoopOnce stops running. Otherwise the next
    // resolve + playClip restarts the clip from 0 and killClipFinished never trips.
    if (threat._playKill && threat._killClipName) return;
    if (this._onceClip === 'kill' && this._current?.isRunning?.()) return;
    if (this._onceClip === 'reveal_shriek' && this._current?.isRunning?.()) return;
    if (['banished', 'dissolve', 'overload'].includes(this._onceClip) && this._current?.isRunning?.()) return;
    const clip = resolveMonsterClip(this.kind, threat);
    const mirror = this.kind === 'grinner' && (clip.name === 'recoil' || clip.name === 'Eyes open');
    if ([ 'stunned', 'snared', 'frenzy', 'Stunned' ].includes(clip.name)) {
      this._onceClip = null;
    }
    if (this._lastClipName !== clip.name && this._requestedClipName !== clip.name) {
      this.playClip(clip.name, { once: clip.once, speed: clip.speed ?? 1, mirror, restart: false });
      if (clip.once && clip.name === 'reveal_shriek') threat._playReveal = false;
      if (clip.once && clip.name === 'lock') threat._playLock = false;
      if (clip.once && clip.name === 'overload') threat._playOverload = false;
      if (clip.once && clip.name === 'detach') threat._playDetach = false;
    } else if (clip.speed != null && this._current) {
      this._current.timeScale = clip.speed;
    }
    if (this.kind === 'still' && (threat.frozen ?? 0) > 0.5) {
      threat._frozenPose = this._frozenPose;
    }
    void pose;
  }

  get face() {
    return this._face;
  }

  update(dt, pose = {}) {
    const threat = pose.threat ?? this._animThreat;
    if (threat) this.syncAnimation(threat, pose, dt);
    this.blend(dt, pose);
    this.mixer?.update(dt);

    const { speed, stunned, listen } = this.current;
    const stride = Math.min(1, speed / 2.5);
    const swing = Math.sin(this.phase);
    if (this.hover) {
      const base = templateFaceY(this.assetKey) * 0.55;
      this.rig.position.y = base + Math.sin(this.time * 3) * 0.06;
    } else if (this.crawler) {
      this.rig.position.y = 0;
      this.rig.rotation.y = this.headTwist * 0.35;
    } else {
      const frozen = this.frozen ?? 0;
      const bob = this.usesAnimated ? 0 : Math.abs(swing) * 0.03 * stride * (1 - frozen * 0.85);
      this.rig.position.y = bob + (this._faceOffset ?? 0);
      this.rig.rotation.x = (stunned * 0.15 + listen * 0.05);
    }
    if (this._mirror && this._mirror < 0) this.rig.scale.x = -1;
    else this.rig.scale.x = 1;

    const glow = pose.glow ?? this.glow ?? 0;
    if (glow > 0.01 && this.mesh) {
      this.mesh.traverse((node) => {
        if (!node.isMesh || !node.material?.emissive) return;
        node.material.emissive.setRGB(0.35, 0.32, 0.22);
        node.material.emissiveIntensity = glow * 0.8;
      });
    }
    if (this.mesh) {
      this.root.updateMatrixWorld(true);
      const floorY = this.root.getWorldPosition(_boneY).y;
      clampGoreAboveFloor(this.mesh, floorY + 0.02);
      // Keep grounded monsters' feet on or above the floor (handles GLB foot offsets and clip dips).
      const skipFloorClamp = this.hover
        || threat?._playKill
        || (this.crawler && threat?.surface === 'ceiling')
        || this.assetKey === 'rot'
        || this.assetKey === 'gashadokuro'
        || this.assetKey === 'krasue'
        || this.assetKey === 'moth'
        || this.assetKey === 'wraith'
        || this.assetKey === 'banshee'
        || this.assetKey === 'hush'
        || this.assetKey === 'swarm'
        || this.assetKey === 'hungryghost'
        || this.assetKey === 'llorona'
        || this.assetKey === 'llorona-angry';
      if (!skipFloorClamp) {
        const min = bodyMinY(this.mesh);
        if (Number.isFinite(min) && min < floorY) {
          this.rig.position.y += floorY - min;
          this.root.updateMatrixWorld(true);
        }
      }
    }
  }
}