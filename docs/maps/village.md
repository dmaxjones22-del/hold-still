# Kurohana Village

Small wooden houses with paper windows, rice paddies, a bamboo grove, a market and a shrine hill, and a two-storey bathhouse at the far end. It is too big for the doors. The lanterns swing hardest where it is standing.

`village`, seed 3, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Kurohana Village | 0 m | 43 x 55 | 5 | 3 | 5 | 2 | 11 | 12 |
| 1 | Fields and long house | 0 m | 43 x 43 | 5 | 3 | 5 | 2 | 5 | 13 |
| 2 | Upper rooms | 3.8 m | 39 x 17 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Kurohana Village, then Fields and long house, then Upper rooms.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-grounds-1` | Kurohana Village [3, 53] | Fields and long house [3, 1] | `mg-grounds` |
| `gate-ground-grounds-2` | Kurohana Village [9, 53] | Fields and long house [9, 1] | `mg-grounds` |
| `gate-ground-grounds-3` | Kurohana Village [26, 53] | Fields and long house [26, 1] | `mg-grounds` |
| `gate-ground-grounds-4` | Kurohana Village [33, 53] | Fields and long house [33, 1] | `mg-grounds` |
| `gate-ground-grounds-5` | Kurohana Village [40, 53] | Fields and long house [40, 1] | `mg-grounds` |
| `stairs-grounds-upper-1` | Fields and long house [5, 28] | Upper rooms [9, 2] | `mg-upper` |
| `stairs-grounds-upper-2` | Fields and long house [31, 28] | Upper rooms [35, 2] | `mg-upper` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-grounds` | Kurohana Village [9, 51] | opens Fields and long house |
| `mg-upper` | Fields and long house [6, 31] | opens Upper rooms |
| `mg-spare-upper` | Upper rooms [17, 9] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Kurohana Village

![Kurohana Village](village-0-ground.png)

### Fields and long house

![Fields and long house](village-1-grounds.png)

### Upper rooms

![Upper rooms](village-2-upper.png)
