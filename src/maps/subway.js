// Line 4 Subway
export const subway = {
  id: 'subway',
  name: 'Line 4 Subway',
  description: "A flooded-dark subway station: platforms, a stalled train you can walk through, maintenance tunnels and a ticket hall. Tight tunnels open onto wide platforms under flickering signs.",
  generatorHint: "The generator is in the maintenance bay beside the stalled train.",
  theme: {
    style: 'subway',
    lamp: 10137800,
    ambient: 3820120,
    fog: 528408,
    fogDensity: 0.07,
    ambience: {"drone":48,"draught":280,"gain":0.048},
    floodedTrack: true,
  },
  startYaw: 0,
  title: { row: 12, col: 2 },
  scrawls: [
    [23, 8, [1, 0], "LINE 4\nCLOSED"],
    [6, 12, [0, 1], "MAINT\nBAY"],
    [4, 9, [0, 1], "TRAIN\nSTALLED"],
    [15, 31, [0, 1], "TICKET\nHALL"],
    [7, 14, [0, -1], "3 FUSES"],
    [22, 1, [0, -1], "HOLD\nSTILL"],
  ],
  smears: [[15,11,0.3],[41,19,-0.5],[27,33,0.6],[51,41,-0.2],[33,47,0.4]],
  // Named spots for upcoming modes (dawn/getaway/evidence/beacons/supply/lockdown).
  anchors: {
    "vehicle": {
      "row": 23,
      "col": 16,
      "id": "vehicle",
      "label": "Stalled train car (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 15,
      "id": "safe-room",
      "label": "Ticket booth / staff room"
    },
    "blastDoor": {
      "row": 22,
      "col": 15,
      "id": "blast-door",
      "label": "Platform blast shutter at exit"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "North platform beacon"
      },
      {
        "row": 11,
        "col": 20,
        "id": "beacon-b",
        "label": "Central concourse beacon"
      },
      {
        "row": 16,
        "col": 15,
        "id": "beacon-c",
        "label": "Maintenance tunnel beacon"
      },
      {
        "row": 21,
        "col": 4,
        "id": "beacon-d",
        "label": "South platform beacon"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 18,
        "id": "breaker-main",
        "label": "Track power breaker"
      },
      {
        "row": 17,
        "col": 2,
        "id": "breaker-aux",
        "label": "Ticket hall lights breaker"
      }
    ],
    "anomalies": [
      {
        "row": 6,
        "col": 15,
        "id": "anomaly-1",
        "label": "Flooded track anomaly"
      },
      {
        "row": 14,
        "col": 8,
        "id": "anomaly-2",
        "label": "Tunnel bend anomaly"
      },
      {
        "row": 18,
        "col": 26,
        "id": "anomaly-3",
        "label": "Signage cluster anomaly"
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
    '#.....#..#...#...#...#..#......F#',
    '#.C...#..#...#...#...#..#..C....#',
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
