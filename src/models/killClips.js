// Clean kill clip names per monster. Gore-on may add "Gore Kill …" clips to the same GLB later.
export const CLEAN_KILL_CLIPS = {
  watcher: ['Kill 1 Every time you blink', 'Kill 2 Look at me', 'Kill 3 Under the hair'],
  hollow: ['Kill 1 Through the ribs', 'Kill 2 Hold still', 'Kill 3 Last beat'],
  crawler: ['Kill 1 Pinned', 'Kill 2 Look up', 'Kill 3 Face to face'],
  still: ['Kill 1 It opens', 'Kill 2 You looked away', 'Kill 3 Every eye on you'],
  grinner: ['Kill 1 Dont blink', 'Kill 2 Smile', 'Kill 3 Funny'],
  tally: ['Kill 1 Counting your breaths', 'Kill 2 Borrowed air', 'Kill 3 The last mark'],
  lullaby: ['Kill 1 Last dance', 'Kill 2 Go to sleep', 'Kill 3 Overwound'],
  mimic: ['Kill 1 Just a teammate', 'Kill 2 Around the corner of you', 'Kill 3 Taking your face'],
  moth: ['Kill 1 Wrapped in wings', 'Kill 2 Carried up', 'Kill 3 On the floor with it'],
  taxidermist: ['Kill 1 A good specimen', 'Kill 2 Stitches', 'Kill 3 On the table'],
  collector: ['Kill 1 Into the sack', 'Kill 2 The other button', 'Kill 3 Dragged away'],
  puppeteer: ['Kill 1 Strung up', 'Kill 2 Dance with me'],
  hunger: ['Kill 1 Reeled in', 'Kill 2 Standing in it'],
  faceless: ['Kill 1 No answer', 'Kill 2 Tear', 'Kill 3 Smothered'],
  tenant: ['Kill 1 Turn the key', 'Kill 2 Locked in', 'Kill 3 Evicted'],
  hostess: ['Kill 1 Put away', 'Kill 2 Everything in its place', 'Kill 3 Do come in'],
  echo: ['Kill 1 It catches up', 'Kill 2 Two of you', 'Kill 3 Overwritten'],
  hush: ['Kill 1 Not a sound', 'Kill 2 Swallowed by quiet'],
  shadow: ['Kill 1 Out of light', 'Kill 2 Pulled into the floor', 'Kill 3 Two places at once'],
  swarm: ['Kill 1 They got in', 'Kill 2 All of them at once'],
};

export function monsterHasKillClips(kind) {
  return (CLEAN_KILL_CLIPS[kind]?.length ?? 0) > 0;
}

/** @param {Record<string, unknown>} actions GLB clip actions */
export function pickKillClip(kind, index, goreOn, actions = {}) {
  const clean = CLEAN_KILL_CLIPS[kind];
  if (!clean?.length) return null;
  const gorePool = Object.keys(actions).filter((n) => n.startsWith('Gore Kill'));
  let pool;
  let showGore;
  if (goreOn && gorePool.length) {
    pool = gorePool;
    showGore = true;
  } else {
    pool = clean;
    showGore = !!goreOn;
  }
  const pick = Number.isInteger(index) && index >= 0 && index < pool.length
    ? index
    : Math.floor(Math.random() * pool.length);
  return { name: pool[pick], index: pick, showGore };
}