# Harrow Farm

A corn maze that is never cut the same way twice, and beside it pumpkins, hay meadow, orchard and a red granary with a loft on top and cellars running under everything. The corn moves when something is in it.

`farm`, seed 5, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Harrow Farm | 0 m | 41 x 55 | 5 | 3 | 5 | 2 | 9 | 10 |
| 1 | Fields and granary | 0 m | 41 x 43 | 5 | 3 | 5 | 2 | 5 | 12 |
| 2 | Granary loft | 4 m | 37 x 17 | 5 | 3 | 5 | 2 | 4 | 7 |
| 3 | Root cellars | -4 m | 41 x 97 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Harrow Farm, then Fields and granary, then Granary loft, then Root cellars.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-grounds-1` | Harrow Farm [4, 53] | Fields and granary [4, 1] | `mg-grounds` |
| `gate-ground-grounds-2` | Harrow Farm [13, 53] | Fields and granary [13, 1] | `mg-grounds` |
| `gate-ground-grounds-3` | Harrow Farm [23, 53] | Fields and granary [23, 1] | `mg-grounds` |
| `gate-ground-grounds-4` | Harrow Farm [30, 53] | Fields and granary [30, 1] | `mg-grounds` |
| `gate-ground-grounds-5` | Harrow Farm [37, 53] | Fields and granary [37, 1] | `mg-grounds` |
| `stairs-grounds-loft-1` | Fields and granary [5, 33] | Granary loft [9, 7] | `mg-loft` |
| `stairs-grounds-loft-2` | Fields and granary [29, 33] | Granary loft [33, 7] | `mg-loft` |
| `stairs-cellars-grounds-1` | Root cellars [5, 82] | Fields and granary [11, 28] | `mg-cellars` |
| `stairs-cellars-grounds-2` | Root cellars [29, 82] | Fields and granary [35, 28] | `mg-cellars` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-grounds` | Harrow Farm [12, 52] | opens Fields and granary |
| `mg-loft` | Fields and granary [29, 30] | opens Granary loft |
| `mg-cellars` | Granary loft [15, 12] | opens Root cellars |
| `mg-spare-cellars` | Root cellars [4, 40] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Harrow Farm

![Harrow Farm](farm-0-ground.png)

### Fields and granary

![Fields and granary](farm-1-grounds.png)

### Granary loft

![Granary loft](farm-2-loft.png)

### Root cellars

![Root cellars](farm-3-cellars.png)
