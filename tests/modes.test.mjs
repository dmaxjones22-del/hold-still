// Unit tests for the six new missions: win / lose conditions, progress helpers,
// switch puzzles, and the mode-anchor fallback API (no browser required).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MODE_ANCHOR_NEEDS, resolveCell, resolveModeAnchors, resolveSafeRoom,
} from '../src/modeAnchors.js';
import {
  BEACONS_NEEDED, BEACONS_RESCUE_WAIT, DAWN_SECONDS_DEFAULT, EVIDENCE_NEEDED,
  GETAWAY_FUEL_NEEDED, LOCKDOWN_BREAKERS, LOCKDOWN_SWITCHES, SUPPLY_NEEDED,
  beaconsReady, beaconsWon, clampDawnDuration, dawnAnger, dawnLost, dawnProgress, dawnWon,
  evidenceCanUnlock, evidenceWon, getawayCanStart, getawayWon,
  lockdownBreakerSolved, lockdownCanOpenDoor, lockdownPowerRestored, lockdownToggleSwitch,
  lockdownWon, supplyDelivered, supplyInSafeRoom, supplyIsCheckpoint, supplyWon,
} from '../src/modes/logic.js';
import { MISSIONS } from '../src/modes/registry.js';
import { Level } from '../src/level.js';
import { MAPS } from '../src/maps.js';

describe('mission registry', () => {
  it('lists ten missions including the six new ones', () => {
    assert.equal(MISSIONS.length, 10);
    for (const id of ['dawn', 'getaway', 'evidence', 'beacons', 'supply', 'lockdown']) {
      assert.ok(MISSIONS.some((m) => m.id === id), id);
    }
  });

  it('declares anchor needs for every mission id', () => {
    for (const { id } of MISSIONS) {
      assert.ok(Object.hasOwn(MODE_ANCHOR_NEEDS, id), id);
    }
  });
});

describe('dawn', () => {
  it('clamps duration into the 6–8 minute window', () => {
    assert.equal(clampDawnDuration(60), 6 * 60);
    assert.equal(clampDawnDuration(9999), 8 * 60);
    assert.equal(clampDawnDuration(DAWN_SECONDS_DEFAULT), DAWN_SECONDS_DEFAULT);
  });

  it('wins when the clock hits zero with someone alive', () => {
    assert.equal(dawnWon({ elapsed: DAWN_SECONDS_DEFAULT, duration: DAWN_SECONDS_DEFAULT, living: 1 }), true);
    assert.equal(dawnWon({ elapsed: DAWN_SECONDS_DEFAULT, duration: DAWN_SECONDS_DEFAULT, living: 0 }), false);
    assert.equal(dawnWon({ elapsed: 10, duration: DAWN_SECONDS_DEFAULT, living: 2 }), false);
  });

  it('loses only if everyone is gone before sunrise', () => {
    assert.equal(dawnLost({ elapsed: 30, duration: DAWN_SECONDS_DEFAULT, living: 0 }), true);
    assert.equal(dawnLost({ elapsed: DAWN_SECONDS_DEFAULT, duration: DAWN_SECONDS_DEFAULT, living: 0 }), false);
    assert.equal(dawnLost({ elapsed: 30, duration: DAWN_SECONDS_DEFAULT, living: 1 }), false);
  });

  it('ramps anger toward 1 as dawn approaches', () => {
    assert.equal(dawnProgress(0, 100), 0);
    assert.equal(dawnProgress(100, 100), 1);
    assert.ok(dawnAnger(0.5) > 0.3);
    assert.ok(dawnAnger(1) >= 0.99);
  });
});

describe('getaway', () => {
  it('requires all fuel and the keys before the engine can start', () => {
    assert.equal(getawayCanStart({ fuelLoaded: 1, keysLoaded: true, fuelNeeded: GETAWAY_FUEL_NEEDED }), false);
    assert.equal(getawayCanStart({ fuelLoaded: 2, keysLoaded: false }), false);
    assert.equal(getawayCanStart({ fuelLoaded: 2, keysLoaded: true }), true);
  });

  it('wins only after the vehicle started and the team escaped', () => {
    assert.equal(getawayWon({ started: true, escaped: true }), true);
    assert.equal(getawayWon({ started: true, escaped: false }), false);
    assert.equal(getawayWon({ started: false, escaped: true }), false);
  });
});

describe('evidence', () => {
  it('unlocks after enough photos with a camera', () => {
    assert.equal(evidenceCanUnlock({ photos: EVIDENCE_NEEDED - 1, hasCamera: true }), false);
    assert.equal(evidenceCanUnlock({ photos: EVIDENCE_NEEDED, hasCamera: false }), false);
    assert.equal(evidenceCanUnlock({ photos: EVIDENCE_NEEDED, hasCamera: true }), true);
  });

  it('wins when the exit is unlocked and escaped', () => {
    assert.equal(evidenceWon({ exitUnlocked: true, escaped: true }), true);
    assert.equal(evidenceWon({ exitUnlocked: false, escaped: true }), false);
  });
});

describe('beacons', () => {
  it('starts the rescue wait only after all fires are lit', () => {
    assert.equal(beaconsReady({ lit: BEACONS_NEEDED - 1 }), false);
    assert.equal(beaconsReady({ lit: BEACONS_NEEDED }), true);
  });

  it('wins via wait expiry, extract, or escape after lighting', () => {
    assert.equal(beaconsWon({ lit: BEACONS_NEEDED, waitLeft: 0, atExtract: false, escaped: false }), true);
    assert.equal(beaconsWon({ lit: BEACONS_NEEDED, waitLeft: BEACONS_RESCUE_WAIT, atExtract: true, escaped: false }), true);
    assert.equal(beaconsWon({ lit: BEACONS_NEEDED, waitLeft: 10, atExtract: false, escaped: true }), true);
    assert.equal(beaconsWon({ lit: 1, waitLeft: 0, atExtract: true, escaped: true }), false);
  });
});

describe('supply', () => {
  it('tracks deliveries and checkpoints', () => {
    assert.equal(supplyDelivered(2), 2);
    assert.equal(supplyDelivered(99), SUPPLY_NEEDED);
    assert.equal(supplyIsCheckpoint(1), true);
    assert.equal(supplyIsCheckpoint(0), false);
  });

  it('wins after all medicine is in and the exit is used', () => {
    assert.equal(supplyWon({ delivered: SUPPLY_NEEDED, escaped: true }), true);
    assert.equal(supplyWon({ delivered: SUPPLY_NEEDED - 1, escaped: true }), false);
    assert.equal(supplyWon({ delivered: SUPPLY_NEEDED, escaped: false }), false);
  });

  it('detects the safe room radius', () => {
    const room = { cell: { x: 0, z: 0 }, radius: 3 };
    assert.equal(supplyInSafeRoom(room, 1, 1), true);
    assert.equal(supplyInSafeRoom(room, 10, 0), false);
  });
});

describe('lockdown', () => {
  it('solves a breaker only in the correct switch order', () => {
    let state = { order: [2, 0, 1], progress: 0, solved: false };
    state = lockdownToggleSwitch(state, 0);
    assert.equal(state.progress, 0);
    state = lockdownToggleSwitch(state, 2);
    assert.equal(state.progress, 1);
    state = lockdownToggleSwitch(state, 0);
    assert.equal(state.progress, 2);
    state = lockdownToggleSwitch(state, 1);
    assert.equal(state.solved, true);
    assert.equal(lockdownBreakerSolved(state.progress, LOCKDOWN_SWITCHES), true);
  });

  it('requires both breakers before the blast door, then escape to win', () => {
    assert.equal(lockdownPowerRestored({ solved: LOCKDOWN_BREAKERS - 1 }), false);
    assert.equal(lockdownPowerRestored({ solved: LOCKDOWN_BREAKERS }), true);
    assert.equal(lockdownCanOpenDoor({ powerRestored: true }), true);
    assert.equal(lockdownWon({ doorOpen: true, escaped: true }), true);
    assert.equal(lockdownWon({ doorOpen: true, escaped: false }), false);
  });
});

describe('mode anchors', () => {
  const ALL_MAPS = { original: null, ...MAPS };
  for (const [id, map] of Object.entries(ALL_MAPS)) {
    it(`resolves every mode on ${id} without declared anchors`, () => {
      const level = new Level(map);
      for (const mission of MISSIONS) {
        if (mission.id === 'fuses' || mission.id === 'dawn') {
          const anchors = resolveModeAnchors(level, mission.id);
          assert.deepEqual(Object.keys(anchors), []);
          continue;
        }
        const anchors = resolveModeAnchors(level, mission.id);
        for (const need of MODE_ANCHOR_NEEDS[mission.id]) {
          assert.ok(anchors[need.key], `${mission.id}.${need.key}`);
          if (need.key === 'safeRoom') {
            assert.ok(anchors.safeRoom.contains(anchors.safeRoom.cell.x, anchors.safeRoom.cell.z));
          } else if (need.count === 1) {
            assert.ok(Number.isFinite(anchors[need.key].x));
          } else {
            assert.ok(anchors[need.key].length >= need.count, `${mission.id}.${need.key} count`);
          }
        }
      }
    });
  }

  it('honours a declared [row, col] over the automatic fallback', () => {
    const map = {
      ...MAPS.flooded,
      anchors: {
        getaway: { vehicle: [23, 10], keys: [1, 1], fuel: [[1, 5], [2, 8]] },
      },
    };
    const level = new Level(map);
    const vehicle = resolveCell(level, [23, 10]);
    const anchors = resolveModeAnchors(level, 'getaway');
    assert.equal(anchors.vehicle.row, vehicle.row);
    assert.equal(anchors.vehicle.col, vehicle.col);
  });

  it('builds a safe room near start when undeclared', () => {
    const level = new Level(MAPS.school);
    const room = resolveSafeRoom(level, 'supply');
    const [start] = level.find('S');
    assert.equal(room.cell, start);
    assert.ok(room.radius >= 2);
  });
});
