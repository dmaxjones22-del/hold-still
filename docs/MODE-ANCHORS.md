# Mode anchors

Maps declare where each mission puts its props under `map.anchors[modeId]`.
Every key is optional — missing spots fall back to walking-distance spread from
the start and exit (`spreadSpots` in `src/modes/placement.js`).

```js
// inside a map object in src/maps.js (or a new map module)
anchors: {
  getaway: {
    vehicle: [18, 15],          // [row, col] or { row, col } or { x, z }
    keys: [4, 8],
    fuel: [[2, 3], [12, 20]],   // arrays for multi-spot keys
  },
  supply: {
    safeRoom: { cell: [17, 15], radius: 3.5 },
    medicine: [[3, 4], [5, 8], [10, 2], [12, 14]],
  },
}
```

## Schema (all keys optional)

| Mode | Keys |
|------|------|
| `keycard` | `keycard`, `notes` ×3 |
| `radio` | `radio`, `cradle` |
| `rescue` | `survivor` |
| `dawn` | _(none — timer only)_ |
| `getaway` | `fuel` ×2, `keys`, `vehicle` |
| `evidence` | `camera`, `anomalies` ×5 |
| `beacons` | `beacons` ×3, `extract` |
| `supply` | `safeRoom` (`cell` + optional `radius`), `medicine` ×4 |
| `lockdown` | `breakers` ×2, `blastDoor` |

API entry points: `resolveModeAnchors(level, modeId)`, `anchorSpots`,
`resolveSafeRoom`, `MODE_ANCHOR_NEEDS` in `src/modeAnchors.js`.
