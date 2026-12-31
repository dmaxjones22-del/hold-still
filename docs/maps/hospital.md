# Mercy Ward

A condemned hospital on four floors round one courtyard, from the mortuary to the roof. Follow the coloured lines, watch the call lights, and listen for steps overhead.

`hospital`, seed 7, layout `floors`.

## Floors

| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Ground floor | 0 m | 38 x 52 | 5 | 3 | 5 | 2 | 2 | 8 |
| 1 | Wards | 4 m | 38 x 52 | 5 | 3 | 5 | 2 | 2 | 7 |
| 2 | Roof | 8 m | 38 x 52 | 5 | 3 | 5 | 2 | 2 | 3 |
| 3 | Basement | -4 m | 38 x 52 | 5 | 3 | 5 | 2 | 3 | 7 |

Opens in this order: Ground floor, then Wards, then Roof, then Basement.

## Ways between

| Connector | From | To | Opened by |
|---|---|---|---|
| `stairs-ground-wards-1` | Ground floor [7, 22] | Wards [7, 28] | `mg-wards` |
| `stairs-ground-wards-2` | Ground floor [28, 4] | Wards [28, 10] | `mg-wards` |
| `stairs-wards-roof-1` | Wards [12, 10] | Roof [18, 10] | `mg-roof` |
| `stairs-wards-roof-2` | Wards [12, 41] | Roof [18, 41] | `mg-roof` |
| `stairs-basement-ground-1` | Basement [12, 10] | Ground floor [18, 10] | `mg-basement` |
| `stairs-basement-ground-2` | Basement [18, 41] | Ground floor [12, 41] | `mg-basement` |

## Mini-game stations

| Station | Where | What it is for |
|---|---|---|
| `mg-wards` | Ground floor [26, 5] | opens Wards |
| `mg-roof` | Wards [12, 38] | opens Roof |
| `mg-basement` | Roof [34, 9] | opens Basement |
| `mg-spare-basement` | Basement [23, 21] | spare |

Missions with fewer pieces than this map has floors: radio, rescue, dawn, lockdown.

## Plans

### Ground floor

![Ground floor](hospital-0-ground.png)

### Wards

![Wards](hospital-1-wards.png)

### Roof

![Roof](hospital-2-roof.png)

### Basement

![Basement](hospital-3-basement.png)
