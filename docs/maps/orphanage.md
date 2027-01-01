# Wren House

An orphanage built like a cross, with a music box at its heart, long dormitories above looking down into the hall, and cellars nobody talks about. The toys start moving before it arrives.

`orphanage`, seed 3, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0 m | 37 x 63 | 5 | 3 | 5 | 2 | 11 | 16 |
| 1 | Dormitories | 4 m | 37 x 63 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Cellars | -4 m | 37 x 63 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Dormitories, then Cellars.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-dormitories-1` | Ground floor [8, 53] | Dormitories [2, 53] | `mg-dormitories` |
| `stairs-ground-dormitories-2` | Ground floor [34, 53] | Dormitories [28, 53] | `mg-dormitories` |
| `stairs-cellar-ground-1` | Cellars [8, 48] | Ground floor [2, 48] | `mg-cellar` |
| `stairs-cellar-ground-2` | Cellars [28, 48] | Ground floor [34, 48] | `mg-cellar` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-dormitories` | Ground floor [9, 51] | opens Dormitories |
| `mg-cellar` | Dormitories [2, 6] | opens Cellars |
| `mg-spare-cellar` | Cellars [14, 43] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Ground floor

![Ground floor](orphanage-0-ground.png)

### Dormitories

![Dormitories](orphanage-1-dormitories.png)

### Cellars

![Cellars](orphanage-2-cellar.png)
