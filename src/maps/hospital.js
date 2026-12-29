// Mercy Ward
export const hospital = {
  id: 'hospital',
  name: 'Mercy Ward',
  description: "An abandoned hospital floor of patient rooms, a dark operating theatre and a morgue. Fluorescents fail overhead. Wheelchairs and gurneys litter the halls.",
  generatorHint: "The generator is behind the nurses station at the ward centre.",
  theme: {
    style: 'hospital',
    lamp: 13953232,
    ambient: 6978160,
    fog: 791568,
    fogDensity: 0.048,
    ambience: {"drone":44,"draught":240,"gain":0.045},
  },
  startYaw: 0,
  title: { row: 12, col: 2 },
  scrawls: [
    [23, 8, [1, 0], "WARD\nCLOSED"],
    [6, 12, [0, 1], "OR\nTHEATRE"],
    [4, 9, [0, 1], "MORGUE\nONLY"],
    [15, 31, [0, 1], "NURSES\nSTATION"],
    [7, 14, [0, -1], "3 FUSES"],
    [22, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[11,9,0.4],[39,15,-0.3],[23,29,0.7],[49,33,-0.5],[31,41,0.2]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 23,
      "col": 16,
      "id": "vehicle",
      "label": "Ambulance bay (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 15,
      "id": "safe-room",
      "label": "Nurses station / OR prep"
    },
    "blastDoor": {
      "row": 22,
      "col": 15,
      "id": "blast-door",
      "label": "Ward blast doors"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "Morgue corridor beacon"
      },
      {
        "row": 11,
        "col": 20,
        "id": "beacon-b",
        "label": "Ward centre beacon"
      },
      {
        "row": 16,
        "col": 15,
        "id": "beacon-c",
        "label": "Patient wing beacon"
      },
      {
        "row": 21,
        "col": 4,
        "id": "beacon-d",
        "label": "South hall beacon"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 18,
        "id": "breaker-main",
        "label": "OR power panel"
      },
      {
        "row": 17,
        "col": 2,
        "id": "breaker-aux",
        "label": "Ward lights breaker"
      }
    ],
    "anomalies": [
      {
        "row": 6,
        "col": 15,
        "id": "anomaly-1",
        "label": "Operating theatre anomaly"
      },
      {
        "row": 14,
        "col": 8,
        "id": "anomaly-2",
        "label": "Patient room anomaly"
      },
      {
        "row": 18,
        "col": 26,
        "id": "anomaly-3",
        "label": "Morgue anomaly"
      }
    ]
  },
  grid: [
    '#################################',
    '#F.H..O.H.#.......#....H..#....F#',
    '#.........#...*...#.......#.....#',
    '###.###...#####...#####...###.###',
    '#>........#...............#.....#',
    '#..H......#..###.....###..#H..O.#',
    '#.........#..#.........#..#.....#',
    '#F....v...#..#...*.P...#..#...*.#',
    '#.........#..#.........#..#.....#',
    '###.###.....###.....###....##.###',
    '#...............................#',
    '#.*.......M.....................#',
    '#...............................#',
    '####.....###.....###.....########',
    '#..H..#..#...#...#...#..#......F#',
    '#.....#..#...#...#...#..#..H....#',
    '#.....#..#...#.*.#...#..#.......#',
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
