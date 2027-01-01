import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASE_MAX_STAMINA, OLD_MAX_STAMINA, RECOVERY_SECONDS, STAMINA_SECONDS,
  fillStamina, maxStaminaOf, staminaRatio,
} from '../src/stamina.js';
import { applyPerksToGame, buildPerkModifiers } from '../src/perks.js';
import { applyCharmsToPlayer } from '../src/charms.js';

describe('stamina pool', () => {
  it('raises the base max by 50% and keeps the old per-second rates', () => {
    assert.equal(OLD_MAX_STAMINA, 1);
    assert.equal(BASE_MAX_STAMINA, 1.5);
    assert.equal(STAMINA_SECONDS, 4.5);
    assert.equal(RECOVERY_SECONDS, 7);
    assert.equal(BASE_MAX_STAMINA / (1 / STAMINA_SECONDS), 6.75);
    assert.equal(BASE_MAX_STAMINA / (1 / RECOVERY_SECONDS), 10.5);
  });

  it('starts a player on the new full pool', () => {
    assert.equal(maxStaminaOf({}), 1.5);
    const player = { stamina: 0 };
    fillStamina(player);
    assert.equal(player.stamina, 1.5);
    assert.equal(staminaRatio(player), 1);
  });

  it('applies a max-stamina perk on top of the new base without doubling it', () => {
    const who = { perkMods: { maxStaminaMul: 1.2 }, charmMods: { maxStaminaMul: 1 } };
    assert.ok(Math.abs(maxStaminaOf(who) - 1.8) < 1e-9);
    fillStamina(who);
    assert.ok(Math.abs(who.stamina - 1.8) < 1e-9);
    assert.equal(staminaRatio(who), 1);
  });

  it('does not change Pack Rat or Featherweight stamina', () => {
    assert.equal(buildPerkModifiers(['packRat']).maxStaminaMul, 1);
    assert.equal(buildPerkModifiers(['featherweight']).maxStaminaMul, 1);
    assert.equal(buildPerkModifiers([]).maxStaminaMul, 1);
  });

  it('fills to the perk-adjusted max when perks are applied', () => {
    const player = {
      stamina: 0.2,
      inventory: { slots: [null, null, null], charges: [null, null, null], selected: 0 },
    };
    applyPerksToGame({ player }, []);
    assert.equal(player.stamina, 1.5);
    applyCharmsToPlayer(player, []);
    assert.equal(player.stamina, 1.5);
  });
});

describe('sprint drain', () => {
  it('empties the old pool in 4.5s and the new pool in 6.75s', () => {
    const drain = 1 / STAMINA_SECONDS;
    let oldPool = OLD_MAX_STAMINA;
    let newPool = BASE_MAX_STAMINA;
    for (let t = 0; t < 4.5; t += 0.05) {
      oldPool = Math.max(0, oldPool - 0.05 * drain);
      newPool = Math.max(0, newPool - 0.05 * drain);
    }
    assert.ok(oldPool < 0.02);
    assert.ok(newPool > 0.45);
    for (let t = 0; t < 2.25; t += 0.05) newPool = Math.max(0, newPool - 0.05 * drain);
    assert.ok(newPool < 0.02);
  });
});
