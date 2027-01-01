// Draws Patient Zero bodies and raised zombies. Bodies lie on the floor; zombies reuse the survivor
// rig and Patient Zero clips (Rise, Idle, Shamble, Grab) as the clip sheet describes.
import * as THREE from 'three';
import { cloneInstance, hasTemplate, templateAnimations } from './glbCache.js';

const BODY_COLOUR = 0x6a5348;
const ZOMBIE_TINT = 0x8a9a72;

function makeBodyMesh() {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: BODY_COLOUR, roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 1.15), cloth);
  torso.position.y = 0.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), cloth);
  head.position.set(0, 0.16, 0.62);
  group.add(torso, head);
  return group;
}

function makeFallbackZombie() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: ZOMBIE_TINT, roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.05, 4, 8), mat);
  body.position.y = 0.9;
  group.add(body);
  return { root: group, mixer: null, actions: {}, current: null, clip: null };
}

function playOn(view, name, { once = false } = {}) {
  if (!view?.mixer) return;
  const action = view.actions[name] ?? view.actions.Idle ?? view.actions.Walk ?? Object.values(view.actions)[0];
  if (!action || view.clip === name) return;
  const prev = view.current;
  action.reset();
  action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  action.clampWhenFinished = once;
  action.fadeIn(0.08).play();
  if (prev && prev !== action) action.crossFadeFrom(prev, 0.08, false);
  view.current = action;
  view.clip = name;
}

export class InfectedView {
  constructor(scene) {
    this.scene = scene;
    this.bodies = new Map();
    this.zombies = new Map();
  }

  clear() {
    for (const mesh of this.bodies.values()) this.scene.remove(mesh);
    for (const view of this.zombies.values()) this.scene.remove(view.root);
    this.bodies.clear();
    this.zombies.clear();
  }

  sync(state, dt = 0) {
    if (!state) {
      this.clear();
      return;
    }
    const seenBodies = new Set();
    for (const body of state.bodies ?? []) {
      seenBodies.add(body.id);
      let mesh = this.bodies.get(body.id);
      if (!mesh) {
        mesh = makeBodyMesh();
        this.scene.add(mesh);
        this.bodies.set(body.id, mesh);
      }
      mesh.position.set(body.x, 0, body.z);
      mesh.visible = body.status !== 'risen';
      mesh.rotation.x = body.status === 'raising' ? -0.35 : 0;
      const shade = {
        salted: 0xd8d2c4, burned: 0x3a2218, covered: 0xcfc6b4, weighed: 0x4a4038, raising: 0x7a4038,
      }[body.status];
      mesh.traverse((node) => {
        if (node.material?.color && shade) node.material.color.setHex(shade);
      });
    }
    for (const [id, mesh] of this.bodies) {
      if (!seenBodies.has(id)) {
        this.scene.remove(mesh);
        this.bodies.delete(id);
      }
    }

    const seenZombies = new Set();
    for (const zombie of state.zombies ?? []) {
      seenZombies.add(zombie.id);
      let view = this.zombies.get(zombie.id);
      if (!view) {
        view = this.spawnZombie();
        this.scene.add(view.root);
        this.zombies.set(zombie.id, view);
      }
      view.root.position.set(zombie.x, 0, zombie.z);
      view.root.rotation.y = zombie.heading ?? 0;
      const clip = zombie.state === 'rise' ? 'Rise'
        : zombie.state === 'grab' ? 'Grab'
          : (zombie.speed ?? 0) > 0.2 ? 'Shamble' : 'Idle';
      playOn(view, clip, { once: clip === 'Rise' || clip === 'Grab' });
      view.mixer?.update(dt);
    }
    for (const [id, view] of this.zombies) {
      if (!seenZombies.has(id)) {
        this.scene.remove(view.root);
        this.zombies.delete(id);
      }
    }
  }

  spawnZombie() {
    if (hasTemplate('survivor')) {
      try {
        const body = cloneInstance('survivor');
        if (body?.mixer) {
          for (const clip of templateAnimations('patientzero')) {
            if (!body.actions[clip.name]) body.actions[clip.name] = body.mixer.clipAction(clip);
          }
          const death = body.actions.Death;
          if (death) {
            death.reset();
            death.setLoop(THREE.LoopOnce, 1);
            death.clampWhenFinished = true;
            death.play();
            death.time = death.getClip().duration;
            body.mixer.update(0);
          }
          return { root: body.root, mixer: body.mixer, actions: body.actions, current: death ?? null, clip: death ? 'Death' : null };
        }
      } catch { /* placeholder until the survivor GLB is in */ }
    }
    return makeFallbackZombie();
  }
}
