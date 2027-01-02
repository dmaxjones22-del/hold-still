// Campaign chapter table. Each chapter keeps an explicit map, mission and story slot.
import { campaignBlurbForMap } from '../maps.js';
import { ACT_CHAPTERS, actChapterById } from './epilogue.js';
import { CAMPAIGN_FINALE, CHAPTER_COUNT, LAST_CHAPTER } from './limits.js';

export { CAMPAIGN_FINALE, CHAPTER_COUNT, LAST_CHAPTER };
export const BOSS_CHAPTERS = Object.freeze([10, 15, 20]);

const RAW = [
  {
    monster: 'patientzero', mission: 'fuses', mapId: 'original',
    teaches: 'Crouch in the darkness and hold still. Secure bodies before they rise — hold E if you have nothing else',
    story: "Nell's last message came from this hospital basement just before the power went out. Crouch in the dark, and secure the bodies before they stand.",
  },
  {
    monster: 'moth', mission: 'keycard', mapId: 'garden',
    teaches: 'Use darkness as cover; your flashlight beam draws the Moth',
    story: 'You find Nell\'s scarf beside a note: "Kill the light. It comes to the beam."',
  },
  {
    monster: 'rot', mission: 'supply', mapId: 'lighthouse',
    teaches: 'Route around spreading ground; use Salt and Flares, and retreat to a safe room',
    story: 'Nell hid medicine here for other survivors and marked the boardwalks toward Wren House.',
  },
  {
    monster: 'still', mission: 'rescue', mapId: 'orphanage',
    teaches: 'Keep your eyes and light on a threat while you escort a noisy survivor',
    story: 'A survivor at Wren House saw Nell being led toward Corliss Court.',
  },
  {
    monster: 'gashadokuro', mission: 'evidence', mapId: 'apartments',
    teaches: 'Listen for chattering teeth and stay away from windows; handle your first Stray',
    story: "Nell's camera is still here, and its photos show the vent she crawled into.",
  },
  {
    monster: 'understudy', mission: 'lockdown', mapId: 'museum',
    teaches: 'Change lockers and routes; it studies how you hide and waits on the paths you reuse',
    story: "One exhibit wears Nell's coat. A note in its pocket points to a research site.",
  },
  {
    monster: 'mourner', mission: 'beacons', mapId: 'farm',
    teaches: 'Break a scent trail by doubling back, crossing water, or using Air Freshener',
    story: "You find Nell's map north, drawn around the spreading growth.",
  },
  {
    monster: 'taxidermist', mission: 'radio', mapId: 'cemetery',
    teaches: 'Read the buzz before a flicker and steady lights with a Work Lamp',
    story: "A radio keeps crying out Nell's message, and it needs to reach a relay.",
  },
  {
    monster: 'grinner', mission: 'getaway', mapId: 'subway', extraItem: 'mirror',
    teaches: 'Look straight at the threat at the edge of your vision',
    story: "The relay gives Nell's location. A grin waits at the edge of the platform until you look.",
  },
  {
    monster: 'twins', mission: 'dawn', mapId: 'carnival',
    teaches: 'Keep eyes on the Watcher twin so it cannot turn and spot you; the Hunter stays blind until the Watcher sees you',
    story: "A closed carnival cinema still runs one reel. Nell's name is in the credits — last until morning.",
  },
  {
    monster: 'anesthetist', mission: 'supply', mapId: 'hospital',
    teaches: 'Leave rooms filled with sleeping gas',
    story: 'The doctor on Nell\'s list still walks Mercy Ward. His letter says the vents hiss, then a green haze fills the rooms they feed. Leave those rooms. An Old Sheet or Smelling Salts only help if you brought them or found them.',
  },
  {
    monster: 'wraith', mission: 'dawn', mapId: 'asylum', extraItem: 'salt',
    teaches: "Survive when walls don't protect you, using Salt and Soul Candles",
    story: 'The letter says Nell spent a night in this asylum and barely lived to see morning.',
  },
  {
    monster: 'lantern', mission: 'beacons', mapId: 'village',
    teaches: 'Keep to the light you can spare; it only sees you in the dark',
    story: "Villagers' notes describe Nell lighting fires so the dark could not find her.",
  },
  {
    monster: 'mimic', mission: 'rescue', mapId: 'school',
    teaches: 'Check movement and name tags, and change your hiding spots',
    story: 'Someone at the school claims to be Nell. You have to be sure before leading them out.',
  },
  {
    monster: 'inquisitor', mission: 'lockdown', mapId: 'warehouse',
    teaches: 'Carry less metal and hold still so it can\'t predict your path',
    story: 'The warehouse records show the creatures driving everyone toward the docks.',
  },
  {
    monster: 'crawler', mission: 'keycard', mapId: 'moor',
    teaches: 'Listen for vents, place Snares, and stay off the paths it rattles through',
    story: 'Nell marked the moor paths and wrote that something travels the walls between them.',
  },
  {
    monster: 'echo', mission: 'radio', mapId: 'lodge',
    teaches: 'Plan a route forward and never double back',
    story: "You carry a wailing radio through the lodge; Nell's last broadcast names a drowned station.",
  },
  {
    monster: 'sleeper', mission: 'fuses', mapId: 'flooded',
    teaches: 'Limit noise, light and item use; once it wakes, you can\'t outrun it',
    story: "At the drowned pumping station, Nell's message shows where the remaining threats are gathering.",
  },
  {
    monster: 'hollow', mission: 'evidence', mapId: 'mine',
    teaches: 'The full-strength Hollow hears further than anything. Hold still when it is close, move quietly, and throw Glass Bottles as lures',
    story: "Beyond a locked door is Nell's list of people who managed to escape. The Hollow down here is at full strength: blind, and it hears further than anything.",
  },
  {
    monster: 'wendigo', mission: 'getaway', mapId: 'forest',
    teaches: 'Watch overhead and leave before the Wendigo grows',
    story: "Nell's truck still sits in Blackpine Woods. You start it and find her waiting aboard.",
  },
];

export const CHAPTERS = RAW.map((row, i) => {
  const id = i + 1;
  return {
    id,
    monster: row.monster,
    mission: row.mission,
    mapId: row.mapId,
    teaches: row.teaches,
    story: row.story,
    mapBlurb: campaignBlurbForMap(row.mapId, row.monster),
    extraItem: row.extraItem ?? null,
    boss: BOSS_CHAPTERS.includes(id),
    placeholderFor: row.monster === 'hollow' && id === 1 ? 'patientZero'
      : row.monster === 'lullaby' && id === 11 ? 'anesthetist'
        : null,
    ready: true,
  };
});

export const ALL_CHAPTERS = Object.freeze([...CHAPTERS, ...ACT_CHAPTERS]);

export function chapterById(id) {
  const n = Math.floor(Number(id));
  if (n < 1 || n > LAST_CHAPTER) return null;
  if (n <= CHAPTER_COUNT) return CHAPTERS[n - 1] ?? null;
  return actChapterById(n);
}

export function isChapterReady(id) {
  const ch = chapterById(id);
  if (!ch) return false;
  return ch.ready !== false;
}

export function selectionForChapter(id) {
  const ch = chapterById(id);
  if (!ch || !isChapterReady(ch.id)) return null;
  return {
    campaignChapter: ch.id,
    map: ch.mapId,
    monster: ch.monster,
    mission: ch.mission,
  };
}

export { ACT_CHAPTERS };
