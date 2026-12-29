const R = (s) => s;
export const subway = {
  "id": "subway",
  "name": "Line 4 Subway",
  "description": "A flooded-dark subway station: platforms, a stalled train you can walk through, maintenance tunnels and a ticket hall.",
  "generatorHint": "The generator is in the maintenance bay beside the stalled train.",
  "theme": {
    "style": "subway",
    "wallHeight": 6.4,
    "lamp": 10137800,
    "ambient": 3820120,
    "fog": 792612,
    "fogDensity": 0.038,
    "ambience": {
      "drone": 48,
      "draught": 280,
      "gain": 0.048
    },
    "floodedTrack": true
  },
  "startYaw": 0,
  "title": {
    "row": 14,
    "col": 8
  },
  "scrawls": [
    [
      1,
      2,
      [
        -1,
        0
      ],
      "LINE 4\nCLOSED"
    ],
    [
      1,
      7,
      [
        -1,
        0
      ],
      "MAINT\nBAY"
    ],
    [
      1,
      20,
      [
        -1,
        0
      ],
      "TRAIN\nSTALLED"
    ],
    [
      1,
      25,
      [
        -1,
        0
      ],
      "TICKET\nHALL"
    ],
    [
      1,
      37,
      [
        -1,
        0
      ],
      "3 FUSES"
    ],
    [
      1,
      42,
      [
        -1,
        0
      ],
      "HOLD\nSTILL"
    ]
  ],
  "smears": [
    [
      24,
      18,
      0.3
    ],
    [
      44,
      28,
      -0.5
    ],
    [
      18,
      60,
      0.4
    ]
  ],
  "anchors": {
    "vehicle": {
      "row": 9,
      "col": 22,
      "id": "vehicle",
      "label": "Stalled train car (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 16,
      "id": "safe-room",
      "label": "Safe room"
    },
    "blastDoor": {
      "row": 26,
      "col": 18,
      "id": "blast-door",
      "label": "Blast shutter"
    },
    "beacons": [
      {
        "row": 4,
        "col": 3,
        "id": "beacon-a",
        "label": "Beacon A"
      },
      {
        "row": 11,
        "col": 25,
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
        "col": 4,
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
        "row": 20,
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
        16,
        43
      ],
      "y": 0,
      "top": 6.4,
      "floor": "tunnel",
      "wall": "tunnel",
      "ceiling": "blockwork",
      "outer": "tunnel",
      "outerTop": 3.2
    },
    {
      "at": [
        5,
        7,
        16,
        37
      ],
      "y": 1,
      "top": 5.5,
      "floor": "platform",
      "wall": "platformEdge",
      "ceiling": "carCeiling"
    },
    {
      "at": [
        8,
        11,
        10,
        33
      ],
      "y": 0,
      "top": 3.2,
      "floor": "ballast",
      "wall": "tunnel",
      "ceiling": "carCeiling"
    },
    {
      "at": [
        8,
        12,
        10,
        32
      ],
      "y": 1,
      "top": 3.2,
      "floor": "carFloor",
      "wall": "carCeiling",
      "ceiling": "carCeiling"
    },
    {
      "at": [
        22,
        8,
        26,
        36
      ],
      "y": 3,
      "top": 6.4,
      "floor": "vault",
      "wall": "stationTile",
      "ceiling": "blockwork"
    },
    {
      "at": [
        27,
        21,
        30,
        23
      ],
      "y": 5,
      "floor": "platform",
      "wall": "stationTile",
      "outer": "stationTile",
      "outerTop": 3.2
    }
  ],
  "ramps": [
    {
      "at": [
        4,
        13,
        7,
        13
      ],
      "axis": "row",
      "from": 1,
      "to": 0
    },
    {
      "at": [
        4,
        31,
        7,
        31
      ],
      "axis": "row",
      "from": 1,
      "to": 0
    },
    {
      "at": [
        18,
        13,
        21,
        14
      ],
      "axis": "row",
      "from": 1,
      "to": 3
    },
    {
      "at": [
        18,
        30,
        21,
        31
      ],
      "axis": "row",
      "from": 1,
      "to": 3
    },
    {
      "at": [
        27,
        21,
        30,
        23
      ],
      "axis": "row",
      "from": 3,
      "to": 5
    }
  ],
  "grid": [
    "#############################################",
    "#F.%%...C###########.......F#########..%.%.F#",
    "#........+.........+..*.P...+.......+.......#",
    "#.....O..####.######C.......####.####.B....C#",
    "###/#########+#########+#v######+########/###",
    "###/###F.......=....=........=......C..######",
    "###/###...%...*..%....M.....%..*...%..#######",
    "###/###.....O........................###/####",
    "#..........%==+===+=======+===+==%..........#",
    "#..........%,,,,B,,,,,*,,,,,O,,,,%..........#",
    "#..........%==+===+=======+===+==%..........#",
    "###.###.%...%...%...%...%...%...%...%.###.###",
    "#.........................................B.#",
    "#...........................................#",
    "#######.................O.............#######",
    "#######....%..*...%........%..*...%...#######",
    "#######..B.......=..=.....=..........F#######",
    "########,####,,#######^#######,,#############",
    "########/####//###############//#############",
    "########/####//###############//#############",
    "#F.==.##/####//###############//#############",
    "#.....##/####//###############//#############",
    "#..*..##....................O........########",
    "#=....##==+========+=+=+=+========+==########",
    "#.....++...........*..........==.....########",
    "#...B.##....%%........S.......==.....########",
    "#C....##F.......=..........=.....O..F########",
    "##############^######///#####################",
    "#####################///#####################",
    "#####################///#####################",
    "#####################///#####################",
    "######################X######################"
  ]
};
