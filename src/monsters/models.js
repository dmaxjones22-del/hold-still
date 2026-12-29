// Bodies for the new monsters, built from primitives and posed in code. Each one implements the same small interface
// the game uses for the original: root, update(dt, pose), alignFace(height, blend), putFaceAt(point).
import * as THREE from 'three';
import { skinTexture } from '../textures.js';

const rand = (min, max) => min + Math.random() * (max - min);
const { lerp } = THREE.MathUtils;

class Body {
  constructor() {
    this.root = new THREE.Group();
    this.phase = 0;
    this.time = 0;
    this.current = { speed: 0, reach: 0, jaw: 0, stunned: 0, crouch: 0, listen: 0 };
  }

  material(color, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
  }

  joint(parent, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  attach(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  blend(dt, pose) {
    this.time += dt;
    this.phase += (pose.speed ?? 0) * dt * 2.6;
    const target = { speed: 0, reach: 0, jaw: 0, stunned: 0, crouch: 0, listen: 0, ...pose };
    for (const key of Object.keys(this.current)) this.current[key] = lerp(this.current[key], target[key] ?? 0, 1 - Math.exp(-9 * dt));
  }

  facePosition() {
    this.root.updateMatrixWorld(true);
    return this.face.localToWorld(new THREE.Vector3(0, 0, 0.08));
  }

  putFaceAt(point) {
    this.root.position.add(point.clone().sub(this.facePosition()));
  }

  alignFace(height, blend = 1) {
    const { position } = this.root;
    const target = height === null ? 0 : position.y + height - this.facePosition().y;
    position.y = lerp(position.y, target, blend);
  }
}

/**
 * The Still One: a tall stone figure in a long coat, face hidden behind both hands. Its head is a blank slab.
 * `frozen` (0..1) is set by its brain: watched, it locks rigid; unwatched, it leans into a stride.
 */
export class StillOneModel extends Body {
  constructor() {
    super();
    const stone = new THREE.MeshStandardMaterial({ map: skinTexture(), color: 0x8d8a84, roughness: 0.95, flatShading: true });
    const coat = this.material(0x2a2a2e, { roughness: 0.95 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x030303 });
    this.frozen = 1;

    this.hips = this.joint(this.root, 0, 1.25, 0);
    // Long coat, flaring to the floor.
    this.attach(this.hips, new THREE.CylinderGeometry(0.26, 0.42, 1.3, 7), coat, 0, -0.62, 0);
    this.spine = this.joint(this.hips, 0, 0, 0);
    this.attach(this.spine, new THREE.CylinderGeometry(0.3, 0.25, 0.62, 7), coat, 0, 0.3, 0);
    this.attach(this.spine, new THREE.BoxGeometry(0.62, 0.16, 0.3), coat, 0, 0.6, 0);

    this.neck = this.joint(this.spine, 0, 0.66, 0);
    this.head = this.joint(this.neck, 0, 0.1, 0);
    this.attach(this.head, new THREE.BoxGeometry(0.24, 0.32, 0.24), stone, 0, 0.14, 0);
    // No eyes, no mouth: just a crack down the blank face.
    this.attach(this.head, new THREE.BoxGeometry(0.012, 0.26, 0.02), dark, 0.02, 0.14, 0.122);
    this.face = this.joint(this.head, 0, 0.14, 0.12);

    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.33, 0.56, 0);
      this.attach(shoulder, new THREE.CylinderGeometry(0.07, 0.06, 0.62, 5), coat, 0, -0.31, 0);
      const elbow = this.joint(shoulder, 0, -0.62, 0);
      this.attach(elbow, new THREE.CylinderGeometry(0.06, 0.05, 0.56, 5), coat, 0, -0.28, 0);
      const hand = this.joint(elbow, 0, -0.56, 0);
      const palm = this.attach(hand, new THREE.BoxGeometry(0.13, 0.2, 0.05), stone, 0, -0.09, 0);
      for (let i = 0; i < 4; i++) this.attach(palm, new THREE.BoxGeometry(0.025, 0.12, 0.03), stone, -0.045 + i * 0.03, 0.14, 0);
      return { side, shoulder, elbow, hand };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.12, -0.05, 0);
      this.attach(hip, new THREE.CylinderGeometry(0.07, 0.06, 1.2, 5), coat, 0, -0.6, 0);
      return { side, hip };
    });
  }

  update(dt, pose) {
    this.blend(dt, pose);
    const { speed, reach, stunned } = this.current;
    const moving = Math.min(1, speed / 2.2) * (1 - this.frozen);
    const swing = Math.sin(this.phase);
    const jerk = () => rand(-1, 1) * (0.004 + (1 - this.frozen) * 0.02 + stunned * 0.05);

    this.hips.position.y = 1.25 - Math.abs(swing) * 0.04 * moving;
    // Upright and rigid when watched; hunched forward and reaching when it moves.
    this.spine.rotation.set(lerp(0.02, 0.42, Math.max(moving * 0.6, reach)) + jerk(), swing * 0.05 * moving, jerk());
    this.neck.rotation.set(lerp(0, -0.2, reach), 0, lerp(0.0, 0.25 * Math.sin(this.time * 0.7), this.frozen));

    for (const { side, shoulder, elbow, hand } of this.arms) {
      // Hands over the face, always. Reaching, the arms come forward and the hands open towards you.
      shoulder.rotation.x = lerp(-1.05, -1.45, reach) + swing * 0.08 * moving * side + jerk();
      shoulder.rotation.z = -side * lerp(0.15, 0.05, reach);
      elbow.rotation.x = lerp(-2.5, -0.35, reach);
      elbow.rotation.z = -side * lerp(0.3, 0.05, reach);
      hand.rotation.x = lerp(-0.2, -0.6, reach);
    }
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.45 * moving;
  }
}

/**
 * The Hollow: blind like the original, but hunched on all fours, with a huge ear-frill on each side of a split head.
 */
export class HollowModel extends Body {
  constructor() {
    super();
    const hide = new THREE.MeshStandardMaterial({ map: skinTexture(), color: 0x6b5a52, roughness: 0.7, flatShading: true });
    const wet = new THREE.MeshStandardMaterial({ map: skinTexture(true), color: 0x5a2a28, roughness: 0.45, flatShading: true });
    const dark = new THREE.MeshBasicMaterial({ color: 0x050101 });
    const claw = this.material(0x120d0b);
    this.rear = 0; // how far it has reared up, in radians

    this.hips = this.joint(this.root, 0, 0.78, -0.35);
    this.spine = this.joint(this.hips, 0, 0, 0);
    const torso = this.attach(this.spine, new THREE.SphereGeometry(0.34, 7, 5), hide, 0, 0.05, 0.35);
    torso.scale.set(0.8, 0.75, 1.7);
    // Knobbly spine.
    for (let i = 0; i < 7; i++) this.attach(this.spine, new THREE.ConeGeometry(0.035, 0.14, 4), hide, 0, 0.3 - Math.abs(i - 3) * 0.015, -0.1 + i * 0.16);

    this.neck = this.joint(this.spine, 0, 0.12, 0.85);
    this.head = this.joint(this.neck, 0, 0.02, 0.12);
    // Head split down the middle into two halves that open like a flower.
    this.halves = [-1, 1].map((side) => {
      const half = this.joint(this.head, 0, 0.02, 0);
      const skull = this.attach(half, new THREE.SphereGeometry(0.2, 6, 5, side < 0 ? Math.PI : 0, Math.PI), hide, 0, 0, 0.08);
      skull.scale.set(0.9, 0.8, 1.35);
      this.attach(half, new THREE.SphereGeometry(0.17, 6, 4, side < 0 ? Math.PI : 0, Math.PI), wet, 0, 0, 0.1).scale.set(0.8, 0.7, 1.3);
      // Ear frill: a wide, thin fan.
      const ear = this.attach(half, new THREE.CircleGeometry(0.34, 7, side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, Math.PI), wet, side * 0.12, 0.06, -0.02);
      ear.material = new THREE.MeshStandardMaterial({ map: skinTexture(true), color: 0x6e3330, roughness: 0.5, side: THREE.DoubleSide, flatShading: true });
      ear.rotation.set(0, side * 1.15, side * 0.4);
      ear.scale.set(1, 1.25, 1);
      return { side, half };
    });
    this.attach(this.head, new THREE.SphereGeometry(0.12, 6, 4), dark, 0, 0.0, 0.12);
    this.face = this.joint(this.head, 0, 0.02, 0.3);

    const limb = (parent, length, thick, material) => {
      this.attach(parent, new THREE.CylinderGeometry(thick, thick * 0.7, length, 5), material, 0, -length / 2, 0);
    };
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.26, 0.08, 0.62);
      limb(shoulder, 0.5, 0.06, hide);
      const elbow = this.joint(shoulder, 0, -0.5, 0);
      limb(elbow, 0.42, 0.045, hide);
      const hand = this.joint(elbow, 0, -0.42, 0);
      for (let i = -1; i <= 1; i++) {
        const finger = this.attach(hand, new THREE.ConeGeometry(0.018, 0.22, 4), claw, i * 0.04, -0.1, 0.03);
        finger.rotation.x = Math.PI + 0.5;
      }
      return { side, shoulder, elbow };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.2, 0, -0.05);
      limb(hip, 0.42, 0.075, hide);
      const knee = this.joint(hip, 0, -0.42, 0);
      limb(knee, 0.4, 0.05, hide);
      return { side, hip, knee };
    });
  }

  update(dt, pose) {
    this.blend(dt, pose);
    const { speed, reach, jaw, stunned, listen } = this.current;
    const stride = Math.min(1, speed / 2.6);
    const swing = Math.sin(this.phase * 1.3);
    const twitch = () => rand(-1, 1) * (0.01 + listen * 0.03 + stunned * 0.08);

    this.hips.position.y = 0.78 + Math.abs(swing) * 0.05 * stride - reach * 0.05;
    this.spine.rotation.set(-0.12 + reach * 0.25 + stunned * 0.3 - this.rear, swing * 0.08 * stride, twitch());
    // Listening, the head drops and turns slowly; the ears swivel.
    this.neck.rotation.set(0.1 - listen * 0.25 + stunned * 0.5 + this.rear * 0.8, Math.sin(this.time * 1.3) * 0.5 * listen, twitch() * 2);
    for (const { side, half } of this.halves) half.rotation.y = side * (0.05 + jaw * 0.75 + listen * 0.15);

    for (const { side, shoulder, elbow } of this.arms) {
      const cycle = side * swing;
      shoulder.rotation.x = cycle * 0.55 * stride - reach * 0.9 - stunned * 0.6;
      shoulder.rotation.z = side * 0.15;
      elbow.rotation.x = -0.35 - Math.max(0, -cycle) * 0.5 * stride + reach * 0.6;
    }
    for (const { side, hip, knee } of this.legs) {
      const cycle = -side * swing;
      hip.rotation.x = cycle * 0.5 * stride + 0.35;
      knee.rotation.x = -0.7 - Math.max(0, cycle) * 0.4 * stride;
    }
  }

  /** Too low to meet your eyes on all fours, so it rears up on its hind legs instead of lifting off the floor. */
  alignFace(height, blend = 1) {
    super.alignFace(null, blend);
    const target = height === null ? 0 : THREE.MathUtils.clamp((height - 0.95) / 1.2, 0, 0.7);
    this.rear = lerp(this.rear, target, blend);
  }
}

/**
 * The Crawler: long, low and many-legged, built to fit in a duct. Pale, with a ring of teeth at the front.
 * `vent` (0..1) is set by its brain: in the vents it is hidden under the floor.
 */
export class CrawlerModel extends Body {
  constructor() {
    super();
    const shell = new THREE.MeshStandardMaterial({ map: skinTexture(), color: 0xb9b0a0, roughness: 0.6, flatShading: true });
    const dark = new THREE.MeshBasicMaterial({ color: 0x080202 });
    const tooth = this.material(0xa89a78);
    this.vent = 0;

    this.body = this.joint(this.root, 0, 0.42, 0);
    this.segments = [];
    for (let i = 0; i < 6; i++) {
      const segment = this.joint(this.body, 0, 0, -0.75 + i * 0.3);
      const lump = this.attach(segment, new THREE.SphereGeometry(0.27 - Math.abs(i - 3) * 0.02, 6, 4), shell);
      lump.scale.set(1, 0.62, 0.8);
      this.segments.push(segment);
    }
    this.head = this.joint(this.body, 0, -0.04, 0.95);
    this.attach(this.head, new THREE.SphereGeometry(0.22, 6, 4), shell).scale.set(1, 0.7, 1);
    this.maw = this.joint(this.head, 0, -0.02, 0.16);
    this.attach(this.maw, new THREE.CylinderGeometry(0.15, 0.15, 0.04, 9), dark, 0, 0, 0.03).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const fang = this.attach(this.maw, new THREE.ConeGeometry(0.018, 0.1, 4), tooth, Math.sin(angle) * 0.13, Math.cos(angle) * 0.13, 0.07);
      fang.rotation.x = Math.PI / 2;
      fang.rotateX(-0.5);
      fang.rotation.z = -angle;
    }
    this.face = this.joint(this.head, 0, 0, 0.2);

    this.legs = [];
    for (let pair = 0; pair < 4; pair++) {
      for (const side of [-1, 1]) {
        const hip = this.joint(this.body, side * 0.2, -0.02, -0.6 + pair * 0.38);
        this.attach(hip, new THREE.CylinderGeometry(0.03, 0.022, 0.42, 4), shell, side * 0.2, 0.08, 0).rotation.z = side * -1.2;
        const knee = this.joint(hip, side * 0.38, 0.2, 0);
        this.attach(knee, new THREE.CylinderGeometry(0.022, 0.008, 0.62, 4), shell, 0, -0.3, 0);
        this.legs.push({ side, pair, hip, knee });
      }
    }
  }

  update(dt, pose) {
    this.blend(dt, pose);
    const { speed, reach, jaw, stunned } = this.current;
    const stride = Math.min(1, speed / 3);
    const ripple = this.time * (3 + speed * 2);
    this.body.position.y = 0.42 + Math.sin(ripple) * 0.02 - stunned * 0.15;
    this.segments.forEach((segment, i) => {
      segment.position.y = Math.sin(ripple - i * 0.9) * 0.035 * (0.3 + stride);
      segment.rotation.y = Math.sin(ripple * 0.5 - i * 0.7) * 0.08 * stride;
    });
    // Rears up when it lunges.
    this.head.rotation.x = -reach * 0.7 + Math.sin(this.time * 5) * 0.03;
    this.maw.scale.setScalar(1 + jaw * 0.45 + reach * 0.3);
    for (const { side, pair, hip, knee } of this.legs) {
      const cycle = Math.sin(this.phase * 2.2 + pair * 1.6 + (side > 0 ? Math.PI : 0));
      hip.rotation.y = cycle * 0.35 * stride;
      knee.rotation.z = side * (0.25 + Math.max(0, cycle) * 0.5 * stride) + rand(-1, 1) * stunned * 0.2;
    }
  }

  alignFace(height, blend = 1) {
    super.alignFace(height, blend);
  }
}
