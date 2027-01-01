# St. Orrin's Cemetery

Yew-dark paths that only ever loop, a soldiers’ field, flooded graves and a willow grove, and crypts running under all of it. It follows where you have walked. Grave candles go out as it passes.

`cemetery`, seed 3, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | St. Orrin's Cemetery | 0 m | 41 x 55 | 5 | 3 | 5 | 2 | 9 | 8 |
| 1 | New ground and chapel | 0 m | 41 x 43 | 5 | 3 | 5 | 2 | 5 | 13 |
| 2 | Crypts | -4 m | 41 x 97 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: St. Orrin's Cemetery, then New ground and chapel, then Crypts.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-grounds-1` | St. Orrin's Cemetery [4, 53] | New ground and chapel [4, 1] | `mg-grounds` |
| `gate-ground-grounds-2` | St. Orrin's Cemetery [10, 53] | New ground and chapel [10, 1] | `mg-grounds` |
| `gate-ground-grounds-3` | St. Orrin's Cemetery [16, 53] | New ground and chapel [16, 1] | `mg-grounds` |
| `gate-ground-grounds-4` | St. Orrin's Cemetery [27, 53] | New ground and chapel [27, 1] | `mg-grounds` |
| `gate-ground-grounds-5` | St. Orrin's Cemetery [33, 53] | New ground and chapel [33, 1] | `mg-grounds` |
| `stairs-crypts-grounds-1` | Crypts [5, 82] | New ground and chapel [11, 28] | `mg-crypts` |
| `stairs-crypts-grounds-2` | Crypts [35, 82] | New ground and chapel [29, 28] | `mg-crypts` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-grounds` | St. Orrin's Cemetery [15, 52] | opens New ground and chapel |
| `mg-crypts` | New ground and chapel [10, 31] | opens Crypts |
| `mg-spare-crypts` | Crypts [8, 88] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### St. Orrin's Cemetery

![St. Orrin's Cemetery](cemetery-0-ground.png)

### New ground and chapel

![New ground and chapel](cemetery-1-grounds.png)

### Crypts

![Crypts](cemetery-2-crypts.png)
