// Hallway / corner / strand webs and the nest. Instanced where the same mesh repeats.
import * as THREE from 'three';
import { cloneTemplate, hasTemplate } from '../models/glbCache.js';

const KEY = {
  hallway: 'jorogumo-web-hallway',
  torn: 'jorogumo-web-hallway-torn',
  corner: 'jorogumo-web-corner',
  strands: 'jorogumo-web-strands',
};

export class JorogumoWebs {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'jorogumo-webs';
    game.scene.add(this.group);
    this.nest = null;
    this.burnt = false;
  }

  show(webs, nest, burnt) {
    if (this.burnt !== burnt) {
      this.burnt = burnt;
      this.group.clear();
      this.nest = null;
    }
    if (!this.group.children.length) {
      for (const web of webs ?? []) {
        const key = KEY[web.kind] ?? KEY.hallway;
        if (!hasTemplate(key)) continue;
        const mesh = cloneTemplate(key);
        mesh.position.set(web.x, this.game.level.heightAt(web.x, web.z) + 1.2, web.z);
        mesh.rotation.y = web.yaw ?? 0;
        mesh.frustumCulled = true;
        this.group.add(mesh);
      }
    }
    const nestKey = burnt ? 'jorogumo-nest-burnt' : 'jorogumo-nest';
    if (!this.nest && nest && hasTemplate(nestKey)) {
      this.nest = cloneTemplate(nestKey);
      this.group.add(this.nest);
    }
    if (this.nest && nest) {
      this.nest.position.set(nest.x, this.game.level.heightAt(nest.x, nest.z), nest.z);
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.clear();
    this.nest = null;
  }
}
