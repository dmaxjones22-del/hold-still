# Thornfield Asylum

Dozens of little cells and no straight way through them, a closed ward above and service tunnels below. It does not use the doors. The bell boards light up for whichever part it is in.

`asylum`, seed 3, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0 m | 38 x 65 | 5 | 3 | 5 | 2 | 12 | 16 |
| 1 | Closed ward | 4 m | 38 x 65 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Service tunnels | -4 m | 38 x 65 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Closed ward, then Service tunnels.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-closed-1` | Ground floor [2, 55] | Closed ward [8, 55] | `mg-closed` |
| `stairs-ground-closed-2` | Ground floor [35, 55] | Closed ward [29, 55] | `mg-closed` |
| `stairs-tunnels-ground-1` | Service tunnels [2, 50] | Ground floor [8, 50] | `mg-tunnels` |
| `stairs-tunnels-ground-2` | Service tunnels [35, 50] | Ground floor [29, 50] | `mg-tunnels` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-closed` | Ground floor [3, 53] | opens Closed ward |
| `mg-tunnels` | Closed ward [16, 10] | opens Service tunnels |
| `mg-spare-tunnels` | Service tunnels [36, 39] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Ground floor

![Ground floor](asylum-0-ground.png)

### Closed ward

![Closed ward](asylum-1-closed.png)

### Service tunnels

![Service tunnels](asylum-2-tunnels.png)
