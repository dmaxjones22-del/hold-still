# Hold Still: character cosmetics

23 pieces, fitted to the Survivor at rest pose, sizes in metres. `overview.png` shows each one worn. `cosmetics.json` lists every file with its slot, bone, triangle count, what to hide and its preset colours.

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

// skinned: jacket, pants, boots, Dusk Cloak (same bones, same order)
mesh.frustumCulled = false;
skin.parent.add(mesh);
mesh.bind(skin.skeleton, mesh.bindMatrix);

// rigid: hair, hats, glasses, packs, other charms ("bone" in cosmetics.json)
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

## Known limit

The cloak has no bones of its own, so an elbow or shoulder can show through it for a moment at the end of Throw and during the fall in Death.
