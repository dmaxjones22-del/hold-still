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

const DIRT = 'rgba(20,16,10,.5)';
const floor = (draw, extra) => ({ draw, height: 128, ...extra });
const wall = (draw, extra) => ({ draw, height: 192, ...extra });

const SURFACES = {
  // Warehouse
  slab: floor(tiles([98, 95, 88], 128, 128, { grout: -30, vary: 0 }), { stain: DIRT, count: 16, roughness: 0.55 }),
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
  // Subway
  stationTile: wall(paint(
    tiles([188, 190, 178], 32, 16, { offset: true, grout: -80 }), band(2, 2.3, 'rgb(26,84,72)'), band(0, 0.35, 'rgb(58,60,58)'),
  ), { roughness: 0.45, stain: 'rgba(48,38,20,.55)' }),
  platform: floor(tiles([124, 122, 114], 32, 32), { roughness: 0.6 }),
  platformEdge: wall(plain([84, 82, 76])),
  ballast: floor(clods([62, 58, 52], 600, 9, 26)),
  tunnel: wall(paint(tiles([70, 70, 68], 128, 64, { grout: -28 })), { stain: 'rgba(8,10,10,.7)' }),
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
  siding: wall(boards([172, 170, 156], 12, { gap: 2, vary: 5 }), { stain: 'rgba(50,44,30,.5)' }),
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
  stains(ctx, canvas.width, canvas.height, entry.count ?? 7, entry.stain ?? 'rgba(20,16,10,.35)');
  speckle(ctx, canvas.width, canvas.height, 0.12);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ map, roughness: entry.roughness ?? 0.88, metalness: entry.metalness ?? 0 });
  material.userData.metres = [2, entry.height === 192 ? 3 : 2];
  made.set(name, material);
  return material;
}
