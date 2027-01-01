# Harlan Museum

Galleries of stuffed animals and wax people opening off a rotunda, a balcony of masks and armour above, and storage below for whatever is not on display. The great pendulum swings toward it.

`museum`, seed 3, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0.7 m | 40 x 67 | 5 | 3 | 5 | 2 | 10 | 15 |
| 1 | Upper galleries | 5.4 m | 40 x 67 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Storage | -4 m | 40 x 67 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Ground floor, then Upper galleries, then Storage.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-upper-1` | Ground floor [2, 57] | Upper galleries [8, 57] | `mg-upper` |
| `stairs-ground-upper-2` | Ground floor [37, 57] | Upper galleries [31, 57] | `mg-upper` |
| `stairs-storage-ground-1` | Storage [8, 52] | Ground floor [2, 52] | `mg-storage` |
| `stairs-storage-ground-2` | Storage [31, 52] | Ground floor [37, 52] | `mg-storage` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-upper` | Ground floor [5, 54] | opens Upper galleries |
| `mg-storage` | Upper galleries [3, 19] | opens Storage |
| `mg-spare-storage` | Storage [17, 34] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Ground floor

![Ground floor](museum-0-ground.png)

### Upper galleries

![Upper galleries](museum-1-upper.png)

### Storage

![Storage](museum-2-storage.png)
