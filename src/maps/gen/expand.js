// What grows round each map: its new floors from the bottom up ('main' is the one it always had), the wing beside it, and
// for the ones out of doors the places next to each other. See grow.js for how it is built and roomKinds.js for the rooms.
import { grow } from './grow.js';

const floor = (name, label, style, kinds, skin, words, extra = {}) => ({ name, label, style, kinds, skin, words, ...extra });
const STONE = ['cellarFloor', 'cellarWall', 'blockwork'], CONCRETE = ['cellarFloor', 'wardConcreteWall', 'blockwork'];

export const GROWTH = {
  original: {
    rise: 4, skin: ['cellarFloor', 'cellarWall', 'wardCeiling'], wing: ['laundry', 'plant', 'records', 'morgue', 'store'], label: 'Basement', words: ['IT GOES\nDEEPER'],
    floors: [floor('tunnels', 'Deep tunnels', 'cells', ['pipes', 'cistern', 'oldcells', 'coal', 'bones', 'pumps', 'morgue'], ['cellarFloor', 'furnaceWall', 'blockwork'], ['NOBODY\nDUG THESE', 'WATCH\nTHE GAUGES', 'DONT\nBREATHE'], { hall: 'tunnel', low: 6, high: 10, tall: 6, extra: 0.4 }), 'main'],
    description: 'Under the old hospital, and under that. A roaring boiler hall, a steam tunnel all the way round, and older tunnels below that nobody will admit to digging. Watch the pressure gauges.',
  },
  school: {
    rise: 4, skin: ['schoolLino', 'schoolHall', 'wardCeiling'], wing: ['art', 'staff', 'office', 'classroom', 'store'], words: ['NO RUNNING'],
    floors: [floor('basement', 'Basement', 'cells', ['plant', 'theatreprops', 'changing', 'store', 'coal', 'workshop', 'records'], ['cellarFloor', 'schoolWash', 'blockwork'], ['IT LIVED\nDOWN HERE', 'HOLD\nSTILL'], { low: 7, high: 11, tall: 7, extra: 0.5 }), 'main',
      floor('upstairs', 'Upstairs', 'halls', ['science', 'art', 'classroom', 'sewing', 'library', 'classroom'], ['parquet', 'schoolRoom', 'wardCeiling'], ['LATE\nAGAIN', 'WATCH\nTHE CLOCKS'], { halls: 2, low: 8, high: 12 })],
    description: 'Closed after the last bell. Three classroom wings and an assembly hall, science and art rooms above looking down into the gym, and a basement full of old scenery. Watch the clocks.',
  },
  mine: {
    rise: 5, lift: 1, skin: ['mineFloor', 'mineRock', 'mineRoof'], wing: ['mess', 'powder', 'winch', 'store'], wingHall: 'tunnel', label: 'Second level', words: ['LAMPS\nOUT'],
    floors: [floor('deep', 'Deep level', 'caves', ['pool', 'crystal', 'seacave', 'gallery', 'cistern'], ['mineLake', 'mineRock', 'mineRoof'], ['DONT\nDIG HERE', 'IT WAS\nASLEEP'], { hall: 'tunnel', chambers: 9, size: 3.8, width: 2 }), 'main',
      floor('old', 'Old workings', 'caves', ['face', 'gallery', 'powder', 'winch', 'mess'], ['mineFloor', 'mineRock', 'planks'], ['1911\nALL LOST', 'LISTEN\nFOR BIRDS'], { hall: 'tunnel', chambers: 11, size: 2.6, width: 1 })],
    description: 'Three levels dug round one shaft: old timbered workings at the top, crystal caves and black pools at the bottom. A cart still rolls on the rails. If a canary drops off its perch, get out.',
  },
  flooded: {
    rise: 4.4, lift: 0.4, skin: ['pumpBed', 'pumpWall', 'blockwork'], wing: ['pumps', 'filters', 'control', 'store'], words: ['IT WADES'],
    floors: [floor('culverts', 'Culverts', 'great', ['cistern', 'pipes', 'cistern', 'filters'], ['pumpBed', 'pumpBrick', 'pumpBrick'], ['THE WATER\nREMEMBERS', 'STAND\nSTILL'], { hall: 'tunnel' }), 'main',
      floor('catwalks', 'Control level', 'rings', ['control', 'filters', 'office', 'workshop', 'lockersroom', 'pumps'], ['pumpGrate', 'pumpWall', 'blockwork'], ['KEEP IT\nRUNNING', 'RIPPLES'], {})],
    description: 'A drowned pumping station built in rings round a deep sump, with a control level above and brick culverts below. The water shows you where something is walking.',
  },
  warehouse: {
    rise: 4.4, lift: 0.4, top: 3.4, skin: ['slab', 'officeWall', 'blockwork'], wing: ['packing', 'lockersroom', 'canteen', 'cold'], outer: 'claddingOut', words: ['CLOCK\nOUT'],
    floors: [floor('loading', 'Loading level', 'great', ['loading', 'truckbay', 'cold', 'loading'], ['slab', 'blockwork', 'blockwork'], ['NIGHT SHIFT\nNEVER LEFT', 'HOLD\nSTILL'], { hall: 'loading' }), 'main',
      floor('offices', 'Offices and catwalks', 'halls', ['office', 'records', 'control', 'canteen', 'lockersroom', 'store'], ['carpet', 'officeWall', 'acoustic'], ['IT CAN SEE\nTHE FLOOR', 'LIGHTS ON\nIT IS NEAR'], { halls: 2, low: 7, high: 11 })],
    description: 'A loading level, six bays of racking, and offices above with catwalks out over the shop floor. The conveyor will not switch off, and the lights come on for anything that moves.',
  },
  farm: {
    rise: 4, beyond: 'Fields and granary', strip: 26, edge: '.', fence: true, divide: '-', ground: 'yard', skin: ['planks', 'siding', 'planks'], outer: 'barnRed', areas: ['pumpkins', 'haymeadow', 'orchard', 'sunflowers', 'sheepfold'], wing: ['grain', 'dairy', 'tack', 'kitchen', 'seed'], words: ['GRANARY\nKEEP SHUT'],
    floors: [floor('cellars', 'Root cellars', 'cells', ['roots', 'larder', 'wine', 'bones', 'store', 'still'], ['earth', 'earth', 'planks'].map((s, i) => (i === 0 ? 'mineFloor' : s)), ['WE KEPT\nTHE OTHERS', 'IT DIGS'], { hall: 'tunnel', low: 6, high: 9, tall: 6, extra: 0.35 }), 'main',
      floor('loft', 'Granary loft', 'air', ['bunk', 'grain', 'attic', 'seed', 'netloft'].slice(0, 4), ['planks', 'barnBoards', 'planks'], ['THEY SLEPT\nUP HERE'])],
    description: 'A corn maze that is never cut the same way twice, and beside it pumpkins, hay meadow, orchard and a red granary with a loft on top and cellars running under everything. The corn moves when something is in it.',
  },
  subway: {
    rise: 5.4, lift: 1.4, top: 3.6, skin: ['platform', 'stationTile', 'blockwork'], wing: ['relay', 'signal', 'waiting', 'store'], label: 'Platforms', words: ['NO TRAINS\nJUST IT'],
    floors: [floor('service', 'Service tunnels', 'halls', ['relay', 'pumps', 'oldtrack', 'signal', 'ratway', 'mess'], ['ballast', 'tunnel', 'blockwork'], ['LINE 5\nNEVER OPENED', 'STILL\nWARM'], { hall: 'tunnel', halls: 3, low: 9, high: 15 }), 'main',
      floor('concourse', 'Ticket hall', 'great', ['tickets', 'tickets', 'waiting', 'cavedin'], ['wardTerrazzo', 'stationTile', 'blockwork'], ['LINE 4\nCLOSED', 'READ\nTHE BOARDS'], { hall: 'tickets', wing: ['kiosk', 'lostprop', 'kiosk', 'control'] })],
    description: 'All of it underground: a ticket hall whose street stairs have caved in, two platforms with a stalled train you have to climb through, and service tunnels below. The boards still count down, but not to a train.',
    hint: 'The generator is in the pump room, behind the open track on the platform level.',
  },
  lodge: {
    rise: 4, top: 3, beyond: 'The slope', strip: 24, edge: 'T', ground: 'slope', groundFloor: 'snow', skin: ['planks', 'logs', 'planks'], outer: 'logsOut', areas: ['frozenpond', 'pinerun', 'sheds', 'pinerun'], wing: ['skistore', 'billiards', 'kitchen', 'dining', 'parlour'], words: ['SNOWED\nIN'],
    floors: [floor('cellar', 'Cellars', 'cells', ['wine', 'larder', 'plant', 'laundry', 'store', 'skistore'], STONE, ['COLD\nHANDS', 'IT CAME\nIN WITH US'], { low: 6, high: 10, tall: 6, extra: 0.45 }), 'main',
      floor('guests', 'Guest floor', 'air', ['guest', 'guest', 'parlour', 'bath'], ['planks', 'logs', 'rafters'], ['DO NOT\nDISTURB'])],
    description: 'A snowed-in lodge with cellars below and an annexe of guest rooms, and outside a frozen pond, a pine run and equipment sheds under the slope where the lift still turns. Whatever is out there leaves footprints.',
  },
  garden: {
    rise: 4, beyond: 'Rose garden and workshop', strip: 26, edge: '#', divide: '%', ground: 'walk', groundFloor: 'gravel', skin: ['marble', 'gardenWall', 'blockwork'], areas: ['roses', 'lilypond', 'brokenstatues', 'orchard'], wing: ['studio', 'potting', 'studio', 'mausoleum'], words: ['UNFINISHED'],
    floors: [floor('tunnels', 'Under the garden', 'cells', ['statues', 'crypt', 'cistern', 'studio', 'vaults', 'store'], ['cobbles', 'gardenWall', 'blockwork'], ['HE CARVED\nFROM LIFE', 'DONT\nBLINK'], { hall: 'tunnel', low: 6, high: 11, tall: 6, extra: 0.4 }), 'main'],
    description: 'Clipped hedges, colonnades, rose beds and far too many statues, with the sculptor’s workshop at the end and the tunnels where he kept the rest. When the doves go up, something moved.',
  },
  apartments: {
    rise: 3.7, top: 2.9, skin: ['aptLino', 'aptHall', 'wardCeiling'], wing: ['living', 'bedroom', 'kitchen', 'laundry'], words: ['RENT\nDUE'],
    floors: [floor('basement', 'Basement', 'cells', ['plant', 'store', 'laundry', 'coal', 'workshop', 'pipes'], CONCRETE, ['THE DUCTS\nSTART HERE', 'HOLD\nSTILL'], { low: 6, high: 10, tall: 6, extra: 0.5 }), 'main',
      floor('second', 'Second floor', 'cells', ['living', 'bedroom', 'kitchen', 'bath', 'bedroom', 'living'], ['aptLino', 'aptPaper', 'wardCeiling'], ['THEY BANG\nON THE PIPES', 'FLAT 9\nIS EMPTY'], { low: 5, high: 8, tall: 5, extra: 0.4 }),
      floor('third', 'Third floor', 'halls', ['living', 'bedroom', 'kitchen', 'attic', 'nursery'], ['aptLino', 'aptHall', 'wardCeiling'], ['LOOK\nUP', 'IT NEVER\nUSES DOORS'], { halls: 3, low: 6, high: 9 })],
    description: 'Four floors of nobody round one light well. Small flats, thin walls, holes between neighbours, and ducts over every room. Listen to the ducts, and watch them shake.',
    hint: 'The generator is in the ground floor boiler room, below the light well.',
  },
  lighthouse: {
    rise: 4, strip: 24, edge: '=', divide: '=', ground: 'shore', skin: ['planks', 'limewash', 'planks'], areas: ['boatyard', 'foghorn', 'whalebones'], wing: ['bunk', 'kitchen', 'netloft', 'store'], words: ['KEEPERS\nONLY'],
    floors: [floor('cave', 'Sea cave', 'caves', ['seacave', 'pool', 'smugglers', 'wrecktimber', 'boatstore'], ['shingle', 'mineRock', 'mineRoof'], ['THE TIDE\nBRINGS IT', 'KEEP A\nLIGHT'], { hall: 'tunnel', chambers: 10, size: 3.4, width: 2 }), 'main',
      floor('quarters', 'Keepers’ quarters', 'air', ['bunk', 'parlour', 'bunk', 'bath'], ['planks', 'limewash', 'planks'], ['THREE\nKEEPERS']), floor('watch', 'Watch room', 'air', ['watch', 'signal', 'attic', 'watch'], ['planks', 'limewash', 'planks'], ['TWO\nKEEPERS'])],
    description: 'A lighthouse on scattered rocks, with a boatyard, a foghorn and the bones of a whale along the shore, the keepers’ barracks beside it and a sea cave underneath. Moths gather at the lamps it is close to.',
  },
  orphanage: {
    rise: 4, skin: ['planks', 'orphanHall', 'planks'], wing: ['sickroom', 'schoolroom', 'office', 'laundry'], words: ['LIGHTS\nOUT'],
    floors: [floor('cellar', 'Cellars', 'cells', ['larder', 'coal', 'laundry', 'oldcells', 'store', 'dollstore'].map((k) => (k === 'dollstore' ? 'attic' : k)), STONE, ['NAUGHTY\nSTEPS', 'COUNT\nTO TEN'], { low: 6, high: 10, tall: 6, extra: 0.45 }), 'main',
      floor('dormitories', 'Dormitories', 'halls', ['dormitory', 'nursery', 'dormitory', 'bath', 'sickroom', 'attic'], ['planks', 'orphanRoom', 'planks'], ['ALL IN\nBED', 'IT SINGS\nTO THEM'], { halls: 2, low: 8, high: 13 })],
    description: 'An orphanage built like a cross, with a music box at its heart, long dormitories above looking down into the hall, and cellars nobody talks about. The toys start moving before it arrives.',
  },
  museum: {
    rise: 4.7, lift: 0.7, top: 3.7, skin: ['marble', 'museumWall', 'blockwork'], wing: ['statues', 'jarsroom', 'office', 'masks'], words: ['DO NOT\nTOUCH'],
    floors: [floor('storage', 'Storage', 'cells', ['store', 'taxidermy', 'jarsroom', 'statues', 'store', 'records'], ['cellarFloor', 'museumStone', 'blockwork'], ['NOT ON\nDISPLAY', 'HE COUNTS\nTHEM'], { low: 8, high: 13, tall: 7, extra: 0.5 }), 'main',
      floor('upper', 'Upper galleries', 'halls', ['masks', 'armour', 'clocks', 'bonesHall', 'statues', 'mirrors'], ['marbleCheck', 'museumRed', 'blockwork'], ['LOOK\nDOWN', 'ONE IS\nWARM'], { halls: 2, low: 9, high: 14, hall: 'statues' })],
    description: 'Galleries of stuffed animals and wax people opening off a rotunda, a balcony of masks and armour above, and storage below for whatever is not on display. The great pendulum swings toward it.',
  },
  carnival: {
    strip: 34, edge: '.', fence: true, divide: '-', ground: 'midway', skin: ['trodden', 'canvasStripe', 'canvasTop'], areas: ['cages', 'trailers', 'games', 'swings'], words: [],
    description: 'A travelling carnival that stopped travelling. Tents, a carousel, a hall of mirrors, and beyond the midway the animal cages, the game stalls and the performers’ trailers. The bulbs go out wherever it stands.',
  },
  asylum: {
    rise: 4, skin: ['cellarCheck', 'asylumWall', 'wardCeiling'], wing: ['office', 'sickroom', 'day', 'records'], words: ['ROUNDS\nAT NINE'],
    floors: [floor('tunnels', 'Service tunnels', 'cells', ['oldcells', 'pipes', 'laundry', 'electro', 'morgue', 'bones', 'records'], ['cellarFloor', 'cellarTile', 'blockwork'], ['THEY WHEELED\nTHEM DOWN', 'NO BELLS\nHERE'], { hall: 'tunnel', low: 6, high: 9, tall: 6, extra: 0.4 }), 'main',
      floor('closed', 'Closed ward', 'halls', ['cell', 'cell', 'hydro', 'cell', 'electro', 'day'], ['cellarCheck', 'asylumGreen', 'wardCeiling'], ['CLOSED\n1954', 'HOLD\nSTILL'], { halls: 3, low: 5, high: 8 })],
    description: 'Dozens of little cells and no straight way through them, a closed ward above and service tunnels below. It does not use the doors. The bell boards light up for whichever part it is in.',
  },
  cemetery: {
    rise: 4, beyond: 'New ground and chapel', strip: 26, edge: 'T', ground: 'paths', skin: ['marble', 'gardenWall', 'blockwork'], areas: ['soldiersfield', 'sunkgraves', 'willowgrove', 'newgraves'], wing: ['mausoleum', 'chapelbelow', 'mausoleum', 'ossuary'], words: ['REST'],
    floors: [floor('crypts', 'Crypts', 'cells', ['crypt', 'ossuary', 'vaults', 'crypt', 'chapelbelow', 'bones'], ['cobbles', 'museumStone', 'blockwork'], ['IT WEEPS\nBELOW', 'LEAVE\nNO SCENT'], { hall: 'tunnel', low: 6, high: 10, tall: 6, extra: 0.35 }), 'main'],
    description: 'Yew-dark paths that only ever loop, a soldiers’ field, flooded graves and a willow grove, and crypts running under all of it. It follows where you have walked. Grave candles go out as it passes.',
  },
  moor: {
    strip: 34, edge: '.', fence: true, divide: '|', ground: 'moor', skin: ['moorGrass', 'drystone', 'planks'], areas: ['peat', 'sheeppens', 'barrow', 'wreckfield'], words: [],
    description: 'Fog, heather and miles of low stone wall: sheep pens, peat cuttings and an old barrow, with a dying fishing hamlet along one side. You will see it before it matters. Every weathervane points at it.',
  },
  forest: {
    strip: 34, edge: 'T', ground: 'woods', skin: ['needles', 'mud', 'planks'], areas: ['burnt', 'campsite', 'stonering', 'clearing'], words: [],
    description: 'Trails wandering through black pine: a cabin, a lookout, an abandoned bus, a burnt clearing, somebody’s camp and older things standing in rings. Fireflies go dark when something passes.',
  },
  village: {
    rise: 3.8, beyond: 'Fields and long house', strip: 26, edge: 'T', ground: 'lanes', skin: ['tatami', 'shoji', 'planks'], outer: 'shojiOut', areas: ['paddy', 'bamboogrove', 'market', 'shrinehill'], wing: ['baths', 'kitchen', 'tatami', 'baths', 'store'], words: ['TOO BIG\nFOR DOORS'],
    floors: ['main', floor('upper', 'Upper rooms', 'air', ['futon', 'silk', 'dolls', 'tatami'], ['tatami', 'shoji', 'planks'], ['THE ROOF\nOPENED'])],
    description: 'Small wooden houses with paper windows, rice paddies, a bamboo grove, a market and a shrine hill, and a two-storey bathhouse at the far end. It is too big for the doors. The lanterns swing hardest where it is standing.',
  },
};

/** The generator for a map, grown if there is anything written down for it. */
export const expanded = (id, make) => (GROWTH[id] ? (seed) => grow(id, make, GROWTH[id], seed) : make);
