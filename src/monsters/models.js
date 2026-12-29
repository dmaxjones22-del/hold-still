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
/**
 * The Hollow: too-tall emaciated silhouette, hollowed chest cavity, long fingers, jerky stop-motion joints.
 * Wet/glinting skin catches the flashlight; idle hunches, hunt reaches, charge lunges.
 */
export class HollowModel extends Body {
  constructor() {
    super();
    const hide = new THREE.MeshStandardMaterial({
      map: skinTexture(), color: 0x4a3a36, roughness: 0.55, metalness: 0.12, flatShading: true,
    });
    const wet = new THREE.MeshStandardMaterial({
      map: skinTexture(true), color: 0x2a1214, roughness: 0.22, metalness: 0.35, flatShading: true,
    });
    const cavity = new THREE.MeshStandardMaterial({
      color: 0x080101, roughness: 0.35, metalness: 0.5, emissive: 0x1a0505, emissiveIntensity: 0.25, flatShading: true,
    });
    const claw = this.material(0x0c0807, { roughness: 0.4, metalness: 0.2 });
    this.rear = 0;
    this.current.listen = 0;

    // Too tall: hips sit high; limbs hang long.
    this.hips = this.joint(this.root, 0, 1.55, 0);
    this.spine = this.joint(this.hips, 0, 0.02, 0);
    const ribs = this.attach(this.spine, new THREE.CylinderGeometry(0.11, 0.16, 0.95, 6), hide, 0, 0.48, 0);
    ribs.scale.set(0.85, 1, 0.7);
    // Hollowed chest cavity — dark wet hole the flashlight glints into.
    const hole = this.attach(this.spine, new THREE.SphereGeometry(0.14, 6, 5), cavity, 0, 0.55, 0.12);
    hole.scale.set(1.1, 1.35, 0.55);
    this.attach(this.spine, new THREE.SphereGeometry(0.09, 5, 4), wet, 0, 0.55, 0.08).scale.set(0.9, 1.1, 0.4);
    for (let i = 0; i < 8; i++) {
      const bump = this.attach(this.spine, new THREE.ConeGeometry(0.028, 0.09, 4), hide, 0, 0.12 + i * 0.1, -0.09);
      bump.rotation.x = -Math.PI / 2;
    }

    this.neck = this.joint(this.spine, 0, 1.0, -0.02);
    this.head = this.joint(this.neck, 0, 0.12, 0.04);
    const skull = this.attach(this.head, new THREE.SphereGeometry(0.15, 6, 5), hide, 0, 0.08, 0.02);
    skull.scale.set(0.75, 1.15, 0.95);
    // Face cavity instead of eyes.
    this.attach(this.head, new THREE.SphereGeometry(0.08, 5, 4), cavity, 0, 0.1, 0.1).scale.set(1.2, 0.9, 0.5);
    this.attach(this.head, new THREE.SphereGeometry(0.05, 4, 3), wet, 0, 0.08, 0.12);
    this.jaw = this.joint(this.head, 0, 0.02, 0.06);
    this.attach(this.jaw, new THREE.BoxGeometry(0.12, 0.04, 0.1), hide, 0, -0.04, 0.04);
    this.face = this.joint(this.head, 0, 0.12, 0.14);

    const bone = (parent, length, thick, material) => {
      this.attach(parent, new THREE.CylinderGeometry(thick, thick * 0.55, length, 5), material, 0, -length / 2, 0);
    };
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.2, 0.88, 0);
      bone(shoulder, 0.72, 0.045, hide);
      const elbow = this.joint(shoulder, 0, -0.72, 0);
      bone(elbow, 0.78, 0.035, wet);
      const hand = this.joint(elbow, 0, -0.78, 0);
      const fingers = [-1.5, -0.5, 0.5, 1.5].map((offset) => {
        const finger = this.joint(hand, offset * 0.028, -0.02, 0);
        bone(finger, 0.28, 0.012, claw);
        const tip = this.joint(finger, 0, -0.28, 0);
        bone(tip, 0.22, 0.008, claw);
        finger.rotation.z = offset * 0.12;
        return { finger, tip };
      });
      return { side, shoulder, elbow, hand, fingers };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.1, -0.02, 0);
      bone(hip, 0.85, 0.055, hide);
      const knee = this.joint(hip, 0, -0.85, 0);
      bone(knee, 0.8, 0.04, wet);
      const foot = this.joint(knee, 0, -0.8, 0);
      this.attach(foot, new THREE.BoxGeometry(0.08, 0.04, 0.22), claw, 0, -0.02, 0.06);
      return { side, hip, knee, foot };
    });
  }

  update(dt, pose) {
    this.blend(dt, pose);
    const { speed, reach, jaw, stunned, listen } = this.current;
    const stride = Math.min(1, speed / 2.4);
    const swing = Math.sin(this.phase * 1.1);
    // Jerky unnatural joints: occasional snaps.
    const jerk = Math.random() < 0.08 ? rand(-0.25, 0.25) : 0;
    const twitch = () => rand(-1, 1) * (0.02 + listen * 0.04 + stunned * 0.12) + jerk * 0.15;

    this.hips.position.y = 1.55 - Math.abs(swing) * 0.06 * stride - reach * 0.12 - stunned * 0.08;
    // Idle hunch; hunt rears and reaches; charge lunges forward.
    const hunch = 0.35 + listen * 0.25 + stunned * 0.4;
    this.spine.rotation.set(hunch - reach * 0.55 - this.rear * 0.3, swing * 0.12 * stride + twitch(), twitch());
    this.neck.rotation.set(-hunch * 0.4 + stunned * 0.6 + listen * 0.3, Math.sin(this.time * 0.9) * 0.4 * listen, twitch() * 2);
    this.head.rotation.x = -0.15 - jaw * 0.35 + reach * 0.2;
    this.jaw.rotation.x = 0.15 + jaw * 0.9;

    for (const { side, shoulder, elbow, hand, fingers } of this.arms) {
      const cycle = side * swing;
      shoulder.rotation.x = lerp(-0.4 + cycle * 0.35 * stride, -1.6, reach) + stunned * -0.5 + twitch();
      shoulder.rotation.z = side * (0.35 + listen * 0.2);
      elbow.rotation.x = lerp(-0.15, -0.85, reach) - Math.max(0, -cycle) * 0.4 * stride + twitch();
      hand.rotation.x = lerp(0.1, 0.5, reach);
      fingers.forEach(({ finger, tip }, i) => {
        finger.rotation.x = -0.4 - reach * 0.5 - i * 0.05 + twitch();
        tip.rotation.x = -0.5 - reach * 0.4;
      });
    }
    for (const { side, hip, knee, foot } of this.legs) {
      const cycle = side * swing;
      hip.rotation.x = cycle * 0.55 * stride - 0.2 - reach * 0.15 + twitch() * 0.5;
      knee.rotation.x = 0.25 + Math.max(0, -cycle) * 0.9 * stride + listen * 0.3;
      foot.rotation.x = -hip.rotation.x - knee.rotation.x * 0.5;
    }
  }

  alignFace(height, blend = 1) {
    super.alignFace(height, blend);
    const target = height === null ? 0 : THREE.MathUtils.clamp((height - 1.4) / 1.2, 0, 0.5);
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

function blockHumanoid(self, cloth = 0x3a3f46, skin = 0xb8a990) {
  const hips = self.joint(self.root, 0, 0.9, 0);
  self.attach(hips, new THREE.BoxGeometry(0.4, 0.22, 0.22), self.material(cloth), 0, 0, 0);
  self.spine = self.joint(hips, 0, 0.2, 0);
  self.attach(self.spine, new THREE.BoxGeometry(0.42, 0.55, 0.24), self.material(cloth), 0, 0.28, 0);
  self.neck = self.joint(self.spine, 0, 0.58, 0);
  self.head = self.joint(self.neck, 0, 0.08, 0);
  self.attach(self.head, new THREE.BoxGeometry(0.28, 0.3, 0.28), self.material(skin));
  self.face = self.joint(self.head, 0, 0.05, 0.14);
  self.legs = [-1, 1].map((side) => {
    const hip = self.joint(hips, side * 0.12, -0.05, 0);
    self.attach(hip, new THREE.BoxGeometry(0.14, 0.7, 0.16), self.material(0x1a1612), 0, -0.35, 0);
    return { side, hip };
  });
  self.arms = [-1, 1].map((side) => {
    const shoulder = self.joint(self.spine, side * 0.28, 0.45, 0);
    self.attach(shoulder, new THREE.BoxGeometry(0.12, 0.5, 0.12), self.material(skin), 0, -0.25, 0);
    return { side, shoulder };
  });
  return hips;
}

function makeNameSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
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

/** Mimic: survivor-like blocks, limp, flickering name, no flashlight. */
export class MimicModel extends Body {
  constructor() {
    super();
    this.limp = 1;
    this.hasLight = false;
    this.hips = blockHumanoid(this);
    this.label = makeNameSprite('Survivor');
    this.root.add(this.label);
    this._flicker = 0;
  }
  setDisguise({ name }) {
    this.root.remove(this.label);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.label = makeNameSprite(name);
    this.root.add(this.label);
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const { speed, reach, stunned } = this.current;
    const limp = this.limp ? 0.7 : 1;
    const swing = Math.sin(this.phase * limp);
    this.hips.position.y = 0.9 + Math.abs(swing) * 0.03;
    this.spine.rotation.set(0.05 + reach * 0.2, swing * 0.08, 0);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.45 * Math.min(1, speed / 2) * (side < 0 ? limp : 1);
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -side * swing * 0.3;
    this._flicker -= dt;
    if (this._flicker <= 0) {
      this._flicker = 0.2 + Math.random() * 0.8;
      this.label.visible = Math.random() > 0.25;
    }
    this.head.rotation.x = stunned * 0.4;
  }
}

/** Hunger: dark wet tendrils / patches. */
export class HungerModel extends Body {
  constructor() {
    super();
    const wet = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.25, metalness: 0.35, flatShading: true });
    const dark = new THREE.MeshBasicMaterial({ color: 0x050403 });
    this.hips = this.joint(this.root, 0, 0.05, 0);
    this.face = this.joint(this.hips, 0, 0.2, 0);
    this.tendrils = [];
    for (let i = 0; i < 7; i++) {
      const t = this.joint(this.hips, rand(-0.4, 0.4), 0, rand(-0.4, 0.4));
      const mesh = this.attach(t, new THREE.SphereGeometry(0.18, 5, 4), i % 2 ? wet : dark);
      mesh.scale.set(1.2, 0.35, 1);
      this.tendrils.push(t);
    }
  }
  update(dt, pose) {
    this.blend(dt, { ...pose, speed: pose.speed ?? 0 });
    const pulse = pose.pulse ?? 0.5;
    const coverage = pose.coverage ?? 0.1;
    const dormant = pose.dormant ?? 0;
    this.root.scale.setScalar(0.7 + coverage * 2.2);
    this.tendrils.forEach((t, i) => {
      t.position.y = Math.sin(this.time * (1.5 + pulse) + i) * 0.04 * (1 - dormant * 0.7);
      t.rotation.y = this.time * 0.3 + i;
    });
  }
}
export const RotModel = HungerModel;

export class TallyModel extends Body {
  constructor() {
    super();
    const bone = this.material(0x9a8f82);
    this.hips = this.joint(this.root, 0, 1.6, 0);
    this.spine = this.joint(this.hips, 0, 0, 0);
    this.chest = this.attach(this.spine, new THREE.SphereGeometry(0.22, 6, 5), bone, 0, 0.55, 0.05);
    this.chest.scale.set(0.7, 1.2, 0.55);
    for (let i = 0; i < 6; i++) this.attach(this.spine, new THREE.TorusGeometry(0.12 + i * 0.01, 0.012, 4, 8, Math.PI), bone, 0, 0.35 + i * 0.08, 0.02).rotation.y = Math.PI / 2;
    this.neck = this.joint(this.spine, 0, 1.05, 0);
    this.head = this.joint(this.neck, 0, 0.1, 0);
    this.attach(this.head, new THREE.SphereGeometry(0.12, 5, 4), bone);
    this.face = this.joint(this.head, 0, 0.05, 0.1);
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.18, 0.9, 0);
      this.attach(shoulder, new THREE.CylinderGeometry(0.03, 0.02, 0.9, 4), bone, 0, -0.45, 0);
      return { side, shoulder };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.1, 0, 0);
      this.attach(hip, new THREE.CylinderGeometry(0.04, 0.03, 1.0, 4), bone, 0, -0.5, 0);
      return { side, hip };
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const breath = 1 + Math.sin(this.time * 2.2) * 0.08;
    this.chest.scale.x = 0.7 * breath;
    this.chest.scale.z = 0.55 * breath;
    const swing = Math.sin(this.phase);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.4 * Math.min(1, this.current.speed / 2);
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -side * swing * 0.35;
  }
}

export class HostessModel extends Body {
  constructor() {
    super();
    const dress = this.material(0x2a2228);
    const skin = this.material(0xc4b5a5);
    this.hips = this.joint(this.root, 0, 1.0, 0);
    this.attach(this.hips, new THREE.CylinderGeometry(0.35, 0.55, 1.1, 7), dress, 0, -0.4, 0);
    this.spine = this.joint(this.hips, 0, 0.15, 0);
    this.attach(this.spine, new THREE.CylinderGeometry(0.22, 0.2, 0.5, 6), dress, 0, 0.3, 0);
    this.neck = this.joint(this.spine, 0, 0.55, 0);
    this.head = this.joint(this.neck, 0, 0.12, 0);
    this.attach(this.head, new THREE.SphereGeometry(0.16, 6, 5), skin);
    this.attach(this.head, new THREE.BoxGeometry(0.18, 0.04, 0.06), new THREE.MeshBasicMaterial({ color: 0x050101 }), 0, -0.02, 0.12);
    this.face = this.joint(this.head, 0, 0.02, 0.14);
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.24, 0.4, 0);
      this.attach(shoulder, new THREE.CylinderGeometry(0.04, 0.03, 0.65, 5), skin, 0, -0.32, 0);
      return { side, shoulder };
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const swing = Math.sin(this.phase);
    this.spine.rotation.set(0.1, swing * 0.05, 0);
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -0.2 - side * swing * 0.2 + (pose.reach ?? 0) * -0.8;
  }
}

export class MothModel extends Body {
  constructor() {
    super();
    const pale = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.7, flatShading: true, side: THREE.DoubleSide });
    this.hips = this.joint(this.root, 0, 1.1, 0);
    this.spine = this.joint(this.hips, 0, 0, 0);
    this.attach(this.spine, new THREE.CylinderGeometry(0.12, 0.16, 0.9, 6), pale, 0, 0.4, 0);
    this.neck = this.joint(this.spine, 0, 0.9, 0);
    this.head = this.joint(this.neck, 0, 0.1, 0);
    this.attach(this.head, new THREE.SphereGeometry(0.14, 6, 5), pale);
    this.face = this.joint(this.head, 0, 0, 0.12);
    this.wings = [-1, 1].map((side) => {
      const wing = this.joint(this.spine, side * 0.05, 0.5, -0.05);
      const mesh = this.attach(wing, new THREE.CircleGeometry(0.55, 7), pale, side * 0.35, 0, 0);
      mesh.rotation.y = side * 0.9;
      return { side, wing };
    });
    const pts = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 24 }, () => new THREE.Vector3(rand(-0.6, 0.6), rand(0.2, 1.6), rand(-0.6, 0.6))));
    this.dust = new THREE.Points(pts, new THREE.PointsMaterial({ color: 0xcfc6b4, size: 0.04, transparent: true, opacity: 0.55 }));
    this.root.add(this.dust);
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const flap = Math.sin(this.time * 14) * 0.35;
    for (const { side, wing } of this.wings) wing.rotation.z = side * (0.4 + flap);
    this.dust.rotation.y += dt * 0.4;
    this.hips.position.y = 1.1 + Math.sin(this.time * 3) * 0.05;
  }
}

export class EchoModel extends Body {
  constructor() {
    super();
    this.glitch = 0;
    this.hips = blockHumanoid(this, 0x12141a, 0x2a2e38);
    this.root.traverse((obj) => {
      if (obj.isMesh) {
        obj.material = obj.material.clone();
        obj.material.transparent = true;
        obj.material.opacity = 0.55;
        obj.material.color?.setHex?.(0x151820);
      }
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    this.glitch = pose.glitch ?? this.glitch;
    const swing = Math.sin(this.phase);
    this.hips.position.y = 0.9 + (Math.random() < this.glitch * 0.2 ? rand(-0.08, 0.08) : 0);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.5 * Math.min(1, this.current.speed / 2);
    if (Math.random() < this.glitch * 0.1) this.spine.position.x = rand(-0.05, 0.05);
    else this.spine.position.x *= 0.8;
  }
}

export class CollectorModel extends Body {
  constructor() {
    super();
    const hide = this.material(0x3a342e);
    const claw = this.material(0x120e0c);
    this.hips = this.joint(this.root, 0, 0.85, 0);
    this.spine = this.joint(this.hips, 0, 0, 0);
    this.attach(this.spine, new THREE.SphereGeometry(0.28, 6, 5), hide, 0, 0.35, 0.1).scale.set(1, 1.1, 1.3);
    this.attach(this.spine, new THREE.SphereGeometry(0.22, 5, 4), hide, 0, 0.2, -0.25); // sack
    this.neck = this.joint(this.spine, 0, 0.65, 0.15);
    this.head = this.joint(this.neck, 0, 0.08, 0);
    this.attach(this.head, new THREE.SphereGeometry(0.14, 5, 4), hide);
    this.face = this.joint(this.head, 0, 0, 0.12);
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.28, 0.5, 0.1);
      this.attach(shoulder, new THREE.CylinderGeometry(0.05, 0.03, 0.55, 4), hide, 0, -0.28, 0);
      const hand = this.joint(shoulder, 0, -0.55, 0);
      for (let i = -1; i <= 1; i++) {
        const f = this.attach(hand, new THREE.CylinderGeometry(0.012, 0.006, 0.32, 3), claw, i * 0.04, -0.15, 0.05);
        f.rotation.x = 0.6;
      }
      return { side, shoulder };
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const swing = Math.sin(this.phase);
    this.spine.rotation.set(0.4 + (pose.reach ?? 0) * 0.3, swing * 0.1, 0);
    for (const { side, shoulder } of this.arms) {
      shoulder.rotation.x = -0.5 + side * swing * 0.3 - (pose.reach ?? 0);
    }
  }
}

export class LullabyModel extends Body {
  constructor() {
    super();
    const china = new THREE.MeshStandardMaterial({ color: 0xe8e0d4, roughness: 0.35, metalness: 0.1, flatShading: true });
    const string = this.material(0x222018);
    this.hips = this.joint(this.root, 0, 1.35, 0);
    this.spine = this.joint(this.hips, 0, 0, 0);
    this.attach(this.spine, new THREE.CylinderGeometry(0.14, 0.18, 0.7, 6), china, 0, 0.35, 0);
    this.neck = this.joint(this.spine, 0, 0.75, 0);
    this.head = this.joint(this.neck, 0, 0.12, 0);
    this.attach(this.head, new THREE.SphereGeometry(0.16, 6, 5), china);
    this.face = this.joint(this.head, 0, 0.02, 0.14);
    this.strings = [0, 1, 2].map((i) => {
      const s = this.attach(this.head, new THREE.CylinderGeometry(0.004, 0.004, 1.2, 3), string, (i - 1) * 0.08, 0.7, 0);
      return s;
    });
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.2, 0.55, 0);
      this.attach(shoulder, new THREE.CylinderGeometry(0.04, 0.03, 0.6, 5), china, 0, -0.3, 0);
      return { side, shoulder };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.1, 0, 0);
      this.attach(hip, new THREE.CylinderGeometry(0.05, 0.04, 0.85, 5), china, 0, -0.42, 0);
      return { side, hip };
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const jerk = Math.random() < 0.1 ? rand(-0.2, 0.2) : 0;
    const swing = Math.sin(this.phase * 0.8);
    this.spine.rotation.set(0.1 + jerk, swing * 0.15, jerk);
    this.head.rotation.z = Math.sin(this.time * 1.5) * 0.15 * (1 - (pose.strings ?? 1));
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -0.3 + side * swing * 0.4 - (pose.reach ?? 0);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.35 * Math.min(1, this.current.speed / 2);
  }
}

export class TenantModel extends Body {
  constructor() {
    super();
    const suit = this.material(0x2c2a28);
    const skin = this.material(0xb5a594);
    this.hips = this.joint(this.root, 0, 1.15, 0);
    this.spine = this.joint(this.hips, 0, 0, 0);
    this.attach(this.spine, new THREE.CylinderGeometry(0.18, 0.22, 0.7, 6), suit, 0, 0.35, 0);
    this.neck = this.joint(this.spine, 0, 0.72, 0);
    this.head = this.joint(this.neck, 0, 0.1, 0);
    this.attach(this.head, new THREE.SphereGeometry(0.13, 5, 4), skin);
    this.face = this.joint(this.head, 0, 0.02, 0.12);
    this.keys = this.joint(this.spine, 0.22, 0.2, 0.1);
    for (let i = 0; i < 5; i++) {
      const k = this.attach(this.keys, new THREE.BoxGeometry(0.02, 0.08, 0.03), this.material(0xc0a050), Math.sin(i) * 0.04, -0.1 - i * 0.03, 0);
      k.rotation.z = i * 0.3;
    }
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.spine, side * 0.24, 0.55, 0);
      this.attach(shoulder, new THREE.CylinderGeometry(0.04, 0.03, 0.6, 5), suit, 0, -0.3, 0);
      return { side, shoulder };
    });
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.1, 0, 0);
      this.attach(hip, new THREE.CylinderGeometry(0.05, 0.04, 0.75, 5), suit, 0, -0.38, 0);
      return { side, hip };
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const swing = Math.sin(this.phase);
    this.keys.rotation.z = Math.sin(this.time * 8) * 0.2 * (pose.keys ?? 1);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.4 * Math.min(1, this.current.speed / 2);
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -side * swing * 0.25 - (pose.reach ?? 0) * 0.7;
  }
}

export class FacelessModel extends Body {
  constructor() {
    super();
    this.blank = 0;
    this.hips = blockHumanoid(this);
    this.label = makeNameSprite('Stranger');
    this.root.add(this.label);
    this.facePlate = this.attach(this.head, new THREE.BoxGeometry(0.26, 0.28, 0.04), new THREE.MeshBasicMaterial({ color: 0xd0c8b8 }), 0, 0.02, 0.14);
    this.facePlate.visible = false;
  }
  setDisguise({ name }) {
    this.root.remove(this.label);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.label = makeNameSprite(name);
    this.root.add(this.label);
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const blank = pose.blank ?? this.blank;
    this.facePlate.visible = blank > 0.5;
    const swing = Math.sin(this.phase);
    const still = pose.still ?? 0;
    const stride = Math.min(1, this.current.speed / 2) * (1 - still);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.45 * stride;
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -side * swing * 0.3 * stride - (pose.reach ?? 0);
    this.label.visible = blank < 0.5;
  }
}

/** Faint pale shape — hard to see. */
export class HushModel extends Body {
  constructor() {
    super();
    this.opacity = 0.35;
    const mat = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.9, transparent: true, opacity: 0.35, flatShading: true });
    this.mat = mat;
    this.hips = this.joint(this.root, 0, 1.05, 0);
    this.attach(this.hips, new THREE.CylinderGeometry(0.18, 0.28, 1.1, 6), mat, 0, -0.2, 0);
    this.head = this.joint(this.hips, 0, 0.55, 0);
    this.face = this.attach(this.head, new THREE.SphereGeometry(0.16, 6, 5), mat, 0, 0.08, 0);
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const op = this.opacity ?? (0.2 + (pose.hush ?? 0) * 0.4);
    this.mat.opacity = op;
    this.root.position.y = Math.sin(this.time * 1.5) * 0.04;
  }
}

/** Flat inky silhouette. */
export class ShadowModel extends Body {
  constructor() {
    super();
    this.flat = 1;
    this.detached = 0;
    const mat = new THREE.MeshBasicMaterial({ color: 0x050508, transparent: true, opacity: 0.85 });
    this.mat = mat;
    this.hips = this.joint(this.root, 0, 0.02, 0);
    // Flattened on the floor until detached, then upright smear.
    this.body = this.attach(this.hips, new THREE.BoxGeometry(0.55, 0.04, 1.1), mat, 0, 0, 0);
    this.face = this.body;
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const up = pose.detached ?? this.detached ?? 0;
    this.body.scale.set(1, 1 + up * 28, 1 - up * 0.35);
    this.body.position.y = up * 0.55;
    this.mat.opacity = 0.55 + up * 0.35;
  }
}

/** Stuffed mannequin with stitched seams — real Taxidermist body. */
export class TaxidermistModel extends Body {
  constructor() {
    super();
    this.frozen = 1;
    this.wetStitches = 0;
    this.lookYaw = 0;
    this.cloth = this.material(0x6a5a4a);
    this.skin = this.material(0xc4b49a);
    this.stitchMat = new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.7, flatShading: true });
    this.wetMat = new THREE.MeshStandardMaterial({ color: 0x8a1a1a, roughness: 0.35, metalness: 0.2, flatShading: true });
    this.hips = blockHumanoid(this, 0x6a5a4a, 0xc4b49a);
    this.stitches = [];
    for (const [x, y, z] of [[-0.08, 0.08, 0.14], [0.08, -0.02, 0.14], [0, 0.12, 0.15]]) {
      this.stitches.push(this.attach(this.head, new THREE.BoxGeometry(0.04, 0.02, 0.02), this.stitchMat, x, y, z));
    }
    this.poseId = 0;
  }
  setPose(id) {
    this.poseId = id ?? 0;
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const frozen = pose.frozen ?? this.frozen ?? 1;
    const swing = Math.sin(this.phase) * (1 - frozen) * Math.min(1, this.current.speed / 3);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.5;
    for (const { side, shoulder } of this.arms) {
      shoulder.rotation.x = -side * swing * 0.35 - (pose.reach ?? 0);
      // Posed arms when frozen.
      if (frozen > 0.5) {
        const p = this.poseId % 5;
        shoulder.rotation.x = p === 1 ? -1.2 : p === 2 ? -0.3 : p === 3 ? side * 0.8 : -0.5;
        shoulder.rotation.z = p === 4 ? side * 0.9 : side * 0.15;
      }
    }
    this.head.rotation.y = pose.lookYaw ?? this.lookYaw ?? 0;
    const wet = pose.wetStitches ?? this.wetStitches ?? 0;
    for (const s of this.stitches) s.material = wet > 0.5 ? this.wetMat : this.stitchMat;
  }
}

/** Decoy stuffed figure (same look, no AI). */
export class TaxidermyDummy extends TaxidermistModel {}

/** Tall thin figure with an impossibly wide glowing grin. */
export class GrinnerModel extends Body {
  constructor() {
    super();
    this.grin = 0;
    const cloth = this.material(0x1a1816);
    const pale = this.material(0xd8d0c4);
    this.hips = this.joint(this.root, 0, 1.35, 0);
    this.attach(this.hips, new THREE.CylinderGeometry(0.12, 0.18, 1.5, 6), cloth, 0, -0.55, 0);
    this.head = this.joint(this.hips, 0, 0.55, 0);
    this.attach(this.head, new THREE.BoxGeometry(0.28, 0.34, 0.26), pale);
    this.face = this.attach(this.head, new THREE.BoxGeometry(0.22, 0.06, 0.04), new THREE.MeshBasicMaterial({ color: 0xfff2c8 }), 0, -0.04, 0.14);
    this.legs = [-1, 1].map((side) => {
      const hip = this.joint(this.hips, side * 0.08, -1.2, 0);
      this.attach(hip, new THREE.BoxGeometry(0.1, 0.9, 0.1), cloth, 0, -0.4, 0);
      return { side, hip };
    });
    this.arms = [-1, 1].map((side) => {
      const shoulder = this.joint(this.hips, side * 0.2, 0.35, 0);
      this.attach(shoulder, new THREE.BoxGeometry(0.08, 0.7, 0.08), pale, 0, -0.3, 0);
      return { side, shoulder };
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const grin = pose.grin ?? this.grin ?? 0;
    this.face.scale.set(1 + grin * 1.4, 1, 1);
    this.face.material.color.setHex(grin > 0.5 ? 0xfff5d0 : 0xc8c0b0);
    const swing = Math.sin(this.phase) * Math.min(1, this.current.speed / 2);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.35;
    for (const { side, shoulder } of this.arms) shoulder.rotation.x = -side * swing * 0.25;
  }
}

/** Ragdoll / bait puppet; strings glint upward from the shoulders. */
export class PuppeteerModel extends Body {
  constructor() {
    super();
    this.glint = 0;
    this.hips = blockHumanoid(this, 0x3a3530, 0xb0a090);
    this.root.scale.setScalar(0.95);
    const stringMat = new THREE.MeshBasicMaterial({ color: 0xd8d0c0, transparent: true, opacity: 0.35 });
    this.strings = [-0.2, 0.2].map((x) => {
      const mesh = this.attach(this.spine, new THREE.CylinderGeometry(0.008, 0.008, 3.2, 4), stringMat, x, 1.8, 0);
      return mesh;
    });
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const jerk = pose.jerk ?? 0;
    this.hips.rotation.z = Math.sin(this.time * 14) * 0.08 * jerk;
    this.hips.position.y = 0.9 + Math.sin(this.time * 11) * 0.04 * jerk;
    const swing = Math.sin(this.phase + jerk);
    for (const { side, hip } of this.legs) hip.rotation.x = side * swing * 0.5 + jerk * 0.2;
    for (const { side, shoulder } of this.arms) {
      shoulder.rotation.x = -0.8 - side * swing * 0.3;
      if ((pose.wave ?? 0) > 0.5 && side > 0) shoulder.rotation.x = -2.2;
    }
    const glint = pose.glint ?? this.glint ?? 0;
    for (const s of this.strings) {
      s.visible = glint > 0.2;
      s.material.opacity = 0.15 + glint * 0.55;
    }
  }
}

export class SwarmModel extends Body {
  constructor() {
    super();
    this.boil = 0.4;
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1210 });
    this.bits = [];
    for (let i = 0; i < 18; i++) {
      const m = this.attach(this.root, new THREE.SphereGeometry(0.06, 4, 3), mat, rand(-0.5, 0.5), rand(0.4, 1.6), rand(-0.5, 0.5));
      this.bits.push(m);
    }
    this.face = this.bits[0];
    this.hips = this.root;
  }
  update(dt, pose) {
    this.blend(dt, pose);
    const boil = pose.swarm ? (this.boil || 0.5) : 0.3;
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      b.position.x = Math.sin(this.time * 4 + i) * (0.4 + boil * 0.4);
      b.position.z = Math.cos(this.time * 3.2 + i * 0.7) * (0.4 + boil * 0.4);
      b.position.y = 0.6 + ((i % 5) * 0.18) + Math.sin(this.time * 5 + i) * 0.1;
    }
  }
}
