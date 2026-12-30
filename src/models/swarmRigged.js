// Eighteen rigged swarm-bug instances sharing one template.
import * as THREE from 'three';
import { cloneInstance, hasTemplate } from './glbCache.js';

const BUG_COUNT = 18;
/** Rig origin is body centre; feet sit ~0.097 m below. */
const BODY_CENTRE_OFFSET = 0.097;

function playBugClip(bug, name, { once = false, speed = 1 } = {}) {
  const action = bug.actions?.[name]
    ?? Object.values(bug.actions ?? {}).find((a) => a._clip?.name === name);
  if (!action) return;
  if (bug._clip === name && !once) {
    action.timeScale = speed;
    return;
  }
  const prev = bug._current;
  action.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  action.clampWhenFinished = once;
  action.timeScale = speed;
  if (prev && prev !== action) action.crossFadeFrom(prev, 0.15, false);
  else action.fadeIn(0.12);
  action.play();
  bug._current = action;
  bug._clip = name;
}

export function resolveSwarmBugClip(threat) {
  if ((threat.frenzyFor ?? 0) > 0 || threat.state === 'frenzy') return { name: 'frenzy' };
  if ((threat.stunFor ?? 0) > 0 || threat.state === 'stunned') return { name: 'stunned' };
  if (threat._playScatter) return { name: 'scatter', once: true };
  return { name: 'flutter', speed: 0.9 + (threat._bugRate ?? 1) * 0.1 };
}

export class SwarmRiggedModel {
  constructor() {
    if (!hasTemplate('swarm-bug')) throw new Error('GLB not loaded: swarm-bug');
    this.root = new THREE.Group();
    this.bugs = [];
    this.time = 0;
    this.boil = 0.4;
    for (let i = 0; i < BUG_COUNT; i++) {
      const inst = cloneInstance('swarm-bug');
      if (!inst?.root) continue;
      const anchor = new THREE.Group();
      anchor.add(inst.root);
      const rate = 0.9 + Math.random() * 0.2;
      const phase = Math.random() * Math.PI * 2;
      anchor.userData.index = i;
      this.root.add(anchor);
      const bug = {
        anchor, mixer: inst.mixer, actions: inst.actions, phase, rate,
        _clip: null, _current: null,
      };
      playBugClip(bug, 'flutter', { speed: rate });
      if (inst.mixer) {
        inst.mixer.setTime(phase);
        inst.mixer.update(0);
      }
      inst.root.updateMatrixWorld(true);
      this.bugs.push(bug);
    }
    if (!this.bugs.length) throw new Error('GLB clone failed: swarm-bug');
    this.face = this.bugs[0].anchor;
  }

  get usesGlb() {
    return this.bugs.length > 0;
  }

  facePosition() {
    this.root.updateMatrixWorld(true);
    return this.face.getWorldPosition(new THREE.Vector3());
  }

  putFaceAt(point) {
    this.root.position.add(point.clone().sub(this.facePosition()));
  }

  alignFace(height, blend = 1) {
    const { position } = this.root;
    const target = height === null ? 0 : position.y + height - this.facePosition().y;
    position.y = THREE.MathUtils.lerp(position.y, target, blend);
  }

  update(dt, pose = {}) {
    this.time += dt;
    const threat = pose.threat ?? this._animThreat;
    const boil = pose.swarm ? (threat?.state === 'boil' ? 1 : 0.4) : 0.3;
    this.boil = boil;
    const clip = threat ? resolveSwarmBugClip(threat) : { name: 'flutter' };
    if (threat?._playScatter && clip.once) threat._playScatter = false;

    for (const bug of this.bugs) {
      const i = bug.anchor.userData.index;
      const boilScale = 0.4 + boil * 0.4;
      const yBase = 0.6 + ((i % 5) * 0.18) + Math.sin(this.time * 5 + i) * 0.1;
      bug.anchor.position.x = Math.sin(this.time * 4 + i) * boilScale;
      bug.anchor.position.z = Math.cos(this.time * 3.2 + i * 0.7) * boilScale;
      bug.anchor.position.y = yBase + BODY_CENTRE_OFFSET;
      if (threat) threat._bugRate = bug.rate;
      bug.mixer?.update(dt);
      playBugClip(bug, clip.name, { once: clip.once, speed: clip.speed ?? bug.rate });
    }
  }
}