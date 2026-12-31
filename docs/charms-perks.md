# Charms, perks, and sense categories

## Perks (17)

Each perk has an upside and a **directly opposing** downside. In co-op, one unique perk per player is **merged for the whole team** (`game.perkMods`).

Keep: Light Feet, Keen Ears, Night Eyes, Quick Hands.

Changed downsides: Deep Lungs, Strong Arm, Field Medic, Second Wind.

New: Pack Rat, Featherweight, Faint Soul, Cold Blooded, Scentless, Sure Swing, Steady Hands, Lucky, Iron Gut.

Sure Swing is the Crowbar timing perk (was briefly named Steady Hands). Steady Hands is now the opposite of Quick Hands: quieter hold-[E] (including searching containers), but slower. Old profiles that unlocked `steadyHands` as the Crowbar perk migrate to `sureSwing` (profile version 4).

Unlocks (Marks + level) live in `src/progression/config.js` (`PERK_UNLOCKS`). Dev unlock: URL `?unlockAll` or `?unlock=all`, or `globalThis.HOLD_STILL_UNLOCK_ALL = true`. Production `UNLOCK_ALL` is `false`.

## Charms (9)

Passive, **no downside**. Not sold. Found in a match; **escaping with one unlocks it forever** (unlimited use). Dying with a newly found charm loses that find. Failed runs never strip already-unlocked charms.

Slots: 1 from the start, **2 at level 15**. Equipped per player in loadout UI. **Not team-merged.** Host monster logic reads each survivor’s `charmMods` / `getSenseMul(player, sense)`.

No visible rarity: hidden `weight` + `depth`. Rarer charms need harder spots and riskier settings.

Dusk Cloak is worn: a cheap cloak mesh on co-op avatars (`attachDuskCloak`).

## Sense categories

Every threat should call:

```js
import { getSenseMul, senseRange } from '../senses.js';
const range = senseRange(survivor, 'soul', 10); // e.g. Wraith 10 m → Faint Soul ~7 m
```

Categories: `sight` | `hearing` | `scent` | `soul` | `cold` | `physical` | `deception`.

| Sense | Existing readers | Upcoming (PR #29 / later) |
| --- | --- | --- |
| sight | Watcher eyes, Still One watch range | Dusk Cloak, Illusioner |
| hearing | Footstep `playerNoise`, Keen Ears, Owl Feather | — |
| scent | Echo trail length, Scentless / Dried Lavender | Rot, scent hunters |
| soul | `getSenseMul(p,'soul')` (Wraith should multiply `SOUL_RANGE`) | Wraith, ghost Strays |
| cold | `getSenseMul(p,'cold')` (Cold One frost / player slow) | Cold One, Ember Stone, Cold Blooded / Hand Warmer |
| physical | Crawler hear reach, Lead Coin | Inquisitor, webs |
| deception | Mimic fake tells fire sooner | Caller, Illusioner, Reflection |

New item ids (`salt`, `crowbar`, `soulcandle`, `handwarmer`, `airfreshener`, `walkietalkie`, `sheet`, `ducttape`, `smokebomb`, `bandage`) are referenced by **string**. If the item is missing from `inventory.ITEMS`, shop still sells it but the match skips the effect.

Crowbar window: `perkMods.crowbarWindowMul` (Sure Swing). Stun uses `crowbarStunMul` only when `kind === 'crowbar'`.

Container loot: Lucky raises `lootQualityMul` and lowers `containerSpawnMul`. Rabbit's Foot raises `charmMods.lootQualityMul`. Combined in `lootModifiers()` / `src/loot/table.js`. Charm world pickups use `getCharmSpawnSpots(level, containers)` from `src/loot/hidden.js` via `setCharmSpotProvider` (hardest containers + hidey-holes, never open floor).

## Charm spawn interface (containers PR)

Do **not** scatter charms on open floor. They hide (under beds, behind furniture, vents, high shelves, dark corners, near monster spawns) and, when containers land, in the **hardest-to-reach** charm-eligible slots.

Small API:

```js
import { pickCharmForSpot, spawnCharmPickup } from '../charms.js';
import { listCharmSpots, spawnCharm as resolveSpot, setCharmSpotProvider } from '../charmSpots.js';

const spots = listCharmSpots(level); // getCharmSpawnSpots(level) when registered
const placed = resolveSpot(spot);    // { x, y, z, difficulty, kind, hidden }
const id = pickCharmForSpot({ difficulty: placed.difficulty, risk, rng });
spawnCharmPickup(game, { ...placed, charmId: id });
```

`src/loot/hidden.js` implements `getCharmSpawnSpots(level, containers)` (difficulty + charm-eligible slots). `Game.start` calls `setCharmSpotProvider` so `listCharmSpots` uses that instead of the `charmSpots.js` fallback. `spawnCharm(spot)` still returns a world pose. Testing: `?forceCharm=rabbitsFoot`.
