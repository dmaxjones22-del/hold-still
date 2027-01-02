// Snaps floor-gate mini-game props onto real surfaces, deterministically from the level geometry (and the furniture
// and door boxes the dressing leaves on the cells), so nothing floats, hangs on a narrow pillar, or sits inside furniture.
// The prop group itself moves, and the game state that drives interaction and checks moves with it.
import { CELL } from '../level.js';

const HALF = CELL / 2;
/** Wall faces: direction from the walkable cell to the wall, and the yaw that turns a +Z-facing model to face away from it. */
const SIDES = [
  { dr: -1, dc: 0, yaw: 0 },
  { dr: 1, dc: 0, yaw: Math.PI },
  { dr: 0, dc: -1, yaw: Math.PI / 2 },
  { dr: 0, dc: 1, yaw: -Math.PI / 2 },
];
/** Width and depth (metres) of each wall piece, and how far it may move from its anchor. */
const WALL_PROPS = {
  crank: { width: 0.46, depth: 0.4, reach: 7 },
  keypad: { width: 0.3, depth: 0.1, reach: 7 },
  bell: { width: 0.46, depth: 0.52, reach: 8 },
  vent: { width: 0.72, depth: 0.08, reach: 7 },
  digit: { width: 0.52, depth: 0.02, reach: 7 },
};
const FLOOR_PROPS = {
  brazier: { half: 0.25 },
  plate: { half: 0.57 },
  crate: { half: 0.47 },
};
const GAP = 0.012; // the back of a wall piece sits this far off the face
const MARGIN = 0.04;

const walkable = (level, cell) => !!cell && !cell.phantom && !cell.furnitureSolid && !'#^v<>CHP=%T-|~'.includes(cell.char) && cell.char !== 'X';
const storeyOf = (level, x) => (level.storeys ? level.storeyOf(x) : 0);

/** Boxes on a cell, in cell-local [west, north, east, south]. */
function cellBoxes(cell) {
  const out = [];
  if (!cell) return out;
  if (!walkable(null, cell) && '#^v<>CHP=%T-|~X'.includes(cell.char)) {
    if (cell.box) out.push(cell.box);
    else if ('CHP'.includes(cell.char)) out.push([-0.8, -0.8, 0.8, 0.8]);
    else if ('-|'.includes(cell.char)) out.push(cell.char === '-' ? [-1, -0.5, 1, 0.5] : [-0.5, -1, 0.5, 1]);
    else out.push([-HALF, -HALF, HALF, HALF]);
  }
  if (cell.furnitureSolid && cell.box && walkable(null, cell)) out.push(cell.box);
  for (const box of cell.solidBoxes ?? []) out.push(box);
  for (const box of cell.doorSweeps ?? []) out.push(box);
  return out;
}

/** World-space obstacles near a point: solid cells, fitted props, furniture and door leaves. */
function obstaclesNear(level, x, z, radius = 2.5) {
  const out = [];
  const c0 = level.cellAt(x, z);
  if (!c0) return out;
  const span = Math.ceil(radius / CELL) + 1;
  for (let dr = -span; dr <= span; dr++) for (let dc = -span; dc <= span; dc++) {
    const cell = level.at(c0.row + dr, c0.col + dc);
    if (!cell) continue;
    for (const [w, n, e, s] of cellBoxes(cell)) out.push([cell.x + w, cell.z + n, cell.x + e, cell.z + s]);
  }
  return out;
}

const overlaps = (a, b, eps = 0.01) => a[0] < b[2] - eps && a[2] > b[0] + eps && a[1] < b[3] - eps && a[3] > b[1] + eps;

function hitsObstacle(level, rect) {
  const cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2;
  return obstaclesNear(level, cx, cz).some((box) => overlaps(rect, box));
}

/**
 * The face of the wall cell `wall` toward the walkable cell `floor` in direction (dr, dc).
 * Returns { dist, width, centre } where dist is from the floor cell centre to the face, width is the face width,
 * and centre is the sideways offset of the face middle from the floor cell centre. Null if there is no face.
 */
function wallFace(level, floor, wall, dr, dc) {
  if (!wall || wall.phantom) return null;
  const full = wall.char === '#';
  if (!full && !'=%T-|'.includes(wall.char)) return null;
  if (full || !wall.box) {
    if (!full) return null; // a fitted prop whose size is unknown is not trusted as a wall
    return { dist: HALF, width: CELL, centre: 0 };
  }
  const [w, n, e, s] = wall.box;
  // Edge of the box facing the floor cell, measured from the wall cell centre toward the floor cell.
  let edge, lo, hi;
  if (dr === -1) { edge = s; lo = w; hi = e; }        // wall north of floor: its south edge
  else if (dr === 1) { edge = -n; lo = w; hi = e; }   // wall south: its north edge
  else if (dc === -1) { edge = e; lo = n; hi = s; }   // wall west: its east edge
  else { edge = -w; lo = n; hi = s; }
  return { dist: CELL - edge, width: hi - lo, centre: (lo + hi) / 2 };
}

/** Candidate wall mounts around an anchor, nearest first, deterministic. */
function reachableOnStorey(level, origin, storey) {
  const seen = new Set();
  if (!origin) return seen;
  const start = level.blocksMovement(origin)
    ? SIDES.map((s) => level.step(origin, s.dr, s.dc)).find((c) => c && !level.blocksMovement(c) && storeyOf(level, c.x) === storey)
    : origin;
  if (!start) return seen;
  seen.add(start);
  const queue = [start];
  for (const cell of queue) {
    for (const s of SIDES) {
      const next = level.step(cell, s.dr, s.dc);
      if (!next || next.phantom || seen.has(next)) continue;
      if (storeyOf(level, next.x) !== storey) continue;
      if (level.blocksMovement(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

function wallCandidates(level, ax, az, spec, claimed) {
  const origin = level.cellAt(ax, az);
  if (!origin) return [];
  const storey = storeyOf(level, ax);
  const reached = reachableOnStorey(level, origin, storey);
  const out = [];
  for (const floor of level.cells) {
    if (!walkable(level, floor) || storeyOf(level, floor.x) !== storey) continue;
    if (floor.char === '/' || floor.ramp) continue;
    for (let k = 0; k < SIDES.length; k++) {
      const side = SIDES[k];
      const wall = level.at(floor.row + side.dr, floor.col + side.dc);
      const face = wallFace(level, floor, wall, side.dr, side.dc);
      if (!face) continue;
      if (face.width < spec.width + 2 * MARGIN) continue;
      // Sideways offset along the wall, kept so the piece stays on the face.
      const slack = Math.max(0, face.width / 2 - spec.width / 2 - MARGIN);
      const along = Math.max(-slack, Math.min(slack, face.centre));
      const nx = side.dc, nz = side.dr;           // from floor toward wall
      const tx = -nz, tz = nx;                    // along the wall
      const faceX = floor.x + nx * face.dist, faceZ = floor.z + nz * face.dist;
      const px = faceX + tx * along, pz = faceZ + tz * along;
      const back = 0.0, front = spec.depth + 0.05;
      const hw = spec.width / 2;
      const rect = [
        Math.min(px - nx * back, px - nx * front) - Math.abs(tx) * hw + (nx ? 0 : 0),
        Math.min(pz - nz * back, pz - nz * front) - Math.abs(tz) * hw,
        Math.max(px - nx * back, px - nx * front) + Math.abs(tx) * hw,
        Math.max(pz - nz * back, pz - nz * front) + Math.abs(tz) * hw,
      ];
      // keep a hair off the wall itself
      const shrunk = [rect[0] + (nx > 0 ? 0.03 : 0), rect[1] + (nz > 0 ? 0.03 : 0), rect[2] - (nx < 0 ? 0.03 : 0), rect[3] - (nz < 0 ? 0.03 : 0)];
      if (hitsObstacle(level, shrunk)) continue;
      if (claimed.some((c) => overlaps(c, rect, -0.08))) continue;
      const d = Math.hypot(px - ax, pz - az);
      out.push({ floor, side, face, px, pz, nx, nz, rect, d, k, wall, reach: !reached.size || reached.has(floor) ? 0 : 1 });
    }
  }
  out.sort((a, b) => a.reach - b.reach || a.d - b.d || a.floor.row - b.floor.row || a.floor.col - b.floor.col || a.k - b.k);
  return out;
}

/** Move a prop group to an unfolded world spot, keeping the storey fold that world.place applied. */
function moveGroup(gates, group, x, y, z) {
  const world = gates.game?.world;
  if (world?.place && group.parent) {
    const yaw = group.rotation.y;
    group.parent.remove(group);
    world.place(group, x, y, z, yaw, world.group);
  } else group.position.set(x, y, z);
}

function mountWallProp(gates, group, spot) {
  const model = group.userData.decal ?? group.children[0];
  // The group (and so the interaction point) stays in the walkable cell in front of the face; the model sits on the face.
  const gx = spot.floor.x + (spot.px - spot.nx * spot.face.dist - spot.floor.x);
  const gz = spot.floor.z + (spot.pz - spot.nz * spot.face.dist - spot.floor.z);
  moveGroup(gates, group, gx, spot.floor.y ?? 0, gz);
  spot.gx = gx; spot.gz = gz;
  if (!model) return;
  model.rotation.y = spot.side.yaw;
  model.position.x = spot.px - gx + spot.nx * GAP;
  model.position.z = spot.pz - gz + spot.nz * GAP;
  group.userData.wallSide = spot.side;
  group.userData.mounted = { face: spot.wall.char, width: spot.face.width, dist: spot.face.dist };
}

function floorSpotFree(level, cell, half, claimed) {
  if (!walkable(level, cell) || cell.char === '/' || cell.ramp || cell.char === '+') return false;
  const rect = [cell.x - half, cell.z - half, cell.x + half, cell.z + half];
  if (hitsObstacle(level, rect)) return false;
  if (claimed.some((c) => overlaps(c, rect, -0.1))) return false;
  // stay off ledges: nothing solid is fine, but holes next door are not
  return true;
}

function floorCandidates(level, ax, az, half, claimed, reach = 6) {
  const origin = level.cellAt(ax, az);
  if (!origin) return [];
  const storey = storeyOf(level, ax);
  const reached = reachableOnStorey(level, origin, storey);
  const span = Math.ceil(reach / CELL) + 1;
  const out = [];
  for (let dr = -span; dr <= span; dr++) for (let dc = -span; dc <= span; dc++) {
    const cell = level.at(origin.row + dr, origin.col + dc);
    if (!cell || storeyOf(level, cell.x) !== storey) continue;
    if (!floorSpotFree(level, cell, half, claimed)) continue;
    out.push({ cell, d: Math.hypot(cell.x - ax, cell.z - az), reach: !reached.size || reached.has(cell) ? 0 : 1 });
  }
  out.sort((a, b) => a.reach - b.reach || a.d - b.d || a.cell.row - b.cell.row || a.cell.col - b.cell.col);
  return out;
}

/** Doorways on the same storey as the station, nearest first. Stair doors come first. */
function doorwayFor(gates, run) {
  const level = gates.level;
  const station = level.at(...run.station.grid);
  if (!station) return null;
  const storey = storeyOf(level, station.x);
  const same = gates.shutFor(run.station).filter((c) => storeyOf(level, c.x) === storey && !c.phantom);
  if (same.length) {
    same.sort((a, b) => Math.hypot(a.x - station.x, a.z - station.z) - Math.hypot(b.x - station.x, b.z - station.z) || a.row - b.row || a.col - b.col);
    return same[0];
  }
  const doors = level.cells.filter((c) => c.char === '+' && !c.phantom && storeyOf(level, c.x) === storey);
  const stair = (c) => [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]].some(([dr, dc]) => level.at(c.row + dr, c.col + dc)?.char === '/');
  const stairs = doors.filter(stair);
  const pool = stairs.length ? stairs : doors;
  pool.sort((a, b) => Math.hypot(a.x - station.x, a.z - station.z) - Math.hypot(b.x - station.x, b.z - station.z) || a.row - b.row || a.col - b.col);
  return pool[0] ?? null;
}

function openingYaw(level, cell, station) {
  const solid = (dr, dc) => level.blocksMovement(level.at(cell.row + dr, cell.col + dc));
  const alongX = solid(-1, 0) && solid(1, 0) && !(solid(0, -1) && solid(0, 1));
  const alongZ = solid(0, -1) && solid(0, 1) && !(solid(-1, 0) && solid(1, 0));
  if (alongX) return station.z >= cell.z ? 0 : Math.PI;
  if (alongZ) return station.x >= cell.x ? Math.PI / 2 : -Math.PI / 2;
  const yaw = Math.atan2(station.x - cell.x, station.z - cell.z);
  return Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
}

/** Snap every mini-game prop of these runs onto a proper surface. Runs once per match, the same on every client. */
export function snapObjectiveProps(gates) {
  const level = gates.level;
  const claimed = [];
  for (const run of gates.runs) {
    const s = run.state;
    if (run.id === 'barricade' && Array.isArray(s.props)) {
      const door = doorwayFor(gates, run);
      if (door) {
        const station = level.at(...run.station.grid);
        const yaw = openingYaw(level, door, station);
        s.props.forEach((plank, i) => {
          if (!plank) return;
          moveGroup(gates, plank, door.x, (door.y ?? 0) + i * 0.22, door.z);
          const model = plank.children[0];
          if (model) model.rotation.y = yaw;
        });
        s.at = { ...s.at, x: door.x, z: door.z, y: door.y ?? 0, row: door.row, col: door.col };
        s.doorway = { row: door.row, col: door.col, x: door.x, z: door.z };
      }
      continue;
    }
    const items = [];
    if (run.id === 'crankLift') items.push({ kind: 'crank', group: s.props?.[0], spot: s.at });
    if (run.id === 'wallCode') {
      items.push({ kind: 'keypad', group: s.props?.[0], spot: s.at });
      (s.marks ?? []).forEach((mark, i) => items.push({ kind: 'digit', group: s.props?.[i + 1], spot: mark }));
    }
    if (run.id === 'chimes') (s.bells ?? []).forEach((bell) => items.push({ kind: 'bell', group: bell.mesh, spot: bell }));
    if (run.id === 'gasStairwell') (s.vents ?? []).forEach((vent) => items.push({ kind: 'vent', group: vent.mesh, spot: vent }));
    if (run.id === 'carryFlame') {
      items.push({ kind: 'brazier', group: s.props?.[0], spot: s.source });
      (s.braziers ?? []).forEach((b) => items.push({ kind: 'brazier', group: b.mesh, spot: b }));
    }
    if (run.id === 'twoPlates') {
      (s.plates ?? []).forEach((p) => items.push({ kind: 'plate', group: p.mesh, spot: p }));
      if (s.crate) items.push({ kind: 'crate', group: s.crate.mesh, spot: s.crate });
    }
    for (const item of items) {
      const { kind, group, spot } = item;
      if (!group || !spot) continue;
      if (WALL_PROPS[kind]) {
        const [best] = wallCandidates(level, spot.x, spot.z, WALL_PROPS[kind], claimed);
        if (!best) { group.userData.unmounted = true; continue; }
        mountWallProp(gates, group, best);
        claimed.push(best.rect);
        spot.x = best.gx; spot.z = best.gz; spot.y = best.floor.y ?? 0;
        group.userData.anchor = { x: best.gx, z: best.gz };
      } else if (FLOOR_PROPS[kind]) {
        const [best] = floorCandidates(level, spot.x, spot.z, FLOOR_PROPS[kind].half, claimed);
        if (!best) continue;
        const y = level.heightAt(best.cell.x, best.cell.z);
        moveGroup(gates, group, best.cell.x, y, best.cell.z);
        const h = FLOOR_PROPS[kind].half;
        claimed.push([best.cell.x - h, best.cell.z - h, best.cell.x + h, best.cell.z + h]);
        spot.x = best.cell.x; spot.z = best.cell.z; spot.y = y;
      }
    }
  }
}
