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
| `[data-cosmetic]` | Equip, buy, or preview a cosmetic id (locked items try on; they do not save until unlocked) |
| `[data-color-slot]` | Independent color picker for a clothing slot (not tied to the clothing item id) |
| `[data-perk]` / `[data-buy-perk]` | Equip / unlock perk |
| `[data-charm]` | Equip owned charm |
| `[data-buy-item]` / `[data-loadout-slot]` | Stash shop + starting loadout |
| `[data-action="prep"]` | Open Prep Room |
| `[data-action="credits"]` | Open Profile (account + stats + credits) |
| `[data-action="lobby-ready"]` | Toggle local ready in the co-op lobby |

`HoldStillUI` builds a view-model and calls `renderPrepRoom(vm)`. After paint it mounts `src/prepRoom.js` onto the canvas.

## Systems (do not fold into CSS/layout)

| Module | API |
| --- | --- |
| `src/cosmetics.js` | Table: `{ id, slot, name, unlock, variant?, tint?, mesh?, part? }`. `cleanEquippedCosmetics`, `clampEquippedCosmetics`, `cosmeticUnlockOk`, `jacketVariantKey`, `cleanAppearanceColors`. Slots: head, hair, jacket, pants, shoes, hat, glasses, backpack. Colors are stored separately (`appearanceColors`) and do not change clothing ids. Add a GLB later with `part: 'assets/models/….glb'`. |
| `src/cosmeticView.js` | `applySurvivorLook(root, { cosmetics, charmIds, colors })` — tints, placeholder accessory meshes, worn charms. Dusk Cloak on the shoulders; other charms on a cord/belt. |
| `src/prepRoom.js` | `createStage()` / `createLobbyLineup()` — `{ mount(canvas, look), setLook, unmount, running }`. Renders **only while mounted**. |
| `src/progression/profile.js` | `unlockedCosmetics`, `equippedCosmetics`, `appearanceColors` (local + cloud). |
| `src/progression/purchases.js` | `canUnlockCosmetic`, `purchaseCosmetic`. Unlock sources: `free`, `level`, `challenge`, `marks`. |
| Co-op | `pickCosmetics` + lobby/start payload `cosmetics` and `colors`. Teammate avatars use the same look. Lobby `ready` is synced with `setReady`; the host cannot start until every player is ready. No controller support. |

View-model fields for `renderPrepRoom`: `panel`, `snap` (level, xp, marks, stash, charms, challenges), `equipped` cosmetics, `preview` (try-on ids, not saved), `colors`, `unlocks` map, `soloPerks`, `perkLimit`, `perkSlotUnlocks`, `equippedCharms`, `charmSlots`, `ownedCharms`, `loadoutHtml`, `itemLabel`.

## Owner decisions

- **Perk slots (solo):** 1 at start, +1 at level 25, +1 at level 50 (max 3). Co-op stays one unique perk per player. Charm slots stay 1, second at level 15.
- **Level cap:** 50. XP curve is the same formula as 1–30 (`50 × n × (n − 1)` cumulative). Extra Marks on reaching levels 31–50. Existing saves stay valid (a former “max 30” profile is level 30 with room to keep earning).
- **Locked cosmetics:** preview on the 3D stage; equip/save only when unlocked.
- **Colors:** independent picker per clothing slot, not a clothing item.
- **Co-op start:** host Start / Play co-op start stays disabled until every lobby player is ready.

## Tabs

- Main menu **Prep Room** (`data-action="prep"`).
- Main menu **Profile** (`data-action="credits"`). Account sign-in/out (guest merge unchanged) lives here; credits copy is a section at the bottom.
- Main menu **Play** opens the mode list (campaign, Gauntlet, weekly, solo, co-op). **How to survive** lives under Settings.
