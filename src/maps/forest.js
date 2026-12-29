// Blackpine Woods
export const forest = {
  id: 'forest',
  name: 'Blackpine Woods',
  description: "A night forest of dense pines and fog. Tree lines and fallen logs form the walls. Hide in hollow logs, a tent, or the ranger cabin closet.",
  generatorHint: "The generator sits by the ranger cabin, humming under the trees.",
  theme: {
    style: 'forest',
    outdoor: true,
    lamp: 11060440,
    ambient: 4487264,
    fog: 2373696,
    fogDensity: 0.045,
    ambience: {"drone":38,"draught":180,"gain":0.05},
    outdoorMuffle: 0.4,
  },
  startYaw: 0,
  title: { row: 12, col: 2 },
  scrawls: [
    [23, 8, [1, 0], "STAY ON\nTHE PATH"],
    [6, 12, [0, 1], "RANGER\nCABIN"],
    [4, 9, [0, 1], "BRIDGE\nOUT"],
    [15, 31, [0, 1], "TOWER\nAHEAD"],
    [7, 14, [0, -1], "3 FUSES"],
    [22, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[7,9,-0.5],[45,11,0.3],[21,25,0.8],[55,35,-0.4],[33,43,0.1]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 23,
      "col": 16,
      "id": "vehicle",
      "label": "Service truck at trailhead (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 15,
      "id": "safe-room",
      "label": "Ranger cabin safe room"
    },
    "blastDoor": {
      "row": 22,
      "col": 15,
      "id": "blast-door",
      "label": "Trail gate / blast shutters"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "Campsite beacon"
      },
      {
        "row": 11,
        "col": 20,
        "id": "beacon-b",
        "label": "Central clearing beacon"
      },
      {
        "row": 16,
        "col": 15,
        "id": "beacon-c",
        "label": "Tower path beacon"
      },
      {
        "row": 21,
        "col": 4,
        "id": "beacon-d",
        "label": "South trail beacon"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 18,
        "id": "breaker-main",
        "label": "Cabin generator panel"
      },
      {
        "row": 17,
        "col": 2,
        "id": "breaker-aux",
        "label": "Radio tower breaker"
      }
    ],
    "anomalies": [
      {
        "row": 6,
        "col": 15,
        "id": "anomaly-1",
        "label": "Cabin clearing anomaly"
      },
      {
        "row": 14,
        "col": 8,
        "id": "anomaly-2",
        "label": "Thicket anomaly"
      },
      {
        "row": 18,
        "col": 26,
        "id": "anomaly-3",
        "label": "Creek bank anomaly"
      }
    ]
  },
  grid: [
    '#################################',
    '#F....O...##......#......##....F#',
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
    '#.....#..#...#...#...#..#......F#',
    '#.C...#..#...#...#...#..#..C....#',
    '#.....#..#...#.*.#...#..#.......#',
    '#F....#..###.....###....#.......#',
    '#.....#.................#....B..#',
    '###.###...#####...#####..###.####',
    '#.........#.......#.......#.....#',
    '#..B......#...*...#.......#....B#',
    '#.........#.......#.......#.....#',
    '#.........*.S...B...............#',
    '####################^##X#########',
  ],
};
