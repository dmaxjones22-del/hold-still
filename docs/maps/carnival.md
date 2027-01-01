# Merriweather's Carnival

A travelling carnival that stopped travelling. Tents, a carousel, a hall of mirrors that is never the same twice. The bulbs go out wherever it stands.

`carnival`, seed 7004, layout `sections`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Merriweather's Carnival | 0 m | 41 x 53 | 5 | 3 | 5 | 2 | 11 | 11 |
| 1 | Animal cages | 0 m | 13 x 36 | 5 | 3 | 5 | 2 | 2 | 4 |
| 2 | Game stalls | 0 m | 14 x 36 | 5 | 3 | 5 | 2 | 2 | 4 |
| 3 | Trailers | 0 m | 16 x 36 | 5 | 3 | 5 | 2 | 1 | 4 |

Opens in this order: Merriweather's Carnival, then Animal cages, then Game stalls, then Trailers.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `gate-ground-cages-1` | Merriweather's Carnival [5, 51] | Animal cages [5, 1] | `mg-cages` |
| `gate-ground-games-1` | Merriweather's Carnival [14, 51] | Game stalls [2, 1] | `mg-games` |
| `gate-ground-games-2` | Merriweather's Carnival [21, 51] | Game stalls [9, 1] | `mg-games` |
| `gate-ground-trailers-1` | Merriweather's Carnival [29, 51] | Trailers [4, 1] | `mg-trailers` |
| `gate-ground-trailers-2` | Merriweather's Carnival [38, 51] | Trailers [13, 1] | `mg-trailers` |
| `gate-cages-games-1` | Animal cages [11, 1] | Game stalls [1, 1] | `mg-games` |
| `gate-cages-games-2` | Animal cages [11, 6] | Game stalls [1, 6] | `mg-games` |
| `gate-cages-games-3` | Animal cages [11, 28] | Game stalls [1, 28] | `mg-games` |
| `gate-cages-games-4` | Animal cages [11, 33] | Game stalls [1, 33] | `mg-games` |
| `gate-games-trailers-1` | Game stalls [12, 1] | Trailers [1, 1] | `mg-trailers` |
| `gate-games-trailers-2` | Game stalls [12, 4] | Trailers [1, 4] | `mg-trailers` |
| `gate-games-trailers-3` | Game stalls [12, 30] | Trailers [1, 30] | `mg-trailers` |
| `gate-games-trailers-4` | Game stalls [12, 33] | Trailers [1, 33] | `mg-trailers` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-cages` | Merriweather's Carnival [2, 51] | opens Animal cages |
| `mg-games` | Animal cages [9, 6] | opens Game stalls |
| `mg-trailers` | Game stalls [11, 3] | opens Trailers |
| `mg-spare-trailers` | Trailers [3, 27] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Merriweather's Carnival

![Merriweather's Carnival](carnival-0-ground.png)

### Animal cages

![Animal cages](carnival-1-cages.png)

### Game stalls

![Game stalls](carnival-2-games.png)

### Trailers

![Trailers](carnival-3-trailers.png)
