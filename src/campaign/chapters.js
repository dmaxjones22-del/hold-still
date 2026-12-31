// Campaign chapter table. Placeholder maps swap here when the 20 unique maps land.
// Each chapter id is 1–20. `mapId` is the current stand-in from the existing 10 maps.

export const CHAPTER_COUNT = 20;

/** chapter number → existing map id. One table to replace later. */
export const CHAPTER_PLACEHOLDER_MAPS = {
  1: 'original',
  2: 'school',
  3: 'farm',
  4: 'lodge',
  5: 'hospital',
  6: 'original',
  7: 'forest',
  8: 'flooded',
  9: 'mine',
  10: 'school',
  11: 'hospital',
  12: 'lodge',
  13: 'farm',
  14: 'warehouse',
  15: 'subway',
  16: 'forest',
  17: 'subway',
  18: 'mine',
  19: 'warehouse',
  20: 'farm',
};

const RAW = [
  {
    monster: 'watcher', mission: 'fuses',
    teaches: 'Hold still in the dark and throw Glass Bottles as lures',
    story: "Nell's last message came from this market just before the power went out.",
    mapBlurb: 'a shuttered night market with quiet carpeted stalls and gravel paths',
  },
  {
    monster: 'still', mission: 'keycard',
    teaches: 'Keep your eyes and light on a threat, and save Battery charge',
    story: 'You find Nell\'s scarf beside a note: "If you see it, don\'t look away."',
    mapBlurb: 'an old natural-history gallery with long, straight halls',
  },
  {
    monster: 'moth', mission: 'supply',
    teaches: 'Use darkness as cover and retreat to a safe room',
    story: 'Nell hid medicine here for other survivors and marked the way to a theatre.',
    mapBlurb: 'an overgrown glasshouse lit by neglected grow lamps',
  },
  {
    monster: 'lullaby', mission: 'rescue',
    teaches: 'Return to wind the music box while escorting a noisy survivor',
    story: 'A survivor backstage saw Nell being led toward the old cannery.',
    mapBlurb: 'a shuttered marionette theatre with cramped backstage rooms',
  },
  {
    monster: 'crawler', mission: 'evidence',
    teaches: 'Listen for vents, place Snares, and handle your first Stray',
    story: "Nell's camera is still here, and its photos show the vent she crawled into.",
    mapBlurb: 'a weathered cannery threaded with ventilation ducts',
  },
  {
    monster: 'taxidermist', mission: 'lockdown',
    teaches: 'Read the buzz before a flicker and steady lights with a Work Lamp',
    story: "One exhibit wears Nell's coat. A note in its pocket points to a research site.",
    mapBlurb: 'a failing power museum filled with posed exhibits',
  },
  {
    monster: 'rot', mission: 'beacons',
    teaches: 'Route around spreading ground; use Salt and Flares',
    story: "You find Nell's map north, drawn around the spreading growth.",
    mapBlurb: 'a damp botanical station with warm greenhouses and cold courtyards',
  },
  {
    monster: 'mourner', mission: 'radio',
    teaches: 'Break a scent trail by doubling back, crossing water, or using Air Freshener',
    story: "A radio keeps crying out Nell's message, and it needs to reach a relay.",
    mapBlurb: 'a disused bathhouse with shallow pools and looping halls',
  },
  {
    monster: 'echo', mission: 'getaway',
    teaches: 'Plan a route forward and never double back',
    story: "The relay gives Nell's location. Soon you hear your own footsteps behind you.",
    mapBlurb: 'a ridge cableway station with a long, branching climb',
  },
  {
    monster: 'hollow', mission: 'keycard',
    teaches: 'Move very quietly; counter hearing with a Music Box or Sound Grenade',
    story: "Beyond a locked door is Nell's list of people who managed to escape.",
    mapBlurb: 'a silent bell foundry with echoing halls and soft-floored workshops',
  },
  {
    monster: 'sleeper', mission: 'supply',
    teaches: 'Limit noise, light and item use; once it wakes, you can\'t outrun it',
    story: 'One name on the list is a doctor here, who left a letter addressed to you.',
    mapBlurb: 'a sealed sanatorium built around one vast sleeping hall',
  },
  {
    monster: 'wraith', mission: 'dawn', extraItem: 'salt',
    teaches: "Survive when walls don't protect you, using Salt and Soul Candles",
    story: 'The letter says Nell spent a night in this abbey and barely lived to see morning.',
    mapBlurb: 'an old abbey with thin walls and open crypts',
  },
  {
    monster: 'gashadokuro', mission: 'beacons',
    teaches: 'Listen for chattering teeth and stay away from windows and doorways',
    story: "Villagers' notes describe Nell lighting fires as the giant came over the ridge.",
    mapBlurb: 'a mountain village of deep-roofed houses, courtyards and narrow streets',
  },
  {
    monster: 'mimic', mission: 'rescue',
    teaches: 'Check movement and name tags, and change your hiding spots',
    story: 'Someone at the motel claims to be Nell. You have to be sure before leading them out.',
    mapBlurb: 'a roadside motel where every room looks the same',
  },
  {
    monster: 'cold', mission: 'fuses',
    teaches: 'Keep warm and move between heat sources; powering the generator gives heat',
    story: "At the observatory, Nell's fresh message shows where all the creatures are heading.",
    mapBlurb: 'a frozen observatory with scattered heaters and a dormant generator',
  },
  {
    monster: 'shuck', mission: 'evidence',
    teaches: 'Watch what you look at, because every glimpse marks you',
    story: 'Nell photographed the black dog and wrote that too many glimpses bring it after you.',
    mapBlurb: 'a fogbound moor with sunken lanes, stone crosses and hedgerows',
  },
  {
    monster: 'tally', mission: 'radio',
    teaches: 'Hold your breath only as long as you can, and avoid gasping',
    story: "You carry a wailing radio through the studio; Nell's last broadcast names a fortress.",
    mapBlurb: 'an underground recording studio with soundproof booths',
  },
  {
    monster: 'inquisitor', mission: 'lockdown',
    teaches: 'Carry less metal and hold still so it can\'t predict your path',
    story: 'The fortress records show the creatures driving everyone into the mountains.',
    mapBlurb: 'a decommissioned naval fortress with iron walkways and heavy doors',
  },
  {
    monster: 'grinner', mission: 'dawn', extraItem: 'mirror',
    teaches: 'Look straight at the threat at the edge of your vision',
    story: "You play Nell's final reel and have to last the night to see its ending.",
    mapBlurb: 'a closed cinema with wide screens and dark side aisles',
  },
  {
    monster: 'wendigo', mission: 'getaway',
    teaches: 'Watch overhead and leave before the Wendigo grows',
    story: "Nell's truck still sits at an abandoned camp. You start it and find her waiting aboard.",
    mapBlurb: 'a snowed-in logging camp beneath tall trees and rocky perches',
  },
];

export const CHAPTERS = RAW.map((row, i) => {
  const id = i + 1;
  return {
    id,
    monster: row.monster,
    mission: row.mission,
    mapId: CHAPTER_PLACEHOLDER_MAPS[id],
    teaches: row.teaches,
    story: row.story,
    mapBlurb: row.mapBlurb,
    extraItem: row.extraItem ?? null,
  };
});

export function chapterById(id) {
  const n = Math.floor(Number(id));
  if (n < 1 || n > CHAPTER_COUNT) return null;
  return CHAPTERS[n - 1] ?? null;
}

export function selectionForChapter(id) {
  const ch = chapterById(id);
  if (!ch) return null;
  return {
    campaignChapter: ch.id,
    map: ch.mapId,
    monster: ch.monster,
    mission: ch.mission,
  };
}
