# Fennow Moor

Fog, heather and miles of low stone wall, with a dying fishing hamlet along one side. You will see it before it matters. Every weathervane points at it.

`moor`, seed 3, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Fennow Moor | 0 m | 43 x 57 | 5 | 3 | 5 | 2 | 10 | 9 |
| 1 | Sheep pens | 0 m | 14 x 36 | 5 | 3 | 5 | 2 | 2 | 5 |
| 2 | Barrow | 0 m | 14 x 36 | 5 | 3 | 5 | 2 | 1 | 4 |
| 3 | Peat cuttings | 0 m | 17 x 36 | 5 | 3 | 5 | 2 | 2 | 4 |

Opens in this order: Fennow Moor, then Sheep pens, then Barrow, then Peat cuttings.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-sheeppens-1` | Fennow Moor [2, 55] | Sheep pens [2, 1] | `mg-sheeppens` |
| `gate-ground-barrow-1` | Fennow Moor [14, 55] | Barrow [1, 1] | `mg-barrow` |
| `gate-ground-barrow-2` | Fennow Moor [25, 55] | Barrow [12, 1] | `mg-barrow` |
| `gate-ground-peat-1` | Fennow Moor [32, 55] | Peat cuttings [6, 1] | `mg-peat` |
| `gate-ground-peat-2` | Fennow Moor [40, 55] | Peat cuttings [14, 1] | `mg-peat` |
| `gate-sheeppens-barrow-1` | Sheep pens [12, 1] | Barrow [1, 1] | `mg-barrow` |
| `gate-sheeppens-barrow-2` | Sheep pens [12, 5] | Barrow [1, 5] | `mg-barrow` |
| `gate-sheeppens-barrow-3` | Sheep pens [12, 29] | Barrow [1, 29] | `mg-barrow` |
| `gate-sheeppens-barrow-4` | Sheep pens [12, 33] | Barrow [1, 33] | `mg-barrow` |
| `gate-barrow-peat-1` | Barrow [12, 1] | Peat cuttings [1, 1] | `mg-peat` |
| `gate-barrow-peat-2` | Barrow [12, 3] | Peat cuttings [1, 3] | `mg-peat` |
| `gate-barrow-peat-3` | Barrow [12, 29] | Peat cuttings [1, 29] | `mg-peat` |
| `gate-barrow-peat-4` | Barrow [12, 33] | Peat cuttings [1, 33] | `mg-peat` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-sheeppens` | Fennow Moor [1, 54] | opens Sheep pens |
| `mg-barrow` | Sheep pens [11, 4] | opens Barrow |
| `mg-peat` | Barrow [11, 2] | opens Peat cuttings |
| `mg-spare-peat` | Peat cuttings [8, 28] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Fennow Moor

![Fennow Moor](moor-0-ground.png)

### Sheep pens

![Sheep pens](moor-1-sheeppens.png)

### Barrow

![Barrow](moor-2-barrow.png)

### Peat cuttings

![Peat cuttings](moor-3-peat.png)
