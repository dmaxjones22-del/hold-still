# Hold Still: character cosmetics

All pieces are fitted to the Survivor at rest pose, sizes in metres. `cosmetics.json` lists every file with its slot, bone, triangle count, what to hide, what it can't be worn with, and its preset colours. The `overview` pictures show everything.

| Folder | What's in it |
|---|---|
| `body` | the Survivor, split into parts |
| `hair` `hats` `glasses` `face` `clothes` `gloves` `packs` `charms` | regular pieces: the first 23 plus 17 new ones |
| `signature` | one piece for each of the 20 main monsters and 20 strays |
| `unbroken` | the Gauntlet reward: mask, coat, gloves, trousers, boots and lantern, in 5 win levels |
| `campaign` | the campaign reward: First Light jacket, Old Reliable flashlight, badges and title |
| `trophies` | 40 trophies in two versions (`beaten`, `conquered`) and the `chains` they hang on |

## The body: use `body/survivor_parts.glb`

Same mesh, same rig, same 12 clips as `survivor/animated/survivor.glb`, split into parts you can hide:

| Mesh | Hide it when |
|---|---|
| `Survivor_Skin` | never |
| `Survivor_Old_Hair` | any hair is worn |
| `Survivor_Old_Jacket` | the jacket is worn |
| `Survivor_Old_Pants` | the pants are worn |
| `Survivor_Old_Shoes` | any boots are worn |

The original file is one fused mesh, so its hair and clothes cannot be hidden and would poke through the new ones.

Two small changes were made to it. The brown painted on the scalp is now skin, so blonde or grey hair does not show brown at the edges. The ears and nose were moved a few millimetres inward, because they floated off the head once the hair was hidden. Skin has its own material, named `skin`, for the skin tones.

## Attaching pieces (three.js)

```js
const skin = body.getObjectByName('Survivor_Skin');

// skinned ("skinned": true in cosmetics.json; same bones, same order)
mesh.frustumCulled = false;
skin.parent.add(mesh);
mesh.bind(skin.skeleton, mesh.bindMatrix);

// rigid ("bone" in cosmetics.json)
const i = skin.skeleton.bones.findIndex(b => b.name === item.bone);
mesh.applyMatrix4(skin.skeleton.boneInverses[i]);
skin.skeleton.bones[i].add(mesh);
```

A piece can load as several meshes, one per material. Do this for each of them.

## Colour

Set the colour only on the material named `dye`:

```js
if (mesh.material.name === 'dye') mesh.material.color.set('#778da8');
```

The Navy, Grey, Olive, Rust and Dark canvas values were measured from the old models. The rest are suggestions. Zips, buckles, laces, soles, lenses and the pale jacket stripe are on other materials and never recolour.

## Combining pieces

- Every hat fits over every hairstyle, so no hair needs hiding.
- With the Dusk Cloak and a pack together, load `charm_dusk_cloak_over_pack.glb` in place of the normal cloak. It is cut to hang over either pack.
- Each charm has its own spot, so any two can be worn together, with or without a pack. Belt: Rabbit's Foot, Dried Lavender, Ember Stone, Lead Coin. Chest: Owl Feather, Cracked Lens, The Last Breath. Neck: Veiled Locket.
- The cloak, Ember Stone and The Last Breath have a faint emissive glow so teammates can see them in the dark. Lower `emissiveIntensity` to tone it down.

### Rules in cosmetics.json

- `blocks`: pieces that can't be worn with this one. `blocks_slots`: whole slots it empties (a gas mask empties `glasses`).
- `use_hair`: swap the hair to this model while the piece is worn. The Deep hood and Black pelt use the close crop, so long hair doesn't poke out.
- `use_instead_when_hat_worn`: Curls have a flatter version for under hats.
- `push_belt_charms_out`: with the raincoat, move belt charms this many metres outward so the skirt doesn't cover them.
- Ripped jeans, the Mimic and the Faceless have a material named `skin`. Tint it with the player's skin tone. `ghost` and `net` materials use alpha cutout, so they need no sorting.

## Trophies

Beating a monster adds its `beaten` trophy. Conquering it swaps in the `conquered` version and unlocks the piece named in `unlocks`. Both versions have the same shape, so conquering adds no triangles.

Chains are listed under `trophy_chains`, each with its bone and a list of hooks in fill order:

| Chain | Trophies |
|---|---|
| Neck | 7 |
| Left arm | 8 |
| Waist | 20, plus 20 on the second row (`chain_waist_row2`, show it after the first 20) |

```js
// chain: attach like any rigid piece. trophy i goes on hook i:
const i3 = skin.skeleton.bones.findIndex(b => b.name === chain.bone);
const h = chain.hooks[i];
const place = new THREE.Matrix4().compose(
  new THREE.Vector3(...h.position), new THREE.Quaternion(...h.quaternion), new THREE.Vector3(1, 1, 1));
trophy.applyMatrix4(place.premultiply(skin.skeleton.boneInverses[i3]));
skin.skeleton.bones[i3].add(trophy);
```

All 40 trophies together are about 6,200 triangles and 40 draw calls per player. For co-op, hide them past a few metres or merge them into one mesh when the chain changes.

## Known limit

The Dusk Cloak and the Wraith's shroud have no bones of their own, so an elbow or shoulder can show through for a moment at the end of Throw and during the fall in Death. When crouching, the front waist trophies sink into the thighs.

## Reward sets

### Unbroken (beat the Gauntlet)

`sets.unbroken.wins` in `cosmetics.json` lists the exact six models to load for each win. Some pieces only change on certain wins, so they reuse files. After the fifth win, stay on 5.

| Win | Marks | New stitches | What else changes |
|---|---|---|---|
| 1 | 20 | left lapel | one gold crack in the mask |
| 2 | 40 | left sleeve | second gold crack, deep red neckerchief |
| 3 | 60 | right sleeve | bronze shoulder plates, gold thread on the gloves |
| 4 | 80 | front of the coat | gold collar edge, bronze toe caps |
| 5 | 100 | across the back | mask mostly gold, scorches rimmed in gold, deep red lining |

The lantern gains gold veins and more embers every win.

- `only_with`: the tucked trousers and the tall boots only fit each other, so put both on together and take both off together.
- The coat uses two single-sided materials, `cloth_outer` and `cloth_lining`. Leave them single-sided, or the two faces will flicker.

### Campaign (finish all 20 chapters)

The jacket and flashlight are in `campaign`. `badges` has the solo and co-op badge at 64, 128, 256 and 512 px. `titles` has the profile plate and the smaller leaderboard tag. Show all of them with `image-rendering: pixelated`.

### Flashlights (slot `torch`)

These two models are saved in their own space: grip at the origin, beam along +Z. Place them in the hand with `attach`:

```js
const i = skin.skeleton.bones.findIndex(b => b.name === item.bone);
const at = new THREE.Matrix4().compose(
  new THREE.Vector3(...item.attach.position), new THREE.Quaternion(...item.attach.quaternion), new THREE.Vector3(1, 1, 1));
torch.applyMatrix4(at.premultiply(skin.skeleton.boneInverses[i]));
skin.skeleton.bones[i].add(torch);
```

They are posed for the `Flashlight` clip, where the beam points straight ahead. `lens` is where the light leaves the torch.

`flashlight_effects.js` has the beam colour and embers. It adds no lights, so equipping one mid-run does not rebuild materials.

```js
import { tintFlashlight, Embers } from './flashlight_effects.js';
tintFlashlight(playerSpotLight, item.beam_color);          // null puts the old colour back
const embers = new Embers({ count: item.embers, angle: playerSpotLight.angle });
embers.rotation.y = Math.PI;                               // a camera looks along -Z
camera.add(embers);                                        // the camera must be in the scene
// every frame: embers.update(dt)
```

Old Reliable has `embers: 0`, so skip that step for it. The lens and lantern glass are the only emissive parts in either set. If embers bloom, lower `brightness` (default 0.5).
