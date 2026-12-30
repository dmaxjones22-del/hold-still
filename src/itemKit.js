// Tools for the hand-held items: a tiny mesh builder and a pixel painter.
// Each item is one low-triangle mesh with one 128 px painted texture, so an item costs a single draw call
// (plus one for each part that moves).
import * as THREE from 'three';

export const ATLAS = 128;
const TAU = Math.PI * 2;

/** Same numbers every time, so an item looks identical for every co-op player. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ geometry

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const vec = (p) => (p.isVector3 ? p.clone() : V(...p));

/** Collects triangles. Texture areas are [x, y, width, height] in atlas pixels, y down. */
export class Shape {
  constructor() {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.matrix = new THREE.Matrix4();
    this.parts = [];
  }

  /** Runs `draw` with everything moved and turned. Turns are applied x, then y, then z. */
  at([x, y, z], [rx, ry, rz], draw, scale = 1) {
    const before = this.matrix.clone();
    const [sx, sy, sz] = Array.isArray(scale) ? scale : [scale, scale, scale];
    this.matrix.multiply(new THREE.Matrix4().compose(
      V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'ZYX')), V(sx, sy, sz)));
    draw(this);
    this.matrix.copy(before);
    return this;
  }

  /** A separate mesh that can be found by name and turned about `pivot`. */
  part(name, pivot, draw) {
    const shape = new Shape();
    draw(shape);
    this.parts.push({ name, pivot, shape });
    return this;
  }

  /** `corners` is three [position, [s, t], normal?]. Winding is corrected to agree with the normals. */
  tri(corners, area) {
    const p = corners.map((c) => vec(c[0]).applyMatrix4(this.matrix));
    const face = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    if (face.lengthSq() < 1e-16) return;
    face.normalize();
    const turn = new THREE.Matrix3().getNormalMatrix(this.matrix);
    const n = corners.map((c) => (c[2] ? vec(c[2]).applyMatrix3(turn).normalize() : face));
    const flip = n[0].clone().add(n[1]).add(n[2]).dot(face) < 0;
    const [ax, ay, aw, ah] = area;
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
      const [s, t] = corners[i][1];
      this.position.push(p[i].x, p[i].y, p[i].z);
      this.normal.push(n[i].x, n[i].y, n[i].z);
      // Half a pixel in from the edge, so neighbouring areas never bleed in.
      this.uv.push((ax + 0.5 + s * (aw - 1)) / ATLAS, 1 - (ay + 0.5 + t * (ah - 1)) / ATLAS);
    }
  }

  /** Four corners, anticlockwise from bottom left as seen from the front. `uv` overrides the full area. */
  quad(a, b, c, d, area, normals = [], uv = [[0, 1], [1, 1], [1, 0], [0, 0]]) {
    const k = [a, b, c, d].map((p, i) => [p, uv[i], normals[i]]);
    this.tri([k[0], k[1], k[2]], area);
    this.tri([k[0], k[2], k[3]], area);
    return this;
  }

  /**
   * Spins a [radius, height] outline around Y. The middle of the area faces +Z.
   * `area` may be one area for the whole outline or a list with one per band (null skips a band).
   */
  lathe(outline, sides, area, { flat = false, warp = null } = {}) {
    const many = Array.isArray(area[0]) || area[0] === null;
    const lengths = outline.slice(1).map(([r, h], i) => Math.hypot(r - outline[i][0], h - outline[i][1]));
    const total = lengths.reduce((a, b) => a + b, 0);
    let run = 0;
    const point = (band, s) => {
      const angle = (s - 0.5) * TAU;
      let [r, h] = outline[band];
      if (warp) [r, h] = warp(r, h, ((s % 1) + 1) % 1, band);
      return V(Math.sin(angle) * r, h, Math.cos(angle) * r);
    };
    for (let i = 0; i < lengths.length; i++) {
      const [r0, h0] = outline[i];
      const [r1, h1] = outline[i + 1];
      const t0 = many ? 1 : 1 - run / total;
      run += lengths[i];
      const t1 = many ? 0 : 1 - run / total;
      const here = many ? area[i] : area;
      if (!here || !lengths[i]) continue;
      const lean = [(h1 - h0) / lengths[i], (r0 - r1) / lengths[i]];
      for (let j = 0; j < sides; j++) {
        const [s0, s1] = [j / sides, (j + 1) / sides];
        const out = (s) => V(Math.sin((s - 0.5) * TAU) * lean[0], lean[1], Math.cos((s - 0.5) * TAU) * lean[0]);
        const [n0, n1] = flat ? [out((s0 + s1) / 2), out((s0 + s1) / 2)] : [out(s0), out(s1)];
        this.quad(point(i, s0), point(i, s1), point(i + 1, s1), point(i + 1, s0), here,
          [n0, n1, n1, n0], [[s0, t0], [s1, t0], [s1, t1], [s0, t1]]);
      }
    }
    return this;
  }

  /** A flat round face at height y, looking up (or down). */
  disc(radius, y, sides, area, up = true, depth = radius) {
    const n = [0, up ? 1 : -1, 0];
    const rim = (j) => {
      const angle = ((j / sides) - 0.5) * TAU;
      return [[Math.sin(angle) * radius, y, Math.cos(angle) * depth], [0.5 + Math.sin(angle) / 2, 0.5 + Math.cos(angle) / 2], n];
    };
    for (let j = 1; j < sides - 1; j++) this.tri([rim(0), rim(j), rim(j + 1)], area);
    return this;
  }

  /** Box centred on x and z, standing on y = 0. Faces: front, back, left, right, top, base; `all` fills the gaps. */
  box(w, h, d, faces, top = [1, 1]) {
    const f = Array.isArray(faces) ? { all: faces } : faces;
    const [x, z, X, Z] = [w / 2, d / 2, (w / 2) * top[0], (d / 2) * top[1]];
    const face = (name, ...corners) => { const area = name in f ? f[name] : f.all; if (area) this.quad(...corners, area); };
    face('front', [-x, 0, z], [x, 0, z], [X, h, Z], [-X, h, Z]);
    face('back', [x, 0, -z], [-x, 0, -z], [-X, h, -Z], [X, h, -Z]);
    face('left', [-x, 0, -z], [-x, 0, z], [-X, h, Z], [-X, h, -Z]);
    face('right', [x, 0, z], [x, 0, -z], [X, h, -Z], [X, h, Z]);
    face('top', [-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z]);
    face('base', [-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]);
    return this;
  }

  /** Runs a rounded section along points. `size` is a radius, or (i) => radius or [across, up]. */
  sweep(points, size, sides, area, { closed = false, caps = true, up = [0, 1, 0], flat = false, turn = 0 } = {}) {
    const p = points.map(vec);
    const count = p.length;
    const rings = [];
    let side = null;
    for (let i = 0; i < count; i++) {
      const next = p[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
      const prev = p[closed ? (i - 1 + count) % count : Math.max(0, i - 1)];
      const dir = next.clone().sub(prev).normalize();
      const guide = side ? dir.clone().cross(side) : vec(up);
      side = guide.clone().cross(dir).normalize();
      if (side.lengthSq() < 0.5) side = V(1, 0, 0).cross(dir).normalize();
      const rise = dir.clone().cross(side).normalize();
      const raw = typeof size === 'function' ? size(i) : size;
      const [a, b] = Array.isArray(raw) ? raw : [raw, raw];
      rings.push({ at: p[i], dir, side: side.clone(), rise, a, b });
    }
    const spot = (ring, s) => {
      const angle = s * TAU + turn;
      return ring.at.clone().addScaledVector(ring.side, Math.cos(angle) * ring.a).addScaledVector(ring.rise, Math.sin(angle) * ring.b);
    };
    const out = (ring, s) => {
      const angle = s * TAU + turn;
      return ring.side.clone().multiplyScalar(Math.cos(angle) * ring.b).addScaledVector(ring.rise, Math.sin(angle) * ring.a);
    };
    const spans = closed ? count : count - 1;
    for (let i = 0; i < spans; i++) {
      const [r0, r1] = [rings[i], rings[(i + 1) % count]];
      for (let j = 0; j < sides; j++) {
        const [s0, s1] = [j / sides, (j + 1) / sides];
        const m = (s0 + s1) / 2;
        const n = flat ? [out(r0, m), out(r0, m), out(r1, m), out(r1, m)] : [out(r0, s0), out(r0, s1), out(r1, s1), out(r1, s0)];
        this.quad(spot(r0, s0), spot(r0, s1), spot(r1, s1), spot(r1, s0), area, n,
          [[s0, 1 - i / spans], [s1, 1 - i / spans], [s1, 1 - (i + 1) / spans], [s0, 1 - (i + 1) / spans]]);
      }
    }
    if (!closed && caps) {
      for (const [ring, facing] of [[rings[0], -1], [rings[count - 1], 1]]) {
        if (ring.a < 1e-5) continue;
        const n = ring.dir.clone().multiplyScalar(facing);
        for (let j = 1; j < sides - 1; j++) {
          this.tri([0, j, j + 1].map((k) => [spot(ring, k / sides), [0.5 + Math.cos((k / sides) * TAU) / 2, 0.5 + Math.sin((k / sides) * TAU) / 2], n]), area);
        }
      }
    }
    return this;
  }

  /** A closed ring of wire. `radius` may be [x, z]. */
  ring(radius, wire, area, { points = 10, sides = 3 } = {}) {
    const [a, b] = Array.isArray(radius) ? radius : [radius, radius];
    return this.sweep(Array.from({ length: points }, (_, i) => [Math.cos((i / points) * TAU) * a, 0, Math.sin((i / points) * TAU) * b]),
      wire, sides, area, { closed: true });
  }

  /** A strip of cloth or tape, seen from both sides. `path` is a list of [y, z]; it is `width` wide along x. */
  ribbon(path, width, area, { torn = 0, sway = null } = {}) {
    const last = path.length - 1;
    const row = (i, side) => V((sway ? sway(i / last) : 0) + (side * width) / 2, path[i][0], path[i][1]);
    for (let i = 0; i < last; i++) {
      const uv = [[0, i / last], [1, i / last], [1, (i + 1) / last], [0, (i + 1) / last]];
      const k = [row(i, -1), row(i, 1), row(i + 1, 1), row(i + 1, -1)];
      const n = k[1].clone().sub(k[0]).cross(k[3].clone().sub(k[0])).normalize();
      this.quad(...k, area, [n, n, n, n], uv);
      n.negate();
      this.quad(...k, area, [n, n, n, n], uv);
    }
    if (torn) {
      const [a, b] = [row(last, -1), row(last, 1)];
      const ahead = row(last, 0).sub(row(last - 1, 0)).normalize().multiplyScalar(torn);
      const teeth = Math.max(2, Math.round(width / torn / 1.4));
      for (let i = 0; i < teeth; i++) {
        const [l, r] = [a.clone().lerp(b, i / teeth), a.clone().lerp(b, (i + 1) / teeth)];
        const tip = l.clone().lerp(r, 0.3 + (i % 3) * 0.2).addScaledVector(ahead, 0.6 + ((i * 7) % 5) * 0.12);
        const n = r.clone().sub(l).cross(tip.clone().sub(l)).normalize();
        for (const m of [n, n.clone().negate()]) this.tri([[l, [i / teeth, 0.9], m], [r, [(i + 1) / teeth, 0.9], m], [tip, [(i + 0.5) / teeth, 1], m]], area);
      }
    }
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

// ------------------------------------------------------------------ painting

const INK = '#0d0b09';

/** Paints inside one area at a time. Coordinates are pixels from that area's top left corner. */
export class Painter {
  constructor(ctx, seed) {
    this.ctx = ctx;
    this.random = seeded(seed);
    this.glows = [];
  }

  rand(min, max) { return min + this.random() * (max - min); }

  on([x, y, w, h], draw) {
    const { ctx } = this;
    this.w = w;
    this.h = h;
    this.area = [x, y, w, h];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x, y);
    draw(this, w, h);
    ctx.restore();
    return this;
  }

  fill(colour, x = 0, y = 0, w = this.w, h = this.h) {
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(x, y, w, h);
    return this;
  }

  /** Soft dirt. */
  blotch(colour, count, min, max, alpha = 0.6) {
    const { ctx } = this;
    for (let i = 0; i < count; i++) {
      const [x, y, r] = [this.rand(0, this.w), this.rand(0, this.h), this.rand(min, max)];
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, colour);
      g.addColorStop(1, `${colour}00`);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    return this;
  }

  /** Hard-edged flakes: chipped paint, crystals, rust pits. */
  chips(colours, count, min, max, within = [0, 0, this.w, this.h]) {
    const list = [].concat(colours);
    for (let i = 0; i < count; i++) {
      const [w, h] = [this.rand(min, max), this.rand(min, max)];
      this.fill(list[Math.floor(this.random() * list.length)],
        Math.round(within[0] + this.rand(-1, within[2])), Math.round(within[1] + this.rand(-1, within[3])), Math.ceil(w), Math.ceil(h));
    }
    return this;
  }

  scratches(colour, count, length, alpha = 0.8) {
    for (let i = 0; i < count; i++) {
      const [x, y, angle] = [this.rand(0, this.w), this.rand(0, this.h), this.rand(0, TAU)];
      this.line([[x, y], [x + Math.cos(angle) * length * this.random(), y + Math.sin(angle) * length * this.random()]], colour, 1, alpha);
    }
    return this;
  }

  line(points, colour = INK, width = 1, alpha = 1) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.stroke();
    ctx.globalAlpha = 1;
    return this;
  }

  shape(points, colour) {
    const { ctx } = this;
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.fill();
    return this;
  }

  dot(x, y, r, colour, ry = r) {
    const { ctx } = this;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, r, ry, 0, 0, TAU);
    ctx.fill();
    return this;
  }

  /** Drawn shadow and shine down the length of something round, plus dark ends: the "2D" part of the look. */
  round({ shine = 0.35, dark = 0.55, ends = 0.4 } = {}) {
    const { ctx, w, h } = this;
    for (const [from, to] of [[0, 0.2], [1, 0.72]]) {
      const g = ctx.createLinearGradient(from * w, 0, to * w, 0);
      g.addColorStop(0, `rgba(8,7,9,${dark})`);
      g.addColorStop(1, 'rgba(8,7,9,0)');
      this.fill(g);
    }
    if (shine) this.fill(`rgba(255,250,232,${shine})`, Math.round(w * 0.385), 0, Math.max(1, Math.round(w * 0.022)), h);
    if (ends) this.ends(ends);
    return this;
  }

  ends(alpha = 0.4, reach = 0.16) {
    const { h } = this;
    for (const [from, to] of [[0, reach], [1, 1 - reach]]) {
      const g = this.ctx.createLinearGradient(0, from * h, 0, to * h);
      g.addColorStop(0, `rgba(8,7,9,${alpha})`);
      g.addColorStop(1, 'rgba(8,7,9,0)');
      this.fill(g);
    }
    return this;
  }

  /** Inked outline round the area. */
  ink(alpha = 0.7, width = 1) {
    this.fill(`rgba(10,8,8,${alpha})`, 0, 0, this.w, width);
    this.fill(`rgba(10,8,8,${alpha})`, 0, this.h - width, this.w, width);
    this.fill(`rgba(10,8,8,${alpha})`, 0, 0, width, this.h);
    this.fill(`rgba(10,8,8,${alpha})`, this.w - width, 0, width, this.h);
    return this;
  }

  text(words, x, y, size, colour, { turn = 0, width, weight = 'bold' } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.font = `${weight} ${size}px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(words, 0, 0, width);
    ctx.restore();
    return this;
  }

  /** Diagonal warning stripes. */
  stripes(a, b, step, x = 0, y = 0, w = this.w, h = this.h) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    this.fill(a, x, y, w, h);
    for (let i = -h; i < w + h; i += step * 2) this.shape([[x + i, y + h], [x + i + step, y + h], [x + i + step + h, y], [x + i + h, y]], b);
    ctx.restore();
    return this;
  }

  /** Repeats what `draw` paints on the light map, so it shines in the dark. */
  glow(area, draw) {
    this.glows.push([area, draw]);
    return this;
  }
}

/** How much of its own colour an item gives off, so it can just be found in the dark. */
const SELF_LIGHT = 0.15;

function finish(canvas, painter) {
  const { ctx } = painter;
  const image = ctx.getImageData(0, 0, ATLAS, ATLAS);
  for (let i = 0; i < image.data.length; i += 4) {
    const shift = painter.rand(-8, 8);
    for (let c = 0; c < 3; c++) image.data[i + c] += shift;
  }
  ctx.putImageData(image, 0, 0);

  const light = document.createElement('canvas');
  light.width = light.height = ATLAS;
  const lctx = light.getContext('2d', { willReadFrequently: true });
  lctx.fillStyle = '#000';
  lctx.fillRect(0, 0, ATLAS, ATLAS);
  lctx.globalAlpha = SELF_LIGHT;
  lctx.drawImage(canvas, 0, 0);
  lctx.globalAlpha = 1;
  const second = new Painter(lctx, 5);
  for (const [area, draw] of painter.glows) second.on(area, draw);
  return [canvas, light].map((source) => {
    const texture = new THREE.CanvasTexture(source);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestMipmapLinearFilter;
    return texture;
  });
}

/** Paints an item's material. Without a DOM (the Node tests) it falls back to one flat colour. */
export function paintMaterial(name, seed, paint, { roughness = 0.65, metalness = 0, colour = 0x888888 } = {}) {
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ name, color: colour, roughness, metalness });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#1a1715';
  ctx.fillRect(0, 0, ATLAS, ATLAS);
  const painter = new Painter(ctx, seed);
  paint(painter);
  const [map, emissiveMap] = finish(canvas, painter);
  return new THREE.MeshStandardMaterial({ name, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 3, roughness, metalness });
}

/** Turns a shape and its moving parts into a Group. */
export function assemble(name, shape, material) {
  const group = new THREE.Group();
  group.name = name;
  const add = (source, label, pivot = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(source.geometry(), material);
    mesh.name = label;
    mesh.position.set(...pivot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  // Whatever hangs lowest rests on the floor.
  let low = Infinity;
  for (const { shape: { position }, pivot } of [{ shape, pivot: [0, 0, 0] }, ...shape.parts]) for (let i = 1; i < position.length; i += 3) low = Math.min(low, position[i] + pivot[1]);
  add(shape, 'body', [0, -low, 0]);
  for (const { name: label, pivot, shape: part } of shape.parts) add(part, label, [pivot[0], pivot[1] - low, pivot[2]]);
  return group;
}
