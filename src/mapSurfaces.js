// Painted surfaces for the zoned maps, made the first time a map asks for one. Floors cover 2 x 2 m, walls 2 x 3 m.
import * as THREE from 'three';

let seed = 17;
const rand = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + ((seed - 1) / 2147483646) * (b - a);
};
const shade = ([r, g, b], by) => `rgb(${r + by}, ${g + by}, ${b + by})`;

function speckle(ctx, w, h, amount) {
  for (let i = 0; i < (w * h) / 10; i++) {
    ctx.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${amount})` : `rgba(255,255,255,${amount * 0.5})`;
    ctx.fillRect(Math.floor(rand(0, w)), Math.floor(rand(0, h)), 2, 2);
  }
}

function stains(ctx, w, h, count, colour) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, w), y = rand(0, h), r = rand(10, 40);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

const plain = (base) => (ctx, w, h) => {
  ctx.fillStyle = shade(base, 0);
  ctx.fillRect(0, 0, w, h);
};

/** Boards or logs. `size` is their width in pixels, `gap` the shadow between them. */
const boards = (base, size, { upright = false, gap = 2, round = false, vary = 12 } = {}) => (ctx, w, h) => {
  const across = upright ? w : h;
  const along = upright ? h : w;
  for (let i = 0; i < across; i += size) {
    const tone = rand(-vary, vary);
    const strip = (from, thick, colour) => {
      ctx.fillStyle = colour;
      if (upright) ctx.fillRect(i + from, 0, thick, along);
      else ctx.fillRect(0, i + from, along, thick);
    };
    strip(0, size, shade(base, tone));
    if (round) {
      strip(1, size * 0.3, shade(base, tone + 16));
      strip(size * 0.7, size * 0.3, shade(base, tone - 22));
    }
    for (let j = 0; j < 3; j++) strip(rand(gap, size - 1), 1, shade(base, tone - 14));
    strip(0, gap, shade(base, -base[0] * 0.65));
  }
};

const tiles = (base, wide, high, { grout = -45, offset = false, vary = 7 } = {}) => (ctx, w, h) => {
  plain(base.map((v) => v + grout))(ctx, w, h);
  for (let y = 0, row = 0; y < h; y += high, row++) {
    for (let x = offset && row % 2 ? -wide / 2 : 0; x < w; x += wide) {
      ctx.fillStyle = shade(base, rand(-vary, vary));
      ctx.fillRect(x + 1, y + 1, wide - 2, high - 2);
    }
  }
};

const checks = (a, b, size) => (ctx, w, h) => {
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      ctx.fillStyle = shade(((x + y) / size) % 2 ? a : b, rand(-5, 5));
      ctx.fillRect(x, y, size, size);
    }
  }
};

/** Ribbed metal sheet. */
const ribs = (base, size) => (ctx, w, h) => {
  plain(base)(ctx, w, h);
  for (let x = 0; x < w; x += size) {
    ctx.fillStyle = shade(base, 14);
    ctx.fillRect(x, 0, size * 0.35, h);
    ctx.fillStyle = shade(base, -24);
    ctx.fillRect(x + size * 0.6, 0, size * 0.25, h);
  }
};

const clods = (base, count, size, vary = 14) => (ctx, w, h) => {
  plain(base)(ctx, w, h);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = shade(base, rand(-vary, vary));
    ctx.fillRect(rand(-size, w), rand(-size, h), rand(2, size), rand(2, size * 0.7));
  }
};

const rubble = (base) => (ctx, w, h) => {
  plain(base.map((v) => v * 0.45))(ctx, w, h);
  for (let y = 0, row = 0; y < h; y += 24, row++) {
    for (let x = -(row % 2) * 16; x < w; x += 32) {
      ctx.fillStyle = shade(base, rand(-20, 16));
      ctx.beginPath();
      ctx.roundRect(x + rand(1, 3), y + rand(1, 3), rand(25, 29), rand(19, 22), 6);
      ctx.fill();
    }
  }
};

/** Paints a band across a wall, measured in metres above the floor. */
const band = (from, to, colour) => (ctx, w, h) => {
  ctx.fillStyle = colour;
  ctx.fillRect(0, h - (to / 3) * h, w, ((to - from) / 3) * h);
};
const skirting = (colour) => band(0, 0.13, colour);
const paint = (...layers) => (ctx, w, h) => layers.forEach((layer) => layer(ctx, w, h));

const DIRT = 'rgba(20,16,10,.24)';
const floor = (draw, extra) => ({ draw, height: 128, ...extra });
const wall = (draw, extra) => ({ draw, height: 192, ...extra });

/** A wall painted `TALL` metres high instead of 3. */
const TALL = 6;
const tall = (draw, extra) => ({ draw, height: 384, metresUp: TALL, ...extra });
const tallBand = (from, to, colour) => (ctx, w, h) => {
  ctx.fillStyle = colour;
  ctx.fillRect(0, h - (to / TALL) * h, w, ((to - from) / TALL) * h);
};
/** Painted plaster over a darker washable dado, with a bumper line where trolleys hit it. */
const ward = (upper, lower) => paint(
  plain(upper), tallBand(0, 1.25, shade(lower, 0)), tallBand(1.25, 1.33, shade(lower, -44)), tallBand(1.33, 1.37, shade(upper, 24)), tallBand(0, 0.14, shade(lower, -58)),
);
const tilesTo = (up, base, wide, high, grout = -34) => (ctx, w, h) => {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, h - (up / TALL) * h, w, (up / TALL) * h);
  ctx.clip();
  tiles(base, wide, high, { grout })(ctx, w, h);
  ctx.restore();
};
/** Like clods, but leaves what is underneath showing between them. */
const clodsOver = (base, count, size, vary) => (ctx, w, h) => {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = shade(base, rand(-vary, vary));
    ctx.fillRect(rand(-size, w), rand(-size, h), rand(2, size), rand(2, size * 0.7));
  }
};

const SURFACES = {
  // Warehouse
  slab: floor(tiles([98, 95, 88], 128, 128, { grout: -30, vary: 0 }), { stain: DIRT, count: 9, roughness: 0.55 }),
  asphalt: floor(clods([52, 52, 54], 260, 4)),
  cladding: wall(paint(ribs([104, 108, 106], 16), band(0, 1.2, 'rgb(96,92,84)'), band(1.16, 1.22, 'rgb(50,48,44)')), { metalness: 0.15 }),
  claddingOut: wall(ribs([92, 104, 112], 16), { metalness: 0.15 }),
  roofDeck: floor(ribs([58, 58, 56], 22)),
  blockwork: wall(tiles([128, 124, 114], 32, 16, { offset: true })),
  officeWall: wall(paint(plain([150, 146, 128]), skirting('#3a372f'))),
  carpet: floor(clods([62, 70, 78], 300, 5, 8)),
  acoustic: floor(paint(tiles([150, 150, 142], 64, 64, { grout: -70 }))),
  freezer: wall(paint(boards([178, 190, 196], 64, { upright: true, gap: 1, vary: 3 }), skirting('#6c777c')), { stain: 'rgba(230,245,255,.5)' }),
  lino: floor(checks([148, 142, 120], [92, 96, 88], 32)),
  // Lodge
  logs: wall(boards([122, 80, 46], 24, { round: true, gap: 3 })),
  logsOut: wall(boards([92, 62, 40], 24, { round: true, gap: 3 })),
  planks: floor(boards([116, 78, 46], 16)),
  rafters: floor(boards([92, 62, 38], 22)),
  plaster: wall(paint(plain([168, 156, 130]), band(0, 1, 'rgb(98,64,38)'), band(1, 1.06, 'rgb(62,40,24)'))),
  rug: floor(paint(plain([104, 34, 30]), clods([104, 34, 30], 200, 4, 10))),
  snow: floor(clods([206, 216, 228], 60, 14, 6), { stain: 'rgba(150,170,200,.35)', roughness: 1 }),
  kitchenTile: wall(paint(tiles([176, 178, 168], 16, 16), skirting('#4c4a44'))),
  stone: wall(rubble([122, 118, 110])),
  // Hospital
  wardWall: wall(paint(plain([176, 188, 174]), band(0, 1.1, 'rgb(98,132,120)'), band(1.1, 1.18, 'rgb(212,216,200)'), skirting('#38463f'))),
  vinyl: floor(tiles([136, 146, 134], 64, 64, { grout: -16, vary: 6 }), { stain: 'rgba(40,46,34,.4)', roughness: 0.4 }),
  theatreTile: wall(tiles([134, 172, 162], 16, 16)),
  morgueTile: wall(tiles([170, 178, 176], 16, 16, { grout: -70 }), { stain: 'rgba(60,40,24,.45)' }),
  morgueFloor: floor(tiles([112, 120, 118], 16, 16, { grout: -50 }), { roughness: 0.4 }),
  // Mercy Ward. These walls are painted 6 m high in one piece, so the coloured dado never repeats up a tall room.
  wardCorridor: tall(ward([186, 186, 166], [84, 122, 112])),
  wardRoom: tall(ward([176, 184, 160], [110, 136, 104])),
  wardIcu: tall(ward([172, 184, 188], [62, 104, 134])),
  wardXray: tall(ward([128, 128, 138], [78, 70, 108])),
  wardLobby: tall(ward([190, 176, 150], [142, 78, 56])),
  wardRecords: tall(ward([166, 152, 122], [112, 88, 54])),
  wardChapel: tall(ward([148, 134, 112], [82, 54, 36])),
  wardLaundry: tall(paint(plain([178, 168, 162]), tilesTo(2.1, [168, 146, 146], 16, 16), tallBand(2.1, 2.16, 'rgb(110,62,74)'))),
  theatreWall: tall(paint(plain([152, 170, 158]), tilesTo(2.4, [112, 158, 142], 16, 16), tallBand(2.4, 2.48, 'rgb(44,82,72)'), tallBand(0, 0.14, '#263a34'))),
  morgueWall: tall(paint(plain([150, 158, 160]), tilesTo(3.2, [160, 170, 172], 16, 16, -62), tallBand(0, 0.14, '#2c3234')), { stain: 'rgba(60,44,30,.25)' }),
  wardConcreteWall: tall(paint(tiles([104, 104, 96], 128, 80, { grout: -26 }), tallBand(0, 0.16, 'rgb(52,52,48)')), { stain: 'rgba(16,14,8,.33)' }),
  wardBrick: tall(tiles([98, 62, 50], 32, 12, { offset: true, grout: -34, vary: 14 }), { stain: 'rgba(12,16,10,.33)' }),
  wardVinyl: floor(checks([128, 136, 122], [112, 122, 110], 64), { stain: 'rgba(34,38,26,.25)', roughness: 0.38 }),
  wardTerrazzo: floor(paint(plain([136, 128, 112]), clods([136, 128, 112], 420, 3, 34)), { stain: 'rgba(36,28,18,.09)', roughness: 0.32 }),
  theatreFloor: floor(tiles([116, 134, 126], 32, 32, { grout: -34 }), { stain: 'rgba(44,20,14,.22)', roughness: 0.35 }),
  wardConcrete: floor(clods([92, 90, 82], 90, 26, 7), { stain: 'rgba(20,16,10,.12)', count: 6, roughness: 0.7 }),
  wardCeiling: floor(paint(tiles([142, 142, 128], 64, 64, { grout: -62, vary: 9 })), { stain: 'rgba(74,52,24,.3)', count: 5, roughness: 1 }),
  wardMoss: floor(paint(tiles([74, 78, 66], 64, 64, { grout: -36, vary: 12 }), clodsOver([48, 62, 34], 130, 9, 12)), { roughness: 0.6 }),
  // Hospital Basement
  cellarWall: tall(paint(tiles([112, 98, 84], 24, 12, { offset: true, grout: -40, vary: 14 }), tallBand(0, 1.1, 'rgba(58,70,62,.82)')), { stain: 'rgba(10,8,6,.39)' }),
  cellarTile: tall(paint(plain([120, 116, 98]), tilesTo(1.9, [98, 118, 104], 16, 12), tallBand(0, 0.12, '#1e2420')), { stain: 'rgba(40,24,12,.33)' }),
  furnaceWall: tall(tiles([104, 56, 40], 28, 12, { offset: true, grout: -42, vary: 18 }), { stain: 'rgba(8,6,4,.41)' }),
  cellarFloor: floor(clods([78, 74, 66], 120, 22, 9), { stain: 'rgba(12,10,6,.33)', count: 8, roughness: 0.45 }),
  cellarCheck: floor(checks([92, 92, 80], [58, 62, 56], 32), { stain: 'rgba(20,14,8,.33)', roughness: 0.4 }),
  // School
  schoolHall: tall(ward([196, 184, 144], [122, 60, 48])),
  schoolRoom: tall(ward([188, 190, 160], [86, 118, 98])),
  schoolGym: tall(paint(tiles([164, 156, 136], 32, 16, { offset: true }), tallBand(0, 1.6, 'rgb(48,72,104)'), tallBand(1.6, 1.72, 'rgb(206,170,70)'))),
  schoolWash: tall(paint(plain([176, 180, 164]), tilesTo(1.9, [142, 168, 172], 16, 16))),
  schoolStage: tall(boards([88, 56, 36], 16, { upright: true, vary: 8 })),
  parquet: floor(boards([152, 108, 62], 16, { gap: 1, vary: 14 }), { roughness: 0.32 }),
  schoolLino: floor(checks([156, 146, 116], [120, 72, 56], 32), { stain: 'rgba(30,24,14,.28)', roughness: 0.4 }),
  // Mine
  mineRock: tall(clods([92, 74, 58], 900, 26, 24), { stain: 'rgba(14,8,4,.41)', count: 8 }),
  mineFloor: floor(clods([84, 68, 52], 400, 12, 18), { stain: 'rgba(12,8,4,.33)', roughness: 1 }),
  mineRoof: floor(clods([62, 50, 40], 300, 22, 18), { stain: 'rgba(6,4,2,.39)', roughness: 1 }),
  mineLake: floor(clods([44, 52, 50], 200, 16, 14), { roughness: 0.5 }),
  // Pump station
  pumpWall: tall(paint(tiles([104, 116, 108], 128, 64, { grout: -30 }), tallBand(0, 1.3, 'rgba(34,60,50,.78)'), tallBand(1.3, 1.36, 'rgb(170,176,150)')), { stain: 'rgba(8,16,12,.39)', count: 12 }),
  pumpBrick: tall(paint(tiles([74, 98, 94], 28, 12, { offset: true, grout: -34, vary: 14 }), tallBand(0, 0.9, 'rgba(24,46,38,.8)')), { stain: 'rgba(6,14,10,.39)' }),
  pumpGrate: floor(paint(tiles([92, 90, 76], 16, 16, { grout: -62, vary: 6 })), { metalness: 0.2, roughness: 0.5 }),
  pumpBed: floor(clods([58, 76, 68], 260, 16, 14), { roughness: 0.5 }),
  // Ashgrove Sculpture Garden
  gravel: floor(clods([128, 122, 108], 900, 4, 30), { roughness: 1 }),
  lawn: floor(clods([48, 62, 38], 700, 5, 14), { roughness: 1 }),
  marble: floor(tiles([146, 144, 136], 64, 64, { grout: -34, vary: 8 }), { roughness: 0.3 }),
  gardenWall: tall(tiles([112, 106, 94], 48, 24, { offset: true, grout: -34, vary: 14 }), { stain: 'rgba(24,34,16,.45)' }),
  limewash: tall(paint(tiles([172, 168, 154], 64, 32, { offset: true, grout: -10, vary: 6 }), tallBand(0, 0.5, 'rgba(70,72,58,.6)')), { stain: 'rgba(70,58,36,.35)' }),
  // Corliss Court
  aptLino: floor(checks([124, 104, 80], [88, 72, 58], 32), { stain: 'rgba(20,14,8,.28)', roughness: 0.45 }),
  aptHall: tall(ward([164, 146, 112], [92, 66, 54])),
  aptPaper: tall((ctx, w, h) => { plain([148, 136, 104])(ctx, w, h); for (let x = 8; x < w; x += 16) { ctx.fillStyle = 'rgba(96,74,58,.55)'; ctx.fillRect(x, 0, 3, h); for (let y = 6 + (x % 32); y < h; y += 22) { ctx.fillStyle = 'rgba(122,70,56,.7)'; ctx.fillRect(x + 6, y, 4, 4); ctx.fillStyle = 'rgba(78,92,62,.7)'; ctx.fillRect(x + 7, y + 5, 2, 4); } } tallBand(0, 0.16, '#4a3626')(ctx, w, h); }, { stain: 'rgba(60,38,14,.5)', count: 9 }),
  // Gannet Point Light
  shingle: floor(clods([78, 80, 80], 700, 7, 26), { roughness: 0.9 }),
  // Wren House
  orphanHall: tall(ward([150, 138, 142], [82, 62, 82])),
  orphanRoom: tall(ward([164, 156, 140], [98, 90, 112])),
  ballroomWall: tall(paint(plain([142, 116, 98]), (ctx, w, h) => { for (let x = 0; x < w; x += 64) { ctx.fillStyle = 'rgba(190,160,96,.75)'; ctx.fillRect(x + 6, h * 0.16, 52, 3); ctx.fillRect(x + 6, h * 0.74, 52, 3); ctx.fillRect(x + 6, h * 0.16, 3, h * 0.58); ctx.fillRect(x + 55, h * 0.16, 3, h * 0.58); } }, tallBand(0, 1.1, 'rgb(74,46,44)'), tallBand(1.1, 1.18, 'rgb(168,138,76)'))),
  nurseryPaper: tall((ctx, w, h) => { plain([150, 164, 172])(ctx, w, h); for (let y = 10; y < h; y += 26) for (let x = (y % 52 ? 6 : 20); x < w; x += 30) { ctx.fillStyle = 'rgba(208,190,120,.8)'; ctx.fillRect(x, y, 6, 6); ctx.fillRect(x + 2, y - 3, 2, 12); ctx.fillRect(x - 3, y + 2, 12, 2); } tallBand(0, 0.9, 'rgb(128,98,110)')(ctx, w, h); }, { stain: 'rgba(40,30,24,.45)' }),
  // Harlan Museum
  museumWall: tall(ward([72, 92, 74], [62, 42, 28])),
  museumBlue: tall(ward([66, 88, 104], [58, 44, 32])),
  museumRed: tall(ward([108, 52, 44], [56, 38, 28])),
  museumStone: tall(paint(tiles([142, 134, 116], 64, 48, { offset: true, grout: -26 }), tallBand(0, 0.4, 'rgb(74,66,56)'))),
  marbleCheck: floor(checks([152, 148, 138], [52, 54, 54], 64), { roughness: 0.22 }),
  // Merriweather's
  trodden: floor(clods([84, 72, 52], 520, 7, 18), { roughness: 1 }),
  canvasStripe: tall((ctx, w, h) => { for (let x = 0; x < w; x += 32) { ctx.fillStyle = x % 64 ? 'rgb(150,140,118)' : 'rgb(126,34,30)'; ctx.fillRect(x, 0, 32, h); } tallBand(0, 0.3, 'rgba(48,38,24,.7)')(ctx, w, h); }, { stain: 'rgba(30,22,12,.5)' }),
  canvasPurple: tall((ctx, w, h) => { for (let x = 0; x < w; x += 32) { ctx.fillStyle = x % 64 ? 'rgb(152,126,62)' : 'rgb(66,38,84)'; ctx.fillRect(x, 0, 32, h); } tallBand(0, 0.3, 'rgba(40,30,30,.7)')(ctx, w, h); }, { stain: 'rgba(24,16,20,.5)' }),
  canvasTop: floor((ctx, w, h) => { for (let x = 0; x < w; x += 32) { ctx.fillStyle = x % 64 ? 'rgb(118,110,92)' : 'rgb(96,30,28)'; ctx.fillRect(x, 0, 32, h); } }),
  funhouse: tall((ctx, w, h) => { for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { ctx.fillStyle = (x + y) % 64 ? 'rgb(40,34,48)' : 'rgb(120,52,96)'; ctx.beginPath(); ctx.moveTo(x + 16, y); ctx.lineTo(x + 32, y + 16); ctx.lineTo(x + 16, y + 32); ctx.lineTo(x, y + 16); ctx.fill(); } }, { stain: 'rgba(10,8,12,.5)' }),
  // Thornfield Asylum
  asylumWall: tall(paint(tiles([146, 150, 140], 32, 16, { offset: true, grout: -18, vary: 7 }), tallBand(0, 1.3, 'rgba(66,82,88,.86)'), tallBand(1.3, 1.36, 'rgb(38,46,50)')), { stain: 'rgba(28,22,12,.5)', count: 10 }),
  asylumGreen: tall(ward([150, 160, 140], [58, 84, 70])),
  padded: tall((ctx, w, h) => { tiles([160, 152, 126], 32, 48, { grout: -52, vary: 8 })(ctx, w, h); ctx.fillStyle = 'rgba(70,58,38,.9)'; for (let y = 24; y < h; y += 48) for (let x = 16; x < w; x += 32) ctx.fillRect(x - 1, y - 1, 3, 3); }, { stain: 'rgba(64,38,18,.5)' }),
  paddedFloor: floor(tiles([142, 134, 110], 64, 64, { grout: -46, vary: 6 }), { stain: 'rgba(60,34,16,.4)', roughness: 1 }),
  // Fennow Moor
  moorGrass: floor(clods([78, 80, 50], 640, 6, 20), { roughness: 1 }),
  heather: floor(paint(clods([66, 68, 46], 400, 7, 16), clodsOver([88, 58, 84], 260, 5, 20)), { roughness: 1 }),
  drystone: tall(rubble([104, 104, 96]), { stain: 'rgba(30,36,20,.4)' }),
  cobbles: floor(rubble([94, 92, 86]), { roughness: 0.6 }),
  // Kurohana Village
  lane: floor(clods([104, 92, 70], 460, 6, 14), { roughness: 1 }),
  shoji: tall((ctx, w, h) => { plain([178, 168, 140])(ctx, w, h); ctx.fillStyle = 'rgb(58,38,26)'; for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 6, h); ctx.fillStyle = 'rgba(70,48,32,.8)'; for (let x = 16; x < w; x += 16) ctx.fillRect(x, h * 0.5, 2, h * 0.36); for (let y = h * 0.5; y < h * 0.86; y += 18) ctx.fillRect(0, y, w, 2); tallBand(0, 0.7, 'rgb(74,50,34)')(ctx, w, h); }, { stain: 'rgba(50,34,16,.4)' }),
  shojiOut: tall((ctx, w, h) => { boards([70, 54, 42], 16, { upright: true, vary: 9 })(ctx, w, h); tallBand(1.5, 2.7, 'rgb(158,150,128)')(ctx, w, h); ctx.fillStyle = 'rgb(48,34,26)'; for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 7, h); }, { stain: 'rgba(24,18,12,.4)' }),
  tatami: floor((ctx, w, h) => { plain([136, 132, 84])(ctx, w, h); for (let y = 0; y < h; y += 2) { ctx.fillStyle = `rgba(90,88,50,${0.1 + (y % 6) * 0.03})`; ctx.fillRect(0, y, w, 1); } ctx.fillStyle = 'rgb(40,46,38)'; ctx.fillRect(0, 0, w, 4); ctx.fillRect(0, h / 2, w, 4); }, { roughness: 0.9 }),
  shrineRed: tall(boards([126, 40, 28], 24, { upright: true, vary: 10 })),
  // Subway
  stationTile: wall(paint(
    tiles([188, 190, 178], 32, 16, { offset: true, grout: -80 }), band(2, 2.3, 'rgb(26,84,72)'), band(0, 0.35, 'rgb(58,60,58)'),
  ), { roughness: 0.45, stain: 'rgba(48,38,20,.26)' }),
  platform: floor(tiles([124, 122, 114], 32, 32), { roughness: 0.6 }),
  platformEdge: wall(plain([84, 82, 76])),
  ballast: floor(clods([62, 58, 52], 600, 9, 26)),
  tunnel: wall(paint(tiles([70, 70, 68], 128, 64, { grout: -28 })), { stain: 'rgba(8,10,10,.4)' }),
  vault: floor(tiles([116, 116, 108], 64, 64, { grout: -20 })),
  carFloor: floor(clods([74, 78, 82], 300, 3, 12)),
  carCeiling: floor(tiles([168, 170, 162], 64, 128, { grout: -40, vary: 2 })),
  // Farm
  grass: floor(clods([50, 58, 32], 500, 6, 16)),
  soil: floor(boards([72, 52, 34], 32, { gap: 7, vary: 5 })),
  track: floor(clods([98, 80, 56], 340, 7, 14)),
  barnRed: wall(boards([122, 34, 26], 16, { upright: true, vary: 14 })),
  barnBoards: wall(boards([104, 78, 50], 16, { upright: true, vary: 14 })),
  straw: floor(clods([128, 104, 56], 600, 8, 26)),
  siding: wall(boards([172, 170, 156], 12, { gap: 2, vary: 5 }), { stain: 'rgba(50,44,30,.2)' }),
  wallpaper: wall((ctx, w, h) => {
    plain([134, 118, 88])(ctx, w, h);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(96,60,44,.5)';
      ctx.fillRect(x, 0, 4, h);
      for (let y = (x % 32) / 2; y < h; y += 24) ctx.fillRect(x + 7, y, 4, 6);
    }
    band(0, 0.9, 'rgb(104,74,48)')(ctx, w, h);
    band(0.9, 0.96, 'rgb(64,42,26)')(ctx, w, h);
  }),
  earth: wall(paint(rubble([84, 70, 56]))),
  // Forest
  needles: floor(clods([56, 48, 30], 600, 7, 18), { roughness: 1 }),
  meadow: floor(clods([52, 60, 36], 600, 6, 18), { roughness: 1 }),
  trail: floor(clods([100, 84, 60], 380, 7, 14), { roughness: 1 }),
  creekBed: floor(clods([52, 56, 52], 160, 18, 22)),
  mud: wall(clods([58, 46, 32], 400, 8, 14)),
};

const made = new Map();

/** The shared material for a named surface. */
export function surface(name) {
  if (made.has(name)) return made.get(name);
  const entry = SURFACES[name];
  if (!entry) throw new Error(`No surface called ${name}`);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = entry.height;
  const ctx = canvas.getContext('2d');
  seed = 17 + name.length * 101 + name.charCodeAt(0);
  entry.draw(ctx, canvas.width, canvas.height);
  stains(ctx, canvas.width, canvas.height, entry.count ?? 6, entry.stain ?? 'rgba(20,16,10,.2)');
  speckle(ctx, canvas.width, canvas.height, 0.12);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ map, roughness: entry.roughness ?? 0.88, metalness: entry.metalness ?? 0 });
  material.userData.metres = [2, entry.metresUp ?? (entry.height === 192 ? 3 : 2)];
  if (entry.metresUp) material.userData.wallMetres = entry.metresUp;
  made.set(name, material);
  return material;
}
