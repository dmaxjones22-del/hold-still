# New content spec

Main monsters, Strays and items. This page is for whoever makes the models and animations next, and for anyone
tuning them. Strays are `wildcard` in code. Roster target: 20 mains / 20 Strays.

## Models

| Threat | id | Model | Force it on |
|---|---|---|---|
| Wraith | `wraith` | Max's `wraith.glb` | `?monster=wraith` |
| Mourner | `mourner` | Max's `mourner.glb` | `?monster=mourner` |
| Cold One | `cold` | Max's `cold-one.glb` | `?monster=cold` |
| Inquisitor | `inquisitor` | Max's final `inquisitor.glb` | `?monster=inquisitor` |
| Sleeper | `sleeper` | Max's `sleeper.glb` | `?monster=sleeper` |
| Rot | `rot` | Max's 2 m tiles in `assets/models/animated/rot/` | `?monster=rot` |
| Echo | `echo` | `echo.glb` / `echo-trail.glb` (main; no longer a Stray) | `?monster=echo` |
| Caller | `caller` | Max's `caller.glb` | `?wildcard=caller` |
| Reflection | `reflection` | Max's `reflection.glb`, `-grey`, `-olive`, `-rust` | `?wildcard=reflection` |
| Illusioner | `illusioner` | Max's `illusioner.glb` / `illusioner-exposed.glb` | `?wildcard=illusioner` |
| Wendigo | `wendigo` | `wendigo-stage-1/2/3.glb` (~3 / 3.75 / 4.5 m) | `?monster=wendigo` |
| Black Shuck | `shuck` | `black-shuck.glb` / `black-shuck-half-seen.glb` | `?monster=shuck` |
| Gashadokuro | `gashadokuro` | `gashadokuro.glb` (~15 m) | `?monster=gashadokuro` |
| La Llorona | `llorona` | `la-llorona.glb` / `la-llorona-angry.glb` | `?wildcard=llorona` |
| Kuchisake-onna | `kuchisake` | `kuchisake-onna.glb` | `?wildcard=kuchisake` |
| Domovoi | `domovoi` | `domovoi.glb` | `?wildcard=domovoi` |
| Hungry Ghost | `hungryghost` | `hungry-ghost.glb` | `?wildcard=hungryghost` |
| Banshee | `banshee` | `banshee.glb` | `?wildcard=banshee` |
| Krasue | `krasue` | `krasue.glb` / `krasue-body.glb` | `?wildcard=krasue` |
| Jorogumo | `jorogumo` | `jorogumo.glb` plus web/nest GLBs | `?wildcard=jorogumo` |
| Kappa | `kappa` | `kappa.glb` | `?wildcard=kappa` |

All live in `assets/models/animated/`.

### Replacing a model

Overwrite the GLB under the same name in `assets/models/animated/`. Clip names are read from the file. The Inquisitor is the
finished model.

## Kill clips

These are in the GLBs now, clean and gore, with a matching victim clip for co-op. Extra `Kill` clips are picked up too.

To swap in new files from the animator, run `node scripts/import-animator.mjs <folder>`. It copies the GLBs the game uses and
adds or updates their rows in the two `coop/` mapping files, leaving every other row alone. If a clip was renamed, change its
name in `src/models/killClips.js` too. Check with `npm test` and `npm run test:new-kills`.

| Creature | Clean kill now in the GLB | Gore |
|---|---|---|
| Wraith | `Kill 1 Soul ripped out` | `Gore Kill 1 Chest Torn Open` |
| Mourner | `Kill 1 Under the veil` | `Gore Kill 1 Torn from the veil` |
| Cold One | `Kill 1 Frozen solid` | `Gore Kill 1 Icicle Pierce` |
| Inquisitor | `Kill 1 Confession` | `Gore Kill 1 Neck Sever` |
| Caller | `Kill 1 Called to the lair` | `Gore Kill 1 Unhinged Bite` |
| Reflection | `Kill 1 Out of the mirror` | `Gore Kill 1 Grinning Tear` |
| Sleeper | `Kill 1 Woken hunger` | `Gore Kill 1 Split Maw` |
| Illusioner | `Kill 1 Haze falls` | `Gore Kill 1 Shattered Mask` |
| Rot | `Kill 1 Pulled under` (`rot.glb` tendril; tiles stay Max) | `Gore Kill 1 Dragged Under` |

Co-op only: after a Wraith kill with someone still up, the corpse rises (`Possessed Rise` / Idle / Walk / Attack), hunts for 45 s, then the Wraith frenzies ~20 s if it caught no one. Solo still ends on the kill. The Inquisitor's interrogation uses looping `Coop Inquisitor - Interrogate` on the downed body.


Each GLB with a kill clip needs:

- 24 fps, metres, in place, like the clips already there.
- A bone called `PlayerCamera`, animated by the clip. The game takes the player's view from it: its local **+Y is where they
  look** and its local **+Z is up**. Without it the view doesn't follow the clip.
- Optional: an `Eyelids` object, shown only during the kill, and a `Gore` object, shown only when gore is on.
- For the Reflection, the same clips in all four jacket files.

For co-op, what teammates see is a victim clip in `assets/models/animated/coop/survivor-paired-kills.glb`, listed in
`coop/mapping.json`. For gore versions add rows to `coop/gore_mapping.json`. Both use the creature names in
`KIND_TO_CHARACTER` (`src/models/coopPairedKills.js`): Wraith, Mourner, Cold One, Inquisitor, Caller, Reflection.
Without a paired clip the victim plays `Death`. Both halves are played from the killer's own spot and heading, so the victim's
`Root` has to start in front of the killer (1.45 m). In co-op a kill is only shown when it takes the last survivor.

The Inquisitor's `Interrogate` is not a kill clip. In co-op it plays after the kill. Its victim clip,
`Coop Inquisitor - Interrogate`, is in the file but not used yet.

## Main monsters

They can't be removed.

| | Finds you by | Stops it or slows it | Tell |
|---|---|---|---|
| **Wraith** | Souls within 10 m, through walls. Deaf and blind | 1.4 s wind-up, then a fast flight that turns badly: step aside late. Salt lines, a Soul Candle as a decoy. Snares do nothing | A thin draught with a held note under it |
| **Mourner** | The scent of where you walked, fading over 75 s | Double back, cross water, Air Freshener, Smoke Bomb | Quiet weeping, broken by a slow sniff |
| **Cold One** | Always knows. 1.15 m/s, up to 2.9 in rooms it has frozen | Flares, Soul Candles, fires, the running generator, Hand Warmer | Frost on the screen edges, your breath showing, ice creaking |
| **Inquisitor** | Movement and iron: 9 m bare, up to 30 m loaded. 1 to 2 m if you hold still | Stop dead and hold still, change direction, carry less metal | Chain links settling each time it stops to feel for you |
| **Sleeper** | Asleep until noise, light and items used near it fill its meter. Then always | Keep quiet; a Music Box settles it. Awake: 6.8 m/s and it never stops. Tape, wedges, snares and stuns buy time | Slow breathing that quickens as it wakes |
| **Rot** | Grows towards noise and warmth, with no floor cap. Waves every 8 s, 1–3 cells each | Salt holds a patch for 40 s, a Flare burns it for about 14 s, a Bandage clears infection | Wet creaking, spores in the flashlight beam |
| **Echo** | Your own path, a few seconds behind (one trail per living player in co-op) | Do not double back. A stun only freezes it; it cannot be banished | Your own footstep returning a beat late from the wrong place |
| **Wendigo** | Sight, then a drop from a perch. Grows stage 1→3 over the match and with kills | Keep off the perch line; stuns freeze it; it cannot be removed | Dry scrape overhead |
| **Black Shuck** | Peripheral sight; three marks and it hunts | Look straight at it; do not linger it in the corner of your eye | A far-off hound when it is not in front of you |
| **Gashadokuro** | Too big indoors; reaches through openings | Stay off windows, doorways and the roof line | Chattering teeth |

In co-op, after a kill the Inquisitor learns where one other living player is for six seconds. That player is **not told**.

## Strays

| | Wants | How to get rid of it | Tell |
|---|---|---|---|
| **Caller** | One person, alone, at its lair | Catch it out twice: key the Walkie-Talkie within 6 s of a call, come to it as a pair, or hit it while it is calling or rushing | Murmuring that repeats. Its calls say everything twice and want you alone |
| **Reflection** | To step out of glass you aren't watching and take your place | Three strikes: cover glass (Old Sheet), break it (Crowbar), or hold a Hand Mirror on it while it is out. Fewer than three places left also does it | A fingertip dragging down glass; a shape gathering in the pane |
| **Illusioner** | To waste your items and lead you into the main monster | Hold a Hand Mirror on it for 1.5 s, or pour Salt within 3.5 m of it | Humming like a wet glass. Fakes shimmer at the edges |
| **La Llorona** | An answer to her weeping | Music Box | Weeping a room away |
| **Kuchisake-onna** | An answer to her question | Hand Mirror (she admires herself and leaves) | Scissors snicking |
| **Domovoi** | An offering at the hearth | Salt | A small thing settling by the fire |
| **Hungry Ghost** | To drain the living | Soul Candle | A wet inhale that never finishes |
| **Banshee** | To name someone for death | Old Sheet | A thin wail that wants a name |
| **Krasue** | To feed | Salt the hidden headless body | Organs dripping |
| **Jorogumo** | To take prey from the nest | Flare on the nest | Silk stretching in a hallway |
| **Kappa** | To drag you under | Thrown Glass Bottle spills its head-dish | Water slopping in a dish |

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
`src/worldEffects.js`. They are found by searching containers; how often each turns up is in
`src/loot/table.js`. Their meshes are in `src/itemModels.js`.

Once a kill has started nothing saves you. The Crowbar only works before the grab.

## Testing

```bash
npm test                              # rules of every threat and item
node tests/new-threats-smoke.mjs      # each threat and item in a real browser
THREAT_SHOTS=/tmp/shots node tests/new-threats-smoke.mjs   # also saves pictures and videos
```
