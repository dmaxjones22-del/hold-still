const R = (s) => s;
export const farm = {
  "id": "farm",
  "name": "Harrow Farm",
  "description": "A dusk farmstead: farmhouse, hayloft barn, corn edge, silo and a dirt cellar. The fields close in after dark.",
  "generatorHint": "The generator is in the barn, under the hayloft stairs.",
  "theme": {
    "style": "farm",
    "outdoor": true,
    "lamp": 16764023,
    "ambient": 4864040,
    "fog": 1709088,
    "fogDensity": 0.048,
    "ambience": {
      "drone": 36,
      "draught": 140,
      "gain": 0.05
    },
    "outdoorMuffle": 0.35
  },
  "startYaw": 0,
  "title": {
    "row": 14,
    "col": 12
  },
  "scrawls": [
    [
      1,
      27,
      [
        1,
        0
      ],
      "KEEP OUT\nHARROW"
    ],
    [
      1,
      33,
      [
        1,
        0
      ],
      "BARN\nLOFT"
    ],
    [
      1,
      38,
      [
        1,
        0
      ],
      "CELLAR\nDOWN"
    ],
    [
      1,
      43,
      [
        1,
        0
      ],
      "SILO\nEMPTY"
    ],
    [
      2,
      17,
      [
        0,
        -1
      ],
      "3 FUSES"
    ],
    [
      3,
      3,
      [
        -1,
        0
      ],
      "HOLD\nSTILL"
    ]
  ],
  "smears": [
    [
      16,
      12,
      -0.4
    ],
    [
      48,
      44,
      0.6
    ],
    [
      24,
      70,
      -0.2
    ]
  ],
  "anchors": {
    "vehicle": {
      "row": 11,
      "col": 22,
      "id": "vehicle",
      "label": "Tractor (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 17,
      "id": "safe-room",
      "label": "Safe room"
    },
    "blastDoor": {
      "row": 28,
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
        "row": 22,
        "col": 4,
        "id": "beacon-d",
        "label": "Beacon D"
      }
    ],
    "breakers": [
      {
        "row": 7,
        "col": 21,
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
        "col": 17,
        "id": "anomaly-1",
        "label": "Anomaly 1"
      },
      {
        "row": 16,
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
        0,
        0,
        33,
        46
      ],
      "y": 0,
      "floor": "grass",
      "wall": "siding",
      "outer": "siding",
      "outerTop": 2.4
    },
    {
      "at": [
        2,
        2,
        12,
        16
      ],
      "y": 0,
      "top": 5,
      "floor": "planks",
      "wall": "siding",
      "ceiling": "planks"
    },
    {
      "at": [
        3,
        10,
        6,
        13
      ],
      "y": -2.6,
      "top": -0.3,
      "floor": "earth",
      "wall": "earth",
      "ceiling": "earth"
    },
    {
      "at": [
        2,
        27,
        13,
        42
      ],
      "y": 0,
      "top": 6,
      "floor": "straw",
      "wall": "barnRed",
      "ceiling": "barnBoards"
    },
    {
      "at": [
        3,
        38,
        12,
        41
      ],
      "y": 3,
      "top": 6,
      "floor": "straw",
      "wall": "barnBoards",
      "ceiling": "barnBoards",
      "skirt": "barnRed"
    },
    {
      "at": [
        16,
        2,
        32,
        18
      ],
      "y": 0,
      "floor": "soil",
      "wall": "siding",
      "outer": "siding",
      "outerTop": 2.4
    }
  ],
  "ramps": [
    {
      "at": [
        4,
        15,
        7,
        15
      ],
      "axis": "row",
      "from": 0,
      "to": -2.6
    },
    {
      "at": [
        3,
        33,
        6,
        36
      ],
      "axis": "col",
      "from": 3,
      "to": 0
    }
  ],
  "grid": [
    "|---------------------------------------------|",
    "|TTTTTTTTTTTTTTTTT......B...................T.|",
    "|T###############..T.......#####.###########..|",
    "|T#.H..H.#%..F+,#......%%..#..|T|TTTTTTTTT#...|",
    "|T>......#..O.#/#......%%..#..|T|----|TTTT#...|",
    "|T#..B...#.*.F#/#..........#.M|T|..P.|TTTT#...|",
    "|T#.....%#%%..#/#..........#-..-.....|TT==#...|",
    "|T###+#########/#...=......+.........|TTTT#...|",
    "|T#=...==#====..#..........+...*..C.|TTTT#F..||",
    "|T#......+......#..........#-..-.....|TTTT#..T|",
    "|T#..=.*.#..=.*.+.....%%...#..|..|...|TTT##...|",
    "|T#F.....#......#..........#..|..|..=|TTTT#..C|",
    "|T##=#+#=##^#=###.T........#F.|..B..=|T==T#...|",
    "|T......................%%.##^####+########...|",
    "|..O................*.......................C.|",
    "|-----..------------...-------------..--------|",
    "|..................|....|.........*...........|",
    "|.%%%.%%%%%%%.%%%%%|....|....................||",
    "|...............O..|.........................||",
    "|.%%%%%%%.%%%%%%%.%|....|....................||",
    "|......................|.....................||",
    "|.%.%%%%%%%%.%%%%%%|....|....................||",
    "|.........B........|....|.....................|",
    "|.%%%%%.%%%%%%%.%%%|....|..........=.........||",
    "|..................|....|.....................|",
    "|.%%.%%%%%.%%%%%%%%|=........................||",
    "|.....................*.|.....................|",
    "|.%%%%%%.%%%%%%%.%%|....|..C..................|",
    "|..................|....|........B...........||",
    "|.%%%%.%%%%%%.%%%%%|..S.|....................||",
    "|..................|....|.....................|",
    "|..................|..........................|",
    "|.......................|.....................|",
    "|--------------------#X#----------------------|"
  ]
};
