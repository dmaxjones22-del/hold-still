// Monster families: pure data. Each family has one rule, one shared tell, and one main counter.
// Main monsters and Strays never share a family. Future monsters join as variants of a parent.

export const MAIN_FAMILIES = [
  {
    id: 'listeners',
    name: 'Listeners',
    role: 'main',
    rule: 'Noise and movement give you away. Freeze.',
    tell: 'Clicks, ticks, chain, or breath in the dark.',
    counter: 'Sound Grenade',
    counterId: 'soundgrenade',
    icon: 'noise',
  },
  {
    id: 'watched',
    name: 'The Watched',
    role: 'main',
    rule: 'Keep your eyes or your light on it.',
    tell: 'It only moves when you look away or blink.',
    counter: 'Hand Mirror',
    counterId: 'mirror',
    icon: 'mirror',
  },
  {
    id: 'light-punishers',
    name: 'Light punishers',
    role: 'main',
    rule: 'Light draws it. Go dark.',
    tell: 'Nearby lights buzz and flicker.',
    counter: 'Flare',
    counterId: 'flare',
    icon: 'flare',
  },
  {
    id: 'light-wards',
    name: 'Light wards',
    role: 'main',
    rule: 'Light holds it back.',
    tell: 'A wick pops, or the lights flicker.',
    counter: 'Work Lamp',
    counterId: 'worklamp',
    icon: 'worklamp',
  },
  {
    id: 'impostors',
    name: 'Impostors',
    role: 'main',
    rule: 'Check faces before you trust them.',
    tell: 'A mismatched footfall and a wrong name.',
    counter: 'Hand Mirror',
    counterId: 'mirror',
    icon: 'mirror',
  },
  {
    id: 'spirits',
    name: 'Spirits',
    role: 'main',
    rule: 'Ritual items turn it aside.',
    tell: 'A thin draught with nowhere to come from.',
    counter: 'Salt',
    counterId: 'salt',
    icon: 'salt',
  },
  {
    id: 'rites',
    name: 'Rites',
    role: 'main',
    rule: 'Keep the rite going.',
    tell: 'A far music-box tinkle, separate from anything you carry.',
    counter: 'Music Box',
    counterId: 'musicbox',
    icon: 'musicbox',
  },
  {
    id: 'spreaders',
    name: 'Spreaders',
    role: 'main',
    rule: 'Do not stand in the spread.',
    tell: 'Wet creaking in the walls, and spores in the beam.',
    counter: 'Salt',
    counterId: 'salt',
    icon: 'salt',
  },
  {
    id: 'trackers',
    name: 'Trackers',
    role: 'main',
    rule: 'It follows your path. Change routes.',
    tell: 'Weeping, a late footstep, or steps that copy yours.',
    counter: 'Smoke Bomb',
    counterId: 'smokebomb',
    icon: 'smokebomb',
  },
  {
    id: 'ambushers',
    name: 'Ambushers',
    role: 'main',
    rule: 'Do not stand where it strikes.',
    tell: 'A scrape overhead, or teeth outside the walls.',
    counter: 'Snare',
    counterId: 'snare',
    icon: 'snare',
  },
  {
    id: 'cold',
    name: 'Cold',
    role: 'main',
    rule: 'Keep warm. Heat holds it off.',
    tell: 'Frost on the breath, and rooms going cold.',
    counter: 'Hand Warmer',
    counterId: 'handwarmer',
    icon: 'breath',
  },
  {
    id: 'infected',
    name: 'The Infected',
    role: 'main',
    rule: 'Hold still in the dark. Stop bodies rising.',
    tell: 'Wet chewing and a dragging foot. Flies get louder around the body it is heading for.',
    counter: 'Salt',
    counterId: 'salt',
    icon: 'salt',
  },
  {
    id: 'afflictions',
    name: 'Afflictions',
    role: 'main',
    rule: 'Do not stay in what it leaves behind.',
    tell: 'Hissing vents and a green haze.',
    counter: 'Smelling Salts',
    counterId: 'salts',
    icon: 'salts',
  },
];

export const STRAY_FAMILIES = [
  {
    id: 'stray-impostors',
    name: 'Impostors',
    role: 'stray',
    rule: 'Check before approaching.',
    tell: 'A familiar face, a known voice, or things that are not there.',
    counter: 'Hand Mirror',
    counterId: 'mirror',
    icon: 'mirror',
  },
  {
    id: 'handlers',
    name: 'Handlers',
    role: 'stray',
    rule: 'Follow the strings and cut them at the perch.',
    tell: 'A glint of string in the dark.',
    counter: 'Hand Mirror',
    counterId: 'mirror',
    icon: 'mirror',
  },
  {
    id: 'weavers',
    name: 'Weavers',
    role: 'stray',
    rule: 'Do not linger in the webs. Burn the nest.',
    tell: 'Silk, and a waiting shroud.',
    counter: 'Flare',
    counterId: 'flare',
    icon: 'flare',
  },
  {
    id: 'stray-spirits',
    name: 'Spirits',
    role: 'stray',
    rule: 'Offer the ritual item, or it turns.',
    tell: 'Weeping, a question, or a wail that waits for salt.',
    counter: 'Salt',
    counterId: 'salt',
    icon: 'salt',
  },
  {
    id: 'stray-watched',
    name: 'The Watched',
    role: 'stray',
    rule: 'Watch what it changes.',
    tell: 'Doors, lights, or a reflection that should not move.',
    counter: 'Hand Mirror',
    counterId: 'mirror',
    icon: 'mirror',
  },
  {
    id: 'noise-makers',
    name: 'Noise makers',
    role: 'stray',
    rule: 'Sound is both the weapon and the bait.',
    tell: 'Stolen quiet, or a cloud that draws the hunt.',
    counter: 'Sound Grenade',
    counterId: 'soundgrenade',
    icon: 'noise',
  },
  {
    id: 'thieves',
    name: 'Thieves',
    role: 'stray',
    rule: 'Do not stand still with loot.',
    tell: 'Something taken, then offered back as bait.',
    counter: 'Sound Grenade',
    counterId: 'soundgrenade',
    icon: 'noise',
  },
  {
    id: 'wardens',
    name: 'Wardens',
    role: 'stray',
    rule: 'Doors and rooms close around you.',
    tell: 'Locks turning, and lights going out.',
    counter: 'Crowbar',
    counterId: 'crowbar',
    icon: 'crowbar',
  },
  {
    id: 'water',
    name: 'Water',
    role: 'stray',
    rule: 'Stay off the water’s edge.',
    tell: 'A splash, and a dish of water on its head.',
    counter: 'Glass Bottle',
    counterId: 'bottle',
    icon: 'bottle',
  },
  {
    id: 'growths',
    name: 'Growths',
    role: 'stray',
    rule: 'Feed it, or stay clear.',
    tell: 'Wet growth creeping along the floor.',
    counter: 'Glass Bottle',
    counterId: 'bottle',
    icon: 'bottle',
  },
];

export const FAMILIES = [...MAIN_FAMILIES, ...STRAY_FAMILIES];

const member = (family, role, extra = {}) => ({ family, role, parent: null, twist: null, ...extra });

/** Per-monster family membership. Variants set parent and twist. */
export const MONSTER_MEMBERS = {
  hollow: member('listeners', 'main'),
  patientzero: member('infected', 'main'),
  crawler: member('listeners', 'main'),
  inquisitor: member('listeners', 'main'),
  sleeper: member('listeners', 'main'),
  tally: member('listeners', 'main'),
  still: member('watched', 'main'),
  grinner: member('watched', 'main'),
  twins: member('watched', 'main'),
  shuck: member('watched', 'main'),
  moth: member('light-punishers', 'main'),
  lantern: member('light-wards', 'main'),
  taxidermist: member('light-wards', 'main'),
  mimic: member('impostors', 'main'),
  wraith: member('spirits', 'main'),
  lullaby: member('rites', 'main'),
  anesthetist: member('afflictions', 'main'),
  rot: member('spreaders', 'main'),
  mourner: member('trackers', 'main'),
  echo: member('trackers', 'main'),
  understudy: member('trackers', 'main'),
  wendigo: member('ambushers', 'main'),
  gashadokuro: member('ambushers', 'main'),
  cold: member('cold', 'main'),
  faceless: member('stray-impostors', 'stray'),
  caller: member('stray-impostors', 'stray'),
  illusioner: member('stray-impostors', 'stray'),
  puppeteer: member('handlers', 'stray'),
  jorogumo: member('weavers', 'stray'),
  llorona: member('stray-spirits', 'stray'),
  kuchisake: member('stray-spirits', 'stray'),
  hungryghost: member('stray-spirits', 'stray'),
  banshee: member('stray-spirits', 'stray'),
  krasue: member('stray-spirits', 'stray'),
  hostess: member('stray-watched', 'stray'),
  reflection: member('stray-watched', 'stray'),
  hush: member('noise-makers', 'stray'),
  swarm: member('noise-makers', 'stray'),
  collector: member('thieves', 'stray'),
  warden: member('wardens', 'stray'),
  tenant: member('wardens', 'stray'),
  kappa: member('water', 'stray'),
  hunger: member('growths', 'stray'),
};

/**
 * Future variants unlock a few chapters after the parent, then stay in free play,
 * map pools, and Gauntlet. Empty until a variant ships.
 * `{ id, parent, role, afterChapters, unlockChapter }`
 */
export const VARIANT_UNLOCKS = [];

export function familyById(id) {
  return FAMILIES.find((family) => family.id === id) ?? null;
}

export function memberOf(kind) {
  return MONSTER_MEMBERS[kind] ?? null;
}

export function familyOf(kind) {
  const member = memberOf(kind);
  return member ? familyById(member.family) : null;
}

export function parentOf(kind) {
  return memberOf(kind)?.parent ?? null;
}

export function twistOf(kind) {
  return memberOf(kind)?.twist ?? null;
}

/** Walk variant → parent until a root kind. */
export function inheritKind(kind) {
  let cur = kind;
  const seen = new Set();
  while (cur && memberOf(cur)?.parent && !seen.has(cur)) {
    seen.add(cur);
    cur = memberOf(cur).parent;
  }
  return cur ?? kind;
}

/** Table lookup that falls back through parent kinds. */
export function lookupInherited(table, kind, fallback = undefined) {
  let cur = kind;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    if (table && table[cur] != null) return table[cur];
    seen.add(cur);
    cur = memberOf(cur)?.parent ?? null;
  }
  return fallback;
}

export function familyCue(kind) {
  return familyOf(kind)?.tell ?? null;
}

export function membersOfFamily(familyId) {
  return Object.entries(MONSTER_MEMBERS)
    .filter(([, spec]) => spec.family === familyId)
    .map(([id, spec]) => ({ id, ...spec }));
}

export function parentsOfFamily(familyId) {
  return membersOfFamily(familyId).filter((row) => !row.parent);
}

export function variantsOf(parentId) {
  return Object.entries(MONSTER_MEMBERS)
    .filter(([, spec]) => spec.parent === parentId)
    .map(([id, spec]) => ({ id, ...spec }));
}

/** Test-only: register a dummy variant without shipping it. */
export function registerTestMember(id, spec) {
  MONSTER_MEMBERS[id] = {
    family: spec.family,
    role: spec.role,
    parent: spec.parent ?? null,
    twist: spec.twist ?? null,
    afterChapters: spec.afterChapters ?? 3,
  };
  if (spec.unlock) {
    VARIANT_UNLOCKS.push({
      id,
      parent: spec.parent,
      role: spec.role,
      afterChapters: spec.afterChapters ?? 3,
      unlockChapter: spec.unlockChapter ?? null,
    });
  }
  return MONSTER_MEMBERS[id];
}

export function unregisterTestMember(id) {
  delete MONSTER_MEMBERS[id];
  for (let i = VARIANT_UNLOCKS.length - 1; i >= 0; i--) {
    if (VARIANT_UNLOCKS[i].id === id) VARIANT_UNLOCKS.splice(i, 1);
  }
}

export function variantUnlockChapter(spec, parentChapter = null) {
  if (Number.isInteger(spec?.unlockChapter)) return spec.unlockChapter;
  const after = spec?.afterChapters ?? 3;
  if (spec?.role === 'stray') return Math.min(20, (spec.unlockChapter ?? 5) + after);
  if (!Number.isInteger(parentChapter)) return 20;
  return Math.min(20, parentChapter + after);
}

export function unlockedVariantIds(doneChapters, { role = null, openAll = false, parentChapterOf = null } = {}) {
  const done = doneChapters instanceof Set ? doneChapters : new Set(doneChapters ?? []);
  const out = [];
  for (const spec of VARIANT_UNLOCKS) {
    if (role && spec.role !== role) continue;
    if (openAll) {
      out.push(spec.id);
      continue;
    }
    const parentChapter = parentChapterOf?.(spec.parent) ?? null;
    const need = variantUnlockChapter(spec, parentChapter);
    if (done.has(need) || [...done].some((n) => n >= need)) out.push(spec.id);
  }
  return out;
}

export function sideEncountersForParent(parentId, doneChapters, opts = {}) {
  const unlocked = new Set(unlockedVariantIds(doneChapters, opts));
  return VARIANT_UNLOCKS.filter((spec) => spec.parent === parentId && unlocked.has(spec.id)).map((spec) => spec.id);
}
