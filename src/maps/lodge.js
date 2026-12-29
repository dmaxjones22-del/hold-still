// Kestrel Ski Lodge
const R = (s) => s; // 41-wide rows — keep every line the same length
export const lodge = {
  id: 'lodge',
  name: 'Kestrel Ski Lodge',
  description: "A snowed-in mountain lodge at night: great room and fireplace, guest rooms upstairs, kitchen, boiler room, and an outside deck with drifting snow and a chairlift station. The blizzard muffles sound outdoors.",
  generatorHint: "The generator is in the boiler room behind the kitchen.",
  theme: {
    style: 'lodge',
    wallHeight: 5.5,
    lamp: 16765072,
    ambient: 4872296,
    fog: 1713200,
    fogDensity: 0.08,
    ambience: {"drone":32,"draught":120,"gain":0.055},
    blizzard: true,
    outdoorMuffle: 0.55,
  },
  startYaw: 0,
  title: { row: 12, col: 2 },
  scrawls: [
    [29, 8, [1, 0], "KESTREL\nLODGE"],
    [7, 12, [0, 1], "BOILER\nROOM"],
    [5, 12, [0, 1], "GREAT\nROOM"],
    [14, 33, [0, -1], "CHAIR\nLIFT"],
    [8, 14, [1, 0], "3 FUSES"],
    [28, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[11,13,-0.3],[39,21,0.5],[25,35,-0.6],[49,43,0.2],[31,49,-0.4],[58,52,0.3]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 28,
      "col": 20,
      "id": "vehicle",
      "label": "Chairlift station / snowcat (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 16,
      "id": "safe-room",
      "label": "Boiler / staff safe room"
    },
    "blastDoor": {
      "row": 28,
      "col": 18,
      "id": "blast-door",
      "label": "Main lodge blast shutters"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "Great room beacon"
      },
      {
        "row": 11,
        "col": 24,
        "id": "beacon-b",
        "label": "Deck beacon"
      },
      {
        "row": 16,
        "col": 18,
        "id": "beacon-c",
        "label": "Upstairs hall beacon"
      },
      {
        "row": 21,
        "col": 4,
        "id": "beacon-d",
        "label": "Kitchen beacon"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 20,
        "id": "breaker-main",
        "label": "Boiler electrical panel"
      },
      {
        "row": 18,
        "col": 2,
        "id": "breaker-aux",
        "label": "Lodge lights breaker"
      }
    ],
    "anomalies": [
      {
        "row": 5,
        "col": 16,
        "id": "anomaly-1",
        "label": "Fireplace anomaly"
      },
      {
        "row": 15,
        "col": 8,
        "id": "anomaly-2",
        "label": "Guest room anomaly"
      },
      {
        "row": 21,
        "col": 30,
        "id": "anomaly-3",
        "label": "Chairlift anomaly"
      }
    ]
  },
  grid: [
    R('#########################################'),
    R('#F.H..O...#.......#.......#.......#....F#'),
    R('#.....C...#...*...#.......#.......#.....#'),
    R('###.###...#####...#####...#####...###.###'),
    R('#>........#.......................#.....#'),
    R('#..C......#..###.....###.....###..#C..O.#'),
    R('#.........#..#.........#.........#.#....#'),
    R('#F....v...#..#...*.P...#...*.....#.#..*.#'),
    R('#.........#..#.........#.........#.#....#'),
    R('###.###.....###.....###.....###....##.###'),
    R('#.......................................#'),
    R('#.*.......M.............................#'),
    R('#.......................................#'),
    R('####.....###.....###.....###.....########'),
    R('#..H..#..#...#...#...#...#...#..#......F#'),
    R('#.....#..#...#...#...#...#...#..#..C....#'),
    R('#.....#..#...#.*.#...#.*.#...#..#.......#'),
    R('#F....#..###.....###.....###....#.......#'),
    R('#.....#.........................#....B..#'),
    R('###.###...#####...#####...#####..###.####'),
    R('#....v....#.......#.......#.......#.....#'),
    R('#..B......#...*...#.......#.......#....B#'),
    R('#.........#.......#.......#.......#.....#'),
    R('#.......................................#'),
    R('#...................C...................#'),
    R('#.......................................#'),
    R('#..B..............H.....................#'),
    R('#....................................B..#'),
    R('#.........*.S...B.......................#'),
    R('#.......................................#'),
    R('#######################^##X##############'),
  ],
};
