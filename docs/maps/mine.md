# Red Hollow Mine

Three levels dug round one shaft: old timbered workings at the top, crystal caves and black pools at the bottom. A cart still rolls on the rails. If a canary drops off its perch, get out.

`mine`, seed 5, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Second level | 1 m | 35 x 53 | 5 | 3 | 5 | 2 | 10 | 16 |
| 1 | Old workings | 6 m | 35 x 53 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Deep level | -4 m | 35 x 53 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Second level, then Old workings, then Deep level.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-old-1` | Second level [8, 43] | Old workings [2, 43] | `mg-old` |
| `stairs-ground-old-2` | Second level [26, 43] | Old workings [32, 43] | `mg-old` |
| `stairs-deep-ground-1` | Deep level [2, 38] | Second level [8, 38] | `mg-deep` |
| `stairs-deep-ground-2` | Deep level [32, 38] | Second level [26, 38] | `mg-deep` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-old` | Second level [27, 41] | opens Old workings |
| `mg-deep` | Old workings [15, 32] | opens Deep level |
| `mg-spare-deep` | Deep level [20, 48] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Second level

![Second level](mine-0-ground.png)

### Old workings

![Old workings](mine-1-old.png)

### Deep level

![Deep level](mine-2-deep.png)
