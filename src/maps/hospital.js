const R = (s) => s;
export const hospital = {
  "id": "hospital",
  "name": "Mercy Ward",
  "description": "An abandoned hospital floor of patient rooms, a dark operating theatre and a morgue. Fluorescents fail overhead.",
  "generatorHint": "The generator is behind the nurses station at the ward centre.",
  "theme": {
    "style": "hospital",
    "wallHeight": 6,
    "lamp": 13953232,
    "ambient": 6978160,
    "fog": 1320992,
    "fogDensity": 0.034,
    "ambience": {
      "drone": 44,
      "draught": 240,
      "gain": 0.045
    }
  },
  "startYaw": 0,
  "title": {
    "row": 18,
    "col": 2
  },
  "scrawls": [
    [
      1,
      3,
      [
        -1,
        0
      ],
      "WARD\nCLOSED"
    ],
    [
      1,
      9,
      [
        -1,
        0
      ],
      "OR\nTHEATRE"
    ],
    [
      1,
      16,
      [
        -1,
        0
      ],
      "MORGUE\nONLY"
    ],
    [
      1,
      22,
      [
        -1,
        0
      ],
      "NURSES\nSTATION"
    ],
    [
      1,
      27,
      [
        -1,
        0
      ],
      "3 FUSES"
    ],
    [
      1,
      32,
      [
        -1,
        0
      ],
      "HOLD\nSTILL"
    ]
  ],
  "smears": [
    [
      20,
      8,
      0.4
    ],
    [
      40,
      30,
      -0.3
    ],
    [
      12,
      52,
      0.5
    ]
  ],
  "anchors": {
    "vehicle": {
      "row": 26,
      "col": 16,
      "id": "vehicle",
      "label": "Ambulance bay (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 16,
      "id": "safe-room",
      "label": "Safe room"
    },
    "blastDoor": {
      "row": 27,
      "col": 18,
      "id": "blast-door",
      "label": "Blast shutter"
    },
    "beacons": [
      {
        "row": 4,
        "col": 4,
        "id": "beacon-a",
        "label": "Beacon A"
      },
      {
        "row": 11,
        "col": 24,
        "id": "beacon-b",
        "label": "Beacon B"
      },
      {
        "row": 16,
        "col": 18,
        "id": "beacon-c",
        "label": "Beacon C"
      },
      {
        "row": 21,
        "col": 5,
        "id": "beacon-d",
        "label": "Beacon D"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 20,
        "id": "breaker-main",
        "label": "Main breaker"
      },
      {
        "row": 18,
        "col": 2,
        "id": "breaker-aux",
        "label": "Aux breaker"
      }
    ],
    "anomalies": [
      {
        "row": 5,
        "col": 16,
        "id": "anomaly-1",
        "label": "Anomaly 1"
      },
      {
        "row": 15,
        "col": 8,
        "id": "anomaly-2",
        "label": "Anomaly 2"
      },
      {
        "row": 21,
        "col": 30,
        "id": "anomaly-3",
        "label": "Anomaly 3"
      }
    ]
  },
  "zones": [
    {
      "at": [
        1,
        1,
        26,
        35
      ],
      "y": 0,
      "top": 6,
      "floor": "vinyl",
      "wall": "wardWall",
      "ceiling": "blockwork",
      "outer": "wardWall",
      "outerTop": 3.2
    },
    {
      "at": [
        1,
        1,
        5,
        9
      ],
      "y": 0,
      "top": 6,
      "floor": "vinyl",
      "wall": "theatreTile",
      "ceiling": "blockwork"
    },
    {
      "at": [
        1,
        25,
        5,
        35
      ],
      "y": 0,
      "top": 5.5,
      "floor": "morgueFloor",
      "wall": "morgueTile",
      "ceiling": "blockwork"
    }
  ],
  "grid": [
    "#####################################",
    "#F=.....=.#..==#.H.H.H.H#..........F#",
    "#.........#....#........#...........#",
    "#...=.*...+....#........#...=.*.=...#",
    "#.........#...B#..O.....#...........#",
    "#.......=.#....#......C.#=........B.#",
    "####++######+######++#########++#####",
    "#...................................#",
    "#.B...............*...M.............#",
    "#####+#####..###########..###.###+###",
    "#.H.H..H.H#..#.........#..#..H.#..H##",
    "#.........#..+....P.O..+..+....#...##",
    "#....*..O.#..#F.......C#..#....#B..##",
    "#.=======.+..###########..###########",
    "#.H.H.H.H.#..#.........#..#..H.#..H##",
    "#.........#..#.........#..+....#...##",
    "#F........#..>..*=.=...#..#....#..F##",
    "#####+#####..#.=======.#..#######+###",
    "#.....*.....................*.......#",
    "#..............O....................#",
    "#######+######.........#######++#####",
    "#.H.H.....#.............==#.........#",
    "#.........#====...........#.........#",
    "#.........#...=...===..=..#.........#",
    "#..=......+...=..*........+.O.......#",
    "#..H......#.......===..=..#####+#####",
    "#.....B...#.....S.....O...#####,#####",
    "#F......C.#=.............F#####,#####",
    "##################X##################"
  ]
};
