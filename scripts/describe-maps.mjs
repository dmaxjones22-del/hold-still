// Writes docs/maps/<id>.md and a plan of every floor beside it. Usage: node scripts/describe-maps.mjs [seed]   (default: each map's own)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { DEFAULT_SEEDS } from '../src/maps.js';
import { GENERATORS } from '../src/maps/gen/index.js';
import { distribute, MISSION_PIECES } from '../src/maps/gen/floors.js';

const PX = 12, OUT = new URL('../docs/maps/', import.meta.url);
const INK = { '#': 0x2b2f36, T: 0x2f5a3a, '%': 0x6b5b45, '=': 0x9c8763, C: 0x8a6a3a, H: 0xb9c4cc, '-': 0x7a6a50, '|': 0x7a6a50, '^': 0x3b6ea5, v: 0x3b6ea5, '<': 0x3b6ea5, '>': 0x3b6ea5, '+': 0xe2d4b8, ',': 0xdcd6ca, '/': 0xc9b8e0, S: 0x2fa84f, X: 0xe08a1e, M: 0xc62f2f, P: 0xf0c419, F: 0xf0a060 };
const DOTS = { pickup: 0x1f8fd6, station: 0x8a3fc0, photo: 0x20a090, area: 0x4060d0, connector: 0xe0208a, mini: 0x000000 };

function png(width, height, pixels) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) pixels.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function plan(map, floor) {
  const { grid, holes } = floor, w = grid[0].length * PX, h = grid.length * PX, pixels = Buffer.alloc(w * h * 3), open = new Set(holes.map(String));
  const box = (r, c, colour, inset = 0) => { for (let y = r * PX + inset; y < (r + 1) * PX - inset; y++) for (let x = c * PX + inset; x < (c + 1) * PX - inset; x++) pixels.writeUIntBE(colour, (y * w + x) * 3, 3); };
  grid.forEach((line, r) => [...line].forEach((ch, c) => { box(r, c, open.has(`${r},${c}`) ? 0x10141a : INK[ch] ?? 0xf2eee4); if ('*BOAN'.includes(ch)) box(r, c, ch === '*' ? 0xffd84a : 0xa8a294, 4); }));
  for (const { type, cell } of floor.objectiveAnchors) if (DOTS[type]) box(...cell, DOTS[type], 2);
  for (const { a, b } of map.connectors) for (const q of [a, b]) if (q.floor === floor.index) box(...q.cell, DOTS.connector, 1);
  for (const s of map.miniGameStations) { if (s.floor === floor.index) box(...s.cell, DOTS.mini, 1); for (const q of s.anchors) if (q.floor === floor.index) { box(...q.cell, DOTS.mini, 2); box(...q.cell, DOTS[q.type], 4); } }
  return png(w, h, pixels);
}

rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const index = ['# The maps, floor by floor', '', 'Made by `node scripts/describe-maps.mjs` from each map\'s default layout. Another seed moves things about but keeps to the same rules.', '',
  'On the plans: green start, orange exit, red monster, yellow generator, blue-grey lockers, light orange fuse cabinets, pink ways between floors, black mini-game station (ringed dots are its own places). Anchors: blue pickup, purple station, teal photo, indigo area. Near-black is a hole looking down on the floor below.', '', '| Map | Layout | Floors or sections, in the order they open |', '|---|---|---|'];
for (const [id, make] of Object.entries(GENERATORS)) {
  const map = make(Number(process.argv[2]) || DEFAULT_SEEDS[id]), { floors, connectors, miniGameStations: stations, progression } = map, name = (i) => floors[i].name, spot = ({ floor, cell }) => `${name(floor)} [${cell.join(', ')}]`;
  const lines = [`# ${map.name}`, '', map.description, '', `\`${id}\`, seed ${map.seed}, layout \`${map.layout}\`.`, '', '## Floors', '', '| # | Name | Height | Size (rows x columns) | Pickup | Station | Photo | Area | Cabinet | Lockers |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const f of floors) { const n = (type) => f.objectiveAnchors.filter((q) => q.type === type).length; lines.push(`| ${f.index} | ${f.name} | ${f.elevation} m | ${f.grid.length} x ${f.grid[0].length} | ${n('pickup')} | ${n('station')} | ${n('photo')} | ${n('area')} | ${n('cabinet')} | ${f.grid.join('').replace(/[^\^v<>]/g, '').length} |`); }
  lines.push('', `Opens in this order: ${progression.unlockOrder.map(name).join(', then ')}.`, '', '## Ways between', '', '| Connector | From | To | Opened by |', '|---|---|---|---|', ...connectors.map((q) => `| \`${q.id}\` | ${spot(q.a)} | ${spot(q.b)} | \`${q.gate.miniGameStation}\` |`));
  lines.push('', '## Mini-game stations', '', '| Station | Where | What it is for |', '|---|---|---|', ...stations.map((q) => `| \`${q.id}\` | ${spot(q)} | ${q.serves.purpose === 'optional' ? 'spare' : `opens ${name(q.serves.floor)}`} |`));
  const short = Object.keys(MISSION_PIECES).filter((m) => distribute(map, m).short);
  lines.push('', `Missions with fewer pieces than this map has floors: ${short.join(', ')}.`, '', '## Plans', '');
  for (const f of floors) { const file = `${id}-${f.index}-${f.id}.png`; writeFileSync(new URL(file, OUT), plan(map, f)); lines.push(`### ${f.name}`, '', `![${f.name}](${file})`, ''); }
  writeFileSync(new URL(`${id}.md`, OUT), lines.join('\n'));
  index.push(`| [${map.name}](${id}.md) | ${map.layout} | ${progression.unlockOrder.map(name).join(', ')} |`);
}
writeFileSync(new URL('README.md', OUT), `${index.join('\n')}\n`);
