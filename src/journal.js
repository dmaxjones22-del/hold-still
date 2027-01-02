// Monster journal: locked until you meet a threat, then tells and death causes
// unlock as you experience them. Persisted on the profile.
import { parentOf } from './monsters/families.js';

const TELL_LINES = {
  watcher: 'Faint wet lens clicks and a soft coat rustle — half-blind eyes adjusting.',
  still: 'Stone grit settling in the dark — only while you are not looking at it.',
  hollow: 'Dry throat clicking of a blind sound-hunter tasting the air.',
  crawler: 'Soft duct ticks and sheet-metal pings through the vents.',
  mimic: 'A mismatched footfall and a thin wrong-name whisper.',
  twins: 'Two sets of breath: one still, one circling.',
  moth: 'Nearby lights buzz and flicker; dust motes thicken in the beam.',
  lullaby: 'A far music-box tinkle, separate from the wound box on the floor.',
  anesthetist: 'Hissing vents, then a green haze that fills the rooms they feed.',
  taxidermist: 'Sawdust sift and a soft needle tick of stuffing settling.',
  grinner: 'A peripheral enamel glint on the screen edge and a thin teeth squeak.',
  wraith: 'A thin draught with nowhere to come from, and a held note underneath it.',
  mourner: 'Quiet weeping, broken off by a slow breath through the nose.',
  lantern: 'A wick pops in the dark, then hush — it hunts where the lamps die.',
  inquisitor: 'A few links of chain settling, each time it stops to feel for you.',
  sleeper: 'Slow breathing. The nearer it is to waking, the quicker it comes.',
  rot: 'Wet creaking in the walls, and spores hanging in the beam.',
  echo: 'Your own footstep returning a beat late from the wrong place.',
  wendigo: 'A dry branch scrape overhead, then a heavier shift on the rafters.',
  understudy: 'Footfalls copy yours a half-beat late, then peel toward a locker.',
  gashadokuro: 'Teeth chattering, huge and dry, from outside the walls.',
  faceless: 'A brief dead-air pressure drop — ambient falls away for a moment.',
  caller: 'Someone murmuring, just too low to make out, saying the same thing twice.',
  illusioner: 'A faint humming in the air, as from the rim of a wet glass.',
  puppeteer: 'Wood creaks and a taut string twang from somewhere above.',
  jorogumo: 'Silk stretching in a hallway you have not reached.',
  llorona: 'A woman weeping, always a room away.',
  kuchisake: 'Scissors snicking shut, then a polite question you almost hear.',
  domovoi: 'A small thing settling by the hearth, like a log taking the flame.',
  hungryghost: 'A wet inhale that never finishes, and a greenish hush.',
  banshee: 'A thin wail, far off, that wants a name.',
  krasue: 'Organs dripping, and a hover just above the floor.',
  hostess: 'A polite low hum and soft broom-bristle whisks behind you.',
  reflection: 'A fingertip dragging slowly down the inside of a pane of glass.',
  shadow: 'Cold edge darkening on the side of the frame it peels toward.',
  hush: 'A thin tinnitus ring that rises before the silence takes hold.',
  swarm: 'A distant mosquito-cloud whisper, quieter than its full boil.',
  collector: 'Stolen jars and trinkets softly clinking in a nest.',
  warden: 'A bolt slides. Somewhere a room goes dark.',
  kappa: 'Water slopping in a shallow dish, then a frog-wet hop.',
  hunger: 'Wet stomach gurgle and viscous drips from the growth.',
  patientzero: 'Wet chewing and a dragging foot. Flies get louder around the body it is heading for.',
};

export const JOURNAL_MONSTERS = [
  { id: 'patientzero', name: 'Patient Zero', blurb: 'Slow, and it sees movement. Crouch in the dark and hold still. Salt, a flare, an old sheet, or hold E to stop a body rising.' },
  { id: 'hollow', name: 'The Hollow', blurb: 'Blind, and it hears further than anything. Hold still. The squeal only calls it. Use sound grenades, music boxes and bottles.' },
  { id: 'still', name: 'The Still One', blurb: 'It only moves when you aren’t looking. Keep your light on it. Flares freeze it; a hand mirror lets you watch while walking away.' },
  { id: 'crawler', name: 'The Crawler', blurb: 'It travels through the vents and walls. Place a snare at a vent exit to hold it.' },
  { id: 'mimic', name: 'The Mimic', blurb: 'It wears your friends’ faces. A hand mirror shows it has no reflection.' },
  { id: 'twins', name: 'The Twins', blurb: 'Watcher and Hunter. Keep eyes on the Watcher. Mirror or stun it to blind the link.' },
  { id: 'moth', name: 'The Moth', blurb: 'Drawn to light. Kill your beam, or throw a flare as a decoy or place a work lamp as bait.' },
  { id: 'lullaby', name: 'The Lullaby', blurb: 'A music box keeps it calm. Wind the main box, or set down a spare for about 18 seconds.' },
  { id: 'anesthetist', name: 'The Anesthetist', blurb: 'Floods connected rooms with sleeping gas. Leave the haze. An Old Sheet or Smelling Salts only help if you brought them or found them.' },
  { id: 'taxidermist', name: 'The Taxidermist', blurb: 'Posed figures; one moves only in the flicker. A work lamp steadies the lights so it cannot move.' },
  { id: 'grinner', name: 'The Grinner', blurb: 'It only appears in the corner of your eye. Look straight at it to push it back — every blink lets it jump closer.' },
  { id: 'wraith', name: 'The Wraith', blurb: 'Deaf, blind, and walls don’t stop it. It feels souls nearby, draws itself up, then flies. Pour salt, step aside late, or light a soul candle.' },
  { id: 'mourner', name: 'The Mourner', blurb: 'It follows the scent along the way you walked. Double back, cross water, or use an air freshener or smoke bomb.' },
  { id: 'lantern', name: 'The Lantern Man', blurb: 'Sees you in darkness. Stay in flashlight, flares or work-lamp light. A dead battery is deadly.' },
  { id: 'inquisitor', name: 'The Inquisitor', blurb: 'Blind. It feels metal move and runs to where you will be. Hold still, change direction, and don’t carry much iron.' },
  { id: 'sleeper', name: 'The Sleeper', blurb: 'Asleep until noise, light and items wake it. Then nothing outruns it. A music box settles it.' },
  { id: 'rot', name: 'The Rot', blurb: 'It doesn’t chase; it spreads, and drags under whoever stands in it. Salt holds a patch back and a flare burns it off for a while.' },
  { id: 'echo', name: 'The Echo', blurb: 'A copy of you, a few seconds behind. Do not double back. A stun only freezes it; it cannot be driven off.' },
  { id: 'wendigo', name: 'The Wendigo', blurb: 'Grows taller and faster as it feeds. Hunts from a perch and drops on you.' },
  { id: 'understudy', name: 'The Understudy', blurb: 'Learns your hiding spots and routes. Clumsy at first. Change paths each round.' },
  { id: 'gashadokuro', name: 'The Gashadokuro', blurb: 'A giant skeleton that cannot come indoors. It reaches through windows and roofs. Listen for the teeth.' },
  { id: 'faceless', name: 'The Faceless', blurb: 'Looks like a survivor until a light hits its face.' },
  { id: 'caller', name: 'The Caller', blurb: 'It calls one of you away in a voice you know. Check it on a walkie-talkie.' },
  { id: 'illusioner', name: 'The Illusioner', blurb: 'A hand mirror shows what is real.' },
  { id: 'puppeteer', name: 'The Puppeteer', blurb: 'Follow the strings and cut them at the perch.' },
  { id: 'jorogumo', name: 'The Jorogumo', blurb: 'Burn the nest with a flare.' },
  { id: 'llorona', name: 'La Llorona', blurb: 'A music box or salt pleases her.' },
  { id: 'kuchisake', name: 'Kuchisake-onna', blurb: 'Show her a hand mirror.' },
  { id: 'hungryghost', name: 'The Hungry Ghost', blurb: 'A soul candle calms it.' },
  { id: 'banshee', name: 'The Banshee', blurb: 'Give it the old sheet.' },
  { id: 'krasue', name: 'The Krasue', blurb: 'Salt the hidden body.' },
  { id: 'hostess', name: 'The Hostess', blurb: 'Watch what it tidies behind you.' },
  { id: 'reflection', name: 'The Reflection', blurb: 'Cover mirrors, smash them, or show it its own face.' },
  { id: 'hush', name: 'The Hush', blurb: 'Overload it with a music box or sound grenade.' },
  { id: 'swarm', name: 'The Swarm', blurb: 'Burn it with a flare.' },
  { id: 'collector', name: 'The Collector', blurb: 'Do not stand still with loot.' },
  { id: 'warden', name: 'The Warden', blurb: 'Pry with the crowbar. Smash the key ring.' },
  { id: 'kappa', name: 'The Kappa', blurb: 'Throw a bottle to spill the dish.' },
  { id: 'hunger', name: 'The Hunger', blurb: 'Feed it to buy time.' },
];

export const JOURNAL_IDS = JOURNAL_MONSTERS.map((m) => m.id);
const JOURNAL_ID_SET = new Set(JOURNAL_IDS);

const DEATH_LINES = {
  watcher: { chase: 'It caught you after it heard you. Stop moving and it can’t find you.', moved: 'You moved while it was close. Let go of the keys and the mouse.' },
  still: { grabbed: 'It reached you while nobody was watching. Keep your eyes or your light on it.' },
  hollow: { chase: 'It heard you from further than anything else. Stay quiet.', moved: 'You moved in its earshot.' },
  crawler: { chase: 'It came out of a vent. Break a bottle elsewhere, or snare a grate.', drop: 'It dropped from the ceiling. Watch the vents.' },
  mimic: { chase: 'It copies people. Watch the limp, the flickering name, and the missing flashlight.', moved: 'The one with no light was never on your team.' },
  twins: { hunt: 'The Hunter is blind until the Watcher sees you. Keep eyes on the Watcher.' },
  moth: { dive: 'It dove on your light. Kill the beam, or throw a flare as a decoy.' },
  lullaby: { chase: 'The music died and it hunted. Keep a box wound.' },
  anesthetist: {
    chase: 'It caught you in the ward. Leave rooms filled with gas.',
    sleep: 'You fell asleep and snored. It went straight to you. Smelling Salts wake a sleeper.',
  },
  taxidermist: { mounted: 'It moved in the flicker. A work lamp steadies the lights.' },
  grinner: { grin: 'It closed in from the corner of your eye. Look straight at it.' },
  wraith: { claim: 'It felt you nearby, drew itself up, then flew. Salt, a late sidestep, or a soul candle.' },
  mourner: { found: 'It followed your scent. Double back, cross water, or mask the trail.', locker: 'It found the locker you hid in. Change spots.' },
  lantern: { dark: 'It sees you in darkness. Stay in the light.' },
  inquisitor: { chase: 'It felt metal move and ran to where you would be.', still: 'You stayed still, but it already knew the path.' },
  sleeper: { awake: 'Noise, light or items woke it. Then nothing outruns it.', locker: 'It checked the locker after it woke.' },
  rot: { sink: 'You stood in a spreading patch. Salt holds it back; a flare burns it off.' },
  echo: { touch: 'You doubled back into your own copy. Do not retrace your steps.' },
  wendigo: { drop: 'It dropped from a perch. Do not stand underneath.' },
  understudy: { ambush: 'It learned your route and waited. Change paths each round.' },
  gashadokuro: { grab: 'It reached in through a window or roof. Listen for the teeth, and stay indoors away from openings.' },
  patientzero: {
    chase: 'It caught you. Crouch in the dark and hold still.',
    moved: 'You moved, and it saw you. Crouch in the dark and freeze.',
    zombie: 'A raised body took you. Salt, burn, cover, or weigh a body down before it rises.',
  },
};

function emptyEntry() {
  return { met: false, tells: [], deaths: [] };
}

export function emptyJournal() {
  const journal = {};
  for (const id of JOURNAL_IDS) journal[id] = emptyEntry();
  return journal;
}

function cleanIdList(src, allowed, max = 24) {
  const out = [];
  const seen = new Set();
  for (const id of Array.isArray(src) ? src : []) {
    const key = String(id);
    if (!allowed.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= max) break;
  }
  return out;
}

export function cleanJournal(raw) {
  const journal = emptyJournal();
  if (!raw || typeof raw !== 'object') return journal;
  for (const id of JOURNAL_IDS) {
    const src = raw[id];
    if (!src || typeof src !== 'object') continue;
    const deathsAllowed = new Set(Object.keys(DEATH_LINES[id] ?? { chase: true, moved: true }));
    journal[id] = {
      met: src.met === true,
      tells: src.tell === true || (Array.isArray(src.tells) && src.tells.includes('tell')) || src.tells === true
        ? ['tell']
        : cleanIdList(src.tells, new Set(['tell']), 4),
      deaths: cleanIdList(src.deaths, deathsAllowed.size ? deathsAllowed : new Set(['chase', 'moved', 'drop', 'dive', 'grabbed', 'hunt', 'found', 'locker', 'dark', 'claim', 'grin', 'mounted', 'awake', 'sink', 'touch', 'ambush', 'still', 'sleep']), 12),
    };
    if (journal[id].tells.length || journal[id].deaths.length) journal[id].met = true;
  }
  return journal;
}

export function mergeJournal(a, b) {
  const left = cleanJournal(a);
  const right = cleanJournal(b);
  const out = emptyJournal();
  for (const id of JOURNAL_IDS) {
    out[id] = {
      met: !!(left[id].met || right[id].met),
      tells: [...new Set([...left[id].tells, ...right[id].tells])],
      deaths: [...new Set([...left[id].deaths, ...right[id].deaths])],
    };
  }
  return out;
}

export function journalEntry(id) {
  return JOURNAL_MONSTERS.find((m) => m.id === id) ?? null;
}

export function deathLine(monsterId, reason) {
  return DEATH_LINES[monsterId]?.[reason] ?? null;
}

export function tellLine(monsterId) {
  if (TELL_LINES[monsterId]) return TELL_LINES[monsterId];
  const parent = parentOf(monsterId);
  return parent ? (TELL_LINES[parent] ?? null) : null;
}

/** Apply a meeting / tell / death to a journal object. Returns a new journal. */
export function unlockJournal(journal, { monsterId, tell = false, death = null } = {}) {
  const next = cleanJournal(journal);
  if (!JOURNAL_ID_SET.has(monsterId)) return next;
  const entry = next[monsterId];
  entry.met = true;
  if (tell && !entry.tells.includes('tell')) entry.tells.push('tell');
  if (death) {
    const reason = String(death).slice(0, 24);
    if (reason && !entry.deaths.includes(reason)) entry.deaths.push(reason);
  }
  return next;
}

export function journalProgress(journal) {
  const clean = cleanJournal(journal);
  let met = 0;
  let tells = 0;
  let deaths = 0;
  for (const id of JOURNAL_IDS) {
    if (clean[id].met) met += 1;
    tells += clean[id].tells.length;
    deaths += clean[id].deaths.length;
  }
  return { met, total: JOURNAL_IDS.length, tells, deaths };
}

export function renderJournalLines(monsterId, entry) {
  const spec = journalEntry(monsterId);
  if (!spec) return { locked: true, name: 'Unknown', lines: ['You have not met this one yet.'] };
  if (!entry?.met) return { locked: true, name: 'Unknown', lines: ['Meet it in a run to fill this page.'] };
  const lines = [spec.blurb];
  if (entry.tells?.includes('tell')) {
    const tell = tellLine(monsterId);
    if (tell) lines.push('Tell: ' + tell);
  } else {
    lines.push('Tell: still unknown. Get close enough to notice it.');
  }
  for (const reason of entry.deaths ?? []) {
    const line = deathLine(monsterId, reason);
    if (line) lines.push('Caught: ' + line);
  }
  if (!(entry.deaths ?? []).length) lines.push('Caught: survive a death against it to learn how it takes you.');
  return { locked: false, name: spec.name, lines };
}

export function isJournalMonster(id) {
  return JOURNAL_ID_SET.has(id);
}
