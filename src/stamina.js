// Base stamina pool. Drain and regen stay at the old per-second rates, so a larger pool lasts longer.
export const OLD_MAX_STAMINA = 1;
export const BASE_MAX_STAMINA = OLD_MAX_STAMINA * 1.5;
export const STAMINA_SECONDS = 4.5;
export const RECOVERY_SECONDS = 7;
/** Co-op pose clamp: high enough for Unbroken (+20%) and similar max-stamina mods. */
export const STAMINA_POSE_MAX = 4;

/** Max pool after perk and charm multipliers. Applied once, on top of the new base. */
export function maxStaminaOf(who) {
  const perk = who?.perkMods?.maxStaminaMul ?? 1;
  const charm = who?.charmMods?.maxStaminaMul ?? 1;
  return BASE_MAX_STAMINA * perk * charm;
}

export function staminaRatio(who) {
  const max = maxStaminaOf(who);
  if (!(max > 0)) return 0;
  return Math.max(0, Math.min(1, (who?.stamina ?? 0) / max));
}

export function fillStamina(who) {
  if (who) who.stamina = maxStaminaOf(who);
}

export function staminaAtLeast(who, fraction) {
  return (who?.stamina ?? 0) >= maxStaminaOf(who) * fraction;
}

/** Iron Gut crash: same stamina hit as adrenaline ending. */
export function applyStimCrash(who) {
  const crash = who?.perkMods?.stimCrashMul ?? 1;
  if (!(crash > 1.05) || !who) return;
  who.stamina = Math.max(0, (who.stamina ?? 0) - 0.45 * (crash - 1));
  who.exhausted = (who.stamina ?? 0) < maxStaminaOf(who) * 0.2;
}
