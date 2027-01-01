# Dock 9 Warehouse

A loading level, six bays of racking, and offices above with catwalks out over the shop floor. The conveyor will not switch off, and the lights come on for anything that moves.

`warehouse`, seed 4, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0.4 m | 39 x 65 | 5 | 3 | 5 | 2 | 9 | 11 |
| 1 | Offices and catwalks | 4.8 m | 39 x 65 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Loading level | -4 m | 39 x 65 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Offices and catwalks, then Loading level.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-offices-1` | Ground floor [2, 55] | Offices and catwalks [8, 55] | `mg-offices` |
| `stairs-ground-offices-2` | Ground floor [36, 55] | Offices and catwalks [30, 55] | `mg-offices` |
| `stairs-loading-ground-1` | Loading level [2, 50] | Ground floor [8, 50] | `mg-loading` |
| `stairs-loading-ground-2` | Loading level [30, 50] | Ground floor [36, 50] | `mg-loading` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-offices` | Ground floor [32, 52] | opens Offices and catwalks |
| `mg-loading` | Offices and catwalks [24, 63] | opens Loading level |
| `mg-spare-loading` | Loading level [13, 38] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Ground floor

![Ground floor](warehouse-0-ground.png)

### Offices and catwalks

![Offices and catwalks](warehouse-1-offices.png)

### Loading level

![Loading level](warehouse-2-loading.png)
