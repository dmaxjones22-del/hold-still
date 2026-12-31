/** AABB + camera push — no Three.js, so spectate tests stay light. */

export function ragdollAabb(doll) {
  if (!doll) return null;
  let minX = Infinity; let minY = Infinity; let minZ = Infinity;
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity;
  for (const { body, link } of Object.values(doll.bodies ?? {})) {
    const [sx, sy, sz] = link.size;
    minX = Math.min(minX, body.position.x - sx);
    minY = Math.min(minY, body.position.y - sy);
    minZ = Math.min(minZ, body.position.z - sz);
    maxX = Math.max(maxX, body.position.x + sx);
    maxY = Math.max(maxY, body.position.y + sy);
    maxZ = Math.max(maxZ, body.position.z + sz);
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/** Push a camera point outside corpse AABBs so spectate/kill cams are not inside the mesh. */
export function clearCameraFromRagdolls(pos, dolls, pad = 0.35) {
  const p = { x: pos.x, y: pos.y, z: pos.z };
  for (const doll of dolls ?? []) {
    const box = ragdollAabb(doll);
    if (!box) continue;
    if (p.x < box.minX - pad || p.x > box.maxX + pad) continue;
    if (p.y < box.minY - pad || p.y > box.maxY + pad) continue;
    if (p.z < box.minZ - pad || p.z > box.maxZ + pad) continue;
    p.y = box.maxY + pad + 0.15;
    const cx = (box.minX + box.maxX) / 2;
    const cz = (box.minZ + box.maxZ) / 2;
    const dx = p.x - cx;
    const dz = p.z - cz;
    const len = Math.hypot(dx, dz) || 1;
    p.x = cx + (dx / len) * (Math.max(box.maxX - box.minX, box.maxZ - box.minZ) / 2 + pad + 0.4);
    p.z = cz + (dz / len) * (Math.max(box.maxX - box.minX, box.maxZ - box.minZ) / 2 + pad + 0.4);
  }
  return p;
}
