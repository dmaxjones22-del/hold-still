const R = (s) => s;
export const forest = {
  "id": "forest",
  "name": "Blackpine Woods",
  "description": "A night forest of dense pines and fog. Tree lines form the walls. Hide in a tent, the ranger cabin, or hollow logs.",
  "generatorHint": "The generator sits by the ranger cabin, humming under the trees.",
  "theme": {
    "style": "forest",
    "outdoor": true,
    "lamp": 11060440,
    "ambient": 4487264,
    "fog": 1386552,
    "fogDensity": 0.026,
    "ambience": {
      "drone": 38,
      "draught": 180,
      "gain": 0.05
    },
    "outdoorMuffle": 0.4
  },
  "startYaw": 0,
  "title": {
    "row": 18,
    "col": 12
  },
  "scrawls": [
    [
      7,
      17,
      [
        1,
        0
      ],
      "STAY ON\nTHE PATH"
    ],
    [
      7,
      22,
      [
        1,
        0
      ],
      "RANGER\nCABIN"
    ],
    [
      11,
      35,
      [
        1,
        0
      ],
      "BRIDGE\nOUT"
    ],
    [
      12,
      16,
      [
        0,
        1
      ],
      "TOWER\nAHEAD"
    ],
    [
      12,
      24,
      [
        0,
        1
      ],
      "3 FUSES"
    ],
    [
      23,
      5,
      [
        1,
        0
      ],
      "HOLD\nSTILL"
    ]
  ],
  "smears": [
    [
      18,
      24,
      -0.5
    ],
    [
      42,
      62,
      0.3
    ],
    [
      8,
      14,
      0.6
    ]
  ],
  "anchors": {
    "vehicle": {
      "row": 30,
      "col": 24,
      "id": "vehicle",
      "label": "Service truck (getaway)"
    },
    "safeRoom": {
      "row": 11,
      "col": 20,
      "id": "safe-room",
      "label": "Ranger cabin safe room"
    },
    "blastDoor": {
      "row": 34,
      "col": 21,
      "id": "blast-door",
      "label": "Trail gate"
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
        "col": 3,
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
        "col": 29,
        "id": "anomaly-3",
        "label": "Anomaly 3"
      }
    ]
  },
  "zones": [
    {
      "at": [
        0,
        0,
        35,
        44
      ],
      "y": 0,
      "floor": "needles",
      "wall": "mud",
      "outer": "mud",
      "outerTop": 2.8
    },
    {
      "at": [
        4,
        3,
        11,
        11
      ],
      "y": 0,
      "floor": "meadow",
      "wall": "mud",
      "outer": "mud",
      "outerTop": 2.8
    },
    {
      "at": [
        3,
        34,
        14,
        42
      ],
      "y": 0,
      "floor": "meadow",
      "wall": "mud",
      "outer": "mud",
      "outerTop": 2.8
    },
    {
      "at": [
        1,
        29,
        34,
        31
      ],
      "y": -0.6,
      "floor": "creekBed",
      "wall": "mud",
      "outer": "mud",
      "outerTop": 2.8
    },
    {
      "at": [
        8,
        17,
        14,
        25
      ],
      "y": 0,
      "top": 5,
      "floor": "planks",
      "wall": "logs",
      "ceiling": "planks"
    },
    {
      "at": [
        4,
        38,
        6,
        40
      ],
      "y": 5,
      "floor": "planks",
      "wall": "logs",
      "outer": "logsOut",
      "outerTop": 2.8
    }
  ],
  "ramps": [
    {
      "at": [
        7,
        39,
        11,
        39
      ],
      "axis": "row",
      "from": 5,
      "to": 0
    }
  ],
  "grid": [
    "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
    "TTTTTTTTTTTTTTTTTTTTTTTTTTTT....TTTTTTTTTTTTT",
    "TTTTTTTTTTTTTTTTTTTTTTTTTTTT....TTTTTTTTTTTTT",
    "TTTTTTTTTTTTTTTTTTTTTTTTTTTT....TT...----,,.T",
    "TTT...........TTTTTTTTTTTTTT..TT,,TT..T|...|T",
    "TTT..%......TTT...T............,,T...|.B.|,.T",
    "TTT.%..=.TB.TTT............T...,,T...|...|.TT",
    "TTT.O.........C.T............TT,,T...../--,.T",
    "TTT..=.=.=.......##v######.....,,.....|/|..TT",
    "TTT.....*.%.TTT..#=.=F#.H#.O.=.,,..T..|/|..TT",
    "TTT...=..%.TTT..<.....B.....TT,,T....|./|..TT",
    "TTT.........TTT.T#..*....+...T,,TT....|./|..T",
    "TTT..TT..TTTTTT..#=.P.>..#...T,,TT.#F.*.T..TT",
    "TTT..TT..TTTTTT..#C...#F=#.T.,,TTT.#.....T.TT",
    "TTT..TT..TTT..T..#=#+##=##...,,TTT.........TT",
    "TTT..TT..TTT..T..............,,TTTTTT..TTTTTT",
    "TTT..TT..TTT..T...........T..T,,TTTTT..TTTTTT",
    "TTT.......=...................,,..........TTT",
    "TTT...........*............*..,,.O........TTT",
    "TTTTT=.TTTTTTTTTTT.......TTTT,,TTTTT..TTTTTTT",
    "TTTTT..TTTTTTTTTTT....=..TTT,,TTTTTT..TTTTTTT",
    "TTTTT..TTTTTTTTTTT.T.M...TTT,,TTTTTT..TTTTTTT",
    "TTT..........TTTTTT.....T.TT,,TTT..........TT",
    "TTT......T...TTTTTT.........,,.............TT",
    "TTT..#>......TTTTTT.........,,O......##^T..TT",
    "TTT..#v....T.TTTTTTTT..TTTTTT,,TT....v##...TT",
    "TTT..F..........TTTTT..TTTTTT,,TT...=.F....TT",
    "TTT...*.=........TTTT..TTTTTTT,,T.....*..C.TT",
    "TTT..T....B..TT..TTTT..TTTTTTT,,T.T...B....TT",
    "TTT..........TT.............TT,,T..........TT",
    "TTTTT..TTTTTTT...T..*..%.T....,,....TTTTTTTTT",
    "TTTTT..TTTTTTT.........%......,,.=..TTTTTTTTT",
    "TTTTT................S.F#..TTT,,TTTTTTTTTTTTT",
    "TTTTT......O......=.....<..TTT,,TTTTTTTTTTTTT",
    "TTTTTTTTTTTTTTTTTTTTT.TTTTTTTTT,,TTTTTTTTTTTT",
    "TTTTTTTTTTTTTTTTTTTT#X#TTTTTTTTTTTTTTTTTTTTTT"
  ]
};
