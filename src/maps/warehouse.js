const R = (s) => s;
export const warehouse = {
  "id": "warehouse",
  "name": "Dock 9 Warehouse",
  "description": "A huge industrial warehouse of tall shelving aisles, forklifts and a loading dock. Cold storage hums at the back. Hide in crates or the break-room lockers.",
  "generatorHint": "The generator is in the power room on the mezzanine office wing.",
  "theme": {
    "style": "warehouse",
    "wallHeight": 8,
    "lamp": 16755268,
    "ambient": 5914672,
    "fog": 1708552,
    "fogDensity": 0.028,
    "ambience": {
      "drone": 52,
      "draught": 320,
      "gain": 0.04
    }
  },
  "startYaw": 0,
  "title": {
    "row": 15,
    "col": 2
  },
  "scrawls": [
    [
      1,
      2,
      [
        -1,
        0
      ],
      "LOADING\nDOCK 9"
    ],
    [
      1,
      8,
      [
        -1,
        0
      ],
      "BREAK\nROOM"
    ],
    [
      1,
      13,
      [
        -1,
        0
      ],
      "COLD\nSTORAGE"
    ],
    [
      1,
      18,
      [
        -1,
        0
      ],
      "AISLE\nB"
    ],
    [
      1,
      23,
      [
        -1,
        0
      ],
      "3 FUSES"
    ],
    [
      1,
      28,
      [
        -1,
        0
      ],
      "HOLD\nSTILL"
    ]
  ],
  "smears": [
    [
      26,
      18,
      0.3
    ],
    [
      44,
      40,
      -0.5
    ],
    [
      12,
      8,
      0.4
    ],
    [
      58,
      28,
      0.2
    ],
    [
      8,
      52,
      -0.3
    ]
  ],
  "anchors": {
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
        "col": 23,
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
        24,
        30
      ],
      "y": 0,
      "top": 8,
      "floor": "slab",
      "wall": "cladding",
      "ceiling": "blockwork",
      "outer": "claddingOut",
      "outerTop": 3.2,
      "lamp": 5.5
    },
    {
      "at": [
        1,
        31,
        8,
        39
      ],
      "y": 3,
      "top": 8,
      "floor": "carpet",
      "wall": "officeWall",
      "ceiling": "blockwork",
      "skirt": "cladding"
    },
    {
      "at": [
        9,
        31,
        12,
        39
      ],
      "y": 0,
      "top": 8,
      "floor": "acoustic",
      "wall": "freezer",
      "ceiling": "blockwork",
      "skirt": "cladding"
    },
    {
      "at": [
        25,
        1,
        30,
        39
      ],
      "y": 0,
      "floor": "asphalt",
      "wall": "claddingOut",
      "outer": "claddingOut",
      "outerTop": 3.2
    }
  ],
  "ramps": [
    {
      "at": [
        9,
        32,
        12,
        32
      ],
      "axis": "row",
      "from": 3,
      "to": 0
    }
  ],
  "grid": [
    "#########################################",
    "#F...%%%..%%%.............F..........F###",
    "#....%....%%%.............#..........####",
    "#...........................#........####",
    "#.C..........................#.......####",
    "#.......*....................#..==..#####",
    "#...............M..............#....#####",
    "#..............................#...######",
    "#..%..%..%..%..%..%..%..%.......#..######",
    "#..%..%..%..%..%..%..%..%.......#/#######",
    "#..%..%..,..%..%..%..,..%.......#....####",
    "#..%..%..%..%..%..%..%..%.......#....####",
    "#..%..%..%..%..%..%..%..%.......#....####",
    "#...............................+....####",
    "#...............................#....####",
    "#.....*..........*..........*....##v#####",
    "#...............................#....####",
    "#..%..%..%..%..%..%..%..%.......+....####",
    "#..%..%..%..%..%..%..%..%.......>....####",
    "#..%..%..,..%..%..%..,..%.......#F...####",
    "#..%..%..%..%..%..%..%..%.......####^####",
    "#...............................#....####",
    "#....O.....C....S...=...........+....####",
    "#F..............................#P..C####",
    "#...............................#....####",
    "########+####++##########+###############",
    "#......%,%.........%............%%....###",
    "#......%,%.........%............%%....###",
    "#......%,%....*....%............%%..B.###",
    "#......%%%.........%............%%....###",
    "#F....................................###",
    "######################X##################"
  ]
};
