// Invisible stand-in until GLBs load (title/menu); implements the model hooks monsters expect.
import * as THREE from 'three';

export function createPlaceholderBody() {
  const root = new THREE.Group();
  root.visible = false;
  const face = new THREE.Object3D();
  face.position.y = 1.6;
  face.position.z = 0.12;
  root.add(face);
  const body = {
    root,
    face,
    usesGlb: false,
    update() {},
    facePosition() {
      return face.getWorldPosition(new THREE.Vector3());
    },
    putFaceAt(point) {
      root.position.add(point.clone().sub(body.facePosition()));
    },
    alignFace() {},
  };
  return body;
}