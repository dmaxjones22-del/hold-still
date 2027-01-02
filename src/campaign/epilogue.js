// Optional post-campaign act: Nell's List (chapters 21–28).
// Nell is not a playable character; she speaks only through these briefings.
import { campaignBlurbForMap } from '../maps.js';
import { monsterExistsInRoster } from '../monsters/liveIds.js';
import { ACT_FIRST_CHAPTER, ACT_ID, LAST_CHAPTER } from './limits.js';

/** New Strays introduced by the act. Fold may also unlock through a replay encounter. */
export const ACT_STRAY_IDS = Object.freeze(['rider', 'operator', 'fold', 'peddler']);
/** New mains introduced by the act. */
export const ACT_MAIN_IDS = Object.freeze(['lodger', 'bashful', 'groundskeeper']);
export const ACT_MONSTER_IDS = Object.freeze([...ACT_STRAY_IDS, ...ACT_MAIN_IDS]);

const RAW = [
  {
    id: 21,
    title: 'What She Left Behind',
    monster: 'rot', mission: 'supply', mapId: 'farm',
    introduces: 'rider', forcedStray: 'rider', extraItem: 'mirror',
    teaches: 'Notice the Rider on a living teammate and pull it off; in solo, use the Hand Mirror',
    story: "Nell asks you to go back to Harrow Farm for medicine she left for another survivor. That survivor says something has been riding on people's backs.",
  },
  {
    id: 22,
    title: 'Dead Air',
    monster: 'hollow', mission: 'keycard', mapId: 'subway',
    introduces: 'operator', forcedStray: 'operator', extraItem: 'walkietalkie',
    teaches: "Don't trust scrambled comms; the Walkie-Talkie clears the interference",
    story: "One name on Nell's list was last heard from underground at Line 4. Messages from that survivor keep arriving scrambled.",
  },
  {
    id: 23,
    title: 'Next Door',
    monster: 'crawler', mission: 'fuses', mapId: 'apartments',
    introduces: 'fold', forcedStray: 'fold', extraItem: 'ducttape',
    teaches: 'Step away from doorways during its warning; Duct Tape seals a door',
    story: "Nell goes back to Corliss Court, the building she was led to, where people who entered didn't come out the same way.",
  },
  {
    id: 24,
    title: 'The Toll',
    monster: 'inquisitor', mission: 'lockdown', mapId: 'warehouse',
    introduces: 'peddler', forcedStray: 'peddler',
    teaches: 'Every trade rings a loud bell; decide whether the item is worth the noise',
    story: 'Warehouse records at Dock 9 show supplies changing hands. Nell wants to know who took them.',
  },
  {
    id: 25,
    title: 'Until Morning',
    monster: 'wraith', mission: 'supply', mapId: 'asylum', extraItem: 'salt',
    introduces: null, forcedStray: null,
    teaches: 'Use what you already know, with at most one familiar Stray',
    story: 'Nell asks for a quiet visit to Thornfield Asylum, where she survived a night. She brings medicine to someone still hiding there and learns where the last three names went.',
  },
  {
    id: 26,
    title: 'Open Lockers',
    monster: 'lodger', mission: 'lockdown', mapId: 'school',
    introduces: 'lodger', forcedStray: null,
    teaches: 'Listen at a locker and check it before hiding',
    story: 'Nell returns to St. Agnes School, where someone once claimed to be her. The person hiding there is afraid of the lockers.',
  },
  {
    id: 27,
    title: 'Eyes Down',
    monster: 'bashful', mission: 'getaway', mapId: 'garden',
    introduces: 'bashful', forcedStray: null,
    teaches: "Don't look at its face; look down or away",
    story: 'At Ashgrove Sculpture Garden, Nell finds another of her own notes, written for a different creature: "If you hear this one, look down."',
  },
  {
    id: 28,
    title: 'The Last Row',
    monster: 'groundskeeper', mission: 'beacons', mapId: 'moor',
    introduces: 'groundskeeper', forcedStray: null, extraItem: 'crowbar',
    teaches: 'Watch the floor for trip-cords; step over them or cut them with the Crowbar',
    story: 'The last name on the list is signalling from Fennow Moor, across paths strung with cords. Nell closes the list.',
  },
];

function rosterKey(row) {
  return row.introduces || row.monster;
}

export const ACT_CHAPTERS = RAW.map((row) => {
  const ready = monsterExistsInRoster(rosterKey(row));
  return {
    id: row.id,
    act: ACT_ID,
    title: row.title,
    monster: row.monster,
    mission: row.mission,
    mapId: row.mapId,
    introduces: row.introduces ?? null,
    forcedStray: row.forcedStray ?? null,
    extraItem: row.extraItem ?? null,
    teaches: row.teaches,
    story: row.story,
    mapBlurb: campaignBlurbForMap(row.mapId, row.monster),
    boss: false,
    placeholderFor: null,
    ready,
  };
});

export function actChapterById(id) {
  const n = Math.floor(Number(id));
  if (n < ACT_FIRST_CHAPTER || n > LAST_CHAPTER) return null;
  return ACT_CHAPTERS.find((ch) => ch.id === n) ?? null;
}

export function isActChapter(id) {
  return actChapterById(id) != null;
}

/** Ready chapters only. Hidden in the UI until the introduced monster is in the roster. */
export function readyActChapters() {
  return ACT_CHAPTERS.filter((ch) => ch.ready);
}

export function isActChapterReady(id) {
  const ch = actChapterById(id);
  return !!(ch && ch.ready);
}
