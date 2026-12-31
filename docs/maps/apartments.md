# Corliss Court

Four floors of nobody round one light well. Small flats, thin walls, holes between neighbours, and ducts over every room. Listen to the ducts, and watch them shake.

`apartments`, seed 3, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0 m | 40 x 63 | 5 | 3 | 5 | 2 | 11 | 17 |
| 1 | Second floor | 3.7 m | 40 x 63 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Third floor | 7.4 m | 40 x 63 | 5 | 3 | 5 | 2 | 4 | 8 |
| 3 | Basement | -3.7 m | 40 x 63 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Second floor, then Third floor, then Basement.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-second-1` | Ground floor [8, 53] | Second floor [2, 53] | `mg-second` |
| `stairs-ground-second-2` | Ground floor [37, 53] | Second floor [31, 53] | `mg-second` |
| `stairs-second-third-1` | Second floor [8, 48] | Third floor [2, 48] | `mg-third` |
| `stairs-second-third-2` | Second floor [31, 48] | Third floor [37, 48] | `mg-third` |
| `stairs-basement-ground-1` | Basement [2, 48] | Ground floor [8, 48] | `mg-basement` |
| `stairs-basement-ground-2` | Basement [37, 48] | Ground floor [31, 48] | `mg-basement` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-second` | Ground floor [37, 50] | opens Second floor |
| `mg-third` | Second floor [9, 50] | opens Third floor |
| `mg-basement` | Third floor [24, 33] | opens Basement |
| `mg-spare-basement` | Basement [18, 14] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Ground floor

![Ground floor](apartments-0-ground.png)

### Second floor

![Second floor](apartments-1-second.png)

### Third floor

![Third floor](apartments-2-third.png)

### Basement

![Basement](apartments-3-basement.png)
