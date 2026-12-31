import { clearCameraFromRagdolls } from '../models/ragdollCam.js';

/** Camera behind a living teammate: pull back, shrink if a wall is in the way. */
export function spectateCameraOffset(target, level, ragdolls = []) {
  const yaw = target.yaw ?? 0;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const eyeY = (target.ground ?? 0) + (target.eye || 1.65) + 0.08;
  let back = 1.55;
  while (back > 0.45) {
    const cx = target.x - fx * back;
    const cz = target.z - fz * back;
    const cell = level?.cellAt?.(cx, cz);
    if (!level?.blocksMovement?.(cell)) break;
    back -= 0.2;
  }
  const dist = Math.hypot(fx * back, fz * back);
  const cleared = clearCameraFromRagdolls(
    { x: target.x - fx * back, y: eyeY, z: target.z - fz * back },
    ragdolls,
  );
  return {
    x: cleared.x,
    y: cleared.y,
    z: cleared.z,
    yaw,
    pitch: target.pitch ?? 0,
    hideMesh: dist < 0.9,
  };
}
