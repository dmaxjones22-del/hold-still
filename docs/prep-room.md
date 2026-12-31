# Prep Room (layout vs systems)

A separate UI designer owns the **look**. This file is the contract so a new layout can drop in without rewriting unlocks, persistence, or the preview renderer.

## Layout module

Replace markup in `ui/prepRoomView.js` only (`renderPrepRoom`, `renderLobbyPreviewSlot`, `renderProfilePage`).

Keep these hooks:

| Hook | Role |
| --- | --- |
| `[data-prep-stage]` | Host element; UI mounts a canvas for the local survivor preview |
| `[data-lobby-stage]` | Host element; UI mounts a canvas for the co-op lobby lineup |
| `[data-prep-panel]` | Appearance / Perks / Charms / Loadout / Challenges |
| `[data-cosmetic]` | Equip or buy a cosmetic id |
| `[data-perk]` / `[data-buy-perk]` | Equip / unlock perk |
| `[data-charm]` | Equip owned charm |
| `[data-buy-item]` / `[data-loadout-slot]` | Stash shop + starting loadout |
| `[data-action="prep"]` | Open Prep Room |
| `[data-action="credits"]` | Open Profile (account + stats + credits) |

`HoldStillUI` builds a view-model and calls `renderPrepRoom(vm)`. After paint it mounts `src/prepRoom.js` onto the canvas.

## Systems (do not fold into CSS/layout)

| Module | API |
| --- | --- |
| `src/cosmetics.js` | Table: `{ id, slot, name, unlock, variant?, tint?, mesh?, part? }`. `cleanEquippedCosmetics`, `clampEquippedCosmetics`, `cosmeticUnlockOk`, `jacketVariantKey`. Slots: head, hair, jacket, pants, shoes, hat, glasses, backpack. Add a GLB later with `part: 'assets/models/….glb'`. |
| `src/cosmeticView.js` | `applySurvivorLook(root, { cosmetics, charmIds })` — tints, placeholder accessory meshes, worn charms. Dusk Cloak on the shoulders; other charms on a cord/belt. |
| `src/prepRoom.js` | `createStage()` / `createLobbyLineup()` — `{ mount(canvas, look), setLook, unmount, running }`. Renders **only while mounted**. |
| `src/progression/profile.js` | `unlockedCosmetics`, `equippedCosmetics` (local + cloud). |
| `src/progression/purchases.js` | `canUnlockCosmetic`, `purchaseCosmetic`. Unlock sources: `free`, `level`, `challenge`, `marks`. |
| Co-op | `pickCosmetics` + lobby/start payload `cosmetics`. Teammate avatars use the same look. |

View-model fields for `renderPrepRoom`: `panel`, `snap` (level, xp, marks, stash, charms, challenges), `equipped` cosmetics, `unlocks` map, `soloPerks`, `equippedCharms`, `charmSlots`, `ownedCharms`, `loadoutHtml`, `itemLabel`.

## Tabs

- Main menu **Sign in** → **Prep Room** (`data-action="prep"`).
- Main menu **Credits** → **Profile** (`data-action="credits"`). Account sign-in/out (guest merge unchanged) lives here; credits copy is a section at the bottom.
