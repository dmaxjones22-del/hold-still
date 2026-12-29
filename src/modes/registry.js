// Mission registry: picker entries for every mode. Keep blurbs short — the HUD
// carries the live objective lines.
export const MISSIONS = [
  { id: 'fuses', name: 'Fuse Run', blurb: 'Find 3 fuses, power the generator, and get out before it finds you.' },
  { id: 'keycard', name: 'Keycard & Code', blurb: 'The exit has a card reader and a keypad. Find the keycard and the 3 code notes, then unlock the door.' },
  { id: 'radio', name: 'The Crying Radio', blurb: 'Carry the crying radio to the relay cradle. It wails as you carry it, and it draws the monster.' },
  { id: 'rescue', name: 'Bring Them Out', blurb: 'Find the survivor hiding in the dark. They follow you, and they are not quiet. Get you both to the exit.' },
  { id: 'dawn', name: 'Dawn', blurb: 'Survive until sunrise. The clock is ticking, and it gets hungrier as the light comes.' },
  { id: 'getaway', name: 'Getaway', blurb: 'Find fuel and the car keys, fill the vehicle, then hold the ignition — it is loud — and drive out.' },
  { id: 'evidence', name: 'Evidence', blurb: 'Find a camera, photograph the anomalies around the map, then get the proof to the exit.' },
  { id: 'beacons', name: 'Beacons', blurb: 'Light three signal fires, then hold out for rescue or reach the extraction point.' },
  { id: 'supply', name: 'Supply Run', blurb: 'A safe room the monster cannot enter. Bring back four medicines, one at a time.' },
  { id: 'lockdown', name: 'Lockdown', blurb: 'Restore power at two breaker panels, force the blast door open, and get out.' },
];

const STORE_KEY = 'holdStill.objective';

/** Which mission to play: ?mode= in the URL wins, then the title-screen choice, otherwise the fuse run. */
export function chosenMission() {
  const fromUrl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('mode') : null;
  let stored = null;
  try { stored = sessionStorage.getItem(STORE_KEY); } catch { /* storage can be blocked */ }
  const id = fromUrl ?? stored ?? 'fuses';
  return MISSIONS.some((m) => m.id === id) ? id : 'fuses';
}

export function rememberMission(id) {
  try { sessionStorage.setItem(STORE_KEY, id); } catch { /* ignore */ }
}

export { STORE_KEY };
