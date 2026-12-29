// Merges small meshes into one per material, so props built from dozens of boxes cost only a few draw calls.
import * as THREE from 'three';

const ATTRIBUTES = [['position', 3], ['normal', 3], ['uv', 2]];

function concat(geometries, name) {
  const arrays = geometries.map((geometry) => geometry.getAttribute(name).array);
  const merged = new Float32Array(arrays.reduce((length, array) => length + array.length, 0));
  let offset = 0;
  for (const array of arrays) {
    merged.set(array, offset);
    offset += array.length;
  }
  return merged;
}

/** Replaces the meshes under `root` with one merged mesh per material. Anything in `movingParts` is left alone. */
export function bake(root, movingParts = []) {
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();
  const batches = new Map();

  const collect = (object) => {
    for (const child of [...object.children]) {
      if (movingParts.includes(child)) continue;
      collect(child);
      // InstancedMesh is a Mesh, but merging would drop every instance matrix — leave them alone.
      if (!child.isMesh || child.isInstancedMesh) continue;
      const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, child.matrixWorld));
      const key = `${child.material.uuid}/${child.castShadow}`;
      if (!batches.has(key)) batches.set(key, { mesh: child, geometries: [] });
      batches.get(key).geometries.push(geometry);
      child.removeFromParent();
    }
  };
  collect(root);

  for (const { mesh, geometries } of batches.values()) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of ATTRIBUTES) geometry.setAttribute(name, new THREE.BufferAttribute(concat(geometries, name), size));
    const merged = new THREE.Mesh(geometry, mesh.material);
    merged.castShadow = mesh.castShadow;
    merged.receiveShadow = mesh.receiveShadow;
    root.add(merged);
  }
  return root;
}
