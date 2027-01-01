# Hospital Basement

Under the old hospital, and under that. A roaring boiler hall, a steam tunnel all the way round, and older tunnels below that nobody will admit to digging. Watch the pressure gauges.

`original`, seed 3, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Basement | 0 m | 27 x 55 | 5 | 3 | 5 | 2 | 10 | 20 |
| 1 | Deep tunnels | -4 m | 27 x 55 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Basement, then Deep tunnels.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-tunnels-ground-1` | Deep tunnels [8, 40] | Basement [2, 40] | `mg-tunnels` |
| `stairs-tunnels-ground-2` | Deep tunnels [18, 40] | Basement [24, 40] | `mg-tunnels` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-tunnels` | Basement [5, 42] | opens Deep tunnels |
| `mg-spare-tunnels` | Deep tunnels [1, 7] | spare |

Missions with fewer pieces than this map has floors: rescue, dawn.

## Plans

### Basement

![Basement](original-0-ground.png)

### Deep tunnels

![Deep tunnels](original-1-tunnels.png)
