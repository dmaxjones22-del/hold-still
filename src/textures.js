// Every surface is painted here at low resolution and sampled without smoothing, for a PS1-era look.
import * as THREE from 'three';

const rand = (min, max) => min + Math.random() * (max - min);
const rgba = ([r, g, b], alpha) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

const GRIME = [18, 16, 11];
const RUST = [96, 48, 22];
const DRIED_BLOOD = [74, 10, 8];

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d', { willReadFrequently: true }), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Per-pixel brightness noise, up to `amount` out of 255. */
function grain(ctx, amount) {
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const shift = rand(-amount, amount);
    for (let channel = 0; channel < 3; channel++) image.data[i + channel] += shift;
  }
  ctx.putImageData(image, 0, 0);
}

function blotches(ctx, { count, colour, alpha, min, max }) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, ctx.canvas.width);
    const y = rand(0, ctx.canvas.height);
    const radius = rand(min, max);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, rgba(colour, alpha));
    gradient.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

function drip(ctx, x, y, width, length, colour, alpha) {
  const gradient = ctx.createLinearGradient(0, y, 0, y + length);
  gradient.addColorStop(0, rgba(colour, alpha));
  gradient.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(Math.round(x), y, width, length);
}

function crack(ctx, x, y, steps) {
  ctx.strokeStyle = rgba(GRIME, 0.85);
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    x += rand(-7, 7);
    y += rand(2, 9);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/** Peeling plaster over hospital tile; one texture covers a 2 x 3 m wall panel. */
export function wallTexture() {
  return paint(128, 192, (ctx, w, h) => {
    const tileTop = 110;
    ctx.fillStyle = '#7d7864';
    ctx.fillRect(0, 0, w, tileTop);
    blotches(ctx, { count: 9, colour: [70, 66, 52], alpha: 0.7, min: 10, max: 34 });
    for (let i = 0; i < 5; i++) crack(ctx, rand(0, w), rand(0, 60), 7);

    ctx.fillStyle = '#23241f';
    ctx.fillRect(0, tileTop, w, h - tileTop);
    for (let y = tileTop + 6; y < h; y += 13) {
      for (let x = 0; x < w; x += 16) {
        if (Math.random() < 0.05) continue;
        const shade = rand(-12, 12);
        ctx.fillStyle = `rgb(${84 + shade}, ${106 + shade}, ${94 + shade})`;
        ctx.fillRect(x + 1, y + 1, 15, 12);
      }
    }
    ctx.fillStyle = '#39463f';
    ctx.fillRect(0, tileTop, w, 6);

    for (let i = 0; i < 9; i++) drip(ctx, rand(0, w), rand(-6, 14), Math.ceil(rand(1, 5)), rand(30, 120), GRIME, 0.5);
    for (let i = 0; i < 4; i++) drip(ctx, rand(0, w), tileTop, Math.ceil(rand(1, 3)), rand(20, 70), RUST, 0.45);
    blotches(ctx, { count: 7, colour: GRIME, alpha: 0.6, min: 12, max: 40 });
    const floorShadow = ctx.createLinearGradient(0, h - 34, 0, h);
    floorShadow.addColorStop(0, rgba(GRIME, 0));
    floorShadow.addColorStop(1, rgba(GRIME, 0.8));
    ctx.fillStyle = floorShadow;
    ctx.fillRect(0, h - 34, w, 34);
    grain(ctx, 11);
  });
}

export function floorTexture() {
  return paint(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#191a18';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const shade = ((row + col) % 2 ? 62 : 84) + rand(-7, 7);
        ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade - 6})`;
        ctx.fillRect(col * 32 + 1, row * 32 + 1, 31, 31);
      }
    }
    for (let i = 0; i < 4; i++) crack(ctx, rand(0, w), rand(0, h), 5);
    blotches(ctx, { count: 12, colour: GRIME, alpha: 0.65, min: 8, max: 34 });
    grain(ctx, 10);
  });
}

export function ceilingTexture() {
  return paint(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#5b594e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1c1b17';
    for (const line of [0, 64]) {
      ctx.fillRect(line, 0, 2, h);
      ctx.fillRect(0, line, w, 2);
    }
    // A missing panel here and there.
    if (Math.random() < 0.5) ctx.fillRect(66, 66, 62, 62);
    blotches(ctx, { count: 6, colour: [66, 48, 26], alpha: 0.6, min: 10, max: 36 });
    grain(ctx, 9);
  });
}

export function metalTexture([r, g, b], rust = 6) {
  return paint(64, 128, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, { count: 8, colour: GRIME, alpha: 0.5, min: 8, max: 30 });
    blotches(ctx, { count: rust, colour: RUST, alpha: 0.75, min: 3, max: 13 });
    for (let i = 0; i < rust; i++) drip(ctx, rand(0, w), rand(0, h * 0.7), 1, rand(12, 44), RUST, 0.6);
    grain(ctx, 9);
  });
}

export function woodTexture() {
  return paint(64, 64, (ctx, w, h) => {
    for (let y = 0; y < h; y += 16) {
      const shade = rand(-10, 10);
      ctx.fillStyle = `rgb(${86 + shade}, ${66 + shade}, ${42 + shade})`;
      ctx.fillRect(0, y, w, 15);
      ctx.fillStyle = '#17120b';
      ctx.fillRect(0, y + 15, w, 1);
    }
    ctx.fillStyle = 'rgba(58, 42, 25, 0.9)';
    ctx.fillRect(0, 0, 8, h);
    ctx.fillRect(w - 8, 0, 8, h);
    blotches(ctx, { count: 7, colour: GRIME, alpha: 0.55, min: 5, max: 22 });
    grain(ctx, 12);
  });
}

export function clothTexture() {
  return paint(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#98917d';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, { count: 7, colour: [92, 74, 44], alpha: 0.55, min: 8, max: 26 });
    blotches(ctx, { count: 4, colour: DRIED_BLOOD, alpha: 0.85, min: 5, max: 20 });
    grain(ctx, 11);
  });
}

/** Bruised, bloodless skin. `rotten` limbs fade to black towards the far end. */
export function skinTexture(rotten = false) {
  return paint(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#6f675e';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, { count: 12, colour: [70, 44, 50], alpha: 0.55, min: 5, max: 18 });
    blotches(ctx, { count: 8, colour: [28, 25, 25], alpha: 0.65, min: 4, max: 14 });
    if (rotten) {
      const rot = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.8);
      rot.addColorStop(0, 'rgba(14, 10, 10, 0)');
      rot.addColorStop(1, 'rgba(14, 10, 10, 0.97)');
      ctx.fillStyle = rot;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = 'rgba(48, 24, 36, 0.6)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(rand(0, w), rand(0, h));
      ctx.bezierCurveTo(rand(0, w), rand(0, h), rand(0, w), rand(0, h), rand(0, w), rand(0, h));
      ctx.stroke();
    }
    grain(ctx, 12);
  });
}

/** Smeared handwriting on a transparent background; `\n` starts a new line. */
export function scrawlTexture(text) {
  return paint(256, 128, (ctx, w, h) => {
    const lines = text.split('\n');
    const setFont = (size) => { ctx.font = `bold ${size}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`; };
    setFont(46);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const size = 46 * Math.min(1, (w - 20) / widest);
    setFont(size);
    ctx.textBaseline = 'middle';

    lines.forEach((line, row) => {
      let x = (w - ctx.measureText(line).width) / 2;
      const y = h / 2 - 8 + (row - (lines.length - 1) / 2) * size;
      for (const letter of line) {
        const width = ctx.measureText(letter).width;
        ctx.save();
        ctx.translate(x, y + rand(-3, 3));
        ctx.rotate(rand(-0.1, 0.1));
        ctx.fillStyle = `rgb(${rand(104, 140)}, 14, 10)`;
        ctx.fillText(letter, 0, 0);
        ctx.restore();
        if (letter !== ' ' && Math.random() < 0.4) drip(ctx, x + width / 2, y + size * 0.15, 2, rand(12, 44), [120, 14, 10], 0.9);
        x += width;
      }
    });
  });
}

/** A long smear, as if something was dragged. */
export function smearTexture() {
  return paint(64, 192, (ctx, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = rand(8, w - 14);
      const y = rand(0, h * 0.35);
      ctx.fillStyle = rgba(DRIED_BLOOD, rand(0.25, 0.7));
      ctx.fillRect(x, y, rand(1, 7), rand(h * 0.2, h * 0.65));
    }
    blotches(ctx, { count: 7, colour: DRIED_BLOOD, alpha: 0.9, min: 4, max: 15 });
  });
}

export function signTexture(text, colour) {
  return paint(96, 32, (ctx, w, h) => {
    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = colour;
    ctx.font = 'bold 26px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

/** What the flashlight projects: hot centre, uneven rings, dirt on the lens. */
export function flashlightCookie() {
  const texture = paint(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.24, '#f4efe2');
    gradient.addColorStop(0.36, '#a9a393');
    gradient.addColorStop(0.62, '#878273');
    gradient.addColorStop(0.72, '#a29c8b');
    gradient.addColorStop(0.95, '#29261f');
    gradient.addColorStop(1, '#000000');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, { count: 12, colour: [0, 0, 0], alpha: 0.3, min: 5, max: 16 });
  });
  texture.magFilter = THREE.LinearFilter;
  return texture;
}
