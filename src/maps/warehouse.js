// Dock 9 Warehouse
const R = (s) => s; // 41-wide rows — keep every line the same length
export const warehouse = {
  id: 'warehouse',
  name: 'Dock 9 Warehouse',
  description: "A huge industrial warehouse of tall shelving aisles, forklifts and a loading dock. Cold storage hums at the back. Hide in crates or the break-room lockers.",
  generatorHint: "The generator is beside the loading dock, under the mezzanine office.",
  theme: {
    style: 'warehouse',
    wallHeight: 5.5,
    lamp: 16755268,
    ambient: 5914672,
    fog: 1708552,
    fogDensity: 0.055,
    ambience: {"drone":52,"draught":320,"gain":0.04},
  },
  startYaw: 0,
  title: { row: 11, col: 2 },
  scrawls: [
    [29, 8, [1, 0], "LOADING\nDOCK 9"],
    [7, 12, [0, 1], "COLD\nSTORAGE"],
    [2, 11, [0, -1], "AISLE\nB"],
    [14, 33, [0, -1], "BREAK\nROOM"],
    [8, 14, [1, 0], "3 FUSES"],
    [28, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[9,7,0.2],[41,13,-0.6],[25,27,0.5],[51,37,-0.2],[29,45,0.9],[60,50,0.4]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 28,
      "col": 20,
      "id": "vehicle",
      "label": "Loading dock bay (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 16,
      "id": "safe-room",
      "label": "Cold storage / break room"
    },
    "blastDoor": {
      "row": 28,
      "col": 18,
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
        "col": 24,
        "id": "beacon-b",
        "label": "Concourse beacon"
      },
      {
        "row": 16,
        "col": 18,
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
        "col": 20,
        "id": "breaker-main",
        "label": "Dock power panel"
      },
      {
        "row": 18,
        "col": 2,
        "id": "breaker-aux",
        "label": "Sodium light breaker"
      }
    ],
    "anomalies": [
      {
        "row": 5,
        "col": 16,
        "id": "anomaly-1",
        "label": "Cold storage anomaly"
      },
      {
        "row": 15,
        "col": 8,
        "id": "anomaly-2",
        "label": "Shelving maze anomaly"
      },
      {
        "row": 21,
        "col": 30,
        "id": "anomaly-3",
        "label": "Break room anomaly"
      }
    ]
  },
  grid: [
    R('#########################################'),
    R('#F.C..O...#.#.#.#.#.#.#.#.#.#.#.#.#....F#'),
    R('#.........#.#.#.#.#.#.#.#.#.#.#.#.#.....#'),
    R('###.#.#...#.#.#...#.#.#...#.#.#...#.#.###'),
    R('#>........#.......................#.....#'),
    R('#..C......#..###.....###.....###..#C..O.#'),
    R('#.........#..#.........#.........#.#....#'),
    R('#F....v...#..#...*.P...#...*.....#.#..*.#'),
    R('#.........#..#.........#.........#.#....#'),
    R('###.#.#.....###.....###.....###....#.#.##'),
    R('#.......................................#'),
    R('#.*.......M.............................#'),
    R('#.......................................#'),
    R('####.#.#.###.#.#.###.#.#.###.#.#.########'),
    R('#.....#..#...#...#...#...#...#..#......F#'),
    R('#.C...#..#...#...#...#...#...#..#..C....#'),
    R('#.....#..#...#.*.#...#.*.#...#..#.......#'),
    R('#F....#..###.....###.....###....#.......#'),
    R('#.....#.........................#....B..#'),
    R('###.#.#...#.#.#.#.#.#.#.#.#.#.#..###.####'),
    R('#....v....#.......#.......#.......#.....#'),
    R('#..B......#...*...#.......#.......#....B#'),
    R('#.........#.......#.......#.......#.....#'),
    R('#.......................................#'),
    R('#...................C...................#'),
    R('#.......................................#'),
    R('#..B....................................#'),
    R('#....................................B..#'),
    R('#.........*.S...B.......................#'),
    R('#.......................................#'),
    R('#######################^##X##############'),
  ],
};
