const R = (s) => s;
export const lodge = {
  "id": "lodge",
  "name": "Kestrel Ski Lodge",
  "description": "A snowed-in mountain lodge: great room and fireplace, guest rooms upstairs, kitchen, boiler room, and an outside deck with drifting snow and a chairlift station.",
  "generatorHint": "The generator is in the boiler room behind the kitchen.",
  "theme": {
    "style": "lodge",
    "wallHeight": 8,
    "lamp": 16765072,
    "ambient": 4872296,
    "fog": 1714232,
    "fogDensity": 0.042,
    "ambience": {
      "drone": 32,
      "draught": 120,
      "gain": 0.055
    },
    "blizzard": true,
    "outdoorMuffle": 0.55
  },
  "startYaw": 0,
  "title": {
    "row": 28,
    "col": 12
  },
  "scrawls": [
    [
      17,
      13,
      [
        0,
        -1
      ],
      "KESTREL\nLODGE"
    ],
    [
      21,
      1,
      [
        -1,
        0
      ],
      "BOILER\nROOM"
    ],
    [
      21,
      6,
      [
        -1,
        0
      ],
      "GREAT\nROOM"
    ],
    [
      21,
      30,
      [
        -1,
        0
      ],
      "CHAIR\nLIFT"
    ],
    [
      21,
      35,
      [
        -1,
        0
      ],
      "3 FUSES"
    ],
    [
      26,
      1,
      [
        0,
        -1
      ],
      "HOLD\nSTILL"
    ]
  ],
  "smears": [
    [
      30,
      26,
      -0.3
    ],
    [
      50,
      18,
      0.5
    ],
    [
      22,
      40,
      -0.4
    ]
  ],
  "anchors": {
    "vehicle": {
      "row": 30,
      "col": 33,
      "id": "vehicle",
      "label": "Chairlift / snowcat (getaway)"
    },
    "safeRoom": {
      "row": 7,
      "col": 17,
      "id": "safe-room",
      "label": "Boiler safe room"
    },
    "blastDoor": {
      "row": 28,
      "col": 18,
      "id": "blast-door",
      "label": "Blast shutter"
    },
    "beacons": [
      {
        "row": 7,
        "col": 17,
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
        "row": 21,
        "col": 3,
        "id": "breaker-aux",
        "label": "Aux breaker"
      }
    ],
    "anomalies": [
      {
        "row": 7,
        "col": 17,
        "id": "anomaly-1",
        "label": "Anomaly 1"
      },
      {
        "row": 17,
        "col": 13,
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
        32,
        41
      ],
      "y": 0,
      "floor": "snow",
      "wall": "logsOut",
      "outer": "logsOut",
      "outerTop": 3.2
    },
    {
      "at": [
        8,
        13,
        20,
        29
      ],
      "y": 0,
      "top": 8,
      "floor": "planks",
      "wall": "logs",
      "ceiling": "rafters"
    },
    {
      "at": [
        1,
        13,
        6,
        29
      ],
      "y": 3,
      "top": 8,
      "floor": "carpet",
      "wall": "plaster",
      "ceiling": "planks",
      "skirt": "logs"
    },
    {
      "at": [
        6,
        13,
        7,
        29
      ],
      "y": 0,
      "top": 3,
      "floor": "planks",
      "wall": "logs",
      "ceiling": "planks"
    },
    {
      "at": [
        1,
        31,
        6,
        41
      ],
      "y": 0,
      "top": 6,
      "floor": "lino",
      "wall": "kitchenTile",
      "ceiling": "planks"
    },
    {
      "at": [
        1,
        1,
        9,
        11
      ],
      "y": 0,
      "top": 6,
      "floor": "planks",
      "wall": "logs",
      "ceiling": "planks"
    },
    {
      "at": [
        11,
        1,
        20,
        11
      ],
      "y": 0,
      "top": 6,
      "floor": "planks",
      "wall": "logs",
      "ceiling": "planks"
    },
    {
      "at": [
        22,
        8,
        24,
        34
      ],
      "y": 0,
      "floor": "snow",
      "wall": "logsOut",
      "outer": "logsOut",
      "outerTop": 2.8
    },
    {
      "at": [
        25,
        1,
        31,
        41
      ],
      "y": -0.8,
      "floor": "snow",
      "wall": "logsOut",
      "outer": "logsOut",
      "outerTop": 2.8
    }
  ],
  "ramps": [
    {
      "at": [
        7,
        13,
        10,
        13
      ],
      "axis": "row",
      "from": 3,
      "to": 0
    },
    {
      "at": [
        7,
        29,
        10,
        29
      ],
      "axis": "row",
      "from": 3,
      "to": 0
    },
    {
      "at": [
        25,
        20,
        25,
        22
      ],
      "axis": "col",
      "from": 0,
      "to": -0.8
    }
  ],
  "grid": [
    "###########################################",
    "#####%####H#########################%%%%###",
    "###########################################",
    "###########################################",
    "###########################################",
    "###########################################",
    "################---------------############",
    "################|............M|############",
    "####C###########|B.....*......|############",
    "################|......=......|############",
    "################|B.....=......|############",
    "################|......=......|############",
    "##%%%%#%%%######|......%......|############",
    "################|......=......|############",
    "################|..............|###########",
    "########===#####|......==.==...|###########",
    "#############====.............|############",
    "##%%%%#######.O.=...*....=....|############",
    "########==###...=........=....|############",
    "###########C#.................|############",
    "####vv#######=======+++=======#############",
    "#.T.....|................=........|...T####",
    "#.......|..=..=.............=..=..|....T###",
    "#..T....|.......B.................|...T####",
    "#.......------------///------------...T####",
    "#.T...................................T####",
    "#...........O...........==..T.........T####",
    "#....%%......T....#F.*................T####",
    "#.........T...........P.........^#^##F..T##",
    "#.............%......S...............###TT#",
    "#.T..........................^#F^F#F##CTT##",
    "#........T.....T.............T........T####",
    "#TTTTTTTTTTTTTTTTTTT^X#TTTTTTTTTTTTTTTTTT##"
  ]
};
