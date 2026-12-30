# New content spec

Six main monsters, three Strays and ten items. This page is for whoever makes the models and animations next, and for anyone
tuning them. Strays are `wildcard` in code.

## Models

| Threat | id | Model | Force it on |
|---|---|---|---|
| Wraith | `wraith` | Max's `wraith.glb` | `?monster=wraith` |
| Mourner | `mourner` | Max's `mourner.glb` | `?monster=mourner` |
| Cold One | `cold` | Max's `cold-one.glb` | `?monster=cold` |
| Inquisitor | `inquisitor` | Max's `inquisitor.glb` (almost finished) | `?monster=inquisitor` |
| Sleeper | `sleeper` | **Stand-in**: the Hollow, tinted and curled up | `?monster=sleeper` |
| Rot | `rot` | None needed. Drawn in code (`src/monsters/rotGrowth.js`) | `?monster=rot` |
| Caller | `caller` | Max's `caller.glb` | `?wildcard=caller` |
| Reflection | `reflection` | Max's `reflection.glb`, `-grey`, `-olive`, `-rust` | `?wildcard=reflection` |
| Illusioner | `illusioner` | **Stand-in**: the Tenant, tinted | `?wildcard=illusioner` |

All live in `assets/models/animated/`.

### Replacing a model

- **The Inquisitor, or any of Max's:** overwrite the GLB under the same name. Keep the clip names listed in
  `assets/models/animated/README.txt`; nothing else needs changing.
- **A stand-in (Sleeper, Illusioner):** add the GLB, point the id at it in `src/models/animatedKeys.js`, drop the tint in
  `src/models/modelFactories.js`, and name its clips in `src/models/animatedClips.js`.

## Kill clips for the animator

There are none for the new threats yet. A catch plays the creature's attack up close instead. **Put a clip with exactly one of
these names in the creature's GLB and it is used from then on**, with no code change. One, two or all three can be there; one of
those present is picked at random. The list is `EXPECTED_KILL_CLIPS` in `src/models/killClips.js`.

| Creature | Clip 1 | Clip 2 | Clip 3 |
|---|---|---|---|
| Wraith | `Kill 1 Soul first` | `Kill 2 Through you` | `Kill 3 Cold breath` |
| Mourner | `Kill 1 Found you` | `Kill 2 Held close` | `Kill 3 Under the veil` |
| Cold One | `Kill 1 Frozen solid` | `Kill 2 Last breath` | `Kill 3 Shatter` |
| Inquisitor | `Kill 1 Confess` | `Kill 2 The iron` | `Kill 3 Judgement` |
| Sleeper | `Kill 1 Wide awake` | `Kill 2 Do not wake it` | `Kill 3 Dragged under` |
| Caller | `Kill 1 Come here` | `Kill 2 Your own voice` | `Kill 3 Unhinged` |
| Reflection | `Kill 1 Smile back` | `Kill 2 Through the glass` | `Kill 3 Your place` |
| Illusioner | `Kill 1 Not a door` | `Kill 2 Nobody there` | `Kill 3 It was never real` |

The Rot needs none: the camera sinks into the floor.

Each GLB with a kill clip needs:

- 24 fps, metres, in place, like the clips already there.
- A bone called `PlayerCamera`, animated by the clip. The game takes the player's view from it: its local **+Y is where they
  look** and its local **+Z is up**. Without it the view doesn't follow the clip.
- Optional: an `Eyelids` object, shown only during the kill, and a `Gore` object, shown only when gore is on.
- For the Reflection, the same clips in all four jacket files.

For co-op, what teammates see is a victim clip in `assets/models/animated/coop/survivor-paired-kills.glb`, listed in
`coop/mapping.json`. For gore versions add rows to `coop/gore_mapping.json`. Both use the creature names in
`KIND_TO_CHARACTER` (`src/models/coopPairedKills.js`): Wraith, Mourner, Cold One, Inquisitor, Sleeper, Caller, Reflection,
Illusioner. Until then the victim plays `Death`.

The Inquisitor's `Interrogate` is not a kill clip. In co-op it plays after the kill, with the victim's head 0.8 m in front of it.

## Main monsters

They can't be removed.

| | Finds you by | Stops it or slows it | Tell |
|---|---|---|---|
| **Wraith** | Souls within 10 m, through walls. Deaf and blind | 1.4 s wind-up, then a fast flight that turns badly: step aside late. Salt lines, a Soul Candle as a decoy. Snares do nothing | A thin draught with a held note under it |
| **Mourner** | The scent of where you walked, fading over 75 s | Double back, cross water, Air Freshener, Smoke Bomb | Quiet weeping, broken by a slow sniff |
| **Cold One** | Always knows. 1.15 m/s, up to 2.9 in rooms it has frozen | Flares, Soul Candles, fires, the running generator, Hand Warmer | Frost on the screen edges, your breath showing, ice creaking |
| **Inquisitor** | Movement and iron: 9 m bare, up to 30 m loaded. 1 to 2 m if you hold still | Stop dead and hold still, change direction, carry less metal | Chain links settling each time it stops to feel for you |
| **Sleeper** | Asleep until noise, light and items used near it fill its meter. Then always | Keep quiet; a Music Box settles it. Awake: 6.8 m/s and it never stops. Tape, wedges, snares and stuns buy time | Slow breathing that quickens as it wakes |
| **Rot** | Grows towards noise and warmth, over at most 45% of the floor | Salt holds a patch for 40 s, a Flare burns it for about 14 s, a Bandage clears infection | Wet creaking, spores in the flashlight beam |

In co-op, after a kill the Inquisitor learns where one other living player is for six seconds. That player is **not told**.

## Strays

| | Wants | How to get rid of it | Tell |
|---|---|---|---|
| **Caller** | One person, alone, at its lair | Catch it out twice: key the Walkie-Talkie within 6 s of a call, come to it as a pair, or hit it while it is calling or rushing | Murmuring that repeats. Its calls say everything twice and want you alone |
| **Reflection** | To step out of glass you aren't watching and take your place | Three strikes: cover glass (Old Sheet), break it (Crowbar), or hold a Hand Mirror on it while it is out. Fewer than three places left also does it | A fingertip dragging down glass; a shape gathering in the pane |
| **Illusioner** | To waste your items and lead you into the main monster | Hold a Hand Mirror on it for 1.5 s, or pour Salt within 3.5 m of it | Humming like a wet glass. Fakes shimmer at the edges |

The Illusioner's fakes: items, fuses or whatever the mission needs, doorways, vents, exits, and in co-op a teammate waving. It
also paints real openings over as wall, which you can still walk through.

The item that gets rid of each one is always somewhere in the building while that Stray is.

## Items

| Item | id | Uses | What it does |
|---|---|---|---|
| Salt | `salt` | 3 | A line the Wraith can't cross and the Rot can't grow over, for 40 s. Breaks illusions and drives the Illusioner out |
| Crowbar | `crowbar` | 4 | A swing that lands between 0.18 and 0.36 s, at arm's length: stuns and knocks back. A miss is loud and costs no use. Pries lockers, wedges doorways, breaks mirrors |
| Soul Candle | `soulcandle` | 2 | Warmth for 50 s, and a decoy for the Wraith |
| Hand Warmer | `handwarmer` | 3 | 25 s of warmth that moves with you. The Rot likes it too |
| Air Freshener | `airfreshener` | 3 | Wipes scent within 3.5 m and confuses whatever walks in |
| Walkie-Talkie | `walkietalkie` | 4 | Where your team is; alone, how near the threat is. Exposes the Caller |
| Old Sheet | `sheet` | 3 | Covers a mirror, or hides you for 15 s while you hold still |
| Duct Tape | `ducttape` | 4 | Tapes a doorway against monsters, seals the Crawler's vents, gives a worn item a use back |
| Smoke Bomb | `smokebomb` | 2 | 12 s of smoke that blocks sight, wipes scent and confuses |
| Bandage | `bandage` | 2 | Gets a downed teammate up at once. On yourself: breath back, infection gone |

Data is in `src/inventory.js`, what using them does in `src/itemUse.js`, and what they do once placed in
`src/worldEffects.js`. How often each turns up is `SUPPLY_WEIGHTS` in `src/items.js`. Their meshes until the real ones land are
in `src/itemStandIns.js`.

Once a kill has started nothing saves you. The Crowbar only works before the grab.

## Testing

```bash
npm test                              # rules of every threat and item
node tests/new-threats-smoke.mjs      # each threat and item in a real browser
THREAT_SHOTS=/tmp/shots node tests/new-threats-smoke.mjs   # also saves pictures and videos
```
