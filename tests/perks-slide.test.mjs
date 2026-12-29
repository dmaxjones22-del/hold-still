import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PERKS, SECOND_WIND_START_BATTERY, buildPerkModifiers, applyPerksToGame,
  validateCoopPicks, teamPerksFromPlayers, trySecondWind,
} from '../src/perks.js';
import {
  SLIDE_SECONDS, SLIDE_COOLDOWN, SLIDE_STAMINA_COST, SLIDE_NOISE, canStartSlide, startSlide,
} from '../src/slide.js';
const SPRINT_STEP_NOISE = 35;
const LUNG_DRAIN = 0.22;

describe('perks', () => {
  it('defines eight perks with upsides and downsides', () => {
    assert.equal(Object.keys(PERKS).length, 8);
    for (const perk of Object.values(PERKS)) {
      assert.ok(perk.name && perk.upside && perk.downside);
    }
  });

  it('light feet reduces footstep noise and sprint speed', () => {
    const m = buildPerkModifiers(['lightFeet']);
    assert.ok(m.footstepNoiseMul < 0.66);
    assert.ok(m.sprintSpeedMul < 0.92);
  });

  it('deep lungs slows lung drain and speeds stamina drain', () => {
    const m = buildPerkModifiers(['deepLungs']);
    assert.ok(m.lungDrainMul < 0.7);
    assert.ok(m.staminaDrainMul > 1.2);
    const drained = 1 - LUNG_DRAIN * m.lungDrainMul;
    assert.ok(drained > 1 - LUNG_DRAIN);
  });

  it('strong arm boosts throw stun', () => {
    const m = buildPerkModifiers(['strongArm']);
    assert.ok(m.stunMul >= 1.39);
    assert.ok(m.throwSpeedMul > 1.15);
    assert.ok(m.pickupDelay > 0.4);
    assert.ok(2.0 * m.stunMul > 2.7);
  });

  it('night eyes and keen ears modifiers', () => {
    const night = buildPerkModifiers(['nightEyes']);
    assert.ok(night.nightAmbientBoost > 0.1);
    assert.ok(night.flashlightBeamMul < 0.85);
    const keen = buildPerkModifiers(['keenEars']);
    assert.ok(keen.monsterHearMul >= 1.49);
    assert.ok(keen.outgoingNoiseMul >= 1.14);
  });

  it('quick hands and field medic', () => {
    const q = buildPerkModifiers(['quickHands']);
    assert.ok(q.interactSpeedMul >= 1.39);
    assert.ok(q.interactNoiseMul >= 1.34);
    const f = buildPerkModifiers(['fieldMedic']);
    assert.equal(f.inventorySlots, 2);
    assert.ok(f.reviveSpeedMul >= 1.99);
  });

  it('second wind battery, burst seal, and catch prevention', () => {
    const m = buildPerkModifiers(['secondWind']);
    assert.equal(m.secondWind, true);
    assert.equal(m.startBattery, SECOND_WIND_START_BATTERY);
    const player = {
      secondWindLeft: 0, burstSealed: false, battery: 1, flashlightOn: true, locker: null,
      inventory: { slots: [null, null, null], selected: 0 },
      perkMods: null, fidget: 9, velocity: { x: 1, z: 0 }, stamina: 0, exhausted: true,
      chargeBattery(amount) {
        if (amount > 0) this.burstSealed = false;
        this.battery = Math.min(1, this.battery + amount);
      },
    };
    const game = { player, perkMods: null, teamPerks: [], hud: { say() {} } };
    applyPerksToGame(game, ['secondWind']);
    assert.equal(player.battery, SECOND_WIND_START_BATTERY);
    assert.equal(player.burstSealed, true);
    assert.ok(player.flashlightOn);
    assert.equal(player.burstSealed, true);
    player.chargeBattery(0.5);
    assert.equal(player.burstSealed, false);
    assert.ok(player.battery > 0.25);
    player.secondWindLeft = 1;
    assert.equal(trySecondWind(game), true);
    assert.equal(player.secondWindLeft, 0);
    assert.equal(trySecondWind(game), false);
  });

  it('co-op unique picks and shared team list', () => {
    const bad = validateCoopPicks([{ perkId: 'lightFeet' }, { perkId: 'lightFeet' }]);
    assert.equal(bad.ok, false);
    const good = validateCoopPicks([
      { perkId: 'lightFeet' },
      { perkId: 'keenEars' },
      { perkId: 'quickHands' },
      { perkId: 'secondWind' },
    ]);
    assert.equal(good.ok, true);
    assert.equal(good.teamPerks.length, 4);
    assert.deepEqual(teamPerksFromPlayers([
      { perkId: 'fieldMedic' },
      { perkId: 'nightEyes' },
    ]), ['fieldMedic', 'nightEyes']);
  });
});

describe('slide', () => {
  it('constants tuned for loud scrape and stamina cost', () => {
    assert.ok(SLIDE_NOISE > SPRINT_STEP_NOISE);
    assert.ok(SLIDE_STAMINA_COST > 0.3);
    assert.equal(SLIDE_SECONDS, 0.8);
    assert.ok(SLIDE_COOLDOWN >= 1.1);
  });

  it('starts only while sprinting with stamina', () => {
    const player = {
      locker: null, heldFor: 0, slideFor: 0, slideCooldown: 0, exhausted: false,
      stamina: 1, crouching: false, velocity: { x: 0, z: 0 },
    };
    const keys = new Set(['KeyW', 'ShiftLeft']);
    assert.equal(canStartSlide(player, { sprinting: true, keys }), true);
    startSlide(player);
    assert.ok(player.slideFor > 0);
    assert.ok(player.stamina < 1 - SLIDE_STAMINA_COST + 0.01);
    assert.ok(player.slideCooldown > 0);
  });
});