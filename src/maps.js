// Additional maps, using the same legend as the original map in level.js.
// Exits must sit in the south border because the exit door faces north.
import { farm } from './maps/farm.js';
import { forest } from './maps/forest.js';
import { hospital } from './maps/hospital.js';
import { lodge } from './maps/lodge.js';
import { subway } from './maps/subway.js';
import { warehouse } from './maps/warehouse.js';

export const MAPS = {
  flooded: {
    id: "flooded",
    name: "Blackwater Pump Station",
    description: "A drowned pumping station built around three rings. Circle the rings to lose it; lockers are scarce, so use bottles.",
    generatorHint: "The generator is in the flooded sump at the centre.",
    theme: {"style": "flooded", "lamp": 9429200, "ambient": 7317919, "fog": 135183, "fogDensity": 0.062},
    startYaw: -Math.PI / 2,
    title: { row: 23, col: 5 },
    // Writing: [row, col, [row offset, col offset] of the wall, text].
    scrawls: [
      [23, 12, [1, 0], "THE PUMPS\nSTOPPED"],
      [22, 1, [0, -1], "STAY OUT\nOF THE SUMP"],
      [1, 10, [-1, 0], "IT WALKS\nIN CIRCLES"],
      [16, 14, [-1, 0], "THE WATER\nKEPT THEM"],
      [8, 13, [-1, 0], "3 FUSES"],
      [23, 22, [1, 0], "HOLD\nYOUR BREATH"],
    ],
    smears: [[3.0, 3.0, -0.7], [63.0, 3.0, 0.0], [17.0, 17.0, 0.7], [9.0, 19.0, -0.7], [25.0, 23.0, 0.0]],
    grid: [
      '#################################',
      '#F.........B....O...*..........F#',
      '#######.....C.............#######',
      '#..####.##########^######.###>..#',
      '#..#.O.................*.....#..#',
      '#..#......C.........C.......O#..#',
      '#..#..#####.#########.#####..#..#',
      '#..#..#####.####v####.#####..#..#',
      '#..#C.##F.....M....*.....##.....#',
      '#..#F.##.#######.#######.....#..#',
      '#..#####.#######.#######.##.C#..#',
      '#.....##.###F...B...F###.##..#..#',
      '#O*#........*...P........##.B#..#',
      '#..#..##.###.........###.##..#.*#',
      '#..#..##.#########.#####.##..#..#',
      '#..#.C##.#########.#####.....#..#',
      '#.....##........O........##C.#..#',
      '#..#..####.#######.###.####.....#',
      '#..#..####.#######.###.####..#..#',
      '#..#.....C......B......C....F#..#',
      '#..#B.......*...............O#..#',
      '#..###.#########^######.##.###..#',
      '#..O..........O.......C.........#',
      '#.........*.S...B...............#',
      '####################^##X#########',
    ],
  },
  school: {
    id: "school",
    name: "St. Agnes School",
    description: "Closed after the last bell. Long corridors connect classrooms with several doors, and the hallways are lined with lockers.",
    generatorHint: "The generator is in the assembly hall at the centre.",
    theme: {"style": "school", "lamp": 16767386, "ambient": 11969930, "fog": 788485, "fogDensity": 0.05},
    startYaw: 0,
    title: { row: 6, col: 3 },
    // Writing: [row, col, [row offset, col offset] of the wall, text].
    scrawls: [
      [20, 15, [0, 1], "PLEASE\nSTAY SEATED"],
      [19, 14, [-1, 0], "NO POWER\nNO DISMISSAL"],
      [6, 10, [-1, 0], "ASSEMBLY\nIS FOREVER"],
      [17, 12, [1, 0], "DONT ANSWER\nTHE BELL"],
      [9, 5, [-1, 0], "HIDE IN\nTHE LOCKERS"],
      [14, 15, [1, 0], "3 FUSES"],
    ],
    smears: [[3.0, 3.0, -0.7], [31.0, 3.0, 0.0], [67.0, 3.0, 0.7], [3.0, 19.0, -0.7], [67.0, 19.0, 0.0]],
    grid: [
      '###################################',
      '#F.#...#..B...#F.....#......#....F#',
      '#..#..........#.............#.....#',
      '##.....#.............#......#..*..#',
      '#......#......#.....O#......#B....#',
      '##.##.#v#.##.#v#.##.#v#.##.#v#.####',
      '#...*.....O............*....O.....#',
      '#...............*M................#',
      '##.#^####.##^####.####^##.###^#####',
      '#F.........##.......B.##....H.H..F#',
      '#..........##.C.......##..........#',
      '#..CC............P....##..........#',
      '#..........##.......*.##.........O#',
      '#.....C....##......C..............#',
      '#B.........##....F....##..........#',
      '#####.#v##.##.####.##.#v.###v######',
      '#.......*..................*......#',
      '#.O...................O.........B.#',
      '###^##.##.###.####.###^.######.##^#',
      '#.......#.......#........#.......C#',
      '#.......#.O.*S..#.................#',
      '#F......#.....B.#C..O....#.......B#',
      '#######################X###########',
    ],
  },
  mine: {
    id: "mine",
    name: "Red Hollow Mine",
    description: "Narrow, branching mine tunnels full of dead ends. Plan your way back out before you take a fuse, and hide when it closes in.",
    generatorHint: "The generator is in the side chamber along the central tunnel.",
    theme: {"style": "mine", "lamp": 16751961, "ambient": 10849155, "fog": 853508, "fogDensity": 0.07},
    startYaw: -Math.PI / 2,
    title: { row: 15, col: 17 },
    // Writing: [row, col, [row offset, col offset] of the wall, text].
    scrawls: [
      [24, 3, [0, -1], "DONT GO\nDEEP"],
      [22, 4, [-1, 0], "IT HEARS\nTHE ROCK"],
      [15, 9, [-1, 0], "MARK YOUR\nWAY BACK"],
      [4, 2, [0, -1], "THEY SEALED\nIT IN"],
      [11, 9, [-1, 0], "3 FUSES"],
      [24, 17, [-1, 0], "GO NOW"],
    ],
    smears: [[5.0, 5.0, -0.7], [53.0, 5.0, 0.0], [19.0, 11.0, 0.7], [55.0, 25.0, -0.7], [23.0, 39.0, 0.0]],
    grid: [
      '#############################',
      '######.............##########',
      '##FB...#####......###B.C..F##',
      '##.....#####C.....###......##',
      '##...O.<####.*....##>..*...##',
      '##.######F..B....O.##...#..##',
      '##.######...##.#^#.#######.##',
      '##.######...##.###.#######.##',
      '##.#v####...##.###.#######.##',
      '##..*....#....O*...#....M..##',
      '####.#########.######.#.#...#',
      '####.####......######.#.....#',
      '#....####.P..#.######.#.#.OF#',
      '####.####....>.###......#^###',
      '####.#####.###.###.##.#.#####',
      '##......O.....*........*..###',
      '##..##.####..###.#.##.#^#.###',
      '##..##.####..###.#.##.###.###',
      '#>..##.####..<##.#B##.###.###',
      '##..##.####F.###.#.##.###.###',
      '##FB#>.#######.#.>.##.###.###',
      '######.#######.#.#F##.#v#.###',
      '###.....O.####.#.####.C....##',
      '###B.S.*..####.#.####.....B##',
      '###...........O.......*..O.##',
      '###.....C.######.####......##',
      '################X############',
    ],
  },
  forest,
  warehouse,
  hospital,
  farm,
  subway,
  lodge,
}

export const DEFAULT_MAP = 'original';
export const MAP_CHOICES = [
  { id: DEFAULT_MAP, name: 'Hospital Basement', description: 'The original hospital basement.' },
  ...Object.values(MAPS),
];

/** No ?map=, or an unknown one, loads the original map. */
function selectMap() {
  if (typeof location === 'undefined') return null;
  const id = new URLSearchParams(location.search).get('map');
  return id && Object.hasOwn(MAPS, id) ? MAPS[id] : null;
}

export const selectedMap = selectMap();
