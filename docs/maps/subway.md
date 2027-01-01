# Line 4 Subway

All of it underground: a ticket hall whose street stairs have caved in, two platforms with a stalled train you have to climb through, and service tunnels below. The boards still count down, but not to a train.

`subway`, seed 2, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Platforms | 1.4 m | 25 x 71 | 5 | 3 | 5 | 2 | 8 | 12 |
| 1 | Ticket hall | 6.8 m | 25 x 71 | 5 | 3 | 5 | 2 | 4 | 8 |
| 2 | Service tunnels | -4 m | 25 x 71 | 5 | 3 | 5 | 2 | 4 | 8 |

Opens in this order: Platforms, then Ticket hall, then Service tunnels.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-concourse-1` | Platforms [8, 61] | Ticket hall [2, 61] | `mg-concourse` |
| `stairs-ground-concourse-2` | Platforms [22, 61] | Ticket hall [16, 61] | `mg-concourse` |
| `stairs-service-ground-1` | Service tunnels [2, 56] | Platforms [8, 56] | `mg-service` |
| `stairs-service-ground-2` | Service tunnels [16, 56] | Platforms [22, 56] | `mg-service` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-concourse` | Platforms [7, 58] | opens Ticket hall |
| `mg-service` | Ticket hall [5, 3] | opens Service tunnels |
| `mg-spare-service` | Service tunnels [22, 61] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn.

## Plans

### Platforms

![Platforms](subway-0-ground.png)

### Ticket hall

![Ticket hall](subway-1-concourse.png)

### Service tunnels

![Service tunnels](subway-2-service.png)
