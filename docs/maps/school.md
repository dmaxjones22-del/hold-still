# St. Agnes School

Closed after the last bell. Three classroom wings and an assembly hall, science and art rooms above looking down into the gym, and a basement full of old scenery. Watch the clocks.

`school`, seed 4, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0 m | 31 x 59 | 5 | 3 | 5 | 2 | 11 | 22 |
| 1 | Upstairs | 4 m | 31 x 59 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Basement | -4 m | 31 x 59 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Upstairs, then Basement.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-upstairs-1` | Ground floor [8, 49] | Upstairs [2, 49] | `mg-upstairs` |
| `stairs-ground-upstairs-2` | Ground floor [22, 49] | Upstairs [28, 49] | `mg-upstairs` |
| `stairs-basement-ground-1` | Basement [2, 44] | Ground floor [8, 44] | `mg-basement` |
| `stairs-basement-ground-2` | Basement [22, 44] | Ground floor [28, 44] | `mg-basement` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-upstairs` | Ground floor [10, 46] | opens Upstairs |
| `mg-basement` | Upstairs [18, 57] | opens Basement |
| `mg-spare-basement` | Basement [5, 38] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Ground floor

![Ground floor](school-0-ground.png)

### Upstairs

![Upstairs](school-1-upstairs.png)

### Basement

![Basement](school-2-basement.png)
