# Kestrel Ski Lodge

A snowed-in lodge with cellars below and an annexe of guest rooms, and outside a frozen pond, a pine run and equipment sheds under the slope where the lift still turns. Whatever is out there leaves footprints.

`lodge`, seed 4, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Kestrel Ski Lodge | 0 m | 39 x 51 | 5 | 3 | 5 | 2 | 10 | 12 |
| 1 | The slope | 0 m | 39 x 41 | 5 | 3 | 5 | 2 | 5 | 13 |
| 2 | Guest floor | 4 m | 35 x 17 | 5 | 3 | 5 | 2 | 4 | 8 |
| 3 | Cellars | -4 m | 39 x 91 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Kestrel Ski Lodge, then The slope, then Guest floor, then Cellars.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-grounds-1` | Kestrel Ski Lodge [5, 49] | The slope [5, 1] | `mg-grounds` |
| `gate-ground-grounds-2` | Kestrel Ski Lodge [17, 49] | The slope [17, 1] | `mg-grounds` |
| `gate-ground-grounds-3` | Kestrel Ski Lodge [23, 49] | The slope [23, 1] | `mg-grounds` |
| `gate-ground-grounds-4` | Kestrel Ski Lodge [30, 49] | The slope [30, 1] | `mg-grounds` |
| `gate-ground-grounds-5` | Kestrel Ski Lodge [36, 49] | The slope [36, 1] | `mg-grounds` |
| `stairs-grounds-guests-1` | The slope [5, 31] | Guest floor [9, 7] | `mg-guests` |
| `stairs-grounds-guests-2` | The slope [27, 31] | Guest floor [31, 7] | `mg-guests` |
| `stairs-cellar-grounds-1` | Cellars [5, 76] | The slope [11, 26] | `mg-cellar` |
| `stairs-cellar-grounds-2` | Cellars [33, 76] | The slope [27, 26] | `mg-cellar` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-grounds` | Kestrel Ski Lodge [18, 48] | opens The slope |
| `mg-guests` | The slope [5, 28] | opens Guest floor |
| `mg-cellar` | Guest floor [31, 13] | opens Cellars |
| `mg-spare-cellar` | Cellars [14, 45] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Kestrel Ski Lodge

![Kestrel Ski Lodge](lodge-0-ground.png)

### The slope

![The slope](lodge-1-grounds.png)

### Guest floor

![Guest floor](lodge-2-guests.png)

### Cellars

![Cellars](lodge-3-cellar.png)
