// Visuals for the floor-gate mini games, built from Max's objective models (see objectiveModels.js).
// Props keep the group positions the box placeholders had; wall pieces are turned and pushed back against the
// nearest wall inside their own group, so the interact points and reach never move.
import * as THREE from 'three';
import { CELL } from '../level.js';
import { cloneObjective, objectiveModelFailures, ownMaterials, wallDigitTextures } from './objectiveModels.js';

const WALL_GAP = 0.985; // CELL / 2 minus a hair, so a wall piece's back sits on the wall face
const BELL_TINTS = [0xb08a3a, 0x8a9a6a, 0x9a6a6a, 0x6a7a9a, 0xa08a9a];
const PLANK_IDS = ['plank_barricade_a', 'plank_barricade_b', 'plank_barricade_c'];

let currentLevel = null;
export function setObjectiveLevel(level) { currentLevel = level; }

const missing = new Set();
function place(group, id) {
  const made = cloneObjective(id);
  if (!made) {
    missing.add(id);
    group.userData.objectiveMissing = id;
    return null;
  }
  group.add(made.group);
  group.userData.objectiveId = id;
  group.userData.nodes = made.nodes;
  return made;
}

/** Direction (dr, dc) of a neighbouring wall, and the yaw that turns a +Z-facing model to face away from it. */
function wallSide(level, x, z, prefer) {
  if (!level) return null;
  const cell = level.cellAt(x, z);
  if (!cell) return null;
  const sides = [
    { dr: -1, dc: 0, yaw: 0 },
    { dr: 1, dc: 0, yaw: Math.PI },
    { dr: 0, dc: -1, yaw: Math.PI / 2 },
    { dr: 0, dc: 1, yaw: -Math.PI / 2 },
  ];
  const walls = sides.filter((s) => level.blocksMovement(level.at(cell.row + s.dr, cell.col + s.dc)));
  if (!walls.length) return null;
  if (prefer) {
    let best = null, bestDot = -Infinity;
    for (const s of walls) {
      const dot = s.dc * prefer.x + s.dr * prefer.z;
      if (dot > bestDot) { bestDot = dot; best = s; }
    }
    if (bestDot > 0.2) return best;
  }
  return walls[0];
}

/** Turn a wall piece to face out of its wall and slide its back onto the wall face. */
function mountOnWall(group, model, x, z, { prefer = null, y = 0, gap = WALL_GAP } = {}) {
  const side = wallSide(currentLevel, x, z, prefer);
  model.position.y = y;
  if (!side) return null;
  model.rotation.y = side.yaw;
  model.position.x = -Math.sin(side.yaw) * gap;
  model.position.z = -Math.cos(side.yaw) * gap;
  group.userData.wallSide = side;
  return side;
}

function flameMesh(scale = 1) {
  // Fire effect: a small additive flame, not a stand-in for any model.
  const geometry = new THREE.ConeGeometry(0.09 * scale, 0.3 * scale, 6);
  geometry.translate(0, 0.15 * scale, 0);
  const material = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const outer = new THREE.Mesh(geometry, material);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.045 * scale, 0.18 * scale, 6).translate(0, 0.09 * scale, 0), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  const flame = new THREE.Group();
  flame.name = 'fire_fx';
  flame.add(outer, inner);
  flame.userData.fire = true;
  return flame;
}

export function buildObjectiveProp(kind, x, y, z, opts = {}) {
  const group = new THREE.Group();
  group.name = kind;
  group.position.set(x, y, z);
  group.userData.objectiveProp = kind;
  if (kind === 'crank') {
    const made = place(group, 'crank_lift');
    if (made) mountOnWall(group, made.group, x, z);
  } else if (kind === 'keypad') {
    const made = place(group, 'keypad_wall');
    if (made) {
      mountOnWall(group, made.group, x, z, { y: 1.3 });
      made.group.userData.own = ownMaterials(made.group);
      group.userData.display = makeKeypadDisplay(made);
    }
  } else if (kind === 'bell') {
    const made = place(group, 'bell_chime');
    if (made) {
      mountOnWall(group, made.group, x, z, { y: 1.85 });
      const tint = BELL_TINTS[(opts.index ?? 0) % BELL_TINTS.length];
      for (const material of ownMaterials(made.group)) if (material.name === 'dye') material.color.set(tint);
    }
  } else if (kind === 'brazier') {
    const made = place(group, 'brazier');
    if (made) {
      const flame = flameMesh(1);
      const anchor = made.nodes.flame;
      if (anchor) flame.position.copy(anchor.position); else flame.position.y = 0.78;
      made.group.add(flame);
      group.userData.flame = flame;
      setBrazierLit(group, !!opts.lit);
    }
  } else if (kind === 'plate') {
    place(group, 'plate_pressure');
  } else if (kind === 'crate') {
    place(group, 'crate_push');
  } else if (kind === 'vent') {
    const made = place(group, 'vent_gas');
    if (made) mountOnWall(group, made.group, x, z, { y: 1.4 });
  } else if (kind === 'plank') {
    const i = opts.index ?? 0;
    const made = place(group, PLANK_IDS[i % PLANK_IDS.length]);
    if (made) {
      made.group.position.y = 0.1; // lowest board sits just off the floor
      // Face the boards out of the doorway they close, toward the station side.
      const side = wallSide(currentLevel, x, z, opts.prefer);
      if (opts.yaw != null) made.group.rotation.y = opts.yaw;
      else if (side) made.group.rotation.y = side.yaw;
      if (i % 2) made.group.scale.x = -1; // mirror every other board for variety
      group.userData.materials = ownMaterials(made.group);
      // Transparent from the start (opacity 1) so fading a pulled board never switches a shader at runtime.
      for (const m of group.userData.materials) { m.transparent = true; m.opacity = 1; }
    }
  } else {
    const message = `[objectives] unknown prop kind ${kind}`;
    console.error(message);
    if (!objectiveModelFailures.includes(message)) objectiveModelFailures.push(message);
  }
  return group;
}

export function setBrazierLit(group, lit) {
  const nodes = group.userData.nodes;
  if (nodes) {
    if (nodes.coals_lit) nodes.coals_lit.visible = lit;
    if (nodes.coals_unlit) nodes.coals_unlit.visible = !lit;
  }
  if (group.userData.flame) group.userData.flame.visible = lit;
  group.userData.lit = lit;
}

function makeKeypadDisplay(made) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 96; canvas.height = 32;
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.056), material);
  const at = made.nodes.display?.position ?? new THREE.Vector3(0, 0.125, 0.057);
  screen.position.set(at.x, at.y, at.z + 0.003);
  screen.name = 'keypad_display';
  made.group.add(screen);
  return { canvas, texture, text: null };
}

function drawKeypadDisplay(display, text, ok) {
  if (!display || display.text === text + ok) return;
  display.text = text + ok;
  const ctx = display.canvas.getContext('2d');
  ctx.clearRect(0, 0, 96, 32);
  ctx.fillStyle = ok ? '#7dff9a' : '#9dffb0';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 48, 17);
  display.texture.needsUpdate = true;
}

// ------------------------------------------------------------------ wall digits

const digitVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const digitFragment = /* glsl */ `
  uniform sampler2D uPaint;
  uniform sampler2D uMask;
  uniform vec3 uLightPos[LIGHTS];
  uniform vec3 uLightDir[LIGHTS];
  uniform vec3 uLightParams[LIGHTS]; // cos(outer angle), distance, intensity
  uniform float uReveal;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vec4 mask = texture2D(uMask, vUv);
    float alpha = mask.a;
    if (alpha < 0.5) discard;
    float lit = uReveal;
    for (int i = 0; i < LIGHTS; i++) {
      vec3 toFrag = vWorld - uLightPos[i];
      float dist = length(toFrag);
      vec3 dir = toFrag / max(dist, 0.0001);
      float cone = smoothstep(uLightParams[i].x, mix(uLightParams[i].x, 1.0, 0.35), dot(dir, uLightDir[i]));
      float range = 1.0 - smoothstep(uLightParams[i].y * 0.55, uLightParams[i].y, dist);
      float facing = clamp(dot(-dir, vNormal) * 1.6, 0.0, 1.0);
      float on = step(0.5, uLightParams[i].z);
      lit = max(lit, cone * range * facing * on * clamp(uLightParams[i].z / 20.0, 0.0, 1.0));
    }
    if (lit < 0.02) discard;
    vec3 paint = texture2D(uPaint, vUv).rgb;
    gl_FragColor = vec4(paint * (0.55 + 0.9 * lit), alpha * lit);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const MAX_FLASHLIGHTS = 4;
let digitMaterial = null;
function getDigitMaterial() {
  if (digitMaterial) return digitMaterial;
  digitMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uPaint: { value: null },
      uMask: { value: null },
      uLightPos: { value: Array.from({ length: MAX_FLASHLIGHTS }, () => new THREE.Vector3()) },
      uLightDir: { value: Array.from({ length: MAX_FLASHLIGHTS }, () => new THREE.Vector3(0, 0, -1)) },
      uLightParams: { value: Array.from({ length: MAX_FLASHLIGHTS }, () => new THREE.Vector3()) },
      uReveal: { value: 0 },
    },
    vertexShader: digitVertex,
    fragmentShader: digitFragment.replace('LIGHTS', String(MAX_FLASHLIGHTS)).replaceAll('LIGHTS', String(MAX_FLASHLIGHTS)),
    defines: { LIGHTS: MAX_FLASHLIGHTS },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return digitMaterial;
}

/** A painted digit decal on the wall nearest the mark. Only a flashlight beam makes it show. */
export function buildDigitDecal(mark) {
  const group = new THREE.Group();
  group.name = 'wall_digit';
  group.position.set(mark.x, mark.y, mark.z);
  group.userData.objectiveProp = 'digit';
  const textures = wallDigitTextures();
  if (!textures) {
    const message = '[objectives] wall digit textures are not loaded; the digit marks stay blank';
    console.error(message);
    if (!objectiveModelFailures.includes(message)) objectiveModelFailures.push(message);
    group.userData.objectiveMissing = 'wall_digits';
    return group;
  }
  const material = getDigitMaterial();
  material.uniforms.uPaint.value = textures.paint;
  material.uniforms.uMask.value = textures.mask;
  const geometry = new THREE.PlaneGeometry(0.5, 0.5);
  const n = Math.min(9, Math.max(1, mark.digit | 0));
  const c = (n - 1) % 3, r = Math.floor((n - 1) / 3);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, (c + u) / 3, 1 - (r + 1) / 3 + v / 3);
  }
  const decal = new THREE.Mesh(geometry, material);
  decal.name = `digit_${n}`;
  decal.position.y = 1.5;
  const side = wallSide(currentLevel, mark.x, mark.z);
  if (side) {
    decal.rotation.y = side.yaw;
    decal.position.x = -Math.sin(side.yaw) * (WALL_GAP - 0.01);
    decal.position.z = -Math.cos(side.yaw) * (WALL_GAP - 0.01);
  } else {
    // No wall beside this mark: hang the digit facing the middle of the room at eye height, like a sign.
    decal.position.y = 1.5;
  }
  group.add(decal);
  group.userData.objectiveId = 'wall_digits';
  group.userData.decal = decal;
  return group;
}

const _p = new THREE.Vector3(), _t = new THREE.Vector3();
function flashlights(game) {
  const list = [];
  const add = (light) => {
    if (!light || list.length >= MAX_FLASHLIGHTS) return;
    light.getWorldPosition(_p);
    light.target.getWorldPosition(_t);
    const dir = _t.clone().sub(_p).normalize();
    list.push({ pos: _p.clone(), dir, angle: light.angle, distance: light.distance || 30, intensity: light.intensity });
  };
  if (game?.player?.light && game.player.flashlightOn !== false) add(game.player.light);
  for (const remote of game?.coop?.remotes?.values?.() ?? []) {
    if (remote.flashlightOn === false) continue;
    add(remote.light);
  }
  return list;
}

function updateDigits(game) {
  if (!digitMaterial) return;
  const lights = flashlights(game);
  const u = digitMaterial.uniforms;
  for (let i = 0; i < MAX_FLASHLIGHTS; i++) {
    const light = lights[i];
    if (!light) { u.uLightParams.value[i].set(1, 0, 0); continue; }
    u.uLightPos.value[i].copy(light.pos);
    u.uLightDir.value[i].copy(light.dir);
    u.uLightParams.value[i].set(Math.cos(light.angle), light.distance, light.intensity);
  }
}

// ------------------------------------------------------------------ gates

function sameStoreyShut(gates, run) {
  const level = gates.level;
  const [sr, sc] = run.station.grid;
  const station = level.at(sr, sc);
  const out = [];
  for (const cell of gates.shutFor(run.station)) {
    if (level.storeys && station && level.storeyOf(cell.x) !== level.storeyOf(station.x)) continue;
    out.push(cell);
  }
  out.sort((a, b) => Math.hypot(a.row - sr, a.col - sc) - Math.hypot(b.row - sr, b.col - sc));
  return out;
}

/**
 * Yaw for a 2 m gate piece standing across the passage through `cell`: its face looks along the passage, toward the
 * station when the station lies that way. Falls back to facing the station.
 */
function openingYaw(level, cell, station) {
  const solid = (dr, dc) => level.blocksMovement(level.at(cell.row + dr, cell.col + dc));
  const alongX = solid(-1, 0) && solid(1, 0) && !(solid(0, -1) && solid(0, 1));
  const alongZ = solid(0, -1) && solid(0, 1) && !(solid(-1, 0) && solid(1, 0));
  if (alongX) return station.z >= cell.z ? 0 : Math.PI;
  if (alongZ) return station.x >= cell.x ? Math.PI / 2 : -Math.PI / 2;
  const yaw = Math.atan2(station.x - cell.x, station.z - cell.z);
  return Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
}

function addGatePiece(gates, run, id, cell, yaw) {
  const made = cloneObjective(id);
  const group = new THREE.Group();
  group.name = id;
  group.userData.objectiveProp = id;
  if (made) {
    group.add(made.group);
    group.userData.objectiveId = id;
    group.userData.nodes = made.nodes;
  } else group.userData.objectiveMissing = id;
  group.rotation.y = yaw;
  gates.place(group);
  group.position.set(cell.x, cell.y ?? 0, cell.z);
  // place() folds storeys; set the spot again through place so the fold is applied.
  group.parent?.remove(group);
  gates.game.world?.place(group, cell.x, cell.y ?? 0, cell.z, yaw, gates.game.world.group);
  run.state.props.push(group);
  return group;
}

/** Crank lift: a shutter across the gated stair/doorway that rolls up as the crank is turned. */
export function buildCrankGate(gates, run) {
  const shut = sameStoreyShut(gates, run);
  if (!shut.length) return;
  const station = gates.level.at(...run.station.grid);
  const cell = shut[0];
  run.state.shutter = addGatePiece(gates, run, 'shutter_crank', cell, openingYaw(gates.level, cell, station));
}

// ------------------------------------------------------------------ animation

const ease = (dt, rate = 10) => 1 - Math.exp(-rate * dt);

export function poseObjectives(gates, dt) {
  const game = gates.game;
  updateDigits(game);
  const time = (gates._objectiveTime = (gates._objectiveTime ?? 0) + dt);
  for (const run of gates.runs) {
    const s = run.state;
    if (run.id === 'crankLift') {
      const nodes = s.props[0]?.userData.nodes;
      const progress = run.solved ? 1 : (s.progress ?? 0);
      if (nodes?.crank) nodes.crank.rotation.z = -progress * Math.PI * 6;
      if (nodes?.drum) nodes.drum.rotation.x = progress * 1.2 * 4;
      const shutter = s.shutter?.userData.nodes;
      if (shutter) {
        const target = progress;
        s._shutterT = (s._shutterT ?? 0) + (target - (s._shutterT ?? 0)) * ease(dt, 6);
        const t = s._shutterT;
        if (shutter.curtain) shutter.curtain.scale.y = 1 - 0.96 * t;
        if (shutter.bottom_bar) shutter.bottom_bar.position.y = 0.05 + 2.06 * t;
      }
    } else if (run.id === 'carryFlame') {
      const source = s.props[0];
      if (source) setBrazierLit(source, true);
      for (const b of s.braziers ?? []) setBrazierLit(b.mesh, !!b.lit);
      for (const group of s.props) {
        const flame = group.userData.flame;
        if (flame?.visible) {
          const f = 0.9 + Math.sin(time * 13 + group.position.x) * 0.08 + Math.sin(time * 7.3) * 0.05;
          flame.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f));
        }
      }
    } else if (run.id === 'barricade') {
      const left = s.left ?? (run.solved ? 0 : 6);
      s.props.forEach((plank, i) => {
        if (!plank || plank.userData.objectiveProp !== 'plank') return;
        const gone = i >= left;
        if (!gone) { plank.visible = true; return; }
        if (plank.userData.fellAt == null) plank.userData.fellAt = time;
        const t = time - plank.userData.fellAt;
        if (t > 0.9) { plank.visible = false; return; }
        plank.visible = true;
        const model = plank.children[0];
        if (!model) return;
        if (plank.userData.restY == null) plank.userData.restY = model.position.y;
        model.position.y = plank.userData.restY - 4.5 * t * t;
        model.position.z += 0;
        model.rotation.x = t * 2.2;
        model.rotation.z = t * 0.8 * (i % 2 ? 1 : -1);
        for (const m of plank.userData.materials ?? []) { m.opacity = Math.max(0, 1 - t / 0.9); }
      });
    } else if (run.id === 'twoPlates') {
      const bodies = gates.movers();
      for (const plate of s.plates ?? []) {
        const top = plate.mesh?.userData.nodes?.top;
        if (!top) continue;
        const pressed = bodies.some((b) => Math.hypot(b.x - plate.x, b.z - plate.z) < 0.85) || Math.hypot(s.crate.x - plate.x, s.crate.z - plate.z) < 0.9;
        const target = pressed ? -0.045 : 0;
        plate._top = (plate._top ?? 0) + (target - (plate._top ?? 0)) * ease(dt, 14);
        top.position.y = 0.03 + plate._top;
      }
      if (s.crate?.mesh) s.crate.mesh.position.set(s.crate.x, s.crate.y, s.crate.z);
    } else if (run.id === 'wallCode') {
      const keypad = s.props[0];
      const nodes = keypad?.userData.nodes;
      if (nodes) {
        if (nodes.lamp_green) nodes.lamp_green.visible = !!run.solved;
        if (nodes.lamp_red) nodes.lamp_red.visible = !run.solved && (s.turns ?? 0) > 0 && (s.turns % 3 === 0);
      }
      if (keypad?.userData.display) {
        const entered = s.entered ?? [];
        drawKeypadDisplay(keypad.userData.display, run.solved ? s.code.join('') : [0, 1, 2].map((i) => entered[i] ?? '_').join(' '), !!run.solved);
      }
    }
  }
  poseCarriedFlame(gates, time);
}

// ------------------------------------------------------------------ carried flame

let heldTorch = null;
function carriedTorch() {
  if (heldTorch) return heldTorch;
  const made = cloneObjective('torch_carried');
  if (!made) return null;
  const root = new THREE.Group();
  root.name = 'carried_torch';
  root.add(made.group);
  if (made.nodes.head_unlit) made.nodes.head_unlit.visible = false;
  if (made.nodes.head_lit) made.nodes.head_lit.visible = true;
  const flame = flameMesh(0.7);
  flame.position.copy(made.nodes.flame?.position ?? new THREE.Vector3(0, 0.4, 0));
  made.group.add(flame);
  root.userData.flame = flame;
  heldTorch = root;
  return root;
}

const avatarTorches = new WeakMap();

function carrierOf(gates, run) {
  const game = gates.game;
  const carrier = run.state.carrier;
  const coop = game?.coop;
  if (carrier && carrier !== 'host') {
    const remote = coop?.remotes?.get?.(carrier);
    if (remote) return { remote };
    if (coop?.playerId === carrier) return { local: true };
  }
  // The host's own pickups are recorded as 'host'.
  if (carrier === 'host' && coop?.active && !coop.isHost) {
    for (const remote of coop.remotes?.values?.() ?? []) if (remote.id === coop.hostId) return { remote };
    return null;
  }
  return { local: true };
}

function poseCarriedFlame(gates, time) {
  const game = gates.game;
  const run = gates.runs.find((r) => r.id === 'carryFlame' && !r.solved && r.state.carrying);
  const who = run ? carrierOf(gates, run) : null;
  const view = game?.heldView;
  if (view) {
    const want = !!who?.local && !game.player?.locker;
    if (want && !view.objectiveTorch) {
      const torch = carriedTorch();
      if (torch) {
        view.objectiveTorch = torch.clone(true);
        view.objectiveTorch.userData.flame = view.objectiveTorch.getObjectByName('fire_fx');
        view.scene.add(view.objectiveTorch);
      }
    }
    if (view.objectiveTorch) {
      view.objectiveTorch.visible = want;
      // Left hand, opposite the held item on the right.
      view.objectiveTorch.position.set(-0.27, -0.3 + Math.sin(time * 1.7) * 0.004, -0.62);
      view.objectiveTorch.rotation.set(-0.25, 0, 0.12);
      view.objectiveTorch.scale.setScalar(0.45);
      const flame = view.objectiveTorch.userData.flame;
      if (flame) flame.scale.setScalar(0.92 + Math.sin(time * 15) * 0.08);
    }
  }
  for (const remote of game?.coop?.remotes?.values?.() ?? []) {
    const want = !!who?.remote && who.remote === remote && !remote.dead;
    let torch = avatarTorches.get(remote);
    if (want && !torch) {
      const source = carriedTorch();
      const bone = remote.hand?.mesh?.getObjectByName?.('hand.L') ?? remote.avatar?.mesh?.getObjectByName?.('hand.L');
      if (source && bone) {
        torch = source.clone(true);
        torch.userData.flame = torch.getObjectByName('fire_fx');
        bone.add(torch);
        avatarTorches.set(remote, torch);
      }
    }
    if (torch) {
      torch.visible = want;
      torch.position.set(0, 0.05, 0);
    }
  }
}

export function objectivePropsMissing() {
  return [...missing];
}

/**
 * One of every objective material variant, so the loading-time compile covers them: the digit shader,
 * the additive fire, the keypad display, faded planks and the carried torch. The caller removes it after compiling.
 */
export function objectiveWarmupGroup() {
  const group = new THREE.Group();
  group.name = 'objective_warmup';
  group.position.set(0, -500, 0);
  for (const id of ['crank_lift', 'shutter_crank', 'keypad_wall', 'bell_chime', 'brazier', 'plank_barricade_a', 'plank_barricade_b', 'plank_barricade_c', 'vent_gas', 'plate_pressure', 'crate_push', 'torch_carried']) {
    const made = cloneObjective(id);
    if (!made) continue;
    made.group.traverse((n) => { n.visible = true; });
    if (id.startsWith('plank')) for (const m of ownMaterials(made.group)) { m.transparent = true; m.opacity = 1; }
    group.add(made.group);
  }
  group.add(buildDigitDecal({ x: 0, y: 0, z: 0, digit: 1 }));
  group.add(flameMesh(1));
  const keypad = cloneObjective('keypad_wall');
  if (keypad) { makeKeypadDisplay(keypad); group.add(keypad.group); }
  return group;
}

/** The carried torch for the held-view warm-up, so picking up the flame never compiles mid-match. */
export function objectiveTorchWarmup() {
  const torch = carriedTorch();
  return torch ? torch.clone(true) : null;
}
