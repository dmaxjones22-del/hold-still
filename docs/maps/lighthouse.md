# Gannet Point Light

A lighthouse on scattered rocks, with a boatyard, a foghorn and the bones of a whale along the shore, the keepers’ barracks beside it and a sea cave underneath. Moths gather at the lamps it is close to.

`lighthouse`, seed 3, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0 m | 41 x 89 | 5 | 3 | 5 | 2 | 18 | 22 |
| 1 | Keepers’ quarters | 4 m | 37 x 17 | 5 | 3 | 5 | 2 | 4 | 7 |
| 2 | Watch room | 8 m | 37 x 17 | 5 | 3 | 5 | 2 | 4 | 7 |
| 3 | Sea cave | -4 m | 41 x 89 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Keepers’ quarters, then Watch room, then Sea cave.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-quarters-1` | Ground floor [11, 79] | Keepers’ quarters [3, 7] | `mg-quarters` |
| `stairs-ground-quarters-2` | Ground floor [35, 79] | Keepers’ quarters [27, 7] | `mg-quarters` |
| `stairs-quarters-watch-1` | Keepers’ quarters [3, 2] | Watch room [9, 2] | `mg-watch` |
| `stairs-quarters-watch-2` | Keepers’ quarters [27, 2] | Watch room [33, 2] | `mg-watch` |
| `stairs-cave-ground-1` | Sea cave [11, 74] | Ground floor [5, 74] | `mg-cave` |
| `stairs-cave-ground-2` | Sea cave [35, 74] | Ground floor [29, 74] | `mg-cave` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-quarters` | Ground floor [12, 76] | opens Keepers’ quarters |
| `mg-watch` | Keepers’ quarters [5, 4] | opens Watch room |
| `mg-cave` | Watch room [23, 10] | opens Sea cave |
| `mg-spare-cave` | Sea cave [30, 85] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Ground floor

![Ground floor](lighthouse-0-ground.png)

### Keepers’ quarters

![Keepers’ quarters](lighthouse-1-quarters.png)

### Watch room

![Watch room](lighthouse-2-watch.png)

### Sea cave

![Sea cave](lighthouse-3-cave.png)
