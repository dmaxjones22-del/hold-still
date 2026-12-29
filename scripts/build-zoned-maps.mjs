#!/usr/bin/env node
/** Writes the six zoned expansion maps and runs check-maps. */
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Level, SIDES } from '../src/level.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = (s) => s;

function anchors(patch = {}) {
  return {
    vehicle: { row: 28, col: 20, id: 'vehicle', label: 'Getaway vehicle' },
    safeRoom: { row: 7, col: 16, id: 'safe-room', label: 'Safe room' },
    blastDoor: { row: 28, col: 18, id: 'blast-door', label: 'Blast shutter' },
    beacons: [
      { row: 4, col: 4, id: 'beacon-a', label: 'Beacon A' },
      { row: 11, col: 24, id: 'beacon-b', label: 'Beacon B' },
      { row: 16, col: 18, id: 'beacon-c', label: 'Beacon C' },
      { row: 21, col: 4, id: 'beacon-d', label: 'Beacon D' },
    ],
    breakers: [
      { row: 7, col: 20, id: 'breaker-main', label: 'Main breaker' },
      { row: 18, col: 2, id: 'breaker-aux', label: 'Aux breaker' },
    ],
    anomalies: [
      { row: 5, col: 16, id: 'anomaly-1', label: 'Anomaly 1' },
      { row: 15, col: 8, id: 'anomaly-2', label: 'Anomaly 2' },
      { row: 21, col: 30, id: 'anomaly-3', label: 'Anomaly 3' },
    ],
    ...patch,
  };
}

const warehouse = {
  id: 'warehouse',
  name: 'Dock 9 Warehouse',
  description: 'A huge industrial warehouse of tall shelving aisles, forklifts and a loading dock. Cold storage hums at the back. Hide in crates or the break-room lockers.',
  generatorHint: 'The generator is in the power room on the mezzanine office wing.',
  theme: { style: 'warehouse', wallHeight: 8, lamp: 16755268, ambient: 5914672, fog: 0x1a1208, fogDensity: 0.028, ambience: { drone: 52, draught: 320, gain: 0.04 } },
  startYaw: 0,
  title: { row: 15, col: 2 },
  scrawls: [
    [25, 8, [1, 0], 'LOADING\nDOCK 9'],
    [14, 33, [0, -1], 'BREAK\nROOM'],
    [10, 34, [0, -1], 'COLD\nSTORAGE'],
    [8, 2, [0, -1], 'AISLE\nB'],
    [1, 29, [0, -1], '3 FUSES'],
    [28, 1, [0, -1], 'HOLD\nSTILL'],
  ],
  smears: [[26, 18, 0.3], [44, 40, -0.5], [12, 8, 0.4], [58, 28, 0.2], [8, 52, -0.3]],
  anchors: anchors({ vehicle: { row: 28, col: 20, id: 'vehicle', label: 'Loading dock bay (getaway)' } }),
  zones: [
    { at: [1, 1, 24, 30], y: 0, top: 8, floor: 'slab', wall: 'cladding', ceiling: 'blockwork', outer: 'claddingOut', outerTop: 3.2, lamp: 5.5 },
    { at: [1, 31, 8, 39], y: 3, top: 8, floor: 'carpet', wall: 'officeWall', ceiling: 'blockwork', skirt: 'cladding' },
    { at: [9, 31, 12, 39], y: 0, top: 8, floor: 'acoustic', wall: 'freezer', ceiling: 'blockwork', skirt: 'cladding' },
    { at: [25, 1, 30, 39], y: 0, top: undefined, floor: 'asphalt', wall: 'claddingOut', outer: 'claddingOut', outerTop: 3.2 },
  ],
  ramps: [{ at: [9, 32, 12, 32], axis: 'row', from: 3, to: 0 }],
  grid: [
    R('#########################################'),
    R('#F...%%%..%%%.............F..........F#'),
    R('#....%....%%%.............#..........#'),
    R('#...........................#........#'),
    R('#.C..........................#.......#'),
    R('#.......*....................#..==..#'),
    R('#...............M..............#....#'),
    R('#..............................#...#'),
    R('#..%..%..%..%..%..%..%..%.......#..#'),
    R('#..%..%..%..%..%..%..%..%.......#/####'),
    R('#..%..%..,..%..%..%..,..%.......#....#'),
    R('#..%..%..%..%..%..%..%..%.......#....#'),
    R('#..%..%..%..%..%..%..%..%.......#....#'),
    R('#...............................+....#'),
    R('#...............................#....#'),
    R('#.....*..........*..........*....##v###'),
    R('#...............................#....#'),
    R('#..%..%..%..%..%..%..%..%.......+....#'),
    R('#..%..%..%..%..%..%..%..%.......>....#'),
    R('#..%..%..,..%..%..%..,..%.......#F...#'),
    R('#..%..%..%..%..%..%..%..%.......####^#'),
    R('#...............................#....#'),
    R('#....O.....C....S...=...........+....#'),
    R('#F..............................#P..C#'),
    R('#...............................#....#'),
    R('########+####++##########+#############'),
    R('#......%,%.........%............%%....#'),
    R('#......%,%.........%............%%....#'),
    R('#......%,%....*....%............%%..B.#'),
    R('#......%%%.........%............%%....#'),
    R('#F....................................#'),
    R('######################X################'),
  ],
};

const lodge = {
  id: 'lodge',
  name: 'Kestrel Ski Lodge',
  description: 'A snowed-in mountain lodge: great room and fireplace, guest rooms upstairs, kitchen, boiler room, and an outside deck with drifting snow and a chairlift station.',
  generatorHint: 'The generator is in the boiler room behind the kitchen.',
  theme: { style: 'lodge', wallHeight: 8, lamp: 16765072, ambient: 4872296, fog: 0x1a2838, fogDensity: 0.042, ambience: { drone: 32, draught: 120, gain: 0.055 }, blizzard: true, outdoorMuffle: 0.55 },
  startYaw: 0,
  title: { row: 28, col: 12 },
  scrawls: [
    [21, 20, [1, 0], 'KESTREL\nLODGE'],
    [3, 3, [0, -1], 'BOILER\nROOM'],
    [13, 21, [-1, 0], 'GREAT\nROOM'],
    [28, 37, [0, -1], 'CHAIR\nLIFT'],
    [8, 14, [1, 0], '3 FUSES'],
    [32, 21, [0, -1], 'HOLD\nSTILL'],
  ],
  smears: [[30, 26, -0.3], [50, 18, 0.5], [22, 40, -0.4]],
  anchors: anchors({ vehicle: { row: 30, col: 33, id: 'vehicle', label: 'Chairlift / snowcat (getaway)' }, safeRoom: { row: 3, col: 3, id: 'safe-room', label: 'Boiler safe room' } }),
  zones: [
    { at: [1, 1, 32, 41], y: 0, top: undefined, floor: 'snow', wall: 'logsOut', outer: 'logsOut', outerTop: 3.2 },
    { at: [8, 13, 20, 29], y: 0, top: 8, floor: 'planks', wall: 'logs', ceiling: 'rafters' },
    { at: [1, 13, 6, 29], y: 3, top: 8, floor: 'carpet', wall: 'plaster', ceiling: 'planks', skirt: 'logs' },
    { at: [6, 13, 7, 29], y: 0, top: 3, floor: 'planks', wall: 'logs', ceiling: 'planks' },
    { at: [1, 31, 6, 41], y: 0, top: 6, floor: 'lino', wall: 'kitchenTile', ceiling: 'planks' },
    { at: [1, 1, 9, 11], y: 0, top: 6, floor: 'planks', wall: 'logs', ceiling: 'planks' },
    { at: [11, 1, 20, 11], y: 0, top: 6, floor: 'planks', wall: 'logs', ceiling: 'planks' },
    { at: [22, 8, 24, 34], y: 0, top: undefined, floor: 'snow', wall: 'logsOut', outer: 'logsOut', outerTop: 2.8 },
    { at: [25, 1, 31, 41], y: -0.8, top: undefined, floor: 'snow', wall: 'logsOut', outer: 'logsOut', outerTop: 2.8 },
  ],
  ramps: [
    { at: [7, 13, 10, 13], axis: 'row', from: 3, to: 0 },
    { at: [7, 29, 10, 29], axis: 'row', from: 3, to: 0 },
    { at: [25, 20, 25, 22], axis: 'col', from: 0, to: -0.8 },
  ],
  grid: [
    R('###########################################'),
    R('#....%#...H..#.....#.....#..........%%%%#'),
    R('#....#.......#.....#.....#............F.#'),
    R('#...F.+.......###+#####+###............#'),
    R('#.....#.......#..*..............*.....#'),
    R('#...*.+.......#...............M.......#'),
    R('#F....#.......#/---------------/##+###+#'),
    R('#.....#.......#/|.............|/#....#'),
    R('#...C.#..B....#/|......*......|/#....#'),
    R('###+#####+#####/|......=......|/######'),
    R('#.........B.#...|......=......|.+.....#'),
    R('#...........#...|......=......|.#....O#'),
    R('#.%%%%.%%%..#...|......%......|.#.....#'),
    R('#...........#...|......=......|.#.....#'),
    R('#......*....+...|..............|.#.....#'),
    R('#.......===.#...|......==.==...|.+.....#'),
    R('#...........#====.............|.#.....#'),
    R('#.%%%%......#.O.=...*....=....|.#.....#'),
    R('#.......==..#...=........=....|.#....F#'),
    R('#F.........C#.................|.#.....#'),
    R('##########^##=======+++=======#########'),
    R('T.T.....|................=........|...T'),
    R('T.......|..=..=.............=..=..|....T'),
    R('T..T....|.......B.................|...T'),
    R('T.......------------///------------...T'),
    R('T.T...................................T'),
    R('T...........O...........==..T.........T'),
    R('T....%%......T....#F.*................T'),
    R('T.........T...........P.........#####F..T'),
    R('T.............%......S...............###.T'),
    R('T.T..........................##F#F#F##C..##.T'),
    R('T........T.....T.............T........T'),
    R('TTTTTTTTTTTTTTTTTTTT#X#TTTTTTTTTTTTTTTTTT'),
  ],
};

const hospital = {
  id: 'hospital',
  name: 'Mercy Ward',
  description: 'An abandoned hospital floor of patient rooms, a dark operating theatre and a morgue. Fluorescents fail overhead.',
  generatorHint: 'The generator is behind the nurses station at the ward centre.',
  theme: { style: 'hospital', wallHeight: 6, lamp: 13953232, ambient: 6978160, fog: 0x142820, fogDensity: 0.034, ambience: { drone: 44, draught: 240, gain: 0.045 } },
  startYaw: 0,
  title: { row: 18, col: 2 },
  scrawls: [
    [26, 16, [1, 0], 'WARD\nCLOSED'],
    [3, 4, [0, -1], 'OR\nTHEATRE'],
    [3, 28, [0, -1], 'MORGUE\nONLY'],
    [16, 18, [-1, 0], 'NURSES\nSTATION'],
    [1, 17, [0, -1], '3 FUSES'],
    [26, 1, [0, -1], 'HOLD\nSTILL'],
  ],
  smears: [[20, 8, 0.4], [40, 30, -0.3], [12, 52, 0.5]],
  anchors: anchors({ vehicle: { row: 26, col: 16, id: 'vehicle', label: 'Ambulance bay (getaway)' } }),
  zones: [
    { at: [1, 1, 26, 35], y: 0, top: 6, floor: 'vinyl', wall: 'wardWall', ceiling: 'blockwork', outer: 'wardWall', outerTop: 3.2 },
    { at: [1, 1, 5, 9], y: 0, top: 6, floor: 'vinyl', wall: 'theatreTile', ceiling: 'blockwork' },
    { at: [1, 25, 5, 35], y: 0, top: 5.5, floor: 'morgueFloor', wall: 'morgueTile', ceiling: 'blockwork' },
  ],
  grid: [
    R('#####################################'),
    R('#F=.....=.#..==#.H.H.H.H#..........F#'),
    R('#.........#....#........#...........#'),
    R('#...=.*...+....#........#...=.*.=...#'),
    R('#.........#...B#..O.....#...........#'),
    R('#.......=.#....#......C.#=........B.#'),
    R('####++######+######++#########++####'),
    R('#...................................#'),
    R('#.B...............*...M.............#'),
    R('#####+#####..###########..###.###+###'),
    R('#.H.H..H.H#..#.........#..#..H.#..H##'),
    R('#.........#..+....P.O..+..+....#...#'),
    R('#....*..O.#..#F.......C#..#....#B..#'),
    R('#.=======.+..###########..#########'),
    R('#.H.H.H.H.#..#.........#..#..H.#..H#'),
    R('#.........#..#.........#..+....#...#'),
    R('#F........#..>..*=.=...#..#....#..F#'),
    R('#####+#####..#.=======.#..#######+###'),
    R('#.....*.....................*.......#'),
    R('#..............O....................#'),
    R('#######+######.........#######++####'),
    R('#.H.H.....#.............==#.........#'),
    R('#.........#====...........#.........#'),
    R('#.........#...=...===..=..#.........#'),
    R('#..=......+...=..*........+.O.......#'),
    R('#..H......#.......===..=..#####+####'),
    R('#.....B...#.....S.....O...#####,####'),
    R('#F......C.#=.............F#####,####'),
    R('##################X##################'),
  ],
};

const subway = {
  id: 'subway',
  name: 'Line 4 Subway',
  description: 'A flooded-dark subway station: platforms, a stalled train you can walk through, maintenance tunnels and a ticket hall.',
  generatorHint: 'The generator is in the maintenance bay beside the stalled train.',
  theme: { style: 'subway', wallHeight: 6.4, lamp: 10137800, ambient: 3820120, fog: 0x0c1824, fogDensity: 0.038, ambience: { drone: 48, draught: 280, gain: 0.048 }, floodedTrack: true },
  startYaw: 0,
  title: { row: 14, col: 8 },
  scrawls: [
    [28, 22, [1, 0], 'LINE 4\nCLOSED'],
    [2, 24, [0, -1], 'MAINT\nBAY'],
    [9, 22, [0, -1], 'TRAIN\nSTALLED'],
    [24, 22, [0, -1], 'TICKET\nHALL'],
    [5, 7, [0, -1], '3 FUSES'],
    [1, 43, [0, 1], 'HOLD\nSTILL'],
  ],
  smears: [[24, 18, 0.3], [44, 28, -0.5], [18, 60, 0.4]],
  anchors: anchors({ vehicle: { row: 9, col: 22, id: 'vehicle', label: 'Stalled train car (getaway)' } }),
  zones: [
    { at: [1, 1, 16, 43], y: 0, top: 6.4, floor: 'tunnel', wall: 'tunnel', ceiling: 'blockwork', outer: 'tunnel', outerTop: 3.2 },
    { at: [5, 7, 16, 37], y: 1, top: 5.5, floor: 'platform', wall: 'platformEdge', ceiling: 'carCeiling' },
    { at: [8, 11, 10, 33], y: 0, top: 3.2, floor: 'ballast', wall: 'tunnel', ceiling: 'carCeiling' },
    { at: [8, 12, 10, 32], y: 1, top: 3.2, floor: 'carFloor', wall: 'carCeiling', ceiling: 'carCeiling' },
    { at: [22, 8, 26, 36], y: 3, top: 6.4, floor: 'vault', wall: 'stationTile', ceiling: 'blockwork' },
    { at: [27, 21, 30, 23], y: 5, top: undefined, floor: 'platform', wall: 'stationTile', outer: 'stationTile', outerTop: 3.2 },
  ],
  ramps: [
    { at: [4, 13, 7, 13], axis: 'row', from: 1, to: 0 },
    { at: [4, 31, 7, 31], axis: 'row', from: 1, to: 0 },
    { at: [18, 13, 21, 14], axis: 'row', from: 1, to: 3 },
    { at: [18, 30, 21, 31], axis: 'row', from: 1, to: 3 },
    { at: [27, 21, 30, 23], axis: 'row', from: 3, to: 5 },
  ],
  grid: [
    R('#############################################'),
    R('#F.%%...C###########.......F#########..%.%.F#'),
    R('#........+.........+..*.P...+.......+........#'),
    R('#.....O..####.######C.......####.####.B....C#'),
    R('###/#########+#########+#v######+########/###'),
    R('###/###F.......=....=........=......C..###/###'),
    R('###/###...%...*..%....M.....%..*...%..###/###'),
    R('###/###.....O........................###/###'),
    R('#..........%==+===+=======+===+==%..........#'),
    R('#..........%,,,,B,,,,,*,,,,,O,,,,%..........#'),
    R('#..........%==+===+=======+===+==%..........#'),
    R('###.###.%...%...%...%...%...%...%...%.###.###'),
    R('#.........................................B.#'),
    R('#...........................................#'),
    R('#######.................O.............#######'),
    R('#######....%..*...%........%..*...%...#######'),
    R('#######..B.......=..=.....=..........F#######'),
    R('########,####,,#######^#######,,#############'),
    R('########/####//###############//#############'),
    R('########/####//###############//#############'),
    R('#F.==.##/####//###############//############'),
    R('#.....##/####//###############//############'),
    R('#..*..##....................O........########'),
    R('#=....##==+========+=+=+=+========+==########'),
    R('#.....++...........*..........==.....########'),
    R('#...B.##....%%........S.......==.....########'),
    R('#C....##F.......=..........=.....O..F########'),
    R('##############^######///#####################'),
    R('#####################///#####################'),
    R('#####################///#####################'),
    R('#####################///#####################'),
    R('######################X######################'),
  ],
};

const farm = {
  id: 'farm',
  name: 'Harrow Farm',
  description: 'A dusk farmstead: farmhouse, hayloft barn, corn edge, silo and a dirt cellar. The fields close in after dark.',
  generatorHint: 'The generator is in the barn, under the hayloft stairs.',
  theme: { style: 'farm', outdoor: true, lamp: 16764023, ambient: 4864040, fog: 0x1a1420, fogDensity: 0.048, ambience: { drone: 36, draught: 140, gain: 0.05 }, outdoorMuffle: 0.35 },
  startYaw: 0,
  title: { row: 14, col: 12 },
  scrawls: [
    [29, 22, [1, 0], 'KEEP OUT\nHARROW'],
    [5, 35, [0, 1], 'BARN\nLOFT'],
    [4, 10, [0, -1], 'CELLAR\nDOWN'],
    [13, 23, [1, 0], 'SILO\nEMPTY'],
    [10, 7, [-1, 0], '3 FUSES'],
    [32, 1, [0, -1], 'HOLD\nSTILL'],
  ],
  smears: [[16, 12, -0.4], [48, 44, 0.6], [24, 70, -0.2]],
  anchors: anchors({ vehicle: { row: 10, col: 22, id: 'vehicle', label: 'Tractor (getaway)' } }),
  zones: [
    { at: [0, 0, 33, 46], y: 0, top: undefined, floor: 'grass', wall: 'siding', outer: 'siding', outerTop: 2.4 },
    { at: [2, 2, 12, 16], y: 0, top: 5, floor: 'planks', wall: 'siding', ceiling: 'planks' },
    { at: [3, 10, 6, 13], y: -2.6, top: -0.3, floor: 'earth', wall: 'earth', ceiling: 'earth' },
    { at: [2, 27, 13, 42], y: 0, top: 6, floor: 'straw', wall: 'barnRed', ceiling: 'barnBoards' },
    { at: [3, 38, 12, 41], y: 3, top: 6, floor: 'straw', wall: 'barnBoards', ceiling: 'barnBoards', skirt: 'barnRed' },
    { at: [16, 2, 32, 18], y: 0, top: undefined, floor: 'soil', wall: 'siding', outer: 'siding', outerTop: 2.4 },
  ],
  ramps: [
    { at: [4, 15, 7, 15], axis: 'row', from: 0, to: -2.6 },
    { at: [3, 33, 6, 36], axis: 'col', from: 3, to: 0 },
  ],
  grid: [
    R('|---------------------------------------------|'),
    R('|................T......B...................T.|'),
    R('|.###############..T.......#####.###########...|'),
    R('|.#.H..H.#%..F+,#......%%..#..|.|////.....#...|'),
    R('|.>......#..O.#/#......%%..#..|.|----|.O..#...|'),
    R('|T#..B...#.*.F#/#..........#.M|.|..P.|....#...|'),
    R('|.#.....%#%%..#/#..........#-..-.....|..==#...|'),
    R('|.###+#########/#...=......+.........|..*.#...|'),
    R('|.#=...==#====..#..........+...*..C.|....#F..|'),
    R('|.#......+......#..........#-..-.....|....#..T|'),
    R('|.#..=.*.#..=.*.+.....%%...#..|..|...|...F#...|'),
    R('|.#F.....#......#..........#..|..|..=|....#..C|'),
    R('|.##=#+#=##^#=###.T........#F.|..B..=|.==.#...|'),
    R('|T......................%%.##^####+########...|'),
    R('|..O................*.......................C.|'),
    R('|-----..------------...-------------..--------|'),
    R('|..................|....|.........*...........|'),
    R('|.%%%.%%%%%%%.%%%%%|....|....................|'),
    R('|...............O..|.........................|'),
    R('|.%%%%%%%.%%%%%%%.%|....|....................|'),
    R('|......................|.....................|'),
    R('|.%.%%%%%%%%.%%%%%%|....|....................|'),
    R('|.........B........|....|.....................|'),
    R('|.%%%%%.%%%%%%%.%%%|....|..........=.........|'),
    R('|..................|....|.....................|'),
    R('|.%%.%%%%%.%%%%%%%%|=........................|'),
    R('|.....................*.|.....................|'),
    R('|.%%%%%%.%%%%%%%.%%|....|..C..................|'),
    R('|..................|....|........B...........|'),
    R('|.%%%%.%%%%%%.%%%%%|..S.|....................|'),
    R('|..................|....|.....................|'),
    R('|..................|..........................|'),
    R('|.......................|.....................|'),
    R('|--------------------#X#----------------------|'),
  ],
};

const forest = {
  id: 'forest',
  name: 'Blackpine Woods',
  description: 'A night forest of dense pines and fog. Tree lines form the walls. Hide in a tent, the ranger cabin, or hollow logs.',
  generatorHint: 'The generator sits by the ranger cabin, humming under the trees.',
  theme: { style: 'forest', outdoor: true, lamp: 11060440, ambient: 4487264, fog: 0x152838, fogDensity: 0.026, ambience: { drone: 38, draught: 180, gain: 0.05 }, outdoorMuffle: 0.4 },
  startYaw: 0,
  title: { row: 18, col: 12 },
  scrawls: [
    [31, 22, [0, 1], 'STAY ON\nTHE PATH'],
    [12, 24, [0, 1], 'RANGER\nCABIN'],
    [18, 30, [0, -1], 'BRIDGE\nOUT'],
    [10, 17, [0, -1], 'TOWER\nAHEAD'],
    [11, 24, [0, 1], '3 FUSES'],
    [29, 22, [0, 1], 'HOLD\nSTILL'],
  ],
  smears: [[18, 24, -0.5], [42, 62, 0.3], [8, 14, 0.6]],
  anchors: anchors({
    vehicle: { row: 30, col: 24, id: 'vehicle', label: 'Service truck (getaway)' },
    safeRoom: { row: 11, col: 20, id: 'safe-room', label: 'Ranger cabin safe room' },
    blastDoor: { row: 34, col: 21, id: 'blast-door', label: 'Trail gate' },
  }),
  zones: [
    { at: [0, 0, 35, 44], y: 0, top: undefined, floor: 'needles', wall: 'mud', outer: 'mud', outerTop: 2.8 },
    { at: [4, 3, 11, 11], y: 0, top: undefined, floor: 'meadow', wall: 'mud', outer: 'mud', outerTop: 2.8 },
    { at: [3, 34, 14, 42], y: 0, top: undefined, floor: 'meadow', wall: 'mud', outer: 'mud', outerTop: 2.8 },
    { at: [1, 29, 34, 31], y: -0.6, top: undefined, floor: 'creekBed', wall: 'mud', outer: 'mud', outerTop: 2.8 },
    { at: [8, 17, 14, 25], y: 0, top: 5, floor: 'planks', wall: 'logs', ceiling: 'planks' },
    { at: [4, 38, 6, 40], y: 5, top: undefined, floor: 'planks', wall: 'logs', outer: 'logsOut', outerTop: 2.8 },
  ],
  ramps: [{ at: [7, 39, 11, 39], axis: 'row', from: 5, to: 0 }],
  grid: [
    R('TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT'),
    R('TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,TTTTTTTTTTTTT'),
    R('TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,TTTTTTTTTTTTT'),
    R('TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,TT...----,,.TT'),
    R('TTT...........TTTTTTTTTTTTTTTTTT,,TT..T|...|.TT'),
    R('TTT..%......TTT...T............,,T...|.B.|,.TT'),
    R('TTT.%..=.TB.TTT............T...,,T...|...|.TT'),
    R('TTT.O.........C.T............TT,,T...../--,.TT'),
    R('TTT..=.=.=.......##v######.....,,.....|/|..TT'),
    R('TTT.....*.%.TTT..#=.=F#.H#.O.=.,,..T..|/|..TT'),
    R('TTT...=..%.TTT..<.....B.....TT,,T....|./|..TT'),
    R('TTT.........TTT.T#..*....+...T,,TT....|./|..TT'),
    R('TTT..TT..TTTTTT..#=.P.>..#...T,,TT.#F.*.T..TT'),
    R('TTT..TT..TTTTTT..#C...#F=#.T.,,TTT.#.....T.TT'),
    R('TTT..TT..TTT..T..#=#+##=##...,,TTT.........TT'),
    R('TTT..TT..TTT..T..............,,TTTTTT..TTTTTT'),
    R('TTT..TT..TTT..T...........T..T,,TTTTT..TTTTTT'),
    R('TTT.......=...................,,..........TTT'),
    R('TTT...........*............*..,,.O........TTT'),
    R('TTTTT=.TTTTTTTTTTT.......TTTT,,TTTTT..TTTTTT'),
    R('TTTTT..TTTTTTTTTTT....=..TTT,,TTTTTT..TTTTTT'),
    R('TTTTT..TTTTTTTTTTT.T.M...TTT,,TTTTTT..TTTTTT'),
    R('TTT..........TTTTTT.....T.TT,,TTT..........TT'),
    R('TTT......T...TTTTTT.........,,.............TT'),
    R('TTT..#>......TTTTTT.........,,O......##^T..TT'),
    R('TTT..#v....T.TTTTTTTT..TTTTTT,,TT....v##...TT'),
    R('TTT..F..........TTTTT..TTTTTT,,TT...=.F....TT'),
    R('TTT...*.=........TTTT..TTTTTTT,,T.....*..C.TT'),
    R('TTT..T....B..TT..TTTT..TTTTTTT,,T.T...B....TT'),
    R('TTT..........TT.............TT,,T..........TT'),
    R('TTTTT..TTTTTTT...T..*..%.T....,,....TTTTTTTT'),
    R('TTTTT..TTTTTTT.........%......,,.=..TTTTTTTT'),
    R('TTTTT................S.F#..TTT,,TTTTTTTTTTTT'),
    R('TTTTT......O......=.....<..TTT,,TTTTTTTTTTTT'),
    R('TTTTTTTTTTTTTTTTTTTTT.TTTTTTTTT,,TTTTTTTTTTT'),
    R('TTTTTTTTTTTTTTTTTTTT#X#TTTTTTTTTTTTTTTTTTTTTT'),
  ],
};

const maps = { warehouse, lodge, hospital, subway, farm, forest };

const WIDTH = { warehouse: 41, lodge: 43, hospital: 37, subway: 45, farm: 47, forest: 45 };
for (const [id, map] of Object.entries(maps)) {
  const w = WIDTH[id];
  map.grid = map.grid.map((row, r) => {
    let line = row.length > w ? row.slice(0, w) : row;
    if (line.length < w) {
      const gap = w - line.length;
      if (id === 'farm') {
        const pad = r === 0 || r === map.grid.length - 1 ? '-' : '.';
        line += pad.repeat(gap);
        const chars = [...line];
        chars[0] = '|';
        chars[w - 1] = '|';
        line = chars.join('');
      } else if (id === 'forest') {
        line += 'T'.repeat(gap);
      } else {
        line += '#'.repeat(gap);
      }
    }
    return line;
  });
  if (id !== 'farm' && id !== 'forest') {
    for (let r = 0; r < map.grid.length; r++) {
      const chars = [...map.grid[r]];
      chars[0] = '#';
      chars[chars.length - 1] = '#';
      map.grid[r] = chars.join('');
    }
  }
  if (id === 'farm') {
    for (let r = 1; r < map.grid.length - 1; r++) {
      const chars = [...map.grid[r]];
      chars[0] = '|';
      chars[chars.length - 1] = '|';
      map.grid[r] = chars.join('');
    }
  }
  if (id === 'forest') {
    for (let r = 1; r < map.grid.length - 1; r++) {
      const chars = [...map.grid[r]];
      chars[0] = 'T';
      chars[w - 1] = 'T';
      map.grid[r] = chars.join('');
    }
    for (const r of [1, 2, 3]) {
      const chars = [...map.grid[r]];
      for (const c of [28, 29, 30, 31]) chars[c] = '.';
      map.grid[r] = chars.join('');
    }
    {
      const chars = [...map.grid[4]];
      for (const c of [28, 29]) if (chars[c] === 'T') chars[c] = '.';
      map.grid[4] = chars.join('');
    }
  }
}

function bfsFloor(level, start) {
  const seen = new Map([[start, 0]]);
  const queue = [start];
  for (const cell of queue) {
    for (const [dr, dc] of SIDES) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (level.blocksMovement(next) || seen.has(next)) continue;
      seen.set(next, seen.get(cell) + 1);
      queue.push(next);
    }
  }
  return seen;
}

const LOCKER_FACING = { '^': SIDES[0], v: SIDES[1], '<': SIDES[2], '>': SIDES[3] };

function pruneOrphanLockers(map) {
  const level = new Level(map);
  const reach = bfsFloor(level, level.find('S')[0]);
  for (const locker of level.find('^v<>')) {
    const [dr, dc] = LOCKER_FACING[locker.char];
    const front = level.at(locker.row + dr, locker.col + dc);
    if (reach.has(front)) continue;
    const row = map.grid[locker.row];
    map.grid[locker.row] = row.slice(0, locker.col) + '#' + row.slice(locker.col + 1);
  }
}

function snapGameplayMarkers(map) {
  const level = new Level(map);
  const reach = bfsFloor(level, level.find('S')[0]);
  const snapCell = (row, col) => {
    if (reach.has(level.at(row, col))) return;
    let best = null;
    let bestD = Infinity;
    for (const cell of reach.keys()) {
      const d = Math.hypot(cell.row - row, cell.col - col);
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
    if (!best) return;
    const from = map.grid[row][col];
    map.grid[row] = map.grid[row].slice(0, col) + '.' + map.grid[row].slice(col + 1);
    const dest = map.grid[best.row];
    map.grid[best.row] = dest.slice(0, best.col) + from + dest.slice(best.col + 1);
  };
  for (const cell of level.cells) {
    if ('MBO'.includes(cell.char)) snapCell(cell.row, cell.col);
  }
}

function fixOrphanCells(map) {
  const level = new Level(map);
  const reach = bfsFloor(level, level.find('S')[0]);
  for (const cell of level.floor) {
    if (reach.has(cell)) continue;
    const row = map.grid[cell.row];
    const ch = row[cell.col];
    let replace = null;
    if (ch === 'F' || ch === '/' || ch === '+') replace = '#';
    else if ('.,O*'.includes(ch)) {
      if (map.id === 'lodge') replace = cell.row >= 21 ? 'T' : '#';
      else replace = null;
    }
    if (!replace) continue;
    map.grid[cell.row] = row.slice(0, cell.col) + replace + row.slice(cell.col + 1);
  }
}

function cullUnreachableFloor(map, toChar = 'T') {
  const level = new Level(map);
  const reach = bfsFloor(level, level.find('S')[0]);
  for (const cell of level.floor) {
    if (reach.has(cell)) continue;
    const row = map.grid[cell.row];
    const ch = row[cell.col];
    const replace = ch === 'F' ? '#' : ch === '*' ? toChar : toChar;
    if (!'.,/O*F'.includes(ch)) continue;
    map.grid[cell.row] = row.slice(0, cell.col) + replace + row.slice(cell.col + 1);
  }
}

function snapAnchors(map) {
  const level = new Level(map);
  const reach = bfsFloor(level, level.find('S')[0]);
  const snap = (spot) => {
    if (!spot) return spot;
    if (reach.has(level.at(spot.row, spot.col))) return spot;
  let best = null;
  let bestD = Infinity;
    for (const cell of reach.keys()) {
      const d = Math.hypot(cell.row - spot.row, cell.col - spot.col);
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
    if (!best) throw new Error(`${map.id}: no reachable cell near anchor ${spot.id}`);
    return { ...spot, row: best.row, col: best.col };
  };
  const a = map.anchors;
  a.vehicle = snap(a.vehicle);
  a.safeRoom = snap(a.safeRoom);
  a.blastDoor = snap(a.blastDoor);
  a.beacons = a.beacons.map(snap);
  a.breakers = a.breakers.map(snap);
  a.anomalies = a.anomalies.map(snap);
}

function ensureValidLockers(map) {
  for (let attempt = 0; attempt < 24; attempt++) {
    try {
      new Level(map);
      return;
    } catch (err) {
      const match = /^Locker at row (\d+), col (\d+)/.exec(err.message);
      if (!match) throw err;
      const row = Number(match[1]);
      const col = Number(match[2]);
      const line = map.grid[row];
      map.grid[row] = line.slice(0, col) + '#' + line.slice(col + 1);
    }
  }
  throw new Error(`${map.id}: could not resolve locker layout`);
}

function scrawlsOnWalls(map, labels) {
  const level = new Level({ ...map, scrawls: [] });
  const reachable = bfsFloor(level, level.find('S')[0]);
  const spots = [];
  for (const cell of level.floor) {
    if (!reachable.has(cell) || !'.,'.includes(cell.char)) continue;
    for (const [dr, dc] of SIDES) {
      if (level.at(cell.row + dr, cell.col + dc)?.char !== '#') continue;
      spots.push([cell.row, cell.col, [dr, dc]]);
    }
  }
  const picked = [];
  const used = new Set();
  for (const label of labels) {
    const spot = spots.find(([r, c]) => !used.has(`${r},${c}`) && !picked.some(([pr, pc]) => Math.hypot(pr - r, pc - c) < 5));
    if (!spot) throw new Error(`${map.id}: no scrawl wall for ${label}`);
    used.add(`${spot[0]},${spot[1]}`);
    picked.push([...spot, label]);
  }
  map.scrawls = picked;
}

for (const [id, map] of Object.entries(maps)) {
  const w = map.grid[0].length;
  for (let r = 0; r < map.grid.length; r++) {
    if (map.grid[r].length !== w) throw new Error(`${id} row ${r} width ${map.grid[r].length} != ${w}`);
  }
  pruneOrphanLockers(map);
  ensureValidLockers(map);
  snapAnchors(map);
  if (map.theme?.outdoor) cullUnreachableFloor(map);
  else fixOrphanCells(map);
  snapGameplayMarkers(map);
  if (map.theme?.outdoor) cullUnreachableFloor(map);
  else fixOrphanCells(map);
  pruneOrphanLockers(map);
  ensureValidLockers(map);
  const scrawlLabels = map.scrawls?.map((entry) => entry[3]).filter(Boolean);
  if (scrawlLabels?.length) scrawlsOnWalls(map, scrawlLabels);
  const body = `export const ${id} = ${JSON.stringify(map, null, 2).replace(/"R\(([^)]*)\)"/g, 'R($1)').replace(/"grid": \[/, 'grid: [').replace(/\],\n  "zones"/, '],\n  zones')};`;
  // simpler: stringify and fix R calls manually
  const text = `const R = (s) => s;\nexport const ${id} = ${JSON.stringify(map, null, 2)};\n`;
  fs.writeFileSync(path.join(root, 'src', 'maps', `${id}.js`), text);
}

if (process.env.SKIP_TEST !== '1') execSync('npm test', { cwd: root, stdio: 'inherit' });