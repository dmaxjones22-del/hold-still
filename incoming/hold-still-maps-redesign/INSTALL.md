# Hold Still: ten redesigned maps

Every map is now generated from a seed. The same seed always gives the same map.

## Install

1. Commit or back up your project first.
2. Copy `src` over your game's `src`. It replaces five files (`maps.js`, `world.js`, `mapShell.js`, `mapSurfaces.js`, `mapDecor.js`) and adds the rest. If you have changed any of those five since commit `f7bd753`, merge instead of overwriting.
3. Delete the old `src/maps/farm.js`, `forest.js`, `hospital.js`, `lodge.js`, `subway.js`, `warehouse.js` and `scripts/build-zoned-maps.mjs`. Nothing uses them now.
4. Copy the pictures in `previews` over your map picker images.
5. Copy `scripts` over and run `node scripts/check-generated-maps.mjs 200`. It should print `bad 0` for every map.

## Things to check in the full game

- **Hospital Basement used to have no map object.** `selectedMap` was `null` for it; now it is a normal map with the id `original`. Any code that tests `level.map` or `selectedMap` for null to mean "the original map" should test `map.id === 'original'`.
- **Your own map tests** (`npm test`) may expect the old sizes or grids and will need updating.
- **Co-op:** everyone must load the same map and the same seed. With no `?seed=` they all get the default, so co-op works as it is. If you add random seeds, send the seed with the invite.
- **Title screen:** each map still has a `title` cell for the camera. Look at each once.
- Monsters, items, missions and saves were not in the export, so they have not been run with these maps. The grid rules they depend on have.

## Choosing layouts

- `?map=farm&seed=123` loads one layout.
- `DEFAULT_SEEDS` in `src/maps.js` sets what each map uses without a seed.
- For a new layout every match, have the host pick a number and put it in the address as `seed`.

## Size

| Map | Was | Now |
|---|---|---|
| Hospital Basement | 62 x 40 m | 78 x 54 m |
| St. Agnes School | 70 x 46 m | 86 x 62 m |
| Red Hollow Mine | 58 x 54 m | 74 x 70 m |
| Blackwater Pump Station | 66 x 50 m | 86 x 70 m |
| Blackpine Woods | 90 x 72 m | 106 x 86 m |
| Dock 9 Warehouse | 82 x 64 m | 98 x 78 m |
| Mercy Ward | 74 x 58 m | 90 x 72 m |
| Harrow Farm | 94 x 68 m | 110 x 82 m |
| Line 4 Subway | 90 x 64 m | 110 x 78 m |
| Kestrel Ski Lodge | 86 x 66 m | 102 x 78 m |

## Where things are

- `src/maps/gen/plan.js`: shared rules (nothing cut off, lockers open onto floor, cabinets on walls).
- `src/maps/gen/<map>.js`: how each map is laid out.
- `src/decor/maps/<map>.js`: how each map looks, and its warning effect. The effects only watch the monster's position; they never change play.
- `src/decor/toolkit.js`: shared props and the grime on painted things.
