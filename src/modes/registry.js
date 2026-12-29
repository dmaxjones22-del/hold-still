// Mission registry: picker entries for every mode. Keep blurbs short — the HUD
// carries the live objective lines.
export const MISSIONS = [
  { id: 'fuses', name: 'Fuse Run', blurb: 'Find 3 fuses, power the generator, and get out before it finds you.' },
  { id: 'keycard', name: 'Keycard & Code', blurb: 'The exit has a card reader and a keypad. Find the keycard and the 3 code notes, then unlock the door.' },
  { id: 'radio', name: 'The Crying Radio', blurb: 'Carry the crying radio to the relay cradle. It wails as you carry it, and it draws the monster.' },
  { id: 'rescue', name: 'Bring Them Out', blurb: 'Find the survivor hiding in the dark. They follow you, and they are not quiet. Get you both to the exit.' },
  { id: 'dawn', name: 'Dawn', blurb: 'Survive until sunrise. There is nowhere to go and nothing to find, and it gets worse as the light comes.' },
  { id: 'getaway', name: 'Getaway', blurb: 'Find two fuel cans and the keys for the car by the exit, then start it. The engine takes a while, and it is loud.' },
  { id: 'evidence', name: 'Evidence', blurb: 'Find the camera, photograph five anomalies, and get the proof out. Every flash gives you away.' },
  { id: 'beacons', name: 'Beacons', blurb: 'Light three signal fires. Then last a minute until the helicopter comes, or run for the extraction point.' },
  { id: 'supply', name: 'Supply Run', blurb: 'It can’t enter the safe room. Bring four medicines back there, one at a time. Each one saves a checkpoint.' },
  { id: 'lockdown', name: 'Lockdown', blurb: 'Set the switches on two breaker panels in the right order, then force the blast door while the alarms scream.' },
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
