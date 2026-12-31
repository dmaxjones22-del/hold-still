Hold Still: floor and section map format
For: Claude, who is recreating all 20 Hold Still maps. Source of truth: maxthedeveloper123/hold-still at main @ 7c48af2 (checked out at /workspace/hold-still/hold-still). Status: proposal. Nothing in the repo has been changed. The engine cannot load multi-floor maps yet. This doc defines the data Claude delivers, so the later integration is mostly wiring.

Labels used below:

[code]: read directly from the repo at 7c48af2.
[design]: decided by Max.
[proposed]: my suggestion for the new format. Not in the engine yet, and open to change.
[inferred]: my reading of intent or behaviour that the code does not state outright.
1. Overview and terminology
[design] Every map is rebuilt with 1 to 4 floors. Outdoor maps use sections instead of floors. Sections follow the same rules, laid out side by side instead of stacked.

Term	Meaning
Map	One of the 20 maps (original, school, forest, …). Keeps its current id, name and home monster.
Floor	One storey of an indoor map, stored as its own grid. Floor 0 is the entry floor.
Section	The outdoor equivalent of a floor. Same data shape, same rules. In this doc, "floor" covers sections too unless it says otherwise.
Connector	A link between two floors: stairs, a ladder, an elevator or a ramp indoors, or a gate (path, bridge, ford, tunnel mouth) between outdoor sections.
Main objective	The mission chosen for the run: any of the 10 missions in src/modes/registry.js. Every mission spreads across all floors of the map and must be finished before anyone can escape. [design]
Locked floor	A floor not yet opened in this run. Floors open one at a time, in unlockOrder.
Shut-off floor	A floor where the way onward is blocked by a mini game. Players must complete that mini game's objective before they can move on to the next floor. [design]
Mini game	A short challenge between floors, separate from the main objective. Mini games are the newest game modes designed by the "hold still" coding bot, and none of the current in-game missions (see §2.12). [design]
Station	The interactable spot where a floor's unlock or mini game is started or handed in.
Run flow [design + proposed]:

Players start on floor 0. Only floor 0 is open.
The run uses whichever mission was chosen. Its pieces are distributed across every floor. [design]
A mini game gates the way onward to a later floor. Players complete that mini game to open the connector and move on. Floors open one at a time. [design] Whether every transition is gated is open (Q1).
The main monster and Strays can follow players between floors through open connectors. [design]
Once the main objective is complete across all floors, the exit opens and players escape.
2. Data format
2.1 Principle: extend the current map object
[code] Today each map is a plain object built by a seeded generator in src/maps/gen/<map>.js, using the Plan helper in src/maps/gen/plan.js. src/maps.js exposes them lazily through MAPS. A map object has these keys:

id, name, seed, description, generatorHint, theme, title, startYaw, scrawls, smears, anchors, zones, ramps, rooms, doors, windows, extra, grid, strays, monster (plus vents on apartments, musicBox on orphanage, reachIn on village).

[proposed] A floor map is the same object, with the per-floor layout data moved into a floors array. Each entry in floors is itself a normal single-floor map object: grid, zones, ramps, rooms, doors, windows, scrawls, smears, anchors, extra, and the base/skins surfaces, plus a new objectiveAnchors list of generic placement slots. New map-level keys describe how the floors connect and progress:

map = {
  id, name, description, generatorHint, theme, monster, seed, startYaw,   // unchanged, map-wide
  layout: 'floors' | 'sections',        // new
  floors: [ Floor, Floor, ... ],        // new: 1–4 entries, index 0 first
  connectors: [ Connector, ... ],       // new
  progression: { ... },                 // new: unlock order, exit, mini-game gates
  mainObjective: { distribution: 'everyFloor' }, // new; locations live in floors[i].objectiveAnchors
  miniGameStations: [ ... ],            // new
  spawns: { ... },                      // new (floor 0 also keeps S/M/X/P in its grid, see 2.6)
  strays, vents, musicBox, reachIn,     // existing extras, now with a floor on each spot
  title,                                // existing; add floor: { floor, row, col }
}


Rules for compatibility [proposed]:

Also copy floor 0's grid, zones, ramps, rooms, doors, windows, scrawls, smears, anchors and extra to the top level of the map. The current engine then still loads floor 0 as a normal single-floor map until multi-floor support lands. This is cheap and keeps today's tests meaningful.
A map with no floors key is a legacy single-floor map. The integration treats it as one floor.
Keep the generator style: export function generateX(seed) returns the object, built with Plan + settle per floor, and the same seed always gives the same result. See §3.6.
2.2 Coordinates
[code]

Cells are 2 m × 2 m (CELL = 2 in src/level.js).
A cell is addressed as [row, col], 0-based. Row 0 is the north edge and row increases southward. Col increases eastward.
World position of a cell centre: x = (col + 0.5) * 2, z = (row + 0.5) * 2.
Heights are in metres. zones give a cell a floor height y and a ceiling top. ramps slope between heights.
[proposed] Anything that points at a cell on a multi-floor map uses { floor, cell: [row, col] }, where floor is the index in floors. Existing per-floor lists (scrawls, doors, zones, …) stay in their current form and are read relative to their own floor.

2.3 Grid legend (what the engine understands today) [code]
From src/level.js and tests/check-maps.mjs. Use only these characters. Any other character fails tests/check-maps.mjs.

Char	Meaning	Blocks movement	Blocks sight
#	wall	yes	yes
.	floor	no	no
S	player start	no	no
M	monster start	no	no
X	exit door (solid until the exit opens)	yes until open	yes until open
^ v < >	locker set into a wall; the arrow is the direction its door faces (north, south, west, east)	yes	yes
C	crates	yes	yes
H	hospital bed	yes	no
P	generator with the fuse panel	yes	yes
F	wall cabinet that may hold a fuse (must touch a #)	no	no
B	battery	no	no
O	bottle	no	no
A	adrenaline	no	no
N	music box	no	no
*	ceiling lamp	no	no
+	doorway	no	no
/	stairs/ramp cell (listed in ramps)	no	no
,	floor where items and objectives never spawn (creeks, mud)	no	no
=	low prop you can see over	yes	no
%	tall prop	yes	yes
T	tree	yes	yes
-	fence/railing running east–west	yes	no
\	`	fence/railing running north–south	yes
[proposed] Do not invent new characters for stairs between floors, gates, stations or objective pieces. Put those in the metadata lists (connectors, miniGameStations, floors[i].objectiveAnchors). The integration can then draw them without changing the legend. If a new glyph turns out to be needed, it has to be added to level.js and the tests first.

2.4 Per-floor grid rules [code unless marked]
Each floor's grid is an array of equal-length strings.

Every row must be the same width (Level throws otherwise).
The border must be closed: border cells are one of # X ^ v < > % T - | = ,. [proposed] Exception: a section gate may sit on a section's border if it is listed in connectors.
The exit X must be in the south border (row === rows - 1), with open floor directly north of it. The exit door faces north. Only the floor named in progression.exit has an X.
Every locker must open onto walkable floor.
Every walkable cell on a floor must be reachable from that floor's connector or start.
Headroom: ceiling minus floor must be at least 1.9 m on every walkable cell.
Height step between neighbouring walkable cells must be at most 0.45 m (checked by scripts/check-generated-maps.mjs). Use ramps for bigger changes inside a floor.
At most 8 lamps (*) per floor. The generated-map check enforces this per grid today. [proposed] Keep it per floor.
Fuse cabinets F: at least 3 per map today (tests/check-maps.mjs). [proposed] At least 3 across the whole map, and at least 1 on every floor, so Fuse Run can spread across all floors.
Lockers: generators aim for 5 or more per map (9 on the basement). [proposed] At least 2 hiding spots per floor.
Size today: from 27×39 (original) to 43×57 (moor). [proposed] Keep each floor within roughly 24–45 rows by 32–57 cols. Several floors multiply the total, so don't make every floor as big as today's largest map (see §3.1).
2.5 Floors vs sections
Indoor (layout: 'floors')	Outdoor (layout: 'sections')
Arrangement	Stacked. Each floor has an elevation in metres: the world height of its floor level. [proposed] Space floors about 4 m apart (3 m walls plus slab).	Side by side. Each section has an origin: [row, col] giving where its grid sits in a shared outdoor layout, used only for drawing neighbours and the minimap. [proposed]
Connectors	stairs, ladder, elevator, ramp	gate (path, bridge, ford, tunnel, fence gate)
Theme	theme.outdoor false/absent	theme.outdoor: true
[code] Outdoor maps today: forest, farm, garden, lighthouse, carnival, cemetery, moor, village. lodge is indoors but has an outdoor slope. [inferred] Treat lodge as indoor floors unless Max says otherwise.

[code] Some maps already have raised or sunken areas inside one grid through zones and ramps: the lodge gallery at y=3, subway platforms at 1/3/5, the lighthouse stair up to 4.8, the farm loft at 3, the flooded sump at −0.9. Those are not separate floors. Keep using zones and ramps for small height changes within a floor or section.

2.6 Spawns, exit, generator
[code] Level requires exactly one each of S, M, X and P in a grid. Co-op players 2–4 spawn beside S, offset by 0.7 m per slot (game.spawnFor). The monster starts at M, which must be at least 14 walking steps from S (plan.js problems).

[proposed]

Floor 0 (the start floor) keeps S, X, P and M in its grid, so it loads unchanged in today's engine.
Other floors: put exactly one M on each as that floor's monster spawn or relocation point, and no S, X or P. Today's Level will reject those floors until the integration relaxes the check (see §3.7). That is expected.
Also declare everything in spawns, which is the authoritative list:
player: { floor: 0, cell }, matching S.
coopExtra: 3 walkable cells next to S for players 2–4.
monster: { floor, cell }, matching the main M.
monsterPerFloor: one M cell per other floor.
strays: 1–3 candidate spawn cells for Strays (wildcards), on floors other than the start area.
progression.exit: { floor, cell }, matching X. [proposed] Put the exit on floor 0 so players always finish where they started and can always reach the exit. (Q4)
2.7 Connectors [design + proposed]
[design] The main monster and Strays can follow players between floors and sections through connectors. Every connector that players can use must therefore also be usable by the main monster and by Strays. [proposed]

{ id: 'stair-main', kind: 'stairs',            // stairs | ladder | elevator | ramp | gate
  a: { floor: 0, cell: [15, 3] },             // entry/landing cell on the lower floor (or section A)
  b: { floor: 1, cell: [15, 3] },             // entry/landing cell on the upper floor (or section B)
  nav: { bidirectional: true, players: true, monsters: true, strays: true, costMetres: 6 },
  travelSeconds: 2,                           // time to climb; 0 for a gate you walk through
  noise: 12,                                  // loudness of using it (stairs creak, elevator rattles)
  sense: { sound: 0.5, sight: false },        // how sound and sight pass through while open
  gate: { miniGameStation: 'mg-upper' } }     // id in miniGameStations; null only for an ungated connector


Connector kind	Players	Main monster	Strays
stairs	yes	yes	yes
ramp	yes	yes	yes
gate (between outdoor sections)	yes	yes	yes
ladder	yes	yes	yes
elevator	yes	yes	yes
A monster without a climbing animation can use a short transition on ladders and elevators. [proposed] All connectors are two-way, so monsters can follow players back as well.

Navigation links [proposed]

Each connector is a navigation link between the nodes (a.floor, a.cell) and (b.floor, b.cell). nav.costMetres is the extra path cost of crossing it, on top of walking to the endpoint. Use about 2 for a gate and 6 for a climb.
If a corridor belongs to the connector, list its cells in an optional via array of { floor, cell }, in walking order. Every via cell must be walkable and clear.
The link is enabled only when its gate is open. Monsters and Strays use the same open/closed state as players, so they can't skip into a floor players haven't opened. [proposed]
When a gate changes state, the engine invalidates cached monster paths.
Endpoint clearance [proposed]

Both endpoints must be bare floor .. The only exception is an outdoor gate on a section border, or a doorway that serves as a gate, which may be a + cell.
Each indoor endpoint needs at least 2 orthogonally adjacent walkable neighbours that connect to the rest of that floor. An outdoor gate needs a clear inward route to the rest of its section.
Keep the endpoint and its 4 orthogonal neighbours free of objective anchors, mini-game anchors and stations, loose item pickups, spawn points and locker fronts. Don't put blocking decor there.
Headroom at both endpoints must be at least 2.4 m indoors [proposed], and never below the 1.9 m minimum.
Give each pair of neighbouring floors in unlockOrder at least one connector. Two is better, so one blocked stair doesn't trap anyone (Q6).
For a stacked indoor floor, a and b may share [row, col] (a stairwell in the same footprint) or differ.
For sections, via can hold the path cells between the two gate cells when the path is drawn on one section's grid.
Elevators and ladders are metadata only. Their art is the integration's job unless Claude supplies decor (see 2.11).
2.8 Progression: unlocking and shutdown [design + proposed]
[design] A floor can be shut off by a mini game: players must complete that mini game's objective before they can move on to the next floor. Mini games are the gates between floors and sections.

progression: {
  startFloor: 0,
  exit: { floor: 0, cell: [17, 10] },
  unlockOrder: [0, 1],                        // floors in the order they open
  unlock: [                                   // how each later floor opens
    { floor: 1, trigger: 'miniGame', miniGameStation: 'mg-upper' },
  ],
}


unlock[i].miniGameStation and every gated connector's gate.miniGameStation refer to an entry in miniGameStations by its id.
[design] Completing that station's mini game unlocks the path to the next floor. [proposed] The floor then opens for everyone in co-op.
If two connectors lead to the same gated floor, both refer to the same mini-game station, so neither can bypass it. [proposed]
The mini-game station and all of its anchors must be on a floor that is already open before the target floor. Normally that is the previous floor in unlockOrder. Otherwise players could never open the path.
The examples gate every transition. If some transitions are not gated, use gate: null on those connectors and trigger: 'open' for that floor, still opening floors one at a time (Q1).
Floor 0 starts open. A one-floor map has no unlock entries.
[proposed] Finishing a mini game only opens the path. It doesn't complete part of the main objective, and progress on the main objective doesn't open a gated floor by itself.
It is open whether an already opened path can shut off again later in the run (Q1). If it can, the same station and gate references are reused.
2.9 Main objective [design + proposed]
[design] Every mission spreads across all floors or sections. Whatever mission is the run's main objective, its steps, pickups and stations are distributed across every floor. The map does not fix which mission is played and does not contain Fuse Run-specific steps. Instead, every floor provides generic placement slots that any mission can use.

mainObjective: { distribution: 'everyFloor' },   // map-level; the mission itself comes from the run
// inside each entry of floors:
objectiveAnchors: [
  { id: 'f0-pickup-1',  type: 'pickup',  cell: [2, 3] },
  { id: 'f0-cabinet-1', type: 'cabinet', cell: [2, 1] },
  { id: 'f0-station-1', type: 'station', cell: [11, 6] },
  { id: 'f0-photo-1',   type: 'photo',   cell: [4, 7] },
  { id: 'f0-area-1',    type: 'area',    cell: [11, 15] },
],


Anchor type	Where to put it	What uses it
pickup	Bare .; preferably near a wall so loose items look natural	Keycard, code notes, Crying Radio, fuel, car keys, camera, medicine, the survivor
cabinet	Every existing F cabinet cell	Fuse Run fuses, which stay inside F cabinets
station	Bare . with at least 3 walkable neighbours	Radio cradle, beacon fires, Lockdown breaker panels and blast door
photo	Bare . with at least 3 walkable neighbours and a clear view from at least one neighbour within 8 m	Evidence anomalies
area	Open bare floor with at least 3 walkable neighbours; prefer a clear 3×3 area	Supply Run safe room (radius 3.2 m today), Getaway vehicle, Beacons extraction, any extra timed-mission steps
Minimums [proposed]

Type	Every floor of a multi-floor map	A one-floor map
pickup	3	4
cabinet	1	3
station	2	3
photo	3	5
area	1	1
Provide extra anchors beyond the minimum where there is room, spread through different rooms.
Anchor ids are unique across the whole map.
Anchors must be walkable and not ,. Don't put two anchors on the same cell.
Don't put anchors on spawns, connector endpoints or their approach cells, in front of lockers, on doorways or directly beside a doorway, or on the cell north of X. The generator P stays where it is; Fuse Run still delivers to it.
A main-objective piece on a later floor becomes reachable when that floor opens.
How the engine distributes a mission [proposed]

At the start of a run, use the map seed and the chosen mission to assign that mission's pieces to anchors. All co-op players get the same assignment.
Put at least one required piece on every floor, then place the rest across the floors.
Map each existing anchor key from docs/MODE-ANCHORS.md to a generic type:
Mission	Existing pieces [code]	Generic placement [proposed]
fuses	3 fuses in F cabinets; generator P	Fuses in cabinet anchors on different floors; final delivery to P
keycard	keycard, notes ×3	4 pickup anchors
radio	radio, cradle	pickup + station
rescue	survivor	pickup for the survivor
dawn	none (timer only)	No existing pieces; area anchors are available if steps are added
getaway	fuel ×2, keys, vehicle	3 pickup anchors + area for the vehicle
evidence	camera, anomalies ×5	pickup on floor 0 for the camera + 5 photo anchors
beacons	beacons ×3, extract	3 station anchors + area or exit approach for extraction
supply	medicine ×4, safeRoom	4 pickup anchors + area for the safe room
lockdown	breakers ×2, blastDoor	2 station anchors + station or exit approach for the blast door
Some missions have fewer pieces than a map may have floors: Radio has 2 pieces, Rescue has 1, Dawn has none, and Lockdown has 3. Fuse Run has 3 fuses, which covers a 4-floor map only if the final delivery to P counts as a separate floor's piece, and that depends on where P is. The integration may need to add steps or scale counts for these missions. Claude still provides the full set of anchors on every floor (Q11).
On new multi-floor maps, leave out mission-specific map.anchors, or keep them only as legacy data for floor 0. If both exist, the new distributor uses objectiveAnchors.
2.10 Mini-game stations [proposed]
miniGameStations: [
  { id: 'mg-upper', floor: 0, cell: [14, 17],
    miniGames: [],                                      // ids of the new mini games (§2.12), to fill in once those designs are available
    serves: { floor: 1, purpose: 'unlock' },            // purpose: 'unlock' | 'optional'
    anchors: [
      { id: 'mg-upper-pickup-1',  type: 'pickup',  floor: 0, cell: [8, 3] },
      { id: 'mg-upper-station-1', type: 'station', floor: 0, cell: [11, 15] },
      { id: 'mg-upper-area-1',    type: 'area',    floor: 0, cell: [12, 6] },
    ] },
]


Minimum: one mini-game station on every floor. The station on floor n normally gates the way to floor n + 1. The last floor still gets a station, marked purpose: 'optional', as a spare (Q1). A one-floor map has no required mini-game gate but provides one spare station for consistency.
Each station has its own reserved anchors, with at least 1 pickup, 1 station and 1 area. These use the same placement rules as §2.9. They are generic because the requirements of the new mini games are not yet recorded here.
Mini-game anchors are separate from objectiveAnchors. Don't use the same cell for both.
Until the new mini-game designs are available, leave miniGames empty. Do not fill it with ids of the current missions.
2.11 Items, lockers, lighting, decor, Strays
Items [code]: B, O, A and N mark batteries, bottles, adrenaline and music boxes. Loot containers are placed automatically against walls by src/loot/place.js, and specials go into 4 containers. Hidden charm spots come from src/charmSpots.js. [proposed] Put item markers on every floor, roughly in today's amounts per floor.
Lockers [code]: ^ v < > are hiding spots. The arrow points from the locker to the floor cell in front of it.
Lighting [code]: * places a ceiling lamp, each with a shadow-casting spotlight. theme.lamp, theme.ambient, theme.fog and theme.fogDensity set the colours and fog.
Surfaces [code]: base and skins name surfaces from src/mapSurfaces.js. They are 128 px painted canvas textures with nearest-neighbour filtering, which gives the pixel look. An unknown name throws No surface called …. Valid names: slab asphalt cladding claddingOut roofDeck blockwork officeWall carpet acoustic freezer lino logs logsOut planks rafters plaster rug snow kitchenTile stone wardWall vinyl theatreTile morgueTile morgueFloor wardCorridor wardRoom wardIcu wardXray wardLobby wardRecords wardChapel wardLaundry theatreWall morgueWall wardConcreteWall wardBrick wardVinyl wardTerrazzo theatreFloor wardConcrete wardCeiling wardMoss cellarWall cellarTile furnaceWall cellarFloor cellarCheck schoolHall schoolRoom schoolGym schoolWash schoolStage parquet schoolLino mineRock mineFloor mineRoof mineLake pumpWall pumpBrick pumpGrate pumpBed gravel lawn marble gardenWall limewash aptLino aptHall aptPaper shingle orphanHall orphanRoom ballroomWall nurseryPaper museumWall museumBlue museumRed museumStone marbleCheck trodden canvasStripe canvasPurple canvasTop funhouse asylumWall asylumGreen padded paddedFloor moorGrass heather drystone cobbles lane shoji shojiOut tatami shrineRed stationTile platform platformEdge ballast tunnel vault carFloor carCeiling grass soil track barnRed barnBoards straw siding wallpaper earth needles meadow trail creekBed mud. New surfaces need engine work, so reuse these.
Decor [code]: each map has a dressing file src/decor/maps/<id>.js that reads map.rooms, map.doors and map.extra. mapDecor.js, mapAtmosphere.js and decor/zonedVenue.js switch on theme.style. [proposed] Keep each map's id and theme.style so its existing dressing can be reused or adapted per floor. Put per-floor decor anchors in that floor's extra.
Strays [code]: map.strays = { mirrors, hearth, water, perches, bodies } (from maps/gen/strays.js) feeds the Reflection, Domovoi, Kappa, Puppeteer and Krasue. vents (apartments, Crawler), musicBox (orphanage, Lullaby) and reachIn (village, Gashadokuro) are read by monster code. [proposed] Keep them, adding floor to each spot, and spread them over the floors.
2.12 Mini games [design]
[design] The mini games are not any of the current in-game missions. They are the newest game modes designed by the main coding bot, "hold still". These mini games are what gate the way onward: players must complete the mini game's objective before moving on to the next floor or section.

Pending: the designs themselves. Those newest mode designs could not be retrieved while this doc was updated. Fill in the table below from the "hold still" coding bot's design before assigning final mini-game ids. Claude can still deliver maps now by providing the generic stations and anchors in §2.10.

Mini-game id	New mode	What players do	Anchors and props needed
TBD	New modes from the "hold still" coding bot	TBD	TBD
[code] src/modes/registry.js lists the 10 current missions: fuses, keycard, radio, rescue, dawn, getaway, evidence, beacons, supply and lockdown. fuses is the default. Any of these can be the run's main objective, and every one of them spreads across all floors (§2.9). None of them is used as a mini game.

[proposed] Integration rules:

Keep a separate registry for the new mini games, so their ids can't be confused with MISSIONS.
A mini game runs alongside the main objective in the same map. It has its own props, state and co-op sync.
Completing a mini game opens only the connectors gated by its station (§2.8).
Every required mini game must be playable using only floors that are already open.
If a new mini game needs a special kind of location, add a new anchor type to the same anchor format rather than changing the grid legend.
Overlap: the main objective and a mini game can be active at the same time on the same floor. Keep their locations, props and UI clearly distinct (Q3).
2.13 Navigation and sight lines
[code]

Monster pathing is a 2D breadth-first search on one grid (Level.findPath). Sight is a 2D ray through cells (Level.canSee). Sound occlusion (src/occlusion.js) uses the same opaque cells.
Neither knows about height or floors. Two points on different floors with the same row/col look like the same place.
level.sealed (safe rooms) and level.barred (taped doors) already block cells for the monster only.
[design] The main monster and Strays can follow players between floors and sections through connectors.

[proposed]

Treat each floor as its own navigation layer. Connectors are the only edges between layers. The integration builds a layered graph from connectors, and both the main monster and every Stray use that graph for patrol, search, alert and hunt.
Every connector cell must have room to stand and turn on both sides, following the clearance rules in §2.7.
Following: when a monster sees a player go through a connector, or hears them on another floor, it keeps that player's floor index in its last-known position and paths to the connector. If it loses the player, it searches the floor where it last detected them.
Sound: an open connector carries sound between its two floors, multiplied by sense.sound (0–1). Proposed values: 0.5 for stairs, ladders, elevators and ramps; 0.8 for outdoor gates. A closed gate blocks sound for now, until Max decides (Q7). Emit the connector's own noise at both ends when a player or monster uses it.
Sight: stacked floors block sight through the floor slab. There is no sight through closed connectors. Through an open connector, sight is allowed only if sense.sight is true, between its two endpoints and their immediate approaches. Proposed: false for indoor connectors, true for outdoor gates.
Within a floor, keep today's sight rules. Avoid huge open rooms where the monster sees everything, and keep some loops so players can escape chases.
Mark cells that belong to a connector landing clearly in open floor, not inside props.
Attacks, grabs and proximity kills must check that the monster and player are on the same floor.
3. Engine constraints
3.1 Performance [code + inferred]
three.js with antialias: false, shadow maps on, and a low-resolution pixel post-process (src/post.js, 180–600 target lines).
Each * lamp is a spotlight with a 512×512 shadow map. That is why lamps are capped at 8 per grid.
bake.js merges static meshes per material to cut draw calls. Decor uses InstancedMesh where it is dense.
[inferred] Four floors means up to about 4× the geometry. Keep per-floor prop counts similar to today's maps, and let the integration hide floors the player isn't on or near. Don't add lamps beyond 8 per floor.
3.2 Grid limits [code]
2 m cells. Rectangular grids only. Today's range is 27×39 to 43×57.
Co-op snapshot clamps thrown or placed item heights (y) to −5…20 m (src/net/snapshot.js). [proposed] Keep every floor's elevation within about −4…16 m. With 4 m spacing, 4 floors fit.
3.3 Collision [code]
Circle collision: player radius 0.32 m, monster radius 0.35 m. Off-map counts as solid.
Solid and opaque sets are listed in §2.3. =, -, | and H block walking but not sight.
Bodies follow heightAt (zones and ramps). There is no jumping or falling between floors.
3.4 Rendering and textures [code]
Surfaces are painted 128 px canvas textures from the fixed list in §2.11. Floors cover 2×2 m and walls 2×3 m.
Default wall height is 3 m, overridden by theme.wallHeight (for example warehouse and lodge 8, subway 5). Outdoor cells with no top get open sky (40 m).
3.5 Co-op sync [code + proposed]
Up to 4 players (MAX_PLAYERS = 4). Everyone must load the same map and seed; the seed travels in the invite URL (src/net/protocol.js).
The host's snapshots are validated and clamped (src/net/snapshot.js): at most 80 loot containers, 50 taken mission items, 10 hold progresses.
[proposed] Floor state (locked or open), connector state, the assignment of main-objective pieces to anchor ids, and mini-game progress will need to be added to snapshots. Every player, monster and Stray also needs a synced floor index and, while crossing, the connector id. Keep floor and connector ids stable strings so they can be synced by id. Anything seeded must derive from the map seed, never from Math.random, so all players agree.
3.6 Seeded generation vs hand-authored [code + proposed]
Today all 20 maps are generated from a seed. DEFAULT_SEEDS in src/maps.js picks the default layout, and ?seed= overrides it. settle() retries up to 80 times until problems() passes.
[proposed] Keep that: one generator per map that builds each floor with Plan, and validates the whole multi-floor map. Hand-authored floors are fine too, as long as they output the same object shape and pass the same checks.
3.7 Code that assumes a single floor (for the later integration)
Area	Assumption
src/level.js	One grid; cellAt(x, z) ignores floor; exactly one S M X P; findPath, canSee, canWalk and collide are 2D. Add floor-aware cells and connector edges to pathfinding.
src/maps.js, src/maps/gen/plan.js	MAPS[id] is one map object with one grid. Plan.missions() and Plan.problems() place and validate mission spots on one floor.
src/world.js	Builds one shell, lamps, cabinets, generator and exit from one level. Fuse Run stocks fuses into F cabinets across one map; distribute them across floors instead.
src/mapShell.js, src/mapDecor.js, src/mapAtmosphere.js, src/decor/**	Dress one grid; keyed by theme.style and map.id.
src/game.js	spawnFor uses the single S; objectives, exit and item placement use one level. Track floor state and open gated connectors when their mini game is completed.
src/monster.js, src/monsters/**	Start at the single M; path and sight through Level; some read map.vents, map.musicBox, map.reachIn, map.strays.
src/items.js, src/loot/**, src/charmSpots.js	Walk from the single S to place items, containers and charms.
src/objectives.js, src/modes/**, src/modeAnchors.js	One mission per run; anchors are [row, col] with no floor; exit unlock ends the mission. Extend MODE_ANCHOR_NEEDS and resolveModeAnchors() so every mission draws from generic objectiveAnchors on every floor. Missions with too few pieces need extra steps (Q11).
src/occlusion.js, src/monsters/hearing.js, src/senses.js, src/audio.js	2D sound occlusion and hearing. Pass sound through open connectors and muffle it between closed floors. Player audio must use the same floor-aware rules.
src/net/snapshot.js, src/net/coop.js, src/net/protocol.js, src/net/remotePlayer.js	Positions are x/z (plus y for items); map and seed synced; no floor state. Sync floor and connector transitions, plus gate and mini-game state.
src/campaign/chapters.js, src/gauntlet/**, src/weekly/**	Pick a map and a mission per chapter or night. Every selected mission must use the cross-floor distribution.
New mini-game registry	Add the newest mini games designed by the "hold still" coding bot separately from the current missions, and run them in parallel with the main objective.
tests/check-maps.mjs, scripts/check-generated-maps.mjs	Validate one grid per map.
Monster and Stray integration for cross-floor pursuit
[design] Both the main monster and Strays must be able to follow players between floors and sections. The following areas need to change [proposed]:

Area	Required change
src/level.js	Add a layered path search over { floor, cell } nodes, with connector links as edges using nav.costMetres. Invalidate paths when a gate opens. Make canSee, canWalk, collide, nearestFloor and height queries floor-aware.
src/monster.js	Original monster movement, patrol, search, hunt, hear(), catches(), goals and trails. Store the floor with every goal and last-known position, and traverse connectors mid-path.
src/monsters/common.js, src/monsters/party.js, src/monsters/index.js	Shared Walker and PartyWalker movement and target selection used by many monsters and Strays. Implement connector traversal here once and check every subclass.
src/monsters/watcher.js, src/monsters/watcherSight.js, src/monsters/hits.js	Sight and hits must reject targets on another floor unless the connector allows sight.
src/monsters/wildcard.js, src/campaign/strays.js	Spawn Strays on an open floor and give every Stray the same cross-floor navigation.
src/monsters/crawler.js, src/monsters/crawlerSurfaces.js, src/monsters/reflection.js, src/monsters/wraith.js, src/monsters/echo.js, src/monsters/rot.js, src/monsters/gashadokuro.js, src/monsters/puppeteer.js	Monsters with special movement: vents, mirrors, flying through walls, recorded trails, spreading, giant outdoor roaming and perches. Keep special movement within opened floors, and make sure each can follow players through connectors.
src/worldEffects.js, src/modes/supply.js	Salt lines, tape, smoke and safe rooms block cells for monsters. Apply those only to the correct floor, and repath through another open connector if one is blocked.
src/occlusion.js, src/monsters/hearing.js, src/monsters/sounds.js, src/audio.js	Include floor in noise events and propagate sound through connectors.
src/net/snapshot.js, src/net/coop.js	Host-authoritative monster and Stray floor changes, validated and synced to guests.
src/survivor.js, src/monsterModel.js, src/models/**	Survivors following players and monster models need the same floor transitions. Use only real model animations.
tests/check-maps.mjs, tests/check-monsters.mjs, co-op tests	Verify the main monster and Strays can path from every floor to every other open floor, and can't use a gated connector before it opens.
4. Examples
Both examples are small demonstration layouts, not final maps. They passed a checker for the rules in §2 (row widths, legend, closed borders, lockers facing floor, cabinets on walls, connectivity within and across floors, reachable steps, stations and spawns). Floor 0 of each also loads in the real Level class. The other floors load once dummy S/X/P are added, because Level still requires exactly one of each. Real maps should be closer to today's sizes.

The empty miniGames: [] lists are placeholders for the newest mini games from the "hold still" coding bot (§2.12).

4.1 Two-floor indoor map (Corliss Court, apartments)
export const indoor = {
  id: 'apartments',
  name: 'Corliss Court',
  monster: 'crawler',
  layout: 'floors',
  seed: 3,
  floors: [
    {
      index: 0,
      id: 'ground',
      name: 'Ground floor',
      elevation: 0,
      grid: [
        '#####################',
        '#.........#.........#',
        '#F........#.....%...#',
        '#.........+.........#',
        '#....*....#....M....#',
        '#>........#........<#',
        '####+##########+#####',
        '#.........#.........#',
        '#..B......#......O..#',
        '#....H....#....C....#',
        '#........P#.........#',
        '#....A....#......N..#',
        '#.........#.........#',
        '####+##########+#####',
        '#...................#',
        '#F...*..............#',
        '#.........S.........#',
        '##########X##########',
      ],
      base: { top: 3, floor: 'aptLino', wall: 'aptPaper', ceiling: 'plaster' },
      zones: [],
      ramps: [],
      objectiveAnchors: [
        { id: 'f0-area-1', type: 'area', cell: [15, 19] },
        { id: 'f0-station-1', type: 'station', cell: [1, 12] },
        { id: 'f0-station-2', type: 'station', cell: [9, 14] },
        { id: 'f0-photo-1', type: 'photo', cell: [5, 7] },
        { id: 'f0-photo-2', type: 'photo', cell: [16, 4] },
        { id: 'f0-photo-3', type: 'photo', cell: [7, 3] },
        { id: 'f0-pickup-1', type: 'pickup', cell: [16, 13] },
        { id: 'f0-pickup-2', type: 'pickup', cell: [1, 17] },
        { id: 'f0-pickup-3', type: 'pickup', cell: [5, 13] },
        { id: 'f0-cabinet-1', type: 'cabinet', cell: [2, 1] },
        { id: 'f0-cabinet-2', type: 'cabinet', cell: [15, 1] },
      ],
    },
    {
      index: 1,
      id: 'upper',
      name: 'First floor',
      elevation: 4,
      grid: [
        '#####################',
        '#.........#.........#',
        '#F........#......B..#',
        '#.........+.........#',
        '#....*....#.........#',
        '#>........#........<#',
        '####+##########+#####',
        '#.........#.........#',
        '#.........#......O..#',
        '#....C....#....H....#',
        '#.........#.........#',
        '#....N....#......A..#',
        '#.........#.........#',
        '####+##########+#####',
        '#...................#',
        '#F...*..............#',
        '#...................#',
        '#####################',
      ],
      base: { top: 3, floor: 'aptLino', wall: 'aptPaper', ceiling: 'plaster' },
      zones: [],
      ramps: [],
      objectiveAnchors: [
        { id: 'f1-area-1', type: 'area', cell: [15, 19] },
        { id: 'f1-station-1', type: 'station', cell: [1, 12] },
        { id: 'f1-station-2', type: 'station', cell: [9, 14] },
        { id: 'f1-photo-1', type: 'photo', cell: [5, 7] },
        { id: 'f1-photo-2', type: 'photo', cell: [16, 4] },
        { id: 'f1-photo-3', type: 'photo', cell: [7, 3] },
        { id: 'f1-pickup-1', type: 'pickup', cell: [16, 13] },
        { id: 'f1-pickup-2', type: 'pickup', cell: [1, 17] },
        { id: 'f1-pickup-3', type: 'pickup', cell: [5, 13] },
        { id: 'f1-cabinet-1', type: 'cabinet', cell: [2, 1] },
        { id: 'f1-cabinet-2', type: 'cabinet', cell: [15, 1] },
      ],
    },
  ],
  connectors: [
    {
      id: 'stair-main',
      kind: 'stairs',
      a: { floor: 0, cell: [15, 3] },
      b: { floor: 1, cell: [15, 3] },
      nav: { bidirectional: true, players: true, monsters: true, strays: true, costMetres: 6 },
      travelSeconds: 2,
      noise: 12,
      sense: { sound: 0.5, sight: false },
      gate: { miniGameStation: 'mg-upper' }
    },
    {
      id: 'stair-east',
      kind: 'stairs',
      a: { floor: 0, cell: [15, 17] },
      b: { floor: 1, cell: [15, 17] },
      nav: { bidirectional: true, players: true, monsters: true, strays: true, costMetres: 6 },
      travelSeconds: 2,
      noise: 12,
      sense: { sound: 0.5, sight: false },
      gate: { miniGameStation: 'mg-upper' }
    },
  ],
  progression: { startFloor: 0, exit: { floor: 0, cell: [17, 10] }, unlockOrder: [0, 1], unlock: [{ floor: 1, trigger: 'miniGame', miniGameStation: 'mg-upper' }] },
  mainObjective: { distribution: 'everyFloor' },
  miniGameStations: [
    {
      id: 'mg-upper',
      floor: 0,
      cell: [1, 2],
      miniGames: [], // fill with ids of the new mini games once supplied
      serves: { floor: 1, purpose: 'unlock' },
      anchors: [
        { id: 'mg-upper-pickup-1', type: 'pickup', floor: 0, cell: [4, 19] },
        { id: 'mg-upper-station-1', type: 'station', floor: 0, cell: [14, 9] },
        { id: 'mg-upper-area-1', type: 'area', floor: 0, cell: [11, 1] },
      ],
    },
    {
      id: 'mg-spare-upper',
      floor: 1,
      cell: [1, 2],
      miniGames: [], // fill with ids of the new mini games once supplied
      serves: { floor: 1, purpose: 'optional' },
      anchors: [
        { id: 'mg-spare-upper-pickup-1', type: 'pickup', floor: 1, cell: [4, 19] },
        { id: 'mg-spare-upper-station-1', type: 'station', floor: 1, cell: [14, 9] },
        { id: 'mg-spare-upper-area-1', type: 'area', floor: 1, cell: [11, 1] },
      ],
    },
  ],
  spawns: {
    player: { floor: 0, cell: [16, 10] },
    coopExtra: [{ floor: 0, cell: [16, 9] }, { floor: 0, cell: [16, 11] }, { floor: 0, cell: [16, 8] }],
    monster: { floor: 0, cell: [4, 15] },
    monsterPerFloor: [{ floor: 1, cell: [4, 15] }],
    strays: [{ floor: 0, cell: [2, 15] }, { floor: 1, cell: [9, 3] }]
  },
  strays: {
    mirrors: [{ floor: 0, row: 8, col: 3, side: [0, -1] }],
    hearth: { floor: 0, row: 9, col: 1, side: [0, -1] },
    water: [],
    perches: [{ floor: 1, row: 9, col: 9 }],
    bodies: [{ floor: 1, row: 2, col: 1 }]
  },
};


4.2 Three-section outdoor map (Blackpine Woods, forest)
export const outdoor = {
  id: 'forest',
  name: 'Blackpine Woods',
  monster: 'wendigo',
  layout: 'sections',
  seed: 6,
  floors: [
    {
      index: 0,
      id: 'trailhead',
      name: 'Trailhead',
      grid: [
        'TTTTTTTTTTTTTTTTTTTTTTT',
        'T.....................T',
        '#F.........*..........T',
        'T.....................T',
        'T......=.......C......T',
        'T.....................T',
        'T..........S.......M..T',
        'TTTTTTTTTTT+TTTTTTTTTTT',
        'TTTTTTTTTTT.TTTTTTTTTTT',
        'TTTTTTTTTTT.TTTTTTTTTTT',
        'T..........+..........T',
        'T.....................T',
        'T....B..........O.....T',
        'T.....................T',
        'T.....C...P...........T',
        'TTTTTTTTTTTXTTTTTTTTTTT',
      ],
      base: { floor: 'needles', wall: 'mud', outer: 'logsOut', outerTop: 2.8, lamp: 3.4, skirt: 'logs' },
      objectiveAnchors: [
        { id: 'f0-area-1', type: 'area', cell: [10, 18] },
        { id: 'f0-station-1', type: 'station', cell: [11, 1] },
        { id: 'f0-station-2', type: 'station', cell: [6, 5] },
        { id: 'f0-photo-1', type: 'photo', cell: [5, 16] },
        { id: 'f0-photo-2', type: 'photo', cell: [10, 7] },
        { id: 'f0-photo-3', type: 'photo', cell: [13, 21] },
        { id: 'f0-pickup-1', type: 'pickup', cell: [14, 4] },
        { id: 'f0-pickup-2', type: 'pickup', cell: [14, 15] },
        { id: 'f0-pickup-3', type: 'pickup', cell: [1, 7] },
        { id: 'f0-cabinet-1', type: 'cabinet', cell: [2, 1] },
      ],
    },
    {
      index: 1,
      id: 'creek',
      name: 'Creek crossing',
      grid: [
        'TTTTTTTTTTTTTTTTTTTTTTT',
        'T..........T..........T',
        'T....*.....#F.........T',
        'T..........T..........T',
        'T..,,,...TTT.....=....T',
        'T..,,,...TTT..........T',
        'T..,,,...TTT.....M....T',
        'T..,,,...TTT..........T',
        'T..,,,...TTT....C.....T',
        'T..........T..........T',
        'T....O.....T.....B....T',
        'T..........+..........T',
        'TTTTTTTTTTT+TTTTTTTTTTT',
      ],
      base: { floor: 'needles', wall: 'mud', outer: 'logsOut', outerTop: 2.8, lamp: 3.4, skirt: 'logs' },
      zones: [{ at: [4, 3, 8, 4], y: -0.4, floor: 'creekBed', wall: 'mud' }],
      objectiveAnchors: [
        { id: 'f1-area-1', type: 'area', cell: [1, 13] },
        { id: 'f1-station-1', type: 'station', cell: [9, 1] },
        { id: 'f1-station-2', type: 'station', cell: [4, 7] },
        { id: 'f1-photo-1', type: 'photo', cell: [6, 16] },
        { id: 'f1-photo-2', type: 'photo', cell: [11, 5] },
        { id: 'f1-photo-3', type: 'photo', cell: [5, 12] },
        { id: 'f1-pickup-1', type: 'pickup', cell: [2, 10] },
        { id: 'f1-pickup-2', type: 'pickup', cell: [7, 20] },
        { id: 'f1-pickup-3', type: 'pickup', cell: [9, 14] },
        { id: 'f1-cabinet-1', type: 'cabinet', cell: [2, 12] },
      ],
    },
    {
      index: 2,
      id: 'lookout',
      name: 'Lookout ridge',
      grid: [
        'TTTTTTTTTTT+TTTTTTTTTTT',
        'T.....................T',
        '#F.........T.....*....T',
        'T..........T..........T',
        'T....=.....T..........T',
        'T..........T..........T',
        'T..........T..........T',
        'T..........T..........T',
        'T.....C....T..M..N....T',
        'T..........T..........T',
        'T....A.....T.....O....T',
        'T..........T..........T',
        'TTTTTTTTTTTTTTTTTTTTTTT',
      ],
      base: { floor: 'needles', wall: 'mud', outer: 'logsOut', outerTop: 2.8, lamp: 3.4, skirt: 'logs' },
      objectiveAnchors: [
        { id: 'f2-area-1', type: 'area', cell: [11, 19] },
        { id: 'f2-station-1', type: 'station', cell: [9, 1] },
        { id: 'f2-station-2', type: 'station', cell: [4, 7] },
        { id: 'f2-photo-1', type: 'photo', cell: [5, 16] },
        { id: 'f2-photo-2', type: 'photo', cell: [11, 5] },
        { id: 'f2-photo-3', type: 'photo', cell: [1, 17] },
        { id: 'f2-pickup-1', type: 'pickup', cell: [5, 3] },
        { id: 'f2-pickup-2', type: 'pickup', cell: [6, 12] },
        { id: 'f2-pickup-3', type: 'pickup', cell: [6, 20] },
        { id: 'f2-cabinet-1', type: 'cabinet', cell: [2, 1] },
      ],
    },
  ],
  connectors: [
    {
      id: 'gate-north',
      kind: 'gate',
      a: { floor: 0, cell: [10, 11] },
      b: { floor: 1, cell: [11, 11] },
      nav: { bidirectional: true, players: true, monsters: true, strays: true, costMetres: 2 },
      travelSeconds: 0,
      noise: 0,
      sense: { sound: 0.8, sight: true },
      gate: { miniGameStation: 'mg-creek' }
    },
    {
      id: 'gate-ridge',
      kind: 'gate',
      a: { floor: 1, cell: [12, 11] },
      b: { floor: 2, cell: [0, 11] },
      nav: { bidirectional: true, players: true, monsters: true, strays: true, costMetres: 2 },
      travelSeconds: 0,
      noise: 0,
      sense: { sound: 0.8, sight: true },
      gate: { miniGameStation: 'mg-lookout' }
    },
  ],
  progression: {
    startFloor: 0,
    exit: { floor: 0, cell: [15, 11] },
    unlockOrder: [0, 1, 2],
    unlock: [
      { floor: 1, trigger: 'miniGame', miniGameStation: 'mg-creek' },
      { floor: 2, trigger: 'miniGame', miniGameStation: 'mg-lookout' }
    ]
  },
  mainObjective: { distribution: 'everyFloor' },
  miniGameStations: [
    {
      id: 'mg-creek',
      floor: 0,
      cell: [1, 2],
      miniGames: [], // fill with ids of the new mini games once supplied
      serves: { floor: 1, purpose: 'unlock' },
      anchors: [
        { id: 'mg-creek-pickup-1', type: 'pickup', floor: 0, cell: [2, 21] },
        { id: 'mg-creek-station-1', type: 'station', floor: 0, cell: [13, 10] },
        { id: 'mg-creek-area-1', type: 'area', floor: 0, cell: [3, 11] },
      ],
    },
    {
      id: 'mg-lookout',
      floor: 1,
      cell: [1, 2],
      miniGames: [], // fill with ids of the new mini games once supplied
      serves: { floor: 2, purpose: 'unlock' },
      anchors: [
        { id: 'mg-lookout-pickup-1', type: 'pickup', floor: 1, cell: [2, 21] },
        { id: 'mg-lookout-station-1', type: 'station', floor: 1, cell: [10, 10] },
        { id: 'mg-lookout-area-1', type: 'area', floor: 1, cell: [11, 19] },
      ],
    },
    {
      id: 'mg-spare-lookout',
      floor: 2,
      cell: [1, 2],
      miniGames: [], // fill with ids of the new mini games once supplied
      serves: { floor: 2, purpose: 'optional' },
      anchors: [
        { id: 'mg-spare-lookout-pickup-1', type: 'pickup', floor: 2, cell: [2, 21] },
        { id: 'mg-spare-lookout-station-1', type: 'station', floor: 2, cell: [10, 10] },
        { id: 'mg-spare-lookout-area-1', type: 'area', floor: 2, cell: [1, 12] },
      ],
    },
  ],
  spawns: {
    player: { floor: 0, cell: [6, 11] },
    coopExtra: [{ floor: 0, cell: [6, 10] }, { floor: 0, cell: [6, 12] }, { floor: 0, cell: [6, 9] }],
    monster: { floor: 0, cell: [6, 19] },
    monsterPerFloor: [{ floor: 1, cell: [6, 17] }, { floor: 2, cell: [6, 5] }],
    strays: [{ floor: 0, cell: [12, 18] }, { floor: 2, cell: [9, 17] }]
  },
};


5. Validation checklist for Claude
Run these for every map and every seed you ship:

Structure

 id, name, theme.style and monster match the current map and its MONSTER_FOR_MAP pairing.
 layout is floors or sections; floors has 1–4 entries with index 0..n−1.
 Floor 0's layout data is also copied to the top level of the map.
 Every row of every grid has the same width; only legend characters from §2.3 are used.
 Borders are closed, except declared section gates.
Markers

 Floor 0 has exactly one each of S, X, P, M. Other floors have exactly one M and no S, X, P.
 X is in the south border with open floor to its north, on the floor named by progression.exit.
 Every locker opens onto walkable floor; every F touches a #.
 At most 8 * per floor; at least 3 F per map; at least 2 lockers per floor.
Heights

 Headroom of at least 1.9 m on every walkable cell; steps between neighbouring walkable cells of at most 0.45 m.
 Indoor elevations spaced about 4 m apart and all within −4…16 m.
Connectivity

 Every walkable cell on a floor is reachable within that floor.
 Every connector endpoint meets the clearance rules in §2.7: bare floor (or + for a gate), a clear route into the rest of the floor, and no anchors, items, spawns, locker fronts or blocking decor on the endpoint or its neighbouring approach cells.
 Every player connector has nav enabled for players, monsters and Strays in both directions, and declares sense.sound and sense.sight.
 The main monster and Strays can path from every floor to every other floor when all gates are open, and cannot reach a floor while its gates are closed.
 With all floors open, every floor is reachable from S through connectors.
 Neighbouring floors in unlockOrder share at least one connector.
Objectives and mini games

 mainObjective.distribution is 'everyFloor'; the map does not hard-code one mission.
 Every floor has the minimum objectiveAnchors of each type in §2.9, including at least 1 cabinet for Fuse Run; a one-floor map meets the higher one-floor minimums.
 Every anchor is on walkable floor that is not ,, has a unique id, and doesn't overlap another anchor or a reserved cell.
 Simulating placement for each of the 10 current missions puts at least one required piece on every floor, or identifies the mission as needing extra steps because it has fewer pieces than floors (Q11).
 progression.exit is reachable once the main objective is done.
 Every gated floor in progression.unlock and every gated connector references an existing miniGameStations id, and all connectors to the same floor use the same gate.
 Every floor has a mini-game station, and each station has at least 1 pickup, 1 station and 1 area anchor of its own.
 Every required mini-game station and all of its anchors are on floors that are open before the floor it unlocks.
 Mini-game ids, once filled in, come only from the new mini games designed by the "hold still" coding bot (§2.12), not from the current missions.
Spawns and extras

 spawns.player matches S; 3 walkable coopExtra cells are next to it.
 The monster start is at least 14 walking steps from S.
 strays, vents, musicBox and reachIn are kept where the map had them, with a floor on each spot.
 Surface names all exist in src/mapSurfaces.js.
 The same seed always produces the same map.
Deliverables per map

 The generator file, a top-down plan image per floor or section, and a short note listing floors, connectors, objective anchors per floor and mini-game stations.
6. Open questions for Max
Gated transitions: is every transition between floors gated by a mini game, or only some? Can an already opened path shut off again later in the run and require another mini game?
Players on a floor: if an already opened path can shut off again, what happens to players who are already on that floor?
New mini games and overlap: which exact designs are the newest modes from the "hold still" coding bot? They could not be retrieved for this doc. If one of them resembles the run's main objective, or runs on the same floor at the same time, may both still be active together as long as their props and locations are distinct?
Exit location: should the exit always be on floor 0?
Floor count per map: which maps get 1, 2, 3 or 4 floors? Is a 1-floor map allowed to skip the floor system entirely?
Connectors: at least two between neighbouring floors, or is one enough? Are elevators and ladders wanted, or only stairs?
Sound and sight between floors: can players hear or see the monster on another floor, for example through stairwells? (The spec proposes muffled sound through open connectors and sight through open outdoor gates.)
Mini games per floor: one fixed mini game per floor, or a random pick from the new mini games each run?
Lodge: indoor floors or outdoor sections? It is indoors but has an outdoor slope.
Free Play and co-op: do floors, mini-game gates and monsters following between floors apply in Free Play and co-op the same way as in Campaign, Gauntlet and Challenges?
Missions with few pieces: for Radio, Rescue, Dawn and Lockdown, should the game add extra required steps on maps that have more floors than that mission currently has pieces?