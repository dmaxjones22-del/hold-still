// Sprint + crouch slide: momentum, camera dip, loud scrape, brief catch immunity.

export const SLIDE_SECONDS = 0.8;
export const SLIDE_COOLDOWN = 1.15;
export const SLIDE_STAMINA_COST = 0.34;
/** Louder than a sprint footstep (35 m). */
export const SLIDE_NOISE = 48;
export const SLIDE_SPEED_MUL = 1.08;
export const SLIDE_EYE = 0.82;
export const SLIDE_TILT = 0.11;

export function slideImmune(player) {
  return (player?.slideFor ?? 0) > 0;
}

export function canStartSlide(player, { sprinting, keys }) {
  if (!player || player.locker || player.heldFor > 0 || player.slideFor > 0) return false;
  if ((player.slideCooldown ?? 0) > 0) return false;
  if (!sprinting || player.exhausted) return false;
  if (player.stamina < SLIDE_STAMINA_COST + 0.05) return false;
  const moving = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD');
  return moving;
}

export function startSlide(player) {
  player.slideFor = SLIDE_SECONDS;
  player.slideCooldown = SLIDE_COOLDOWN;
  player.stamina = Math.max(0, player.stamina - SLIDE_STAMINA_COST);
  player.crouching = true;
  player.fidget = 0;
  if (player.heldFor > 0) player.heldFor = 0;
}

export function tickSlide(player, dt) {
  player.slideFor = Math.max(0, (player.slideFor ?? 0) - dt);
  player.slideCooldown = Math.max(0, (player.slideCooldown ?? 0) - dt);
}