// Harrow Farm
export const farm = {
  id: 'farm',
  name: 'Harrow Farm',
  description: "A dusk farmstead: farmhouse, hayloft barn, corn-maze edge, silo and a dirt cellar. The fields close in after dark.",
  generatorHint: "The generator is in the barn, under the hayloft stairs.",
  theme: {
    style: 'farm',
    outdoor: true,
    lamp: 16764023,
    ambient: 4864040,
    fog: 1708040,
    fogDensity: 0.06,
    ambience: {"drone":36,"draught":140,"gain":0.05},
    outdoorMuffle: 0.35,
  },
  startYaw: 0,
  title: { row: 12, col: 2 },
  scrawls: [
    [23, 8, [1, 0], "KEEP OUT\nHARROW"],
    [6, 12, [0, 1], "BARN\nLOFT"],
    [4, 9, [0, 1], "CELLAR\nDOWN"],
    [15, 31, [0, 1], "SILO\nEMPTY"],
    [7, 14, [0, -1], "3 FUSES"],
    [22, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[13,11,-0.4],[43,17,0.6],[27,31,-0.2],[53,39,0.3],[35,47,-0.7]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 23,
      "col": 16,
      "id": "vehicle",
      "label": "Barn truck / tractor (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 15,
      "id": "safe-room",
      "label": "Farmhouse cellar safe room"
    },
    "blastDoor": {
      "row": 22,
      "col": 15,
      "id": "blast-door",
      "label": "Barn blast doors"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "Farmhouse beacon"
      },
      {
        "row": 11,
        "col": 20,
        "id": "beacon-b",
        "label": "Yard beacon"
      },
      {
        "row": 16,
        "col": 15,
        "id": "beacon-c",
        "label": "Corn edge beacon"
      },
      {
        "row": 21,
        "col": 4,
        "id": "beacon-d",
        "label": "Silo path beacon"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 18,
        "id": "breaker-main",
        "label": "Barn generator panel"
      },
      {
        "row": 17,
        "col": 2,
        "id": "breaker-aux",
        "label": "Farmhouse breaker"
      }
    ],
    "anomalies": [
      {
        "row": 6,
        "col": 15,
        "id": "anomaly-1",
        "label": "Barn loft anomaly"
      },
      {
        "row": 14,
        "col": 8,
        "id": "anomaly-2",
        "label": "Corn maze anomaly"
      },
      {
        "row": 18,
        "col": 26,
        "id": "anomaly-3",
        "label": "Silo anomaly"
      }
    ]
  },
  grid: [
    '#################################',
    '#F....O...#.......#.......#....F#',
    '#.....C...#...*...#.......#.....#',
    '###.###...#####...#####...###.###',
    '#>........#...............#.....#',
    '#..C......#..###.....###..#C..O.#',
    '#.........#..#.........#..#.....#',
    '#F....v...#..#...*.P...#..#...*.#',
    '#.........#..#.........#..#.....#',
    '###.###.....###.....###....##.###',
    '#...............................#',
    '#.*.......M.....................#',
    '#...............................#',
    '####.....###.....###.....########',
    '#.#.#.#..#...#...#...#..#......F#',
    '#.C.#.#..#...#...#...#..#..C....#',
    '#.#.#.#..#...#.*.#...#..#.......#',
    '#F....#..###.....###....#.......#',
    '#.....#.................#....B..#',
    '###.###...#####...#####..###.####',
    '#....v....#.......#.......#.....#',
    '#..B......#...*...#.......#....B#',
    '#.........#.......#.......#.....#',
    '#.........*.S...B...............#',
    '####################^##X#########',
  ],
};
