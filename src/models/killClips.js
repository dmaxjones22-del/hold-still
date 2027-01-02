// Kill clip selection: gore catalog when present, otherwise clean kill names per monster.
import { goreKillsForKind, isGoreMappingLoaded, loadGoreMapping } from './goreMapping.js';
import { inheritKind, lookupInherited } from '../monsters/families.js';

export const CLEAN_KILL_CLIPS = {
  watcher: ['Kill 1 Every time you blink', 'Kill 2 Look at me', 'Kill 3 Under the hair'],
  hollow: ['Kill 1 Through the ribs', 'Kill 2 Hold still', 'Kill 3 Last beat'],
  crawler: ['Kill 1 Pinned', 'Kill 2 Look up', 'Kill 3 Face to face'],
  still: ['Kill 1 It opens', 'Kill 2 You looked away', 'Kill 3 Every eye on you'],
  grinner: ['Kill 1 Dont blink', 'Kill 2 Smile', 'Kill 3 Funny'],
  tally: ['Kill 1 Counting your breaths', 'Kill 2 Borrowed air', 'Kill 3 The last mark'],
  lullaby: ['Kill 1 Last dance', 'Kill 2 Go to sleep', 'Kill 3 Overwound'],
  anesthetist: ['Kill'],
  mimic: ['Kill 1 Just a teammate', 'Kill 2 Around the corner of you', 'Kill 3 Taking your face'],
  moth: ['Kill 1 Wrapped in wings', 'Kill 2 Carried up', 'Kill 3 On the floor with it'],
  lantern: ['Kill 1 Snuffed out'],
  twins: ['Kill 1 Pounced from behind', 'Kill 2 Both ends of the cord'],
  understudy: ['Kill 1 Taking notes'],
  taxidermist: ['Kill 1 A good specimen', 'Kill 2 Stitches', 'Kill 3 On the table'],
  collector: ['Kill 1 Into the sack', 'Kill 2 The other button', 'Kill 3 Dragged away'],
  puppeteer: ['Kill 1 Strung up', 'Kill 2 Dance with me'],
  hunger: ['Kill 1 Reeled in', 'Kill 2 Standing in it'],
  faceless: ['Kill 1 No answer', 'Kill 2 Tear', 'Kill 3 Smothered'],
  tenant: ['Kill 1 Turn the key', 'Kill 2 Locked in', 'Kill 3 Evicted'],
  warden: ['Kill 1 Lights out'],
  hostess: ['Kill 1 Put away', 'Kill 2 Everything in its place', 'Kill 3 Do come in'],
  echo: ['Kill 1 It catches up', 'Kill 2 Two of you', 'Kill 3 Overwritten'],
  hush: ['Kill 1 Not a sound', 'Kill 2 Swallowed by quiet'],
  shadow: ['Kill 1 Out of light', 'Kill 2 Pulled into the floor', 'Kill 3 Two places at once'],
  swarm: ['Kill 1 They got in', 'Kill 2 All of them at once'],
  wraith: ['Kill 1 Soul ripped out'],
  mourner: ['Kill 1 Under the veil'],
  cold: ['Kill 1 Frozen solid'],
  inquisitor: ['Kill 1 Confession'],
  caller: ['Kill 1 Called to the lair'],
  reflection: ['Kill 1 Out of the mirror'],
  sleeper: ['Kill 1 Woken hunger'],
  illusioner: ['Kill 1 Haze falls'],
  rot: ['Kill 1 Pulled under'],
  wendigo: ['Kill 1 Drop from above'],
  shuck: ['Kill 1 Pounce and maul'],
  gashadokuro: ['Kill 1 Lifted to the jaw'],
  llorona: ['Kill 1 Why did you not answer'],
  kuchisake: ['Kill 1 The wrong answer'],
  domovoi: ['Kill 1 No salt for the house'],
  hungryghost: ['Kill 1 The feast denied'],
  banshee: ['Kill 1 Wail of the sheet'],
  krasue: ['Kill 1 Latched on'],
  jorogumo: ['Kill 1 Out of the shroud'],
  kappa: ['Kill 1 Dragged under'],
  // patient_zero.glb has no Kill clips; Grab is the catch.
  patientzero: ['Grab'],
};

export function monsterHasKillClips(kind) {
  if (isGoreMappingLoaded() && goreKillsForKind(kind).length) return true;
  return (lookupInherited(CLEAN_KILL_CLIPS, kind, [])?.length ?? 0) > 0;
}

/** Ensure mapping is present in browser before kill pick (no-op when already loaded). */
export async function ensureKillClipCatalog() {
  if (!isGoreMappingLoaded()) await loadGoreMapping();
}

/**
 * @param {Record<string, unknown>} actions GLB clip actions
 * @returns {{ name: string, index: number, showGore: boolean, goreEntry?: object } | null}
 */
export function pickKillClip(kind, index, goreOn, actions = {}, monsterFile = null) {
  const goreRows = goreKillsForKind(kind, monsterFile).length
    ? goreKillsForKind(kind, monsterFile)
    : goreKillsForKind(inheritKind(kind), monsterFile);
  if (goreRows.length) {
    const pick = Number.isInteger(index) && index >= 0 && index < goreRows.length
      ? index
      : Math.floor(Math.random() * goreRows.length);
    const entry = goreRows[pick];
    const name = goreOn ? entry.monster_clip : entry.gore_off_fallback;
    if (!actions[name]) return null;
    return {
      name,
      index: pick,
      showGore: !!goreOn,
      goreEntry: entry,
    };
  }

  const clean = lookupInherited(CLEAN_KILL_CLIPS, kind, null);
  if (!clean?.length) return null;
  const gorePool = Object.keys(actions).filter((n) => n.startsWith('Gore Kill'));
  let pool;
  let showGore;
  if (goreOn && gorePool.length) {
    pool = gorePool;
    showGore = true;
  } else {
    pool = clean;
    showGore = false;
  }
  const pick = Number.isInteger(index) && index >= 0 && index < pool.length
    ? index
    : Math.floor(Math.random() * pool.length);
  return { name: pool[pick], index: pick, showGore };
}