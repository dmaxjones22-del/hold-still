# Hold Still — Prep Room UI specification

Source: PR #33, branch `cursor/charms-perks-progression-50eb`, commit `871c7e7`, checked 30 December 2026. The branch is not merged. This document follows `docs/prep-room.md` from that branch.

The development branch already contains all 16 perks, so this design uses those names and effects. Everything marked **Suggestion** or **suggested** is a proposed design decision; other content comes from the brief or the existing game.

## 1. Concept and menu flow

A dim safehouse corner: worn plaster, a boarded door, supply crates, and one warm hanging lamp. It is the last quiet moment before a match. Keep the edges dark and the UI restrained. Suggested props include a wall map and a coat hook.

- Main menu **Sign in** → **Prep Room** (`data-action="prep"`).
- Main menu **Credits** → **Profile** (`data-action="credits"`).
- Main menu order in PR #33: Play solo, Play co-op, Prep Room, How to survive, Settings, Profile.
- Solo: Prep Room → Play solo → existing solo setup → Go in.
- Co-op: Prep Room → Play co-op → host or join → lobby lineup → ready → match.
- Suggested: opening Prep Room from a lobby returns to that same lobby. Guests can use Prep Room without signing in.

Customization can ship later. For a first release without it, hide the Appearance entry and its button; the other panels do not depend on it.

## 2. Screen layout

Reference resolution: **1920 × 1080**. Coordinates are x, y, width, height in pixels. These dimensions match the drop-in files.

| Element | Rectangle | Anchor |
| --- | --- | --- |
| 3D stage, with optional camera patch | 0, 0, 1920, 1080 | Full screen |
| Top bar | 48, 32, 1824, 72 | Top, left and right |
| 01 Perks | 48, 128, 480, 408 | Top left |
| 02 Charms | 48, 560, 480, 408 | Bottom left |
| 03 Item Loadout | 1392, 128, 480, 408 | Top right |
| 04 Progress | 1392, 560, 480, 408 | Bottom right |
| Expanded Perks or Charms | 48, 128, 1008, 840 | Left |
| Expanded Item Loadout or Progress | 864, 128, 1008, 840 | Right |
| Bottom navigation and actions | 48, 992, 1824, 60 | Bottom, left and right |
| Appearance categories | 48, 128, 300, 840 | Left |
| Appearance options | 1272, 128, 600, 840 | Right |

- **Overview:** survivor stands at screen center. Four summary panels show equipped perks, charm slots, starting items, level, XP, Marks, and challenges. Appearance opens from below the survivor.
- **Open panel:** the chosen panel expands on its own side. Other panels collapse into the bottom navigation. Only the expanded panel's body scrolls.
- **Appearance:** categories are face/head, hair, jacket, pants, shoes, hat, glasses, and backpack (`head`, `hair`, `jacket`, `pants`, `shoes`, `hat`, `glasses`, `backpack`). The survivor occupies the gap between the two panels, centered at 42.2% of screen width.
- **Co-op lobby:** the suggested full layout uses the same safehouse, pulled back for 2–4 survivors. Each survivor has a nameplate with name, host/you label, team perk, and Ready / Not ready / Reconnecting. Empty positions are dashed. Room code and invite sit at the top.
- **Drop-in lobby:** enlarges the existing `data-lobby-stage` and widens the lobby's left column, retaining all current lobby controls.
- **Profile:** name, level, XP, Marks, and account controls in one column; lifetime stats, owned charms, and challenge progress in the other. Credits remain the last section. Signed-out Profile reuses existing sign-in and registration forms and the existing guest-merge dialog.

### Scaling

- Scale uniformly by `min(width / 1920, height / 1080)` and anchor panels to their edges. On ultrawide screens, extend the 3D scene rather than stretching panels.
- At 1280 × 720, multiply dimensions by 0.667.
- Preserve the existing UI scale setting (75–140%). Let panel bodies scroll if increased scaling leaves too little room.
- Below 1100 px wide or 600 px tall, use the compact rules in CSS. At 760 px and below, stack the content. The current game is desktop-only.

## 3. Camera framing — suggested

Vertical FOV 32°. Values assume the supplied 1.77 m survivor. Shift the horizontal projection with `camera.setViewOffset()` so the survivor stays in the uncovered area.

| View | Look-at height | Distance | Direction |
| --- | --- | --- | --- |
| Overview | 0.82 m | 4.85 m | Front, slight three-quarter angle |
| Perks | 1.25 m | 3.20 m | Front; head to hips |
| Charms | 1.18 m | 3.05 m | Front; neck cord through belt |
| Item Loadout | 0.88 m | 3.35 m | Front; hands and belt |
| Progress | 0.84 m | 5.05 m | Front; full body |
| Appearance: full look | 0.84 m | 4.85 m | Front |
| Appearance: head, hair, hat, glasses | 1.58 m | 1.55 m | Front |
| Appearance: jacket | 1.23 m | 2.20 m | Front |
| Appearance: pants | 0.60 m | 2.60 m | Front |
| Appearance: shoes | 0.25 m | 1.95 m | Front |
| Appearance: backpack | 1.15 m | 2.75 m | Three-quarter back |
| Co-op lobby | 0.92 m | Fit 2–4 survivors | Face the camera, outer players angled slightly inward |

An additional suggested transition, not included in the patch: after equipping Dusk Cloak, turn the survivor to a three-quarter back view briefly.

## 4. Content and behavior

### Perks

Every perk shows its upside with **+** and its downside with **−**, so meaning does not depend on color. In the drop-in, clicking an unlocked perk toggles it. Locked perks show their Marks cost and required level.

Current PR behavior: solo allows **2 perks**; co-op requires **one unique perk per player**, shared by the whole team. The final slot limit remains an open question. The optional view-model field `perkLimit` changes only the displayed solo limit; changing the actual limit also requires changing game logic.

### Charms

- One slot initially. Slot 2 reads **Unlocks at level 15**.
- Passive, no downside. Found hidden in matches; escaping with a newly found charm keeps it permanently.
- All charm cards use the same visual treatment. Never render `weight`, `depth`, rarity colors, or rarity sorting in the UI.
- The nine charms: Rabbit's Foot, Owl Feather, Dried Lavender, Cracked Lens, Ember Stone, Lead Coin, Veiled Locket, Dusk Cloak, The Last Breath.
- Show owned charms alphabetically, followed by identical unknown silhouettes. Unknown charms must not expose names, effects, IDs, tooltips, or accessible labels.
- Dusk Cloak attaches to the shoulders. Small charms attach to the cord or belt. Refresh through `setLook()` / `applySurvivorLook()` immediately after equipping or unequipping.

### Item Loadout

- Current PR behavior: one starting-item slot, a second at **level 10**. Starting items are consumed from the stash when a match begins.
- Survivors also have a separate 3-slot in-match inventory, modified by Pack Rat and Featherweight. Keep these concepts distinct.
- Show stash quantities, buy items with Marks, and use the existing `vm.loadoutHtml` controls to assign starting items.

### Progress and customization

- Level 1–30, XP bar, Marks, upcoming unlocks, and one-time challenges. At level 30, show **Max level**.
- Challenge rewards display as completed after the game grants them; no manual claim step is added.
- Existing cosmetic variants already define styles and colors. Suggested future extension: independent color choices for face/head, hair, jacket, pants, and shoes, saved alongside cosmetic IDs and synchronized in co-op.
- Basic cosmetic options are free. Others unlock by level, challenge, or Marks. Show the requirement on locked options.

### Interaction flow

```mermaid
flowchart TD
  A[Main menu] --> B[Prep Room overview]
  A --> P[Profile]
  B --> C[Select panel]
  C --> D[Select perk, charm, item, or cosmetic]
  D --> E{Available?}
  E -- Locked --> F[Show requirement]
  E -- Costs Marks --> G[Confirm purchase]
  G --> D
  E -- Yes --> H[Equip, replace, or unequip]
  H --> I[Save and refresh survivor preview]
  I --> J[Done or switch panel]
  J --> K[Solo setup]
  J --> L[Co-op lobby]
  L --> M[Choose unique team perk]
  M --> N[Ready up]
  N --> O[Host starts when all players are ready]
```

Suggested saving behavior: save each equipment change immediately. Require confirmation only for spending Marks. When a slot is full, offer an explicit replacement; the drop-in keeps existing behavior and tells the player to remove an equipped entry first.

Suggested co-op rules: changing equipment after readying clears that player's ready state. The host starts with 2–4 players when everyone is ready. PR #33 currently shows Host/Joined in the lobby; ready synchronization needs backend support.

## 5. Visual specification

### Palette

| Token | Value | Use |
| --- | --- | --- |
| `--ink` | #050505 | Deepest shadows, unknown silhouettes |
| `--bg` | #090907 | Background |
| `--panel` | #0C0B09 at 86% | Panels |
| `--panel-solid` | #12110E | Solid panels and dialogs |
| `--panel-raised` | #1E1B15 at 88% | Cards |
| `--bone` | #D9D2C0 | Primary text and primary buttons |
| `--bone-bright` | #F1EAD9 | Headings |
| `--muted` | #AAA392 | Secondary text |
| `--line` | #D9D2C0 at 20% | Borders |
| `--line-strong` | #D9D2C0 at 43% | Strong borders, hover |
| `--amber` | #E79A37 | Selection, currency, focus |
| `--success` | #78CF8C | Upsides, equipped, ready |
| `--danger` | #F0644D | Downsides, errors |
| `--blood` | #A3170F | Sparse decorative accent |
| Lamp | #FFC080 | Existing single practical light |

Continue using theme variables to preserve color-blind, high-contrast, and readable-font settings. Lighting suggestion: raise the preview's light level while retaining one visible lamp; the current preview makes the survivor quite dark.

### Typography and shape

- Display: **HS Display** (Barlow), 600–700, uppercase, 0.025–0.055 em tracking. Screen title 52 px; panel headings 32 px.
- Body: **HS Body** / Bahnschrift, 400–600, 18 px at 1920 × 1080.
- Metadata: **HS Mono** (IBM Plex Mono), 14 px.
- Radius 2 px; 1 px borders; spacing based on 8 px. Shadow `0 18px 60px rgba(0,0,0,.45)`.

### Component states

| State | Appearance |
| --- | --- |
| Default | Raised dark surface, 20% bone border |
| Hover | #2A251B surface, 43% bone border |
| Selected / keyboard focus | Amber border; keyboard focus adds a 2 px outline offset by 2 px |
| Locked | Dashed border, lock symbol, readable requirement |
| Equipped | Green border, subtle green fill, check mark and **Equipped** |
| Disabled | Reduced emphasis, with a reason where useful |
| Unknown charm | Generic dark silhouette and **Unknown charm** |

## 6. Animation — suggested

| Motion | Timing |
| --- | --- |
| Hover and pressed feedback | 150 ms |
| Panel opens | 220 ms ease-out, 6 px upward |
| Camera moves between panels | 450 ms cubic ease-in-out |
| Equip confirmation | 180 ms; charm appears immediately on the survivor |
| Level 15 second-slot unlock | 600 ms, once |
| Saved notification | 2 seconds |
| Idle | Existing `Idle` clip, looped at 0.85× |
| Lamp | Existing subtle variation; no flashing |

Respect `prefers-reduced-motion` and the game's `data-motion="reduced"` setting.

## 7. Input

| Action | Mouse / keyboard | Controller — suggested, not currently implemented |
| --- | --- | --- |
| Move between controls | Click; Tab, arrow keys | D-pad / left stick |
| Open panel | 1 Perks, 2 Charms, 3 Item Loadout, 4 Progress, 5 Appearance, 0 Overview | LB / RB cycles panels |
| Equip / unequip | Click; Enter or Space | A |
| Rotate survivor | Drag | Right stick |
| Close panel / back | × or Overview closes a panel; Esc returns to the previous screen | B |
| Ready in lobby | Ready button | X |

Number shortcuts are disabled while typing.

## 8. Drop-in installation and integration

1. Copy `prepRoomView.js` to `ui/prepRoomView.js`.
2. Copy `prepRoom.css` to `ui/prepRoom.css`. The view loads this stylesheet into the existing shadow root automatically.
3. Optionally apply `integration.patch` to PR #33 with `git apply integration.patch`. It changes the initial panel from Appearance to Overview and adds camera transitions.

Without the optional patch, the view still works: the 3D preview occupies the uncovered area between panels. To enable only the initial overview, change `this.prepPanel = 'look'` to `this.prepPanel = 'overview'` in `ui/index.js`. The existing panel handler already stores any `data-prep-panel` value.

Retained hooks:

- `data-prep-stage`, `data-lobby-stage`, `data-prep-root`, `data-prep-body`
- `data-prep-panel`: `perks`, `charms`, `stash`, `challenges`, `look`, plus new `overview`
- `data-cosmetic`, `data-perk`, `data-buy-perk`, `data-charm`
- `data-buy-item`, `data-loadout-slot` through `vm.loadoutHtml`
- Account hooks: `auth-logout`, existing `authHtml`, `#hs-profile-name`
- Exports: `renderPrepRoom`, `renderLobbyPreviewSlot`, `renderProfilePage`, `renderCreditsBlock`, `COSMETICS`

Optional lobby extension: `renderLobbyPreviewSlot(players)` accepts up to four objects with `name`, `ready`, `isHost`, `isLocal`, `connecting`, and `perkName`. Calling it with no arguments remains valid. The drop-in does not add purchase-confirmation dialogs or appearance try-ons; those require changes to existing handlers.

## 9. Assets needed from Max

- **16 perk icons**, one for each perk in `src/perks.js`. Suggested delivery: monochrome SVG or 256 × 256 transparent PNG.
- **9 charm icons**, in one style with no rarity treatment.
- **9 charm 3D attachments**: Dusk Cloak fitted to the shoulders, and eight small charms fitted to cord and belt sockets. Current attachments are primitives attached to the model root.
- **Cosmetic meshes**: modular heads/faces, hair, jackets, pants, shoes, hats, glasses, and backpacks, fitted to the same rig, with separate materials or masks for recoloring.
- **Room props**: hanging lamp, boarded door, plaster walls, floor, supply crates, and an optional wall map. Provide a wider version of the room for the co-op lineup.
- Optional audio: quiet safehouse ambience, cloth movement, charm click, unlock, and ready sounds.

## 10. Open questions

1. How many perks can a player equip? Keep two solo perks and one unique shared perk in co-op?
2. Are starting loadout slots final at one, increasing to two at level 10? Are items always consumed, and are duplicates allowed?
3. Is controller support required for launch?
4. Can players preview locked cosmetics before unlocking them?
5. Are cosmetic colors independent of mesh choices, and which colors are free?
6. When all charm slots are full, must the player remove a charm or can they replace one directly?
7. Can the host start before everyone is ready? Should editing equipment clear readiness?
8. Is Appearance available in the first release or added later?
