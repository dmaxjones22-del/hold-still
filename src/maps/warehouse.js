// Dock 9 Warehouse
export const warehouse = {
  id: 'warehouse',
  name: 'Dock 9 Warehouse',
  description: "A huge industrial warehouse of tall shelving aisles, forklifts and a loading dock. Cold storage hums at the back. Hide in crates or the break-room lockers.",
  generatorHint: "The generator is beside the loading dock, under the mezzanine office.",
  theme: {
    style: 'warehouse',
    lamp: 16755268,
    ambient: 5914672,
    fog: 1708552,
    fogDensity: 0.055,
    ambience: {"drone":52,"draught":320,"gain":0.04},
  },
  startYaw: 0,
  title: { row: 12, col: 2 },
  scrawls: [
    [23, 8, [1, 0], "LOADING\nDOCK 9"],
    [6, 12, [0, 1], "COLD\nSTORAGE"],
    [4, 9, [0, 1], "AISLE\nB"],
    [15, 31, [0, 1], "BREAK\nROOM"],
    [7, 14, [0, -1], "3 FUSES"],
    [22, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[9,7,0.2],[41,13,-0.6],[25,27,0.5],[51,37,-0.2],[29,45,0.9]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 23,
      "col": 16,
      "id": "vehicle",
      "label": "Loading dock bay (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 15,
      "id": "safe-room",
      "label": "Cold storage / break room"
    },
    "blastDoor": {
      "row": 22,
      "col": 15,
      "id": "blast-door",
      "label": "Dock blast shutter"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "Aisle A beacon"
      },
      {
        "row": 11,
        "col": 20,
        "id": "beacon-b",
        "label": "Concourse beacon"
      },
      {
        "row": 16,
        "col": 15,
        "id": "beacon-c",
        "label": "Mezzanine beacon"
      },
      {
        "row": 21,
        "col": 4,
        "id": "beacon-d",
        "label": "South aisle beacon"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 18,
        "id": "breaker-main",
        "label": "Dock power panel"
      },
      {
        "row": 17,
        "col": 2,
        "id": "breaker-aux",
        "label": "Sodium light breaker"
      }
    ],
    "anomalies": [
      {
        "row": 6,
        "col": 15,
        "id": "anomaly-1",
        "label": "Cold storage anomaly"
      },
      {
        "row": 14,
        "col": 8,
        "id": "anomaly-2",
        "label": "Shelving maze anomaly"
      },
      {
        "row": 18,
        "col": 26,
        "id": "anomaly-3",
        "label": "Break room anomaly"
      }
    ]
  },
  grid: [
    '#################################',
    '#F.C..O...#.#.#.#.#.#.#.#.#....F#',
    '#.........#.#.#.#.#.#.#.#.#.....#',
    '###.#.#...#.#.#...#.#.#...#.#.###',
    '#>........#...............#.....#',
    '#..C......#..###.....###..#C..O.#',
    '#.........#..#.........#..#.....#',
    '#F....v...#..#...*.P...#..#...*.#',
    '#.........#..#.........#..#.....#',
    '###.#.#.....###.....###....#.#.##',
    '#...............................#',
    '#.*.......M.....................#',
    '#...............................#',
    '####.#.#.###.#.#.###.#.#.########',
    '#.....#..#...#...#...#..#......F#',
    '#.C...#..#...#...#...#..#..C....#',
    '#.....#..#...#.*.#...#..#.......#',
    '#F....#..###.....###....#.......#',
    '#.....#.................#....B..#',
    '###.#.#...#.#.#...#.#.#..###.####',
    '#....v....#.......#.......#.....#',
    '#..B......#...*...#.......#....B#',
    '#.........#.......#.......#.....#',
    '#.........*.S...B...............#',
    '####################^##X#########',
  ],
};
