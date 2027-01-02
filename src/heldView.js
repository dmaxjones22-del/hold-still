// The item in the player's hand: drawn over the finished view in first person, and in co-op in a teammate's hand.
// Everything here works from an item's kind, its model and its GRIPS entry, so a new item needs no code of its own.
import * as THREE from 'three';
import { GRIPS, ITEM_NAMES, WORLD_SCALE, buildItem } from './itemModels.js';
import { loadFlashlightSkin, placeholderFlashlightSkin, setFlashlightLens, torchSpec, attachTorchToHand } from './flashlightSkin.js';
import { Embers } from './flashlightEffects.js';

let heldFlashlightSkin = 'torch_standard';
export function setHeldFlashlightSkin(id) {
  heldFlashlightSkin = id || 'torch_standard';
}
import { Shape } from './itemKit.js';
import { buildCamera } from './modes/evidence.js';
import { buildFuel, buildKeys } from './modes/getaway.js';
import { buildMedicine } from './modes/supply.js';

const { clamp, damp, smoothstep } = THREE.MathUtils;

/** These glow while they are held, in this colour. It is only for show: they don't light the room until they are used. */
const GLOW = { flare: 0xff4a2a, worklamp: 0xffd890, handwarmer: 0xff7a30, soulcandle: 0x6aa8ff };

/** Mission things have no item model, so the prop from the floor is shrunk to fit the hand. */
const palm = (r, z = 0) => ({ at: [0, r, z], thumb: [1, 0, 0], wrist: [0, 0, 1], r });
const MISSION = {
  medicine: { build: buildMedicine, scale: 0.45, grip: { at: [0, 0.06, 0], thumb: [0, 1, 0], wrist: [0, 0, 1], r: 0.04 } },
  camera: { build: buildCamera, scale: 0.3, grip: palm(0.07) },
  fuel: { build: buildFuel, scale: 0.32, grip: { at: [0.019, 0.152, 0], thumb: [-1, 0, 0], wrist: [0, 0.5, 0.85], r: 0.012 } },
  carkeys: { build: buildKeys, scale: 0.45, grip: { at: [0, 0.03, 0], thumb: [0, 1, 0], wrist: [0, 0, 1], r: 0.01 } },
};

/** Grips wider than this rest on an open palm. */
const PALM = 0.045;

/** The grip as directions: along the thumb, towards the wrist, and out through the back of the hand. */
function gripOf(kind) {
  const grip = GRIPS[kind] ?? MISSION[kind]?.grip ?? palm(0.08);
  const thumb = new THREE.Vector3(...grip.thumb).normalize();
  const wrist = new THREE.Vector3(...grip.wrist);
  wrist.addScaledVector(thumb, -wrist.dot(thumb)).normalize();
  return { at: new THREE.Vector3(...grip.at), thumb, wrist, back: thumb.clone().cross(wrist), r: grip.r };
}

/** Long things that lie along the thumb are held up like a torch. The rest stay the way up they stand. */
const isTorch = ({ thumb, r }) => r < PALM && thumb.x > 0.7;

function build(kind) {
  const lit = kind in GLOW ? { lit: true } : {};
  if (kind === 'flashlight') return placeholderFlashlightSkin(heldFlashlightSkin);
  if (kind in ITEM_NAMES) return buildItem(kind, lit);
  const mission = MISSION[kind];
  if (!mission) return null;
  const group = new THREE.Group();
  const prop = mission.build();
  prop.scale.setScalar(mission.scale);
  return group.add(prop);
}

// ------------------------------------------------------------------ first person

const SKIN = new THREE.MeshStandardMaterial({ color: 0xa87a5e, roughness: 0.85, flatShading: true });
const SLEEVE = new THREE.MeshStandardMaterial({ color: 0x3d5068, roughness: 0.95, flatShading: true });
const ELBOW = new THREE.Vector3(0.3, -0.45, 0.9);

/** A right hand closed on the grip, in the item's own space. `turn` is how the item is turned towards the player. */
function buildHand(kind, turn) {
  const { at, thumb, wrist, back, r } = gripOf(kind);
  const point = (along, down, out) => at.clone().addScaledVector(thumb, along).addScaledVector(wrist, down).addScaledVector(back, out);
  const all = [0, 0, 1, 1]; // no texture, so any area will do
  const up = back.toArray();
  const skin = new Shape();
  skin.sweep([point(0, 0.085, r + 0.014), point(0, 0.06, r + 0.013), point(0, 0.02, r + 0.012), point(0, -0.004, r + 0.01)],
    (i) => [[0.024, 0.017], [0.035, 0.016], [0.04, 0.013], [0.038, 0.009]][i], 6, all, { up });

  /** Bends a finger round the grip, `from` and `to` in metres; negative goes round the wrist side, for the thumb. */
  const finger = (along, from, to, thick) => {
    const bend = r + thick;
    const limit = to < 0 ? 2.7 : 4;
    const [a, b] = [from, to].map((length) => clamp(length / bend, -limit, limit));
    const steps = 6;
    skin.sweep(Array.from({ length: steps }, (_, i) => {
      const angle = a + ((b - a) * i) / (steps - 1);
      return point(along(i / (steps - 1)), -Math.sin(angle) * bend, Math.cos(angle) * bend);
    }), (i) => thick * (1 - 0.05 * i), 5, all, { up: thumb.toArray() });
  };
  [[0.029, 0.076], [0.0098, 0.085], [-0.0095, 0.08], [-0.028, 0.066]].forEach(([along, length]) => finger(() => along, -0.004, length, 0.0092));
  finger((t) => 0.03 + Math.sin(t * Math.PI) * 0.012, -0.03, -0.092, 0.0105);

  // The wrist bends so that the forearm always comes from the player's side, even for things carried by a handle.
  const forearm = wrist.clone().applyQuaternion(turn);
  if (forearm.y > 0.3) forearm.set(1, -1.1, -0.7);
  forearm.add(ELBOW);
  forearm.normalize().applyQuaternion(turn.clone().invert());
  const elbow = point(0, 0.09, r + 0.014).addScaledVector(forearm, 0.22);
  const sleeve = new Shape();
  sleeve.sweep([point(0, 0.08, r + 0.014), point(0, 0.09, r + 0.014), elbow], (i) => [0.033, 0.036, 0.055][i], 8, all, { up });
  return new THREE.Group().add(new THREE.Mesh(skin.geometry(), SKIN), new THREE.Mesh(sleeve.geometry(), SLEEVE));
}

/** The held scene has its own lights. Sharing a material with the world's would make three.js rebuild it every frame. */
const ownMaterials = new Map();
function ownMaterial(material) {
  if (!ownMaterials.has(material)) ownMaterials.set(material, material.clone());
  return ownMaterials.get(material);
}

const FOV = 50;
/** Where the middle of the item sits, in metres from the eye: between the pockets and the fuse panel of the HUD. */
const REST = { x: 0.14, y: -0.06, z: -0.46 };
/** Things carried by a handle hang this much lower, to keep the arm out of the view. */
const HANG = 0.04;
const RAISE_SECONDS = 0.22;
const LOWER_SECONDS = 0.13;
const USE_SECONDS = 0.34;
/** How far into a use the item leaves the hand. */
const RELEASE = 0.3;

export class HeldView {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 3);
    this.rest = { ...REST };
    // Just enough to make out what it is with every light off.
    this.fill = new THREE.HemisphereLight(0xb8c4d0, 0x4a4038, 0.8);
    this.key = new THREE.DirectionalLight(0xffefd2, 0);
    this.key.position.set(-0.6, 0.7, 1);
    this.glow = new THREE.PointLight(0xffffff, 0, 1.2, 1.6);
    this.holder = new THREE.Group();
    this.scene.add(this.fill, this.key, this.glow, this.holder);
    this.models = new Map();
    this.embers = null;
    this.around = new THREE.Color();
    this.reset();
    this.show('bottle'); // gives warmUp something to compile
  }

  reset() {
    if (this.kind) this.show(null);
    this.slot = -1;
    this.raised = 0;
    this.using = 0;
    this.time = 0;
    this.lag = { x: 0, y: 0 };
    this.last = null;
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    // Further in on narrow windows, so it stays in the picture.
    this.rest.x = Math.min(REST.x, -REST.z * Math.tan((FOV * Math.PI) / 360) * aspect * 0.5);
  }

  /** Not while caught, down, spectating or hiding. Menus are main.js's business. */
  get visible() {
    const { mode, coop, player } = this.game;
    const torch = this.objectiveTorch?.visible;
    return Boolean(mode === 'playing' && (this.kind || torch) && !coop?.out && player.tuck < 0.5);
  }

  /** Swaps what is in the hand. */
  show(kind) {
    this.holder.clear();
    this.kind = kind;
    this.model = null;
    if (!kind) return;
    const cacheKey = kind === 'flashlight' ? `flashlight:${heldFlashlightSkin}` : kind;
    if (!this.models.has(cacheKey)) this.models.set(cacheKey, this.assemble(kind));
    this.model = this.models.get(cacheKey);
    if (kind === 'flashlight') this.#upgradeFlashlight(cacheKey);
    if (!this.model) {
      this.kind = null;
      return;
    }
    this.model.item.visible = true;
    this.holder.add(this.model.root);
    this.glow.color.setHex(GLOW[kind] ?? 0);
  }

  #upgradeFlashlight(cacheKey) {
    const skin = heldFlashlightSkin;
    loadFlashlightSkin(skin).then((item) => {
      if (heldFlashlightSkin !== skin || !item) return;
      const assembled = this.assemble('flashlight', item);
      if (!assembled) return;
      this.models.set(cacheKey, assembled);
      if (this.kind === 'flashlight') {
        this.holder.clear();
        this.model = assembled;
        this.holder.add(assembled.root);
        setFlashlightLens(assembled.item, !!this.game?.player?.flashlightOn);
      }
    }).catch(() => {});
  }

  assemble(kind, ready = null) {
    const item = ready ?? build(kind);
    if (!item) return null;
    item.traverse((part) => {
      if (!part.isMesh) return;
      part.material = ownMaterial(part.material);
      part.castShadow = part.receiveShadow = false;
    });
    const root = new THREE.Group();
    const grip = gripOf(kind);
    // Reward torches are modelled with the grip at the origin and the beam along +Z.
    // The held-view camera looks down -Z, so turn the beam away from the eye.
    const rewardTorch = kind === 'flashlight' && item.name !== 'flashlight-placeholder' && !item.userData.placeholder;
    if (rewardTorch) root.rotation.y = Math.PI;
    // The wrist points back at the player. The hand mirror instead shows them its glass.
    else if (isTorch(grip)) root.rotation.z = Math.PI / 2;
    else if (kind === 'mirror') root.rotation.x = Math.PI / 2;
    else if (grip.wrist.y > 0.3) root.rotation.y = Math.PI;
    root.add(item, buildHand(kind, root.quaternion));
    if (!rewardTorch) {
      const middle = new THREE.Box3().setFromObject(item).getCenter(new THREE.Vector3()).applyEuler(root.rotation);
      root.position.copy(middle).negate();
    }
    if (grip.wrist.y > 0.3) root.position.y -= HANG;
    const flame = item.getObjectByName('flame');
    const light = kind in GLOW ? (flame ? flame.position.clone() : new THREE.Vector3(0, 0.08, 0)) : null;
    return { root, item, flame, light, crank: item.getObjectByName('crank'), dancer: item.getObjectByName('dancer') };
  }

  /** The selected item was just used: a quick throw, and the hand drops away empty if that spent it. */
  use() {
    if (this.kind) this.using = USE_SECONDS;
  }

  update(dt) {
    const { player } = this.game;
    this.time += dt;
    const kind = player.locker ? null : player.inventory.current;
    const slot = kind ? player.inventory.selected : -1;

    if (this.using > 0) {
      this.using = Math.max(0, this.using - dt);
      const spent = slot !== this.slot || kind !== this.kind;
      if (spent && this.model && this.using < USE_SECONDS * (1 - RELEASE)) this.model.item.visible = false;
      if (spent && this.using === 0) this.raised = 0;
    } else if (kind !== this.kind || slot !== this.slot) {
      this.raised = Math.max(0, this.raised - dt / LOWER_SECONDS);
      if (this.raised === 0 || !this.kind) {
        this.raised = 0;
        this.show(kind);
        this.slot = slot;
      }
    } else if (this.kind) this.raised = Math.min(1, this.raised + dt / RAISE_SECONDS);

    if (!this.model) return;
    this.pose(dt);
    this.light();
    this.#syncEmbers(dt);
  }

  #syncEmbers(dt) {
    const spec = torchSpec(heldFlashlightSkin);
    const on = this.kind === 'flashlight' && !!this.game?.player?.flashlightOn && (spec?.embers ?? 0) > 0;
    if (!on) {
      if (this.embers) this.embers.visible = false;
      return;
    }
    if (!this.embers || this.embers.userData.count !== spec.embers) {
      this.embers?.removeFromParent();
      this.embers?.dispose?.();
      this.embers = new Embers({ count: spec.embers, angle: this.game?.player?.light?.angle ?? 0.42 });
      this.embers.userData.count = spec.embers;
      this.embers.rotation.y = Math.PI;
      this.camera.add(this.embers);
    }
    this.embers.visible = true;
    this.embers.update(dt);
  }

  pose(dt) {
    const { player } = this.game;
    const motion = player.cameraMotion;
    // Trails a little behind the view as it turns.
    const { yaw, pitch } = player;
    const before = this.last ?? { yaw, pitch };
    this.last = { yaw, pitch };
    const turned = Math.atan2(Math.sin(yaw - before.yaw), Math.cos(yaw - before.yaw));
    this.lag.x = clamp(damp(this.lag.x + turned * 0.12, 0, 11, dt), -0.035, 0.035);
    this.lag.y = clamp(damp(this.lag.y - (pitch - before.pitch) * 0.12, 0, 11, dt), -0.03, 0.03);

    const step = player.sway * motion;
    const down = 1 - smoothstep(this.raised, 0, 1);
    const swing = this.using > 0 ? Math.sin((1 - this.using / USE_SECONDS) * Math.PI) : 0;
    this.holder.position.set(
      this.rest.x + this.lag.x * motion + Math.sin(player.bob) * step * 0.009 - swing * 0.05,
      REST.y + this.lag.y * motion - Math.abs(Math.cos(player.bob)) * step * 0.011 + Math.sin(this.time * 1.5) * 0.0018 * motion - down * 0.3 + swing * 0.05,
      REST.z - swing * 0.16,
    );
    this.holder.rotation.set(0.3 - down * 0.5 - swing * 0.55, -0.12 + this.lag.x * motion * 2, Math.sin(player.bob) * step * 0.02);

    const { flame, crank, dancer } = this.model;
    if (flame) flame.scale.setScalar(player.reduceFlashing ? 1 : 0.86 + Math.random() * 0.28);
    if (crank && this.using > 0) {
      crank.rotation.x += dt * 14;
      dancer.rotation.y += dt * 6;
    }
  }

  /** Follows the light the player stands in, so it doesn't look pasted on. */
  light() {
    const { player, world } = this.game;
    this.around.setRGB(0, 0, 0);
    for (const { x, z, light } of world.lamps) {
      const near = (x - player.x) ** 2 + (z - player.z) ** 2;
      if (near < 64 && light.intensity > 0) this.around.add(_colour.copy(light.color).multiplyScalar((light.intensity * 0.05) / (4 + near)));
    }
    // What comes back off the walls from the flashlight.
    const beam = (player.beam / 95) * 0.55 + player.burst * 1.5;
    this.around.add(_colour.setHex(0xffefd2).multiplyScalar(beam));
    this.key.color.copy(this.around);
    this.key.intensity = 1;

    const { light, root, item, flame } = this.model;
    this.glow.intensity = light && item.visible ? 0.09 * (flame?.scale.x ?? 1) : 0;
    if (!light) return;
    this.holder.updateMatrixWorld(true);
    root.localToWorld(this.glow.position.copy(light));
  }
}

const _colour = new THREE.Color();

// ------------------------------------------------------------------ a teammate's hand

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _parent = new THREE.Quaternion();
/** Forearm raised in front of them, in the avatar's space (+Z is its front, and its right hand is at -X). */
const FORWARD = new THREE.Vector3(0.12, -0.22, 1).normalize();
const UP = new THREE.Vector3(0, 1, 0);

/** Puts an item in a survivor model's right hand, and raises that forearm while there is one. */
export class AvatarHand {
  constructor(mesh) {
    this.mesh = mesh;
    this.kind = null;
    this.items = new Map();
    mesh?.traverse((node) => {
      if (/^hand_?\.?R$/i.test(node.name)) this.bone = node;
    });
  }

  /** Call after the avatar's animation, which would undo the raised arm. */
  update(kind) {
    if (!this.bone) return;
    if (kind !== this.kind) {
      this.item?.removeFromParent();
      this.kind = kind;
      const cacheKey = kind === 'flashlight' ? `flashlight:${heldFlashlightSkin}` : kind;
      if (kind && !this.items.has(cacheKey)) this.items.set(cacheKey, this.attach(kind));
      this.item = kind ? this.items.get(cacheKey) : null;
      if (this.item) this.#seat(this.item);
      if (kind === 'flashlight') this.#upgradeFlashlight(cacheKey);
    }
    if (this.item && !this.item.userData.skinnedTorch) this.raise(this.item.userData.roll);
  }

  #seat(item) {
    const spec = this.kind === 'flashlight' ? torchSpec(heldFlashlightSkin) : null;
    if (spec?.attach) {
      item.removeFromParent();
      attachTorchToHand(this.mesh, item, spec);
      return;
    }
    this.bone.add(item);
  }

  #upgradeFlashlight(cacheKey) {
    const skin = heldFlashlightSkin;
    loadFlashlightSkin(skin).then((item) => {
      if (heldFlashlightSkin !== skin || this.kind !== 'flashlight' || !item) return;
      const next = this.attach('flashlight', item);
      if (!next) return;
      this.item?.removeFromParent();
      this.items.set(cacheKey, next);
      this.item = next;
      this.#seat(next);
    }).catch(() => {});
  }

  attach(kind, ready = null) {
    const item = ready ?? build(kind);
    if (!item) return null;
    item.traverse((part) => { if (part.isMesh) part.castShadow = false; });
    const spec = kind === 'flashlight' ? torchSpec(heldFlashlightSkin) : null;
    if (spec?.attach && this.mesh) {
      item.userData.roll = 0;
      item.userData.skinnedTorch = true;
      return item;
    }
    const { at, thumb, wrist, back, r } = gripOf(kind);
    // In the hand bone, the fingers run along +Y, the palm faces +X and the thumb is on the -Z side.
    const turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0))
      .multiply(new THREE.Matrix4().makeBasis(thumb, wrist, back).transpose());
    item.scale.setScalar(WORLD_SCALE);
    item.quaternion.setFromRotationMatrix(turn);
    item.position.copy(at).multiplyScalar(-WORLD_SCALE).applyMatrix4(turn);
    item.position.x += r * WORLD_SCALE + 0.02;
    item.position.y += 0.07;
    // How far to turn the wrist so that the item is the right way up: 0 is a fist with the thumb on top.
    const upright = Math.abs(thumb.y) < 0.5 && (r >= PALM || thumb.x < -0.5);
    item.userData.roll = upright ? Math.sign(back.y) * -Math.PI / 2 : 0;
    return item;
  }

  raise(roll) {
    const forearm = this.bone.parent;
    this.mesh.updateWorldMatrix(true, false);
    forearm.parent.updateWorldMatrix(true, false);
    // Forearm along FORWARD with the thumb up, then rolled.
    const side = _side.copy(FORWARD).cross(UP).normalize();
    _m.makeBasis(side.negate(), FORWARD, _up.copy(side).cross(FORWARD));
    this.mesh.getWorldQuaternion(_q).multiply(_target.setFromRotationMatrix(_m));
    _q.multiply(_target.setFromAxisAngle(UP, roll));
    forearm.parent.getWorldQuaternion(_parent).invert();
    forearm.quaternion.copy(_parent.multiply(_q));
    this.bone.quaternion.identity();
  }
}

const _side = new THREE.Vector3();
const _up = new THREE.Vector3();
const _target = new THREE.Quaternion();
