# Blackwater Pump Station

A drowned pumping station built in rings round a deep sump, with a control level above and brick culverts below. The water shows you where something is walking.

`flooded`, seed 3, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0.4 m | 35 x 59 | 5 | 3 | 5 | 2 | 10 | 10 |
| 1 | Control level | 4.8 m | 35 x 59 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Culverts | -4 m | 35 x 59 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Control level, then Culverts.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-catwalks-1` | Ground floor [8, 49] | Control level [2, 49] | `mg-catwalks` |
| `stairs-ground-catwalks-2` | Ground floor [26, 49] | Control level [32, 49] | `mg-catwalks` |
| `stairs-culverts-ground-1` | Culverts [8, 44] | Ground floor [2, 44] | `mg-culverts` |
| `stairs-culverts-ground-2` | Culverts [32, 44] | Ground floor [26, 44] | `mg-culverts` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-catwalks` | Ground floor [6, 47] | opens Control level |
| `mg-culverts` | Control level [28, 57] | opens Culverts |
| `mg-spare-culverts` | Culverts [27, 31] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Ground floor

![Ground floor](flooded-0-ground.png)

### Control level

![Control level](flooded-1-catwalks.png)

### Culverts

![Culverts](flooded-2-culverts.png)
