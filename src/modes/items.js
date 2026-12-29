// Mission inventory kinds live in src/inventory.js (so co-op sync accepts them).
// This module stays as a tiny re-export for mode files that used to register them here.
import { ITEMS } from '../inventory.js';

export const MISSION_ITEMS = {
  medicine: ITEMS.medicine,
  camera: ITEMS.camera,
  fuel: ITEMS.fuel,
  carkeys: ITEMS.carkeys,
};

export function ensureMissionItems() {
  // No-op: items are defined on ITEMS directly.
}
