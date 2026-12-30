// The mirrors, dark windows and puddles the Reflection can stand behind. Real mirrors would mean drawing the building
// twice, so each is dark glass with a figure that fades in as it notices you.
import * as THREE from 'three';

const SIZE = { mirror: [0.8, 1.7], window: [1.2, 1.2], puddle: [1.5, 1.3] };
const MIDDLE = { mirror: 1.2, window: 1.55, puddle: 0.03 };
const FRAME = { mirror: 0x4a3a26, window: 0x3a4042 };

function figureShape() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.24, -0.8);
  shape.lineTo(-0.27, 0.2);
  shape.quadraticCurveTo(-0.27, 0.42, -0.08, 0.45);
  shape.absarc(0, 0.6, 0.13, Math.PI * 1.25, Math.PI * -0.25, true);
  shape.lineTo(0.08, 0.45);
  shape.quadraticCurveTo(0.27, 0.42, 0.27, 0.2);
  shape.lineTo(0.24, -0.8);
  return shape;
}

export class SurfaceMeshes {
  constructor(scene, level, surfaces) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.time = 0;
    this.byId = new Map(surfaces.map((surface) => [surface.id, this.build(surface, level)]));
  }

  build({ x, z, dx, dz, look }, level) {
    const group = new THREE.Group();
    const [width, height] = SIZE[look];
    const glass = new THREE.Mesh(
      look === 'puddle' ? new THREE.CircleGeometry(0.75, 18) : new THREE.PlaneGeometry(width, height),
      new THREE.MeshStandardMaterial({ color: 0x1a2426, roughness: 0.06, metalness: 0.85, emissive: 0x0b1214, transparent: look === 'puddle', opacity: 0.85 }),
    );
    group.add(glass);
    const figure = new THREE.Mesh(new THREE.ShapeGeometry(figureShape(), 8), new THREE.MeshBasicMaterial({ color: 0x55686c, transparent: true, opacity: 0, depthWrite: false }));
    figure.position.z = 0.012;
    figure.scale.setScalar(look === 'window' ? 0.75 : 0.95);
    figure.position.y = look === 'window' ? -0.12 : -0.05;
    group.add(figure);
    const cracks = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.35 + Math.random() * 0.5), new THREE.MeshBasicMaterial({ color: 0x9fb0b2 }));
      crack.rotation.z = (i / 9) * Math.PI * 2;
      crack.position.set(Math.sin(-crack.rotation.z) * 0.2, Math.cos(crack.rotation.z) * 0.2, 0.014);
      cracks.add(crack);
    }
    cracks.visible = false;
    group.add(cracks);
    if (look !== 'puddle') {
      const wood = new THREE.MeshStandardMaterial({ color: FRAME[look], roughness: 0.8 });
      for (const [w, h, px, py] of [[width + 0.12, 0.07, 0, height / 2], [width + 0.12, 0.07, 0, -height / 2], [0.07, height, width / 2, 0], [0.07, height, -width / 2, 0], ...(look === 'window' ? [[0.04, height, 0, 0]] : [])]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), wood);
        bar.position.set(px, py, 0.01);
        group.add(bar);
      }
    }
    group.position.set(x, level.heightAt(x, z) + MIDDLE[look], z);
    if (look === 'puddle') group.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dz));
    else group.rotation.y = Math.atan2(-dx, -dz);
    this.root.add(group);
    return { figure, cracks };
  }

  /** `behind` is the one it is standing at, and `meter` how much of it shows. */
  show(surfaces, behind, meter, dt) {
    this.time += dt;
    for (const { id, closed } of surfaces) {
      const { figure, cracks } = this.byId.get(id);
      const target = !closed && behind?.id === id ? 0.08 + meter * 0.75 : 0;
      figure.material.opacity += (target - figure.material.opacity) * (1 - Math.exp(-5 * dt));
      figure.position.x = Math.sin(this.time * 0.7) * 0.02;
      cracks.visible = closed === 'smashed';
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((node) => {
      node.geometry?.dispose();
      node.material?.dispose();
    });
  }
}
