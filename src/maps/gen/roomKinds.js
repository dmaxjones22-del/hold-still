// The rooms and places that grow.js can add to a map: how each is laid out, and what its low ('=') and tall ('%') props
// are. The props themselves are built in decor/rooms.js. A map can give a room its own surfaces in expand.js.
const room = (lay, low, tall, label = '', skin = undefined) => ({ lay, low, tall, label, skin });
export const ROOMS = {
  hole: room('none'), air: room('none'), well: room('none'),
  hall: room('hall', 'trolley', 'cabinet'), tunnel: room('hall', 'rubble', 'props'), store: room('aisles', 'crates', 'rack', 'STORES'),
  // below ground
  plant: room('pillars', 'pump', 'tank', 'PLANT'), coal: room('scatter', 'coal', 'props', 'COAL'), pipes: room('pillars', 'valve', 'tank', 'PIPES'), cistern: room('pillars', 'puddle', 'column', 'CISTERN'), bones: room('scatter', 'bones', 'boneshelf'),
  oldcells: room('beds', 'bucket', 'bars', 'CELLS'), laundry: room('tables', 'basket', 'washer', 'LAUNDRY'), pumps: room('pillars', 'pump', 'tank', 'PUMPS'), workshop: room('tables', 'bench', 'toolwall', 'WORKSHOP'), records: room('aisles', 'papers', 'files', 'RECORDS'),
  wine: room('aisles', 'barrel', 'wine', 'WINE'), larder: room('aisles', 'sacks', 'jars', 'LARDER'), roots: room('scatter', 'sacks', 'jars'), still: room('pillars', 'barrel', 'boilerpot'),
  crypt: room('rows', 'tomb', 'angel'), ossuary: room('wall', 'bones', 'boneshelf'), chapelbelow: room('rows', 'pew', 'altar'), vaults: room('beds', 'tomb', 'column'),
  gallery: room('scatter', 'rubble', 'props'), face: room('scatter', 'cart', 'props'), powder: room('scatter', 'powder', 'props'), crystal: room('scatter', 'crystal', 'stalagmite'), pool: room('scatter', 'puddle', 'stalagmite'), winch: room('centre', 'cart', 'winch'), mess: room('tables', 'table', 'cabinet'),
  seacave: room('scatter', 'rocks', 'stalagmite'), smugglers: room('scatter', 'crates', 'boat'), boatstore: room('scatter', 'lobster', 'boat'), wrecktimber: room('scatter', 'planks', 'props'),
  relay: room('aisles', 'crates', 'relay', 'RELAY'), oldtrack: room('scatter', 'planks', 'column'), signal: room('tables', 'console', 'relay', 'SIGNALS'), ratway: room('scatter', 'puddle', 'column'),
  // school
  classroom: room('tables', 'desk', 'cabinet', 'CLASS'), science: room('tables', 'labbench', 'skeleton', 'SCIENCE'), art: room('tables', 'easel', 'cabinet', 'ART'), staff: room('centre', 'sofa', 'lockers', 'STAFF'), sewing: room('tables', 'sewing', 'mannequin', 'NEEDLEWORK'), changing: room('rows', 'bench2', 'lockers', 'CHANGING'), theatreprops: room('scatter', 'crates', 'mannequin', 'PROPS'), library: room('aisles', 'papers', 'books', 'LIBRARY'),
  // homes and wards
  bedroom: room('beds', 'nightstand', 'wardrobe'), parlour: room('centre', 'sofa', 'books'), kitchen: room('tables', 'stove', 'fridge', 'KITCHEN'), bath: room('wall', 'bathtub', 'screen', 'BATHS'), living: room('centre', 'sofa', 'tv'), nursery: room('beds', 'toybox', 'dollhouse', 'NURSERY'), dormitory: room('beds', 'nightstand', 'wardrobe', 'DORMITORY'), attic: room('scatter', 'trunk', 'mannequin'), sickroom: room('beds', 'nightstand', 'screen', 'SICK ROOM'), schoolroom: room('tables', 'desk', 'cabinet'), dining: room('rows', 'table', 'cabinet', 'DINING'),
  cell: room('beds', 'bucket', 'screen'), hydro: room('wall', 'bathtub', 'tank', 'HYDRO'), electro: room('centre', 'chair2', 'relay', 'TREATMENT'), office: room('tables', 'desk', 'files', 'OFFICE'), day: room('tables', 'table', 'books', 'DAY ROOM'), morgue: room('tables', 'slab', 'drawers', 'MORGUE'),
  // big working places
  loading: room('scatter', 'pallet', 'crateStack', 'LOADING'), cold: room('aisles', 'crates', 'carcass', 'COLD STORE'), truckbay: room('scatter', 'pallet', 'truck', 'BAY'), packing: room('rows', 'conveyor', 'rack', 'PACKING'), control: room('tables', 'console', 'relay', 'CONTROL'), canteen: room('rows', 'table', 'fridge', 'CANTEEN'), lockersroom: room('rows', 'bench2', 'lockers', 'LOCKERS'), filters: room('pillars', 'valve', 'tank', 'FILTERS'),
  // stations
  tickets: room('pillars', 'turnstile', 'column', 'TICKETS'), kiosk: room('wall', 'counter', 'rack', 'KIOSK'), lostprop: room('aisles', 'trunk', 'rack', 'LOST PROPERTY'), waiting: room('rows', 'bench2', 'column', 'WAITING'), cavedin: room('scatter', 'rubble', 'rubbleheap', 'STREET CLOSED'),
  // galleries
  masks: room('pillars', 'casing', 'mannequin', 'MASKS'), bonesHall: room('scatter', 'casing', 'skeleton', 'BONES'), armour: room('pillars', 'casing', 'armour', 'ARMOUR'), clocks: room('wall', 'casing', 'bigclock', 'CLOCKS'), taxidermy: room('tables', 'bench', 'mannequin', 'WORKROOM'), jarsroom: room('aisles', 'casing', 'jars', 'SPECIMENS'), statues: room('pillars', 'casing', 'angel', 'STATUES'), mirrors: room('scatter', 'trunk', 'mirror'),
  // lodge, lighthouse, village, farm
  guest: room('beds', 'nightstand', 'wardrobe'), billiards: room('centre', 'billiard', 'books', 'GAMES'), skistore: room('aisles', 'bench2', 'skis', 'SKIS'), watch: room('centre', 'console', 'lens', 'WATCH ROOM'), netloft: room('scatter', 'lobster', 'nets'), bunk: room('beds', 'trunk', 'wardrobe'), grain: room('scatter', 'sacks', 'hay'), seed: room('aisles', 'sacks', 'jars'), dairy: room('tables', 'churn', 'cabinet'), tack: room('wall', 'bench', 'toolwall'),
  tatami: room('centre', 'lowtable', 'paperscreen'), futon: room('beds', 'nightstand', 'paperscreen'), baths: room('tables', 'woodtub', 'paperscreen'), silk: room('aisles', 'basket', 'loom'), dolls: room('wall', 'dollrow', 'paperscreen'),
  studio: room('scatter', 'plinth', 'angel', 'STUDIO'), potting: room('tables', 'pots', 'jars', 'POTTING'), mausoleum: room('rows', 'tomb', 'angel'),
  // out of doors
  pumpkins: room('crop', 'pumpkin', 'scarecrow', '', ['soil']), sunflowers: room('crop', 'sunflower', 'scarecrow', '', ['soil']), haymeadow: room('scatter', 'bale', 'haystack', '', ['meadow']), orchard: room('trees', 'bale', 'cartwood', '', ['meadow']), sheepfold: room('scatter', 'trough', 'haystack', '', ['grass']),
  roses: room('crop', 'rosebed', 'angel', '', ['lawn']), lilypond: room('scatter', 'pots', 'angel', '', ['lawn']), brokenstatues: room('scatter', 'plinth', 'angel', '', ['gravel']), frozenpond: room('scatter', 'snowrock', 'snowtree', '', ['snow']), pinerun: room('trees', 'snowrock', 'snowman', '', ['snow']), sheds: room('scatter', 'sledge', 'skis', '', ['snow']),
  boatyard: room('scatter', 'lobster', 'boat', '', ['shingle']), foghorn: room('scatter', 'rocks', 'foghorn', '', ['shingle']), whalebones: room('scatter', 'rocks', 'ribs', '', ['shingle']),
  paddy: room('crop', 'rice', 'scarecrow', '', ['soil']), bamboogrove: room('scatter', 'stonelantern', 'bamboo', '', ['meadow']), market: room('scatter', 'crates', 'stall', '', ['cobbles']), shrinehill: room('scatter', 'stonelantern', 'torii', '', ['gravel']),
  cages: room('scatter', 'crates', 'cage', '', ['straw']), trailers: room('scatter', 'crates', 'trailer', '', ['trodden']), swings: room('scatter', 'crates', 'stall', '', ['trodden']), games: room('scatter', 'bench2', 'stall', '', ['trodden']),
  burnt: room('scatter', 'planks', 'burnttree', '', ['track']), campsite: room('scatter', 'logs', 'tent', '', ['meadow']), stonering: room('scatter', 'rocks', 'monolith', '', ['meadow']), clearing: room('trees', 'logs', 'monolith', '', ['grass']),
  soldiersfield: room('crop', 'cross', 'angel', '', ['lawn']), sunkgraves: room('scatter', 'tombstone', 'angel', '', ['track']), willowgrove: room('trees', 'tombstone', 'angel', '', ['meadow']), newgraves: room('crop', 'tombstone', 'angel', '', ['soil']),
  peat: room('scatter', 'peatstack', 'monolith', '', ['soil']), sheeppens: room('scatter', 'trough', 'haystack', '', ['grass']), barrow: room('scatter', 'rocks', 'monolith', '', ['heather']), wreckfield: room('scatter', 'planks', 'boat', '', ['shingle']),
};
