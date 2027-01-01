# Blackpine Woods

Trails wandering through black pine: a cabin, a lookout, an abandoned bus and older things. Fireflies go dark when something passes.

`forest`, seed 6, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Blackpine Woods | 0 m | 43 x 53 | 5 | 3 | 5 | 2 | 9 | 9 |
| 1 | Burnt wood | 0 m | 14 x 36 | 5 | 3 | 5 | 2 | 2 | 5 |
| 2 | Campsite | 0 m | 14 x 36 | 5 | 3 | 5 | 2 | 2 | 4 |
| 3 | Clearing | 0 m | 17 x 36 | 5 | 3 | 5 | 2 | 1 | 4 |

Opens in this order: Blackpine Woods, then Burnt wood, then Campsite, then Clearing.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-burnt-1` | Blackpine Woods [3, 51] | Burnt wood [3, 1] | `mg-burnt` |
| `gate-ground-burnt-2` | Blackpine Woods [9, 51] | Burnt wood [9, 1] | `mg-burnt` |
| `gate-ground-campsite-1` | Blackpine Woods [15, 51] | Campsite [2, 1] | `mg-campsite` |
| `gate-ground-campsite-2` | Blackpine Woods [25, 51] | Campsite [12, 1] | `mg-campsite` |
| `gate-ground-clearing-1` | Blackpine Woods [35, 51] | Clearing [9, 1] | `mg-clearing` |
| `gate-burnt-campsite-1` | Burnt wood [12, 1] | Campsite [1, 1] | `mg-campsite` |
| `gate-burnt-campsite-2` | Burnt wood [12, 4] | Campsite [1, 4] | `mg-campsite` |
| `gate-burnt-campsite-3` | Burnt wood [12, 27] | Campsite [1, 27] | `mg-campsite` |
| `gate-burnt-campsite-4` | Burnt wood [12, 33] | Campsite [1, 33] | `mg-campsite` |
| `gate-campsite-clearing-1` | Campsite [12, 1] | Clearing [1, 1] | `mg-clearing` |
| `gate-campsite-clearing-2` | Campsite [12, 6] | Clearing [1, 6] | `mg-clearing` |
| `gate-campsite-clearing-3` | Campsite [12, 28] | Clearing [1, 28] | `mg-clearing` |
| `gate-campsite-clearing-4` | Campsite [12, 33] | Clearing [1, 33] | `mg-clearing` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-burnt` | Blackpine Woods [10, 48] | opens Burnt wood |
| `mg-campsite` | Burnt wood [10, 4] | opens Campsite |
| `mg-clearing` | Campsite [10, 1] | opens Clearing |
| `mg-spare-clearing` | Clearing [13, 23] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Blackpine Woods

![Blackpine Woods](forest-0-ground.png)

### Burnt wood

![Burnt wood](forest-1-burnt.png)

### Campsite

![Campsite](forest-2-campsite.png)

### Clearing

![Clearing](forest-3-clearing.png)
