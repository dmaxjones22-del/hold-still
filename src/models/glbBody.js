// GLB mesh with the same hooks the game expects on procedural bodies, plus simple whole-body motion.
import * as THREE from 'three';
import { cloneTemplate, templateFaceY } from './glbCache.js';

const { lerp } = THREE.MathUtils;
const rand = (min, max) => min + Math.random() * (max - min);

export function attachFaceAnchor(root, key) {
  const face = new THREE.Object3D();
  face.position.y = templateFaceY(key);
  face.position.z = 0.12;
  root.add(face);
  return face;
}

export class GlbBody {
  constructor(key, { hover = false, crawler = false } = {}) {
    this.assetKey = key;
    this.hover = hover;
    this.crawler = crawler;
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.root.add(this.rig);
    this.mesh = cloneTemplate(key);
    if (this.mesh) this.rig.add(this.mesh);
    this.face = attachFaceAnchor(this.root, key);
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
  }

  get usesGlb() {
    return Boolean(this.mesh);
  }

  blend(dt, pose) {
    this.time += dt;
    this.phase += (pose.speed ?? 0) * dt * 2.6;
    const target = { speed: 0, reach: 0, jaw: 0, stunned: 0, crouch: 0, listen: 0, ...pose };
    for (const key of Object.keys(this.current)) {
      this.current[key] = lerp(this.current[key], target[key] ?? 0, 1 - Math.exp(-9 * dt));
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
    const { position } = this.root;
    const target = height === null ? 0 : position.y + height - this.facePosition().y;
    position.y = lerp(position.y, target, blend);
    if (height === null) {
      this.rear = lerp(this.rear, 0, blend);
      return;
    }
    const rearTarget = THREE.MathUtils.clamp((height - 1.4) / 1.2, 0, 0.5);
    this.rear = lerp(this.rear, rearTarget, blend);
  }

  update(dt, pose = {}) {
    this.blend(dt, pose);
    const { speed, reach, jaw, stunned, listen, crouch } = this.current;
    const stride = Math.min(1, speed / 2.5);
    const swing = Math.sin(this.phase);
    const twitch = rand(-1, 1) * (0.01 + stunned * 0.04 + listen * 0.02);

    if (this.hover) {
      const base = templateFaceY(this.assetKey) * 0.55;
      this.rig.position.y = base + Math.sin(this.time * 3) * 0.06;
      this.rig.rotation.z = swing * 0.12 * stride;
    } else if (this.crawler) {
      const ripple = this.time * (3 + speed * 2);
      this.rig.position.y = Math.sin(ripple) * 0.03 * stride;
      this.rig.rotation.y = this.headTwist * 0.35;
      this.rig.rotation.z = Math.sin(ripple * 0.7) * 0.06 * stride;
    } else {
      const frozen = this.frozen ?? 0;
      const bob = Math.abs(swing) * 0.04 * stride * (1 - frozen * 0.85);
      this.rig.position.y = -bob - reach * 0.06 - crouch * 0.1;
      this.rig.rotation.x = (0.08 + reach * 0.35 + stunned * 0.25 + this.rear * 0.2) + twitch * 0.4;
      this.rig.rotation.z = swing * 0.06 * stride + twitch * 0.3;
      this.rig.rotation.y += this.headTwist * 0.25;
    }

    const grin = pose.grin ?? this.grin ?? 0;
    const scale = 1 + grin * 0.35;
    if (grin > 0.01) this.rig.scale.set(1 + grin * 0.15, 1, scale);

    const glow = pose.glow ?? this.glow ?? 0;
    if (glow > 0.01 && this.mesh) {
      this.mesh.traverse((node) => {
        if (!node.isMesh || !node.material?.emissive) return;
        node.material.emissive.setRGB(0.35, 0.32, 0.22);
        node.material.emissiveIntensity = glow * 0.8;
      });
    }
  }
}