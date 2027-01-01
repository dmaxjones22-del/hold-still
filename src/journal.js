// Monster journal: locked until you meet a threat, then tells and death causes
// unlock as you experience them. Persisted on the profile.

const TELL_LINES = {
  watcher: 'Faint wet lens clicks and a soft coat rustle — half-blind eyes adjusting.',
  still: 'Stone grit settling in the dark — only while you are not looking at it.',
  hollow: 'Dry throat clicking of a blind sound-hunter tasting the air.',
  crawler: 'Soft duct ticks and sheet-metal pings through the vents.',
  mimic: 'A mismatched footfall and a thin wrong-name whisper.',
  twins: 'Two sets of breath: one still, one circling.',
  moth: 'Nearby lights buzz and flicker; dust motes thicken in the beam.',
  lullaby: 'A far music-box tinkle, separate from the wound box on the floor.',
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
};

export const JOURNAL_MONSTERS = [
  { id: 'watcher', name: 'The Watcher', blurb: 'Blind, and listening. Hold still. A music box lures it; a sound grenade stuns it; bottles pull it away.' },
  { id: 'still', name: 'The Still One', blurb: 'It only moves when you aren’t looking. Keep your light on it. Flares freeze it; a hand mirror lets you watch while walking away.' },
  { id: 'hollow', name: 'The Hollow', blurb: 'Blind, and it hears further than anything. The squeal only calls it. Use sound grenades and music boxes.' },
  { id: 'crawler', name: 'The Crawler', blurb: 'It travels through the vents and walls. Place a snare at a vent exit to hold it.' },
  { id: 'mimic', name: 'The Mimic', blurb: 'It wears your friends’ faces. A hand mirror shows it has no reflection.' },
  { id: 'twins', name: 'The Twins', blurb: 'Watcher and Hunter. Keep eyes on the Watcher. Mirror or stun it to blind the link.' },
  { id: 'moth', name: 'The Moth', blurb: 'Drawn to light. Kill your beam, or throw a flare as a decoy or place a work lamp as bait.' },
  { id: 'lullaby', name: 'The Lullaby', blurb: 'A music box keeps it calm. Wind the main box, or set down a spare for about 18 seconds.' },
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
      deaths: cleanIdList(src.deaths, deathsAllowed.size ? deathsAllowed : new Set(['chase', 'moved', 'drop', 'dive', 'grabbed', 'hunt', 'found', 'locker', 'dark', 'claim', 'grin', 'mounted', 'awake', 'sink', 'touch', 'ambush', 'still']), 12),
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
  return TELL_LINES[monsterId] ?? null;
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
