// Simple humanoid figure for other survivors: PS1-ish blocks, flashlight cone, name tag.
import * as THREE from 'three';

const BODY = 0xb8a990;
const CLOTH = 0x3a3f46;
const BOOT = 0x1a1612;

function makeLabel(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = 'bold 28px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(28, 12, 200, 40);
  ctx.strokeStyle = 'rgba(217,210,192,0.45)';
  ctx.strokeRect(28.5, 12.5, 199, 39);
  ctx.fillStyle = '#d9d2c0';
  ctx.fillText(name.slice(0, 16), 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.y = 2.15;
  return sprite;
}

function box(w, h, d, colour) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.92, metalness: 0.05 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export class RemotePlayer {
  constructor(scene, { id, name }) {
    this.id = id;
    this.name = name || 'Survivor';
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    const torso = box(0.42, 0.58, 0.24, CLOTH);
    torso.position.y = 1.15;
    const head = box(0.28, 0.3, 0.28, BODY);
    head.position.y = 1.6;
    const hips = box(0.4, 0.22, 0.22, CLOTH);
    hips.position.y = 0.78;
    const legL = box(0.14, 0.7, 0.16, BOOT);
    legL.position.set(-0.11, 0.35, 0);
    const legR = box(0.14, 0.7, 0.16, BOOT);
    legR.position.set(0.11, 0.35, 0);
    const armL = box(0.12, 0.55, 0.12, BODY);
    armL.position.set(-0.3, 1.1, 0);
    const armR = box(0.12, 0.55, 0.12, BODY);
    armR.position.set(0.3, 1.1, 0);
    this.body.add(torso, head, hips, legL, legR, armL, armR);
    this.legL = legL;
    this.legR = legR;

    this.light = new THREE.SpotLight(0xffefd2, 0, 22, 0.55, 0.5, 1.3);
    this.light.castShadow = false;
    this.lightTarget = new THREE.Object3D();
    this.root.add(this.light, this.lightTarget);
    this.light.target = this.lightTarget;
    this.light.position.set(0.2, 1.45, 0.05);

    this.label = makeLabel(this.name);
    this.root.add(this.label);

    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.eye = 1.65;
    this.flashlightOn = false;
    this.downed = false;
    this.escaped = false;
    this.living = true;
    this.hidden = false;
    this._tx = 0;
    this._tz = 0;
    this._tyaw = 0;
    this.stride = 0;

    scene.add(this.root);
  }

  setName(name) {
    this.name = name;
    this.root.remove(this.label);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.label = makeLabel(name);
    this.root.add(this.label);
  }

  applyPose(pose) {
    if (!pose) return;
    this._tx = pose.x ?? this._tx;
    this._tz = pose.z ?? this._tz;
    this._tyaw = pose.yaw ?? this._tyaw;
    this.pitch = pose.pitch ?? this.pitch;
    this.eye = pose.eye ?? this.eye;
    this.flashlightOn = !!pose.flashlightOn;
    this.downed = !!pose.downed;
    this.escaped = !!pose.escaped;
    this.living = !this.downed && !this.escaped;
    this.hidden = !!pose.locker;
    this.stamina = pose.stamina;
    this.battery = pose.battery;
    this.fuses = pose.fuses;
    this.inventory = pose.inventory;
    this.isStill = pose.isStill !== false;
    this.fidget = pose.fidget ?? 0;
    this.burst = pose.burst ?? 0;
    this._poseReviving = pose.revivingId || null;
    this.camera = {
      position: { x: pose.x ?? this.x, y: pose.eye ?? 1.65, z: pose.z ?? this.z },
      quaternion: yawPitchQuat(pose.yaw ?? 0, pose.pitch ?? 0),
      fov: 74,
      aspect: 16 / 9,
    };
  }

  update(dt) {
    const blend = 1 - Math.exp(-14 * dt);
    const dx = this._tx - this.x;
    const dz = this._tz - this.z;
    this.x += dx * blend;
    this.z += dz * blend;
    let turn = this._tyaw - this.yaw;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    this.yaw += turn * blend;

    this.root.visible = !this.hidden && !this.escaped;
    this.root.position.set(this.x, this.downed ? -0.55 : 0, this.z);
    this.root.rotation.y = this.yaw;
    this.body.rotation.x = this.downed ? Math.PI / 2 : 0;

    const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    this.stride += speed * dt;
    const swing = Math.sin(this.stride * 8) * Math.min(1, speed / 3) * 0.35;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;

    const aimX = this.x - Math.sin(this.yaw) * 8;
    const aimZ = this.z - Math.cos(this.yaw) * 8;
    this.lightTarget.position.set(aimX, this.eye - Math.sin(this.pitch) * 4, aimZ);
    this.light.position.set(
      this.x + Math.cos(this.yaw) * 0.22,
      this.eye - 0.15,
      this.z - Math.sin(this.yaw) * 0.22,
    );
    this.light.intensity = this.flashlightOn && !this.downed && !this.hidden ? 55 : 0;
    this.label.visible = !this.hidden;
  }

  dispose(scene) {
    scene.remove(this.root);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.light.dispose();
  }
}

function yawPitchQuat(yaw, pitch) {
  const q = new THREE.Quaternion();
  q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  return q;
}

/** Thin stand-in the monster AI can treat like a Player. */
export function makeAvatarProxy(remote) {
  return {
    get x() { return remote.x; },
    get z() { return remote.z; },
    get yaw() { return remote.yaw; },
    get pitch() { return remote.pitch; },
    get eye() { return remote.eye; },
    get flashlightOn() { return remote.flashlightOn; },
    get burst() { return remote.burst || 0; },
    get isStill() { return remote.isStill !== false; },
    get fidget() { return remote.fidget || 0; },
    get locker() { return remote.hidden ? { id: 'remote' } : null; },
    get camera() { return remote.camera; },
    get downed() { return remote.downed; },
    get escaped() { return remote.escaped; },
    get living() { return remote.living; },
    id: remote.id,
    name: remote.name,
  };
}
