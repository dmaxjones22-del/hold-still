// The Watcher's body: the original jointed stop-motion figure lofted from rings (first commit).
import * as THREE from 'three';
import { bake } from '../bake.js';
import { skinTexture } from '../textures.js';

const rand = (min, max) => min + Math.random() * (max - min);
const { lerp } = THREE.MathUtils;

// Poses only change this many times a second, so it moves like damaged stop-motion.
const POSE_RATE = 13;

/** Skins a stack of elliptical rings, each [y, radiusX, radiusZ, offsetZ], listed from bottom to top. */
function loft(rings, segments = 8) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = segments + 1;
  rings.forEach(([y, radiusX, radiusZ, offsetZ = 0], ring) => {
    for (let s = 0; s <= segments; s++) {
      const angle = (s / segments) * Math.PI * 2;
      positions.push(Math.sin(angle) * radiusX, y, Math.cos(angle) * radiusZ + offsetZ);
      uvs.push(s / segments, ring / (rings.length - 1));
      if (ring === rings.length - 1 || s === segments) continue;
      const a = ring * stride + s;
      indices.push(a, a + 1, a + stride + 1, a, a + stride + 1, a + stride);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A tapering bone that hangs down from its joint, with a knuckle at the top. */
const bone = (length, top, middle, end) => loft([
  [-length - end * 0.6, 0.002, 0.002],
  [-length, end, end],
  [-length * 0.6, middle, middle],
  [-length * 0.15, top * 0.85, top * 0.85],
  [0, top, top],
  [top * 0.8, 0.002, 0.002],
], 7);

const TORSO = [
  [-0.1, 0.01, 0.01], [-0.06, 0.11, 0.08], [0.04, 0.13, 0.09], [0.16, 0.098, 0.062, 0.005], [0.28, 0.1, 0.06, 0.02],
  [0.38, 0.145, 0.11, 0.03], [0.52, 0.175, 0.13, 0.02], [0.66, 0.195, 0.12, -0.01], [0.76, 0.21, 0.085, -0.03],
  [0.83, 0.07, 0.06], [0.86, 0.01, 0.01],
];
const SKULL = [
  [0.02, 0.01, 0.01, 0.02], [0.05, 0.06, 0.07, 0.02], [0.13, 0.082, 0.1, 0.02], [0.2, 0.1, 0.118, 0.005],
  [0.28, 0.108, 0.125, -0.015], [0.35, 0.09, 0.105, -0.03], [0.4, 0.045, 0.05, -0.04], [0.415, 0.005, 0.005, -0.04],
];
const JAW = [[-0.13, 0.01, 0.01, 0.075], [-0.11, 0.04, 0.035, 0.07], [-0.05, 0.06, 0.05, 0.05], [0.02, 0.07, 0.06, 0.02], [0.03, 0.01, 0.01, 0.02]];

export class WatcherModel {
  constructor() {
    this.root = new THREE.Group();
    // Kept matte: the flashlight sits next to the camera, so any gloss bounces straight back as white.
    this.skin = new THREE.MeshStandardMaterial({ map: skinTexture(), roughness: 0.8, flatShading: true });
    this.rot = new THREE.MeshStandardMaterial({ map: skinTexture(true), roughness: 0.8, flatShading: true });
    this.dark = new THREE.MeshBasicMaterial({ color: 0x020101 });
    this.nail = new THREE.MeshStandardMaterial({ color: 0x17100f, roughness: 0.75, flatShading: true });
    this.tooth = new THREE.MeshStandardMaterial({ color: 0x8f8262, roughness: 0.7, flatShading: true });
    this.hair = new THREE.MeshStandardMaterial({ color: 0x090707, roughness: 0.85, side: THREE.DoubleSide });

    this.joints = [];
    this.phase = 0;
    this.sincePose = 0;
    this.tilt = 0;
    this.current = { speed: 0, reach: 0, jaw: 0, stunned: 0, crouch: 0 };

    this.hips = this.joint(this.root, 0, 1.24, 0);
    this.buildTorso();
    this.buildHead();
    this.arms = [-1, 1].map((side) => this.buildArm(side));
    this.legs = [-1, 1].map((side) => this.buildLeg(side));
    for (const joint of this.joints) bake(joint, this.joints);
    this.pose();
  }

  joint(parent, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    this.joints.push(group);
    return group;
  }

  attach(parent, geometry, material = this.skin, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  buildTorso() {
    this.spine = this.joint(this.hips, 0, 0.04, 0);
    this.attach(this.spine, loft(TORSO, 9));
    // Ribs stand proud of the chest and vertebrae poke through the back.
    for (let i = 0; i < 6; i++) {
      const rib = this.attach(this.spine, new THREE.TorusGeometry(1, 0.045, 4, 10, Math.PI * 1.1), this.skin, 0, 0.36 + i * 0.062, 0.015);
      rib.scale.set(0.145 + i * 0.011, 0.125 + i * 0.004, 0.16);
      rib.rotation.set(Math.PI / 2 + 0.25, 0, -Math.PI * 0.05);
    }
    for (let i = 0; i < 9; i++) {
      const bump = this.attach(this.spine, new THREE.ConeGeometry(0.022, 0.07, 4), this.skin, 0, 0.08 + i * 0.085, i < 3 ? -0.07 : -0.125 + Math.abs(i - 6) * 0.008);
      bump.rotation.x = -Math.PI / 2;
    }
  }

  buildHead() {
    this.neck = this.joint(this.spine, 0, 0.8, 0);
    this.attach(this.neck, loft([[-0.04, 0.05, 0.05], [0.06, 0.038, 0.042, 0.01], [0.18, 0.042, 0.048, 0.01], [0.2, 0.01, 0.01]], 7));
    this.head = this.joint(this.neck, 0, 0.13, 0.03);
    this.attach(this.head, loft(SKULL, 9));

    for (const side of [-1, 1]) {
      // Sockets sag outwards.
      const socket = this.attach(this.head, new THREE.IcosahedronGeometry(0.033, 1), this.dark, side * 0.044, 0.215, 0.096);
      socket.scale.set(0.85, 1.35, 0.7);
      socket.rotation.z = side * 0.35;
    }
    // Clouded vision — milky lids with faint pupils beneath.
    const clouded = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.93, 0.84), fog: false });
    const pupil = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.16, 0.14), fog: false });
    const eyes = [-1, 1].map((side) => {
      const eye = this.attach(this.head, new THREE.IcosahedronGeometry(0.022, 1), clouded, side * 0.045, 0.214, 0.112);
      eye.scale.set(0.85, 1.1, 0.6);
      this.attach(eye, new THREE.IcosahedronGeometry(0.008, 0), pupil, 0, 0, 0.014);
      return eye;
    });
    // Constant-size points keep the eyes visible as pinpricks right down a dark corridor.
    const pinpricks = new THREE.BufferGeometry().setFromPoints(eyes.map((eye) => eye.position.clone().setZ(0.13)));
    this.head.add(new THREE.Points(pinpricks, new THREE.PointsMaterial({ color: new THREE.Color(2.2, 1.9, 1.45), size: 1, sizeAttenuation: false, fog: false })));

    this.mouth = this.joint(this.head, 0, 0.07, 0.07);
    this.attach(this.mouth, new THREE.IcosahedronGeometry(1, 2), this.dark);
    this.jaw = this.joint(this.head, 0, 0.07, 0.01);
    this.attach(this.jaw, loft(JAW, 9));
    this.addTeeth(this.head, 0.1, 0.103, Math.PI);
    this.addTeeth(this.jaw, 0.015, 0.082, 0);

    // Lank wet hair, thinnest over the face.
    this.attach(this.head, loft([[0.27, 0.112, 0.128, -0.022], [0.35, 0.098, 0.112, -0.034], [0.41, 0.05, 0.055, -0.042], [0.425, 0.005, 0.005, -0.042]], 9), this.hair);
    const strand = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    for (let i = 0; i < 58; i++) {
      const overFace = i < 7;
      const angle = overFace ? rand(-0.6, 0.6) : rand(0.62, Math.PI * 2 - 0.62);
      const lock = this.attach(this.head, strand, this.hair, Math.sin(angle) * 0.116, rand(0.27, 0.33), Math.cos(angle) * 0.134 - 0.02);
      lock.scale.set(overFace ? 0.009 : rand(0.02, 0.045), rand(0.24, 0.62), 1);
      lock.rotation.set(0, angle, rand(-0.07, 0.07));
    }
  }

  addTeeth(parent, y, depth, flip) {
    for (let i = -4; i <= 4; i++) {
      const angle = i * 0.24;
      const tooth = this.attach(parent, new THREE.ConeGeometry(0.0075, rand(0.022, 0.045), 4), this.tooth, Math.sin(angle) * 0.058, y, 0.02 + Math.cos(angle) * depth * 0.92);
      tooth.rotation.set(flip, 0, rand(-0.15, 0.15));
    }
  }

  buildArm(side) {
    const shoulder = this.joint(this.spine, side * 0.215, 0.73, -0.02);
    this.attach(shoulder, bone(0.62, 0.05, 0.03, 0.026));
    const elbow = this.joint(shoulder, 0, -0.62, 0);
    this.attach(elbow, bone(0.68, 0.036, 0.028, 0.018), this.rot);
    const hand = this.joint(elbow, 0, -0.69, 0);
    this.attach(hand, bone(0.09, 0.03, 0.04, 0.034), this.nail).scale.z = 0.55;
    // Fingers are two joints of needle-thin bone, ending in claws.
    const fingers = [-1.5, -0.5, 0.5, 1.5].map((offset) => {
      const finger = this.joint(hand, offset * 0.02, -0.09, 0);
      this.attach(finger, bone(0.13, 0.011, 0.008, 0.008), this.nail);
      const tip = this.joint(finger, 0, -0.13, 0);
      this.attach(tip, bone(0.14, 0.009, 0.006, 0.001), this.nail);
      finger.rotation.z = offset * 0.13;
      return { finger, tip };
    });
    return { side, shoulder, elbow, hand, fingers };
  }

  buildLeg(side) {
    const hip = this.joint(this.hips, side * 0.09, -0.02, 0);
    this.attach(hip, bone(0.62, 0.075, 0.048, 0.034));
    const knee = this.joint(hip, 0, -0.62, 0);
    this.attach(knee, bone(0.58, 0.042, 0.036, 0.02), this.rot);
    const foot = this.joint(knee, 0, -0.59, 0);
    this.attach(foot, loft([[-0.03, 0.045, 0.12, 0.06], [0, 0.04, 0.11, 0.05], [0.04, 0.015, 0.02]], 7), this.nail);
    return { side, hip, knee, foot };
  }

  /** Eases towards a pose: `speed` in m/s drives the gait; `reach`, `jaw`, `stunned`, `crouch` and `listen` run 0..1. */
  update(dt, { speed = 0, reach = 0, jaw = 0, stunned = 0, crouch = 0, listen = 0 }) {
    this.phase += speed * dt * 2.3;
    this.sincePose += dt;
    if (this.sincePose < 1 / POSE_RATE) return;
    this.sincePose = 0;
    const target = { speed, reach, jaw, stunned, crouch, listen };
    for (const key of Object.keys(target)) this.current[key] = lerp(this.current[key], target[key], 0.42);
    if (Math.random() < 0.07) this.tilt = rand(-0.55, 0.55);
    this.pose();
  }

  facePosition() {
    this.root.updateMatrixWorld(true);
    return this.head.localToWorld(new THREE.Vector3(0, 0.17, 0.1));
  }

  /** Moves the whole body so its face lands on a point. */
  putFaceAt(point) {
    this.root.position.add(point.clone().sub(this.facePosition()));
  }

  /** Raises or sinks the whole body until its face is at `height`; null puts its feet back on the floor. */
  alignFace(height, blend = 1) {
    const { position } = this.root;
    const target = height === null ? 0 : position.y + height - this.facePosition().y;
    position.y = lerp(position.y, target, blend);
  }

  pose() {
    const { speed, reach, jaw, stunned, crouch, listen } = this.current;
    const stride = Math.min(1, speed / 2.6);
    const swing = Math.sin(this.phase);
    const shiver = () => rand(-1, 1) * (0.012 + reach * 0.05 + stunned * 0.16);

    this.hips.position.y = 1.24 - Math.abs(swing) * 0.05 * stride - reach * 0.1 - crouch * 0.22;
    const hunch = 0.3 + stride * 0.14 + reach * 0.22 + crouch * 0.6 + stunned * 0.35;
    this.spine.rotation.set(hunch + shiver(), swing * 0.14 * stride, swing * 0.07 * stride + shiver());
    // Listening, it cocks its head hard over to one side, and now and then snaps it to the other.
    const cocked = lerp(this.tilt * (1 - reach * 0.6), this.tilt < 0 ? -0.75 : 0.75, listen);
    this.neck.rotation.set(-hunch * 0.55 + stunned * 0.7, 0, cocked + shiver() * 1.6);
    this.head.rotation.x = -hunch * 0.35 - jaw * 0.12;

    this.jaw.rotation.x = 0.1 + jaw * 0.62;
    this.jaw.position.y = 0.07 - jaw * 0.05;
    this.mouth.scale.set(0.054, 0.035 + jaw * 0.085, 0.062);
    this.mouth.position.y = 0.075 - jaw * 0.055;

    for (const { side, shoulder, elbow, hand, fingers } of this.arms) {
      const pendulum = -side * swing * 0.32 * stride;
      const hanging = -hunch + pendulum;
      const reaching = -1.5 - hunch * 0.75 + side * swing * 0.18;
      // Stunned, it folds both arms up and claws at its own eyes.
      shoulder.rotation.x = lerp(lerp(hanging, reaching, reach), -1.1, stunned) + shiver();
      shoulder.rotation.z = side * lerp(lerp(0.1, 0.02, reach), -0.42, stunned);
      elbow.rotation.x = lerp(lerp(-0.22, -0.3, reach), -2.55, stunned) + shiver();
      hand.rotation.x = lerp(0.1, 0.35, reach);
      fingers.forEach(({ finger, tip }, i) => {
        finger.rotation.x = lerp(-0.12, -0.35, reach) - i * 0.04 + shiver();
        tip.rotation.x = lerp(-0.25, -0.6, reach);
      });
    }

    for (const { side, hip, knee, foot } of this.legs) {
      const cycle = side * swing;
      const lifting = Math.max(0, -side * Math.cos(this.phase));
      hip.rotation.x = cycle * 0.52 * stride - 0.12 - reach * 0.12 - crouch * 0.75;
      knee.rotation.x = 0.2 + lifting * 0.85 * stride + reach * 0.18 + crouch * 1.35;
      foot.rotation.x = -hip.rotation.x - knee.rotation.x;
    }
  }
}
