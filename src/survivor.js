// The survivor for the Bring Them Out mission: a lofted PS1-era human figure with grimy canvas textures,
// trembling/rocking curled pose, stand-up transition, hunched limping walk, and procedural WebAudio sounds.
import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils;
const rand = (min, max) => min + Math.random() * (max - min);
const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a})`;

// ---------------------------------------------------------------- geometry helpers

/** Skins a stack of elliptical rings, each [y, radiusX, radiusZ, offsetZ], bottom to top. */
function loft(rings, segments = 10) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = segments + 1;
  rings.forEach(([y, rx, rz, oz = 0], ring) => {
    for (let s = 0; s <= segments; s++) {
      const angle = (s / segments) * Math.PI * 2;
      positions.push(Math.sin(angle) * rx, y, Math.cos(angle) * rz + oz);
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

/** A tapering limb segment hanging down from its joint at y = 0. */
const limb = (length, topX, topZ, midX, midZ, endX, endZ, segments = 8) => loft([
  [-length - endZ * 0.35, 0.004, 0.004],
  [-length, endX, endZ],
  [-length * 0.55, midX, midZ],
  [-length * 0.14, topX * 0.94, topZ * 0.94],
  [0, topX, topZ],
  [topZ * 0.45, 0.004, 0.004],
], segments);

// ---------------------------------------------------------------- procedural PS1 textures

function paintTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  return texture;
}

function addGrain(ctx, amount) {
  const img = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const s = rand(-amount, amount);
    img.data[i] = clamp(img.data[i] + s, 0, 255);
    img.data[i + 1] = clamp(img.data[i + 1] + s, 0, 255);
    img.data[i + 2] = clamp(img.data[i + 2] + s, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
}

function addBlotches(ctx, count, colour, alpha, minR, maxR) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, ctx.canvas.width);
    const y = rand(0, ctx.canvas.height);
    const r = rand(minR, maxR);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(colour, alpha));
    g.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

let cachedMaterials = null;

function getMaterials() {
  if (cachedMaterials) return cachedMaterials;
  const GRIME = [20, 18, 13];
  const BLOOD = [82, 16, 13];
  const MUD = [38, 32, 24];

  // Worn faded olive/brown field jacket with damp grime, seams, and a tattered dark hem
  const jacketTex = paintTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#4e4a3b';
    ctx.fillRect(0, 0, w, h);
    // Open front placket & faded dirty undershirt strip along center front (u ~ 0 / 1)
    ctx.fillStyle = '#8b8372';
    ctx.fillRect(0, 0, 5, h);
    ctx.fillRect(w - 5, 0, 5, h);
    // Jacket lapel seams & pockets
    ctx.fillStyle = '#2f2c22';
    ctx.fillRect(5, 0, 2, h);
    ctx.fillRect(w - 7, 0, 2, h);
    ctx.fillRect(10, 34, 12, 2);
    ctx.fillRect(w - 22, 34, 12, 2);
    // Torn patch and blood/grime blotches
    addBlotches(ctx, 18, GRIME, 0.34, 4, 15);
    addBlotches(ctx, 6, MUD, 0.32, 5, 14);
    addBlotches(ctx, 4, BLOOD, 0.28, 3, 9);
    // Scratched fabric weave
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    addGrain(ctx, 12);
  });

  // Scuffed dark slate work trousers with muddy knees
  const trousersTex = paintTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#2e333a';
    ctx.fillRect(0, 0, w, h);
    addBlotches(ctx, 16, GRIME, 0.38, 4, 14);
    addBlotches(ctx, 10, MUD, 0.42, 4, 12);
    ctx.fillStyle = 'rgba(200,195,180,0.08)';
    for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
    addGrain(ctx, 11);
  });

  // Pale gaunt face & skin: u = 0 / 1 is front (+Z in loft), u = 0.5 is back (-Z)
  const headTex = paintTexture(64, 64, (ctx, w, h) => {
    // Pale cold skin base
    ctx.fillStyle = '#c4b7a7';
    ctx.fillRect(0, 0, w, h);
    addBlotches(ctx, 14, [96, 86, 76], 0.24, 4, 12);
    addBlotches(ctx, 6, GRIME, 0.22, 3, 8);
    // Matted dark hair across back and crown (v near top -> y near 0 in canvas since canvas y=0 is top of image = v=1)
    ctx.fillStyle = '#1f1c18';
    ctx.fillRect(14, 0, w - 28, h - 10);
    ctx.fillRect(0, 0, w, 18);
    // Jagged bangs over forehead
    for (let x = 0; x < w; x += 4) {
      const len = 16 + ((x * 7) % 7);
      ctx.fillRect(x, 0, 3, len);
    }
    // Sunken tired eyes near u ~ 0.08 and u ~ 0.92 (either side of front seam u=0/1), y ~ 28..35
    const drawEye = (cx) => {
      // Deep sunken eye socket hollow
      ctx.fillStyle = 'rgba(32, 24, 21, 0.82)';
      ctx.fillRect(cx - 4, 27, 8, 7);
      // Dim tired sclera & dark pupil
      ctx.fillStyle = '#aba296';
      ctx.fillRect(cx - 2, 29, 4, 2);
      ctx.fillStyle = '#120f0d';
      ctx.fillRect(cx - 1, 29, 2, 2);
      // Furrowed worried brow
      ctx.fillStyle = '#29221c';
      ctx.fillRect(cx - 4, 24, 8, 2);
    };
    drawEye(6);
    drawEye(w - 6);
    // Shadow under nose & hollow cheeks
    ctx.fillStyle = 'rgba(65, 52, 46, 0.45)';
    ctx.fillRect(0, 37, 2, 3);
    ctx.fillRect(w - 2, 37, 2, 3);
    ctx.fillRect(9, 36, 4, 6);
    ctx.fillRect(w - 13, 36, 4, 6);
    // Parted dry lips
    ctx.fillStyle = '#6c4d49';
    ctx.fillRect(0, 44, 4, 3);
    ctx.fillRect(w - 4, 44, 4, 3);
    ctx.fillStyle = '#261717';
    ctx.fillRect(0, 45, 3, 1);
    ctx.fillRect(w - 3, 45, 3, 1);
    // Dirt smudge on cheek
    addBlotches(ctx, 3, MUD, 0.3, 3, 6);
    addGrain(ctx, 9);
  });

  // Pale hands / bruised forearm skin
  const skinTex = paintTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#bfb1a0';
    ctx.fillRect(0, 0, w, h);
    addBlotches(ctx, 6, [80, 62, 68], 0.28, 3, 9);
    addBlotches(ctx, 5, GRIME, 0.26, 2, 6);
    addGrain(ctx, 10);
  });

  // Dirty blood-stained gauze bandage
  const bandageTex = paintTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#cfc7b4';
    ctx.fillRect(0, 0, w, h);
    // Wrapped gauze ridges
    ctx.fillStyle = 'rgba(60, 52, 42, 0.32)';
    for (let y = 0; y < h; y += 5) ctx.fillRect(0, y, w, 1);
    // Soaked dried blood stain
    addBlotches(ctx, 4, BLOOD, 0.58, 4, 10);
    addBlotches(ctx, 6, GRIME, 0.28, 3, 8);
    addGrain(ctx, 10);
  });

  // Scuffed dark boots
  const bootTex = paintTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#231e19';
    ctx.fillRect(0, 0, w, h);
    addBlotches(ctx, 8, MUD, 0.45, 3, 9);
    addGrain(ctx, 10);
  });

  const std = (map, roughness = 0.94) => new THREE.MeshStandardMaterial({ map, roughness, metalness: 0.02 });
  cachedMaterials = {
    jacket: std(jacketTex, 0.95),
    trousers: std(trousersTex, 0.96),
    head: std(headTex, 0.88),
    skin: std(skinTex, 0.88),
    bandage: std(bandageTex, 0.93),
    boot: std(bootTex, 0.9),
  };
  return cachedMaterials;
}

// ---------------------------------------------------------------- lofted body profiles

const TORSO_RINGS = [
  [-0.04, 0.04, 0.03],
  [0.0, 0.145, 0.105],
  [0.1, 0.15, 0.11, 0.005],
  [0.24, 0.14, 0.105, 0.008],
  [0.38, 0.165, 0.12, 0.006],
  [0.5, 0.185, 0.118, -0.004],
  [0.57, 0.175, 0.102, -0.008],
  [0.62, 0.085, 0.072, -0.005],
  [0.64, 0.015, 0.015],
];

const HEAD_RINGS = [
  [0.0, 0.048, 0.052, -0.005],
  [0.035, 0.068, 0.078, 0.01],
  [0.085, 0.082, 0.095, 0.014],
  [0.145, 0.092, 0.106, 0.008],
  [0.205, 0.095, 0.112, -0.004],
  [0.25, 0.082, 0.098, -0.01],
  [0.28, 0.048, 0.056, -0.012],
  [0.292, 0.008, 0.008, -0.01],
];

const COLLAR_RINGS = [
  [0.56, 0.115, 0.095, -0.006],
  [0.62, 0.11, 0.092, -0.01],
  [0.67, 0.098, 0.082, -0.012],
];

const PELVIS_RINGS = [
  [-0.1, 0.05, 0.04],
  [-0.04, 0.14, 0.1],
  [0.04, 0.15, 0.108],
  [0.09, 0.14, 0.1],
  [0.11, 0.04, 0.04],
];

function makeMesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- SurvivorModel

export class SurvivorModel {
  constructor() {
    const M = getMaterials();
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);

    // Hips anchor at standing pelvis height (~0.84 m)
    this.hips = new THREE.Group();
    this.hips.position.y = 0.84;
    this.body.add(this.hips);
    this.hips.add(makeMesh(loft(PELVIS_RINGS, 10), M.trousers));

    // Spine / torso
    this.torso = new THREE.Group();
    this.torso.position.y = 0.05;
    this.hips.add(this.torso);
    this.torso.add(makeMesh(loft(TORSO_RINGS, 12), M.jacket));
    this.torso.add(makeMesh(loft(COLLAR_RINGS, 10), M.jacket));

    // Torn jacket hem flaps hanging at waist
    for (const [x, z, rotY, h] of [[-0.11, 0.06, -0.3, 0.15], [0.12, 0.05, 0.35, 0.12], [0.02, -0.1, Math.PI, 0.16]]) {
      const flap = makeMesh(new THREE.BoxGeometry(0.11, h, 0.022), M.jacket, x, -0.02, z);
      flap.rotation.y = rotY;
      flap.rotation.x = 0.14;
      this.torso.add(flap);
    }

    // Neck & head
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.62, 0.01);
    this.torso.add(this.neck);
    this.neck.add(makeMesh(new THREE.CylinderGeometry(0.044, 0.052, 0.09, 8), M.skin, 0, 0.03, 0));

    this.head = new THREE.Group();
    this.head.position.set(0, 0.06, 0.01);
    this.neck.add(this.head);
    this.head.add(makeMesh(loft(HEAD_RINGS, 12), M.head));

    // Subtle nose bridge so profile catches the flashlight beam
    this.head.add(makeMesh(new THREE.BoxGeometry(0.022, 0.042, 0.028), M.skin, 0, 0.125, 0.108));

    // Dirty tilted bandage lofted snugly around the elliptical forehead/temple
    const headWrap = makeMesh(loft([
      [-0.022, 0.097, 0.112, 0.002],
      [0, 0.099, 0.115, -0.002],
      [0.022, 0.094, 0.109, -0.006],
    ], 12), M.bandage, 0, 0.20, 0);
    headWrap.rotation.z = 0.09;
    headWrap.rotation.x = -0.05;
    this.head.add(headWrap);

    // Arms: left sleeve is torn near the elbow; right forearm is wrapped in a bloody bandage
    this.arms = [-1, 1].map((side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.205, 0.52, -0.005);
      this.torso.add(shoulder);
      const upper = makeMesh(limb(0.28, 0.056, 0.056, 0.048, 0.048, 0.044, 0.044), M.jacket);
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);
      shoulder.add(elbow);

      if (side === 1) {
        // Right arm: injured, wrapped in a thick dirty blood-stained bandage
        elbow.add(makeMesh(limb(0.25, 0.045, 0.045, 0.048, 0.048, 0.036, 0.036), M.bandage));
      } else {
        // Left arm: torn sleeve cuff with bruised pale forearm showing
        elbow.add(makeMesh(limb(0.09, 0.046, 0.046, 0.048, 0.048, 0.044, 0.044), M.jacket));
        const bare = makeMesh(limb(0.18, 0.038, 0.038, 0.034, 0.034, 0.028, 0.028), M.skin, 0, -0.075, 0);
        elbow.add(bare);
      }

      // Hand
      const hand = makeMesh(new THREE.BoxGeometry(0.048, 0.085, 0.062), M.skin, 0, -0.275, 0.01);
      elbow.add(hand);
      return { shoulder, elbow };
    });

    // Legs: jointed hip -> thigh -> knee -> shin -> boot
    this.legs = [-1, 1].map((side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, -0.02, 0);
      this.hips.add(hip);
      hip.add(makeMesh(limb(0.41, 0.076, 0.08, 0.066, 0.068, 0.056, 0.058), M.trousers));

      const knee = new THREE.Group();
      knee.position.set(0, -0.4, 0);
      hip.add(knee);
      knee.add(makeMesh(limb(0.39, 0.056, 0.058, 0.05, 0.052, 0.044, 0.046), M.trousers));

      // Dirty bandage around injured right calf/ankle
      if (side === 1) {
        knee.add(makeMesh(new THREE.CylinderGeometry(0.054, 0.049, 0.11, 8), M.bandage, 0, -0.25, 0));
      }

      // Worn boot
      const boot = new THREE.Group();
      boot.position.set(0, -0.39, 0.02);
      boot.add(makeMesh(new THREE.BoxGeometry(0.085, 0.08, 0.19), M.boot, 0, -0.01, 0.03));
      boot.add(makeMesh(new THREE.BoxGeometry(0.088, 0.065, 0.095), M.boot, 0, 0.03, -0.02));
      knee.add(boot);
      return { hip, knee };
    });

    // Animation state
    this.time = 0;
    this.stand = 0; // 0 = curled on floor, 1 = standing/following
    this.stride = 0;
    this.glanceTimer = rand(2.2, 4.0);
    this.glanceHold = 0;
    this.glanceDir = 1;
    this.headYaw = 0;
  }

  /**
   * Updates pose and procedural animation.
   * @param {number} dt
   * @param {{ following: boolean, moving: boolean, speed: number }} state
   */
  update(dt, state) {
    this.time += dt;
    const t = this.time;
    const targetStand = state.following ? 1 : 0;
    // Smooth ~0.9s stand-up transition when helped
    if (this.stand < targetStand) this.stand = Math.min(1, this.stand + dt * 1.15);
    else if (this.stand > targetStand) this.stand = targetStand;

    // Smoothstep easing for stand-up
    const s = this.stand * this.stand * (3 - 2 * this.stand);

    // ---- Curled pose (sitting low, hugging knees, trembling + slow rocking)
    const shiver = Math.sin(t * 31) * 0.018 + Math.sin(t * 47) * 0.012;
    const rock = Math.sin(t * 1.8) * 0.08;
    const peek = Math.max(0, Math.sin(t * 0.55) - 0.72) * 1.1; // occasional fearful upward glance

    const curledHipY = 0.34;
    const curledTorsoX = 0.72 + rock;
    const curledHeadX = 0.36 - peek * 0.45;
    const curledHeadY = Math.sin(t * 0.9) * 0.14 + shiver * 1.4;
    const curledHipRot = -1.62;
    const curledKneeRot = 2.08;
    const curledArmX = -1.05 + rock * 0.4;
    const curledElbowX = -1.05;

    // ---- Standing / hunched limping follow pose
    if (state.moving) this.stride += dt * (state.speed > 3.5 ? 8.2 : 6.0);
    const phase = this.stride;
    const moving = state.moving ? 1 : 0;
    const breath = Math.sin(t * 3.4) * 0.025;

    // Asymmetric limp: right leg (index 1) is stiff & shorter stride, causing a hip dip and torso lean
    const leftSwing = Math.sin(phase) * 0.58 * moving;
    const rightSwing = Math.sin(phase + Math.PI) * 0.32 * moving;
    const limpDip = Math.max(0, Math.sin(phase + Math.PI)) * 0.075 * moving;
    const limpRoll = Math.max(0, Math.sin(phase + Math.PI)) * 0.11 * moving;

    // Over-the-shoulder nervous glance while standing/following
    if (state.following) {
      if (this.glanceHold > 0) {
        this.glanceHold -= dt;
      } else {
        this.glanceTimer -= dt;
        if (this.glanceTimer <= 0) {
          this.glanceDir = Math.random() < 0.5 ? -1 : 1;
          this.glanceHold = rand(0.65, 1.05);
          this.glanceTimer = rand(2.4, 4.4);
        }
      }
    } else {
      this.glanceHold = 0;
    }
    const wantedYaw = this.glanceHold > 0 ? this.glanceDir * 0.95 : Math.sin(t * 1.1) * 0.08;
    this.headYaw = lerp(this.headYaw, wantedYaw, 1 - Math.exp(-8 * dt));

    const standHipY = 0.83 - limpDip - 0.03;
    const standTorsoX = 0.24 + breath + limpDip * 0.6;
    const standTorsoZ = -limpRoll;
    const standHeadX = -0.14 + (this.glanceHold > 0 ? -0.05 : 0);

    // ---- Blend curled -> standing
    this.hips.position.y = lerp(curledHipY, standHipY, s);
    this.hips.position.z = lerp(-0.08, 0, s);
    this.hips.rotation.z = lerp(shiver * 0.5, -limpRoll * 0.5, s);

    this.torso.rotation.x = lerp(curledTorsoX, standTorsoX, s);
    this.torso.rotation.z = lerp(shiver, standTorsoZ, s);
    this.torso.rotation.y = lerp(0, Math.sin(phase) * 0.09 * moving + (this.glanceHold > 0 ? this.glanceDir * 0.18 : 0), s);

    this.head.rotation.x = lerp(curledHeadX, standHeadX, s);
    this.head.rotation.y = lerp(curledHeadY, this.headYaw, s);
    this.head.rotation.z = lerp(shiver * 1.2, 0.05 * Math.sin(t * 2.1), s);

    // Left leg (stronger leg)
    this.legs[0].hip.rotation.x = lerp(curledHipRot, leftSwing, s);
    this.legs[0].hip.rotation.z = lerp(-0.08, 0, s);
    this.legs[0].knee.rotation.x = lerp(curledKneeRot, Math.max(0, -leftSwing) * 0.85 + 0.08, s);

    // Right leg (injured limping leg)
    this.legs[1].hip.rotation.x = lerp(curledHipRot + 0.08, rightSwing - 0.08 * moving, s);
    this.legs[1].hip.rotation.z = lerp(0.08, 0.04, s);
    this.legs[1].knee.rotation.x = lerp(curledKneeRot - 0.08, Math.max(0, -rightSwing) * 0.35 + 0.22, s);

    // Left arm (swings defensively for balance while limping)
    this.arms[0].shoulder.rotation.x = lerp(curledArmX, -leftSwing * 0.55 - 0.18, s);
    this.arms[0].shoulder.rotation.z = lerp(0.24 + shiver, -0.14 - limpRoll * 0.4, s);
    this.arms[0].elbow.rotation.x = lerp(curledElbowX, -0.52 - 0.15 * moving, s);

    // Right arm (bandaged — clutched protectively against chest/ribs while following)
    this.arms[1].shoulder.rotation.x = lerp(curledArmX, -0.52 + breath, s);
    this.arms[1].shoulder.rotation.z = lerp(-0.24 - shiver, 0.34, s);
    this.arms[1].elbow.rotation.x = lerp(curledElbowX, -1.28, s);
    this.arms[1].elbow.rotation.y = lerp(0.2, -0.45, s);
  }
}

// ---------------------------------------------------------------- procedural WebAudio survivor sounds

const earPos = (pos) => ({ x: pos.x, y: 1.35, z: pos.z });

export const SurvivorSounds = {
  /** Fragile, breathy descending whimper when curled up or frightened. */
  whimper(audio, pos) {
    const at = earPos(pos);
    const pitch = rand(0.92, 1.08);
    // Shaky breathy inhale
    audio.burst({ at, duration: 0.18, freq: 1100 * pitch, sweepTo: 1500 * pitch, type: 'bandpass', q: 4, gain: 0.65, attack: 0.06, echo: 0.45 });
    // Soft trembling vocal whimper (two closely spaced harmonic tones drooping down)
    audio.tone({ at, type: 'triangle', from: 430 * pitch, to: 300 * pitch, duration: 0.42, gain: 0.11, attack: 0.07, delay: 0.18, echo: 0.55 });
    audio.tone({ at, type: 'sine', from: 860 * pitch, to: 580 * pitch, duration: 0.36, gain: 0.045, attack: 0.08, delay: 0.19, echo: 0.5 });
    audio.burst({ at, duration: 0.35, freq: 950 * pitch, sweepTo: 650 * pitch, type: 'bandpass', q: 5, gain: 0.45, attack: 0.06, delay: 0.18, echo: 0.45 });
  },

  /** Hushed whispered two-syllable plea ("wait..." / choked sob) when helped or calling while following. */
  hushedPlea(audio, pos) {
    const at = earPos(pos);
    const pitch = rand(0.94, 1.06);
    // Breathy consonant onset ("w-" / "p-")
    audio.burst({ at, duration: 0.11, freq: 1450 * pitch, sweepTo: 950 * pitch, type: 'bandpass', q: 3.5, gain: 0.7, attack: 0.02, echo: 0.4 });
    // Quiet hoarse voice formant
    audio.tone({ at, type: 'triangle', from: 350 * pitch, to: 265 * pitch, duration: 0.34, gain: 0.1, attack: 0.04, delay: 0.05, echo: 0.5 });
    audio.burst({ at, duration: 0.24, freq: 1200 * pitch, sweepTo: 820 * pitch, type: 'bandpass', q: 5, gain: 0.5, attack: 0.03, delay: 0.07, echo: 0.45 });
    // Trailing shaky exhale
    audio.burst({ at, duration: 0.22, freq: 1900, sweepTo: 1100, type: 'bandpass', q: 3, gain: 0.35, attack: 0.04, delay: 0.34, echo: 0.35 });
  },

  /** Ragged shaky breathing while limping along. */
  raggedBreath(audio, pos) {
    const at = earPos(pos);
    audio.burst({ at, duration: 0.16, freq: 820, sweepTo: 1250, type: 'bandpass', q: 3.5, gain: 0.55, attack: 0.05, echo: 0.3 });
    audio.burst({ at, duration: 0.24, freq: 1050, sweepTo: 620, type: 'bandpass', q: 3, gain: 0.48, attack: 0.04, delay: 0.2, echo: 0.3 });
  },

  /** Soft limping shoe scuff on the floor. */
  limpStep(audio, pos, running = false, drag = false) {
    const at = { x: pos.x, y: 0.1, z: pos.z };
    const weight = running ? 1.1 : 0.7;
    if (drag) {
      audio.burst({ at, duration: 0.14, freq: 950, sweepTo: 520, type: 'bandpass', q: 2, gain: 0.75 * weight, attack: 0.02, echo: 0.25 });
    } else {
      audio.burst({ at, duration: 0.08, freq: 280, sweepTo: 140, type: 'lowpass', gain: 0.9 * weight, echo: 0.2 });
      audio.burst({ at, duration: 0.06, freq: 1400, type: 'bandpass', q: 2, gain: 0.4 * weight, delay: 0.02, echo: 0.2 });
    }
  },
};
