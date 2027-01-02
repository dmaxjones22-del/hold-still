/** One-time Marks bonuses. Completed ids live on the profile forever. */
export const CHALLENGES = {
  // Id stays escapeWatcher so saved completions and the shoes/boots unlocks still apply.
  escapeWatcher: { id: 'escapeWatcher', label: 'Escape the Hollow', marks: 40, kind: 'escapeMain', monster: 'hollow' },
  escapeStill: { id: 'escapeStill', label: 'Escape the Still One', marks: 45, kind: 'escapeMain', monster: 'still' },
  escapeHollow: { id: 'escapeHollow', label: 'Escape the Hollow', marks: 50, kind: 'escapeMain', monster: 'hollow' },
  escapeCrawler: { id: 'escapeCrawler', label: 'Escape the Crawler', marks: 45, kind: 'escapeMain', monster: 'crawler' },
  escapeMimic: { id: 'escapeMimic', label: 'Escape the Mimic', marks: 55, kind: 'escapeMain', monster: 'mimic' },
  escapeTally: { id: 'escapeTally', label: 'Escape the Twins', marks: 55, kind: 'escapeMain', monster: 'twins' },
  escapeMoth: { id: 'escapeMoth', label: 'Escape the Moth', marks: 40, kind: 'escapeMain', monster: 'moth' },
  escapeLullaby: { id: 'escapeLullaby', label: 'Escape the Lullaby', marks: 45, kind: 'escapeMain', monster: 'lullaby' },
  escapeTaxidermist: { id: 'escapeTaxidermist', label: 'Escape the Taxidermist', marks: 50, kind: 'escapeMain', monster: 'taxidermist' },
  escapeGrinner: { id: 'escapeGrinner', label: 'Escape the Grinner', marks: 55, kind: 'escapeMain', monster: 'grinner' },
  escapeWraith: { id: 'escapeWraith', label: 'Escape the Wraith', marks: 50, kind: 'escapeMain', monster: 'wraith' },
  escapeMourner: { id: 'escapeMourner', label: 'Escape the Mourner', marks: 45, kind: 'escapeMain', monster: 'mourner' },
  escapeCold: { id: 'escapeCold', label: 'Escape the Lantern Man', marks: 50, kind: 'escapeMain', monster: 'lantern' },
  escapeInquisitor: { id: 'escapeInquisitor', label: 'Escape the Inquisitor', marks: 55, kind: 'escapeMain', monster: 'inquisitor' },
  escapeSleeper: { id: 'escapeSleeper', label: 'Escape the Sleeper', marks: 50, kind: 'escapeMain', monster: 'sleeper' },
  escapeRot: { id: 'escapeRot', label: 'Escape the Rot', marks: 45, kind: 'escapeMain', monster: 'rot' },
  escapeEcho: { id: 'escapeEcho', label: 'Escape the Echo', marks: 50, kind: 'escapeMain', monster: 'echo' },
  escapeWendigo: { id: 'escapeWendigo', label: 'Escape the Wendigo', marks: 55, kind: 'escapeMain', monster: 'wendigo' },
  escapeShuck: { id: 'escapeShuck', label: 'Escape the Understudy', marks: 55, kind: 'escapeMain', monster: 'understudy' },
  escapeGashadokuro: { id: 'escapeGashadokuro', label: 'Escape the Gashadokuro', marks: 50, kind: 'escapeMain', monster: 'gashadokuro' },
  removeStray: { id: 'removeStray', label: 'Remove a Stray', marks: 35, kind: 'banishStray' },
  pleaseStray: { id: 'pleaseStray', label: 'Please a Stray', marks: 35, kind: 'pleaseStray' },
  escapeCharm: { id: 'escapeCharm', label: 'Escape holding a charm', marks: 50, kind: 'escapeCharm' },
  reviveTen: { id: 'reviveTen', label: 'Revive 10 teammates', marks: 80, kind: 'reviveCount', need: 10 },
};

export const CHALLENGE_LIST = Object.values(CHALLENGES);

export const MAIN_MONSTER_IDS = [
  'watcher', 'patientzero', 'still', 'hollow', 'crawler', 'mimic', 'twins', 'moth', 'lullaby', 'anesthetist', 'taxidermist', 'grinner',
  'wraith', 'mourner', 'lantern', 'inquisitor', 'sleeper', 'rot', 'echo',
  'wendigo', 'understudy', 'gashadokuro',
];

export function mainMonsterIds() {
  return [...MAIN_MONSTER_IDS];
}

export function evaluateChallenges(profile, summary) {
  const done = new Set(profile?.completedChallenges ?? []);
  const newly = [];
  const escaped = !!summary?.escaped;
  const monster = summary?.monsterKind;
  const lifetimeRevives = (profile?.stats?.teammatesRevived ?? 0) + (summary?.teammatesRevived ?? 0);

  for (const ch of CHALLENGE_LIST) {
    if (done.has(ch.id)) continue;
    let ok = false;
    if (ch.kind === 'escapeMain') ok = escaped && monster === ch.monster;
    else if (ch.kind === 'banishStray') ok = (summary?.straysRemoved ?? 0) > 0;
    else if (ch.kind === 'pleaseStray') ok = (summary?.straysPleased ?? 0) > 0;
    else if (ch.kind === 'escapeCharm') ok = escaped && (summary?.charmsHeld?.length > 0 || summary?.escapedWithCharm);
    else if (ch.kind === 'reviveCount') ok = lifetimeRevives >= (ch.need ?? 10);
    if (ok) newly.push(ch);
  }
  return newly;
}
