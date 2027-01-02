// Hold Still content catalog. Values mirror src/maps.js, src/monsters/index.js,
// src/objectives.js and src/inventory.js. No imports from the game, so the preview runs alone.
export const MAPS = [
  { id: 'original', name: 'Hospital Basement', description: 'The original hospital basement.' },
  { id: 'flooded', name: 'Blackwater Pump Station', description: 'A drowned pumping station built around three rings. Circle the rings to lose it; lockers are scarce, so use bottles.' },
  { id: 'school', name: 'St. Agnes School', description: 'Closed after the last bell. Long corridors connect classrooms with several doors, and the hallways are lined with lockers.' },
  { id: 'mine', name: 'Red Hollow Mine', description: 'Narrow, branching mine tunnels full of dead ends. Plan your way back out before you take a fuse, and hide when it closes in.' },
  { id: 'forest', name: 'Blackpine Woods', description: 'A night forest of dense pines and fog. Tree lines and fallen logs form the walls. Hide in hollow logs, a tent, or the ranger cabin closet.' },
  { id: 'warehouse', name: 'Dock 9 Warehouse', description: 'A huge industrial warehouse of tall shelving aisles, forklifts and a loading dock. Cold storage hums at the back. Hide in crates or the break-room lockers.' },
  { id: 'hospital', name: 'Mercy Ward', description: 'An abandoned hospital floor of patient rooms, a dark operating theatre and a morgue. Fluorescents fail overhead. Wheelchairs and gurneys litter the halls.' },
  { id: 'farm', name: 'Harrow Farm', description: 'A dusk farmstead: farmhouse, hayloft barn, corn-maze edge, silo and a dirt cellar. The fields close in after dark.' },
  { id: 'subway', name: 'Line 4 Subway', description: 'A flooded-dark subway station: platforms, a stalled train you can walk through, maintenance tunnels and a ticket hall. Tight tunnels open onto wide platforms under flickering signs.' },
  { id: 'lodge', name: 'Kestrel Ski Lodge', description: 'A snowed-in mountain lodge at night: great room and fireplace, guest rooms upstairs, kitchen, boiler room, and an outside deck with drifting snow and a chairlift station. The blizzard muffles sound outdoors.' },
];

/** Selectable mains only. Strays (wildcards) are never listed here. */
export const MONSTERS = [
  { id: 'patientzero', name: 'Patient Zero', description: 'Slow, and it sees movement. Crouch in the dark and hold still. Stop bodies rising with salt, a flare, a sheet, or by holding E.' },
  { id: 'hollow', name: 'The Hollow', description: 'Blind, and it hears further than anything. Hold still. The squeal only calls it. Use sound grenades, music boxes and bottles.' },
  { id: 'still', name: 'The Still One', description: 'It only moves when you aren’t looking. Keep your light on it. Flares freeze it; a hand mirror lets you watch while walking away.' },
  { id: 'crawler', name: 'The Crawler', description: 'It travels through the vents and walls. Place a snare at a vent exit to hold it.' },
  { id: 'mimic', name: 'The Mimic', description: 'It wears your friends’ faces. A hand mirror shows it has no reflection.' },
  { id: 'twins', name: 'The Twins', description: 'Watcher and Hunter. Keep eyes on the Watcher. Mirror or stun it to blind the link.' },
  { id: 'moth', name: 'The Moth', description: 'Drawn to light. Kill your beam, or throw a flare as a decoy or place a work lamp as bait.' },
  { id: 'lullaby', name: 'The Lullaby', description: 'A music box keeps it calm. Wind the main box, or set down a spare for about 18 seconds.' },
  { id: 'anesthetist', name: 'The Anesthetist', description: 'Floods connected rooms with sleeping gas. Leave the haze. An Old Sheet slows the drowse; Smelling Salts wake a sleeper.' },
  { id: 'taxidermist', name: 'The Taxidermist', description: 'Posed figures; one moves only in the flicker. A work lamp steadies the lights so it cannot move.' },
  { id: 'grinner', name: 'The Grinner', description: 'It only appears in the corner of your eye. Look straight at it to push it back — every blink lets it jump closer.' },
  { id: 'wraith', name: 'The Wraith', description: 'Deaf, blind, and walls don’t stop it. It feels souls nearby, draws itself up, then flies. Pour salt, step aside late, or light a soul candle.' },
  { id: 'mourner', name: 'The Mourner', description: 'It follows the scent along the way you walked. Double back, cross water, or use an air freshener or smoke bomb.' },
  { id: 'lantern', name: 'The Lantern Man', description: 'Sees you in darkness. Stay in flashlight, flares or work-lamp light. A dead battery is deadly.' },
  { id: 'inquisitor', name: 'The Inquisitor', description: 'Blind. It feels metal move and runs to where you will be. Hold still, change direction, and don’t carry much iron.' },
  { id: 'sleeper', name: 'The Sleeper', description: 'Asleep until noise, light and items wake it. Then nothing outruns it. A music box settles it.' },
  { id: 'rot', name: 'The Rot', description: 'It doesn’t chase; it spreads, and drags under whoever stands in it. Salt holds a patch back and a flare burns it off for a while.' },
  { id: 'echo', name: 'The Echo', description: 'A copy of you, a few seconds behind. Do not double back. A stun only freezes it; it cannot be driven off.' },
  { id: 'wendigo', name: 'The Wendigo', description: 'Grows taller and faster as it feeds. Hunts from a perch and drops on you.' },
  { id: 'understudy', name: 'The Understudy', description: 'Learns your hiding spots and routes. Clumsy at first. Change paths each round.' },
  { id: 'gashadokuro', name: 'The Gashadokuro', description: 'A giant skeleton that cannot come indoors. It reaches through windows and roofs. Listen for the teeth.' },
];

export const MISSIONS = [
  { id: 'fuses', name: 'Fuse Run', description: 'Find 3 fuses, power the generator, and get out before it finds you.' },
  { id: 'keycard', name: 'Keycard & Code', description: 'The exit has a card reader and a keypad. Find the keycard and the 3 code notes, then unlock the door.' },
  { id: 'radio', name: 'The Crying Radio', description: 'Carry the crying radio to the relay cradle. It wails as you carry it, and it draws the monster.' },
  { id: 'rescue', name: 'Bring Them Out', description: 'Find the survivor hiding in the dark. They follow you, and they are not quiet. Get you both to the exit.' },
  { id: 'dawn', name: 'Dawn', description: 'Survive until sunrise. There is nowhere to go and nothing to find, and it gets worse as the light comes.' },
  { id: 'getaway', name: 'Getaway', description: 'Find two fuel cans and the keys for the car by the exit, then start it. The engine takes a while, and it is loud.' },
  { id: 'evidence', name: 'Evidence', description: 'Find the camera, photograph five anomalies, and get the proof out. Every flash gives you away.' },
  { id: 'beacons', name: 'Beacons', description: 'Light three signal fires. Then last a minute until the helicopter comes, or run for the extraction point.' },
  { id: 'supply', name: 'Supply Run', description: 'It can’t enter the safe room. Bring four medicines back there, one at a time. Each one saves a checkpoint.' },
  { id: 'lockdown', name: 'Lockdown', description: 'Set the switches on two breaker panels in the right order, then force the blast door while the alarms scream.' },
];

const icon = (body, view = 24) => `<svg class="icon" viewBox="0 0 ${view} ${view}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const scaled = (body) => `<g transform="scale(.75)" stroke-width="2.1">${body}</g>`;

const PATHS = {
  soundgrenade: scaled('<rect x="11" y="11" width="10" height="17" rx="3"/><path d="M13 11V7h6v4M19 7l5 3v6M11 17h10M11 22h10M5 14c-2 3-2 7 0 10M27 19c1 2 1 4 0 6"/>'),
  musicbox: scaled('<path d="M5 16h22v11H5zM5 16l3-7h19v7M13 23v-4l6-1v4"/><circle cx="12" cy="23" r="1.4"/><circle cx="18" cy="22" r="1.4"/>'),
  flare: scaled('<path d="M7 27l12-12 3 3-12 12zM21 13l2-6M24 15l5-1M22 11l5-6"/>'),
  snare: scaled('<path d="M4 20c2-9 22-9 24 0M4 20c2 8 22 8 24 0M8 15l2 4 3-6 3 6 3-6 3 6 2-4M8 25l2-4 3 5 3-5 3 5 3-5 2 4"/>'),
  salt: scaled('<path d="M10 11h12v17H10zM10 11l2-6h8l2 6M13 16h6M14 7h.1M16 8h.1M18 7h.1"/><path d="M5 28h2M25 28h2"/>'),
  crowbar: scaled('<path d="M8 27L22 9c2-3 5-2 5 1M8 27l-2-2M22 9l-3-3M20 6l5 1"/>'),
  soulcandle: scaled('<path d="M12 14h8v14h-8zM9 28h14M16 14v-3M16 3c3 3 3 5 0 8-3-3-3-5 0-8z"/>'),
  handwarmer: scaled('<rect x="7" y="9" width="18" height="17" rx="4"/><path d="M12 22c-2-3 2-4 0-7M16 22c-2-3 2-4 0-7M20 22c-2-3 2-4 0-7M13 5h6"/>'),
  airfreshener: scaled('<path d="M11 13h10v15H11zM12 13V9h8v4M14 9V6h4v3M22 7h2M24 4l2-1M24 10l2 1M11 19h10"/>'),
  walkietalkie: scaled('<rect x="10" y="10" width="12" height="18" rx="2"/><path d="M13 10V3M13 14h6v4h-6zM14 22h.1M18 22h.1M16 25h.1"/>'),
  sheet: scaled('<path d="M6 7c6-3 14-3 20 0v19l-4-3-3 4-3-4-3 4-3-4-4 3zM12 12c0 4-1 6-2 8M19 12c0 4 1 6 2 8"/>'),
  ducttape: scaled('<circle cx="14" cy="15" r="10"/><circle cx="14" cy="15" r="5"/><path d="M14 25h13v-4"/>'),
  smokebomb: scaled('<circle cx="14" cy="19" r="8"/><path d="M19 13l3-3M22 10c1-3 4-3 5-1M10 19a4 4 0 0 1 4-4"/>'),
  bandage: scaled('<path d="M5 20L20 5l7 7-15 15zM13 13l6 6M14 18h.1M16 16h.1M18 14h.1"/>'),
  mirror: '<circle cx="12" cy="11" r="7"/><path d="M8 18h8v3H8zM10 7h4M12 4v3"/>',
  worklamp: '<path d="M8 21h8M9 21V12l3-6 3 6v9M12 6V3M8 12h8"/><circle cx="12" cy="12" r="2"/>',
  bottle: '<path d="M10 2h4v5l3 5v10H7V12l3-5z"/><path d="M7 14h10v5H7zM10 4h4"/>',
  battery: '<rect x="6" y="5" width="12" height="17" rx="1"/><path d="M10 5V2h4v3M13 8l-3 6h4l-3 5"/>',
  salts: '<path d="M9 3h6v5l-1.5 3v12H10.5V11L9 8zM10.5 6h3M11 14h2M11 17h2"/>',
  adrenaline: '<path d="m5 15 10-10 4 4L9 19zM19 5l2-2M13 3l8 8M5 15l-3 6 7-2M11 9l2 2M14 6l2 2"/>',
  light: '<path d="M8 10h8v12H8zM8 10 5 4h14l-3 6zM5 4h14M12 13v3"/>',
  breath: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h6a2 2 0 1 1-2 2"/>',
  noise: '<path d="M3 10v4M7 7v10M12 3v18M17 7v10M21 10v4"/>',
  fuse: '<rect x="8" y="2" width="8" height="20" rx="1"/><path d="M8 6h8M8 18h8M12 6l-2 4h4l-2 4 2 4"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  solo: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 7 0 0 1 14 0v1M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>',
  book: '<path d="M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1zM12 5v15"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="var(--ink)"/><circle cx="15" cy="12" r="2" fill="var(--ink)"/><circle cx="8" cy="18" r="2" fill="var(--ink)"/>',
  credits: '<path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/>',
  exit: '<path d="M10 3H4v18h6M9 12h12m-4-4 4 4-4 4"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  prep: '<path d="M4 20V9l8-5 8 5v11H4z"/><path d="M9 20v-6h6v6"/>',
  profile: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20v-1.2A7 7 0 0 1 19 18.8V20"/>',
  watch: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
  restart: '<path d="M3 10a9 9 0 1 1 2 8M3 3v7h7"/>',
  display: '<rect x="2" y="3" width="20" height="14" rx="1"/><path d="M8 21h8M12 17v4"/>',
  audio: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 16h10"/>',
  access: '<circle cx="12" cy="4" r="2"/><path d="M4 8h16M12 8v6m0 0-4 7m4-7 4 7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="1"/><path d="M16 8V3H3v13h5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  warn: '<path d="M12 3 2 21h20zM12 9v5M12 17h.01"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="1"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
  send: '<path d="m3 3 19 9-19 9 4-9zM7 12h15"/>',
  chat: '<path d="M3 4h18v13H8l-5 4z"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  door: '<path d="M5 22V2h14v20M2 22h20M15 12h.01"/>',
};
export const ico = (name) => icon(typeof name === 'string' ? (PATHS[name] ?? PATHS.noise) : PATHS.noise);

export const ITEMS = {
  flashlight: { label: 'Flashlight', description: 'Toggle the beam — F still works from any slot' },
  bottle: { label: 'Glass Bottle', description: 'Throw as a noise lure — pulls the Hollow; spills a Kappa’s head-dish' },
  battery: { label: 'Battery', description: 'Refills the flashlight — keep the light on the Still One' },
  adrenaline: { label: 'Adrenaline', description: 'Five-second sprint burst — also refills your breath against the Tally' },
  soundgrenade: { label: 'Sound Grenade', description: 'Stuns listeners in the open for 6 s; walls block the blast' },
  musicbox: { label: 'Music Box', description: 'Lures noise-seekers; keeps the Lullaby calm; pleases La Llorona' },
  flare: { label: 'Flare', description: 'Freezes the Still One; thrown, decoys the Moth; burns the Jorogumo nest' },
  snare: { label: 'Snare', description: 'Floor jaws — holds any monster that steps on them' },
  salts: { label: 'Smelling Salts', description: '10 s of no blinks and no stamina drain — wake a sleeper, or throw a stun-then-frenzy cloud. Once per match they can get you up.' },
  mirror: { label: 'Hand Mirror', description: 'Look behind you — holds the Grinner, exposes the Mimic; answers Kuchisake-onna' },
  worklamp: { label: 'Work Lamp', description: 'Steadies lights — stops the Taxidermist; baits the Moth' },
  salt: { label: 'Salt', uses: 3, description: 'Pour a line spirits can’t cross; offering for La Llorona; salts the Krasue’s body' },
  crowbar: { label: 'Crowbar', uses: 4, description: 'Swing just before it grabs you; pries locks, wedges doors, breaks glass' },
  soulcandle: { label: 'Soul Candle', uses: 2, description: 'Warm light that keeps the cold off, draws the Wraith, and calms the Hungry Ghost' },
  handwarmer: { label: 'Hand Warmer', uses: 3, description: 'Keeps you warm on the move — but the Rot likes warmth too' },
  airfreshener: { label: 'Air Freshener', uses: 3, description: 'Wipes your scent trail and confuses anything that walks in' },
  walkietalkie: { label: 'Walkie-Talkie', uses: 4, description: 'Check on your team, or listen for how close it is; exposes the Caller' },
  sheet: { label: 'Old Sheet', uses: 3, description: 'Cover a mirror, hide under it while still, slow Anesthetist gas, or please the Banshee' },
  ducttape: { label: 'Duct Tape', uses: 3, description: 'Tapes a doorway shut, seals a vent, patches worn gear except bandages' },
  smokebomb: { label: 'Smoke Bomb', uses: 2, description: 'Thrown smoke hides you, wipes scent and confuses' },
  bandage: { label: 'Bandage', uses: 2, description: 'Gets a downed teammate straight up; steadies you and clears the Rot' },
};

export const PERKS = [
  { id: 'lightFeet', name: 'Light Feet', upside: 'Quieter footsteps', downside: 'Slower sprint' },
  { id: 'keenEars', name: 'Keen Ears', upside: 'Hear monsters farther', downside: 'They hear you farther' },
  { id: 'nightEyes', name: 'Night Eyes', upside: 'See better in the dark', downside: 'Dimmer flashlight' },
  { id: 'quickHands', name: 'Quick Hands', upside: 'Faster interactions', downside: 'Louder interactions' },
  { id: 'deepLungs', name: 'Deep Lungs', upside: 'Hold breath longer', downside: 'Recovering breath is slower and louder' },
  { id: 'strongArm', name: 'Strong Arm', upside: 'Throw farther and harder', downside: 'Less accurate aim' },
  { id: 'fieldMedic', name: 'Field Medic', upside: 'Revive teammates 2× faster; a self-bandage speeds stamina regen', downside: 'Healing yourself is slower' },
  { id: 'secondWind', name: 'Second Wind', upside: 'Get up once after a down; co-op shares one charge', downside: 'Then you limp and leave a blood trail' },
  { id: 'packRat', name: 'Pack Rat', upside: '+1 inventory slot', downside: 'Slower when carrying a full load' },
  { id: 'featherweight', name: 'Featherweight', upside: 'Move faster', downside: '−1 inventory slot' },
  { id: 'faintSoul', name: 'Faint Soul', upside: 'Spirits sense your soul from ~30% closer', downside: 'Soul Candles burn out quicker for you' },
  { id: 'coldBlooded', name: 'Cold Blooded', upside: 'Cold slows you less', downside: 'Heat helps you less' },
  { id: 'scentless', name: 'Scentless', upside: 'Walking trail fades fast', downside: 'Sprinting leaves a stronger trail' },
  { id: 'sureSwing', name: 'Sure Swing', upside: 'Wider Crowbar timing window', downside: 'Shorter stun' },
  { id: 'steadyHands', name: 'Steady Hands', upside: 'Hold-[E] interactions are much quieter', downside: 'Those interactions take longer' },
  { id: 'lucky', name: 'Lucky', upside: 'Better container loot', downside: 'Fewer containers' },
  { id: 'ironGut', name: 'Iron Gut', upside: 'Adrenaline and Smelling Salts last longer', downside: 'Harder crash after' },
  { id: 'unbroken', name: 'Unbroken', upside: '+20% max stamina, faster regen, slower fear, longer breath', downside: 'Gauntlet night 20 only' },
];

export const CHARMS = [
  { id: 'rabbitsFoot', name: "Rabbit's Foot", blurb: 'Better container loot. A teammate carrying one helps the search too.' },
  { id: 'owlFeather', name: 'Owl Feather', blurb: 'Sound-hunters hear you less, and you hear monsters farther.' },
  { id: 'driedLavender', name: 'Dried Lavender', blurb: 'Scent and blood trackers lose your trail faster.' },
  { id: 'crackedLens', name: 'Cracked Lens', blurb: 'Fakes show their tell sooner.' },
  { id: 'emberStone', name: 'Ember Stone', blurb: 'Cold slows and chills you less.' },
  { id: 'leadCoin', name: 'Lead Coin', blurb: 'Metal, movement and vibration sense you from closer.' },
  { id: 'veiledLocket', name: 'Veiled Locket', blurb: 'Spirits struggle to feel your soul.' },
  { id: 'duskCloak', name: 'Dusk Cloak', blurb: 'Sight-hunters take longer to spot you.' },
  { id: 'lastBreath', name: 'The Last Breath', blurb: 'Once per match, a killing grab misses.' },
  { id: 'emberKeeper', name: 'Ember Keeper', blurb: 'Flashlight drains 20% slower. Low-battery flicker lasts twice as long.' },
  { id: 'slipFree', name: 'Slip Free', blurb: 'Once per round, break a catch nothing else stopped and sprint for 3 seconds.' },
  { id: 'ghostTread', name: 'Ghost Tread', blurb: 'Sprinting is 40% quieter. Crouching is nearly silent. Hearing is reduced, but less than Owl Feather.' },
];

export const LOGO_MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="34" r="23" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"/><circle cx="32" cy="34" r="15" fill="none" stroke="currentColor" stroke-width="1" opacity=".3"/><path d="M32 4 L38 34 L32 60 L26 34 Z" fill="var(--amber)"/><circle cx="32" cy="34" r="3.5" fill="var(--blood)"/></svg>';

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const find = (list, id) => list.find((item) => item.id === id) ?? list[0];

/** Mirrors src/monsters/families.js. Catalog imports nothing from the game. */
export const MAIN_FAMILIES = [
  { id: 'listeners', name: 'Listeners', role: 'main', rule: 'Noise and movement give you away. Freeze.', tell: 'Clicks, ticks, chain, or breath in the dark.', counter: 'Sound Grenade', counterId: 'soundgrenade', icon: 'noise' },
  { id: 'watched', name: 'The Watched', role: 'main', rule: 'Keep your eyes or your light on it.', tell: 'It only moves when you look away or blink.', counter: 'Hand Mirror', counterId: 'mirror', icon: 'mirror' },
  { id: 'light-punishers', name: 'Light punishers', role: 'main', rule: 'Light draws it. Go dark.', tell: 'Nearby lights buzz and flicker.', counter: 'Flare', counterId: 'flare', icon: 'flare' },
  { id: 'light-wards', name: 'Light wards', role: 'main', rule: 'Light holds it back.', tell: 'A wick pops, or the lights flicker.', counter: 'Work Lamp', counterId: 'worklamp', icon: 'worklamp' },
  { id: 'impostors', name: 'Impostors', role: 'main', rule: 'Check faces before you trust them.', tell: 'A mismatched footfall and a wrong name.', counter: 'Hand Mirror', counterId: 'mirror', icon: 'mirror' },
  { id: 'spirits', name: 'Spirits', role: 'main', rule: 'Ritual items turn it aside.', tell: 'A thin draught with nowhere to come from.', counter: 'Salt', counterId: 'salt', icon: 'salt' },
  { id: 'rites', name: 'Rites', role: 'main', rule: 'Keep the rite going.', tell: 'A far music-box tinkle, separate from anything you carry.', counter: 'Music Box', counterId: 'musicbox', icon: 'musicbox' },
  { id: 'spreaders', name: 'Spreaders', role: 'main', rule: 'Do not stand in the spread.', tell: 'Wet creaking in the walls, and spores in the beam.', counter: 'Salt', counterId: 'salt', icon: 'salt' },
  { id: 'trackers', name: 'Trackers', role: 'main', rule: 'It follows your path. Change routes.', tell: 'Weeping, a late footstep, or steps that copy yours.', counter: 'Smoke Bomb', counterId: 'smokebomb', icon: 'smokebomb' },
  { id: 'ambushers', name: 'Ambushers', role: 'main', rule: 'Do not stand where it strikes.', tell: 'A scrape overhead, or teeth outside the walls.', counter: 'Snare', counterId: 'snare', icon: 'snare' },
  { id: 'cold', name: 'Cold', role: 'main', rule: 'Keep warm. Heat holds it off.', tell: 'Frost on the breath, and rooms going cold.', counter: 'Hand Warmer', counterId: 'handwarmer', icon: 'breath' },
  { id: 'infected', name: 'The Infected', role: 'main', rule: 'Hold still in the dark. Stop bodies rising.', tell: 'Wet chewing and a dragging foot. Flies get louder around the body it is heading for.', counter: 'Salt', counterId: 'salt', icon: 'salt' },
  { id: 'afflictions', name: 'Afflictions', role: 'main', rule: 'Do not stay in what it leaves behind.', tell: 'Hissing vents and a green haze.', counter: 'Smelling Salts', counterId: 'salts', icon: 'salts' },
];

export const STRAY_FAMILIES = [
  { id: 'stray-impostors', name: 'Impostors', role: 'stray', rule: 'Check before approaching.', tell: 'A familiar face, a known voice, or things that are not there.', counter: 'Hand Mirror', counterId: 'mirror', icon: 'mirror' },
  { id: 'handlers', name: 'Handlers', role: 'stray', rule: 'Follow the strings and cut them at the perch.', tell: 'A glint of string in the dark.', counter: 'Hand Mirror', counterId: 'mirror', icon: 'mirror' },
  { id: 'weavers', name: 'Weavers', role: 'stray', rule: 'Do not linger in the webs. Burn the nest.', tell: 'Silk, and a waiting shroud.', counter: 'Flare', counterId: 'flare', icon: 'flare' },
  { id: 'stray-spirits', name: 'Spirits', role: 'stray', rule: 'Offer the ritual item, or it turns.', tell: 'Weeping, a question, or a wail that waits for salt.', counter: 'Salt', counterId: 'salt', icon: 'salt' },
  { id: 'stray-watched', name: 'The Watched', role: 'stray', rule: 'Watch what it changes.', tell: 'Doors, lights, or a reflection that should not move.', counter: 'Hand Mirror', counterId: 'mirror', icon: 'mirror' },
  { id: 'noise-makers', name: 'Noise makers', role: 'stray', rule: 'Sound is both the weapon and the bait.', tell: 'Stolen quiet, or a cloud that draws the hunt.', counter: 'Sound Grenade', counterId: 'soundgrenade', icon: 'noise' },
  { id: 'thieves', name: 'Thieves', role: 'stray', rule: 'Do not stand still with loot.', tell: 'Something taken, then offered back as bait.', counter: 'Sound Grenade', counterId: 'soundgrenade', icon: 'noise' },
  { id: 'wardens', name: 'Wardens', role: 'stray', rule: 'Doors and rooms close around you.', tell: 'Locks turning, and lights going out.', counter: 'Crowbar', counterId: 'crowbar', icon: 'crowbar' },
  { id: 'water', name: 'Water', role: 'stray', rule: 'Stay off the water’s edge.', tell: 'A splash, and a dish of water on its head.', counter: 'Glass Bottle', counterId: 'bottle', icon: 'bottle' },
  { id: 'growths', name: 'Growths', role: 'stray', rule: 'Feed it, or stay clear.', tell: 'Wet growth creeping along the floor.', counter: 'Glass Bottle', counterId: 'bottle', icon: 'bottle' },
];

export const STRAYS = [
  { id: 'faceless', name: 'The Faceless', family: 'stray-impostors', description: 'Looks like a survivor until a light hits its face.' },
  { id: 'caller', name: 'The Caller', family: 'stray-impostors', description: 'It calls one of you away in a voice you know.' },
  { id: 'illusioner', name: 'The Illusioner', family: 'stray-impostors', description: 'It fills the dark with things that aren’t there.' },
  { id: 'puppeteer', name: 'The Puppeteer', family: 'handlers', description: 'Follow the glint up and cut the strings at the perch.' },
  { id: 'jorogumo', name: 'The Jorogumo', family: 'weavers', description: 'Disguised until she rises. Burn the nest with a flare.' },
  { id: 'llorona', name: 'La Llorona', family: 'stray-spirits', description: 'She weeps as she wanders. A music box or salt pleases her.' },
  { id: 'kuchisake', name: 'Kuchisake-onna', family: 'stray-spirits', description: 'She asks if she is pretty. Show her a hand mirror.' },
  { id: 'hungryghost', name: 'The Hungry Ghost', family: 'stray-spirits', description: 'It drifts and drains. A soul candle calms it.' },
  { id: 'banshee', name: 'The Banshee', family: 'stray-spirits', description: 'It wails and points. Give it the old sheet.' },
  { id: 'krasue', name: 'The Krasue', family: 'stray-spirits', description: 'Salt the hidden body to end her.' },
  { id: 'hostess', name: 'The Hostess', family: 'stray-watched', description: 'It tidies the dark behind you.' },
  { id: 'reflection', name: 'The Reflection', family: 'stray-watched', description: 'It steps out of mirrors you aren’t watching.' },
  { id: 'hush', name: 'The Hush', family: 'noise-makers', description: 'It steals sound nearby.' },
  { id: 'swarm', name: 'The Swarm', family: 'noise-makers', description: 'A dark cloud that makes noise and draws the main threat.' },
  { id: 'collector', name: 'The Collector', family: 'thieves', description: 'It steals from still survivors, then baits you.' },
  { id: 'warden', name: 'The Warden', family: 'wardens', description: 'It seals rooms. Smash its key ring with the crowbar.' },
  { id: 'kappa', name: 'The Kappa', family: 'water', description: 'Throw a glass bottle to spill the dish on its head.' },
  { id: 'hunger', name: 'The Hunger', family: 'growths', description: 'Feed it to buy time.' },
];

export const MONSTER_FAMILY = {
  patientzero: { family: 'infected', parent: null, twist: null },
  hollow: { family: 'listeners', parent: null, twist: null },
  crawler: { family: 'listeners', parent: null, twist: null },
  inquisitor: { family: 'listeners', parent: null, twist: null },
  sleeper: { family: 'listeners', parent: null, twist: null },
  still: { family: 'watched', parent: null, twist: null },
  grinner: { family: 'watched', parent: null, twist: null },
  twins: { family: 'watched', parent: null, twist: null },
  moth: { family: 'light-punishers', parent: null, twist: null },
  lantern: { family: 'light-wards', parent: null, twist: null },
  taxidermist: { family: 'light-wards', parent: null, twist: null },
  mimic: { family: 'impostors', parent: null, twist: null },
  wraith: { family: 'spirits', parent: null, twist: null },
  lullaby: { family: 'rites', parent: null, twist: null },
  anesthetist: { family: 'afflictions', parent: null, twist: null },
  rot: { family: 'spreaders', parent: null, twist: null },
  mourner: { family: 'trackers', parent: null, twist: null },
  echo: { family: 'trackers', parent: null, twist: null },
  understudy: { family: 'trackers', parent: null, twist: null },
  wendigo: { family: 'ambushers', parent: null, twist: null },
  gashadokuro: { family: 'ambushers', parent: null, twist: null },
  tally: { family: 'listeners', parent: null, twist: null },
  shuck: { family: 'watched', parent: null, twist: null },
  cold: { family: 'cold', parent: null, twist: null },
  faceless: { family: 'stray-impostors', parent: null, twist: null },
  caller: { family: 'stray-impostors', parent: null, twist: null },
  illusioner: { family: 'stray-impostors', parent: null, twist: null },
  puppeteer: { family: 'handlers', parent: null, twist: null },
  jorogumo: { family: 'weavers', parent: null, twist: null },
  llorona: { family: 'stray-spirits', parent: null, twist: null },
  kuchisake: { family: 'stray-spirits', parent: null, twist: null },
  hungryghost: { family: 'stray-spirits', parent: null, twist: null },
  banshee: { family: 'stray-spirits', parent: null, twist: null },
  krasue: { family: 'stray-spirits', parent: null, twist: null },
  hostess: { family: 'stray-watched', parent: null, twist: null },
  reflection: { family: 'stray-watched', parent: null, twist: null },
  hush: { family: 'noise-makers', parent: null, twist: null },
  swarm: { family: 'noise-makers', parent: null, twist: null },
  collector: { family: 'thieves', parent: null, twist: null },
  warden: { family: 'wardens', parent: null, twist: null },
  kappa: { family: 'water', parent: null, twist: null },
  hunger: { family: 'growths', parent: null, twist: null },
  tenant: { family: 'wardens', parent: null, twist: null },
};

export function familyForMonster(id) {
  const spec = MONSTER_FAMILY[id];
  if (!spec) return null;
  return [...MAIN_FAMILIES, ...STRAY_FAMILIES].find((family) => family.id === spec.family) ?? null;
}
