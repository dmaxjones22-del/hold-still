// Extra missions for Hold Still. Each one replaces the fuse run with a different goal, but still ends at the exit.
//
// Everything here lives in this file plus a stylesheet it injects, so the rest of the game only needs a few hooks:
//   main.js  installObjectivePicker() on the title screen, and custom end-screen text from the result.
//   game.js  create the Objectives, reset it on start, tick it, offer its things to [E], and ask it before escaping.
//
// Placement never relies on new map characters. Spots are chosen from the level's own floor cells by walking distance
// from the player start, the exit and each other, so any map with an S, an X and enough floor gets sensible spots.
import * as THREE from 'three';
import { CELL } from './level.js';
import { SurvivorModel, SurvivorSounds } from './survivor.js';

const STYLE = `
#objective-picker { display: grid; gap: 4px; }
#objective-picker .picker-label { color: var(--dim); font-size: 12px; letter-spacing: .16em; text-transform: uppercase; }
#objective-picker .choices { display: flex; flex-wrap: wrap; gap: 6px; max-width: 640px; }
#objective-picker button {
  padding: 5px 12px; border: 1px solid rgba(217, 210, 192, .35); border-radius: 2px;
  background: rgba(0, 0, 0, .48); color: var(--dim); font: inherit; font-size: 14px; cursor: pointer;
}
#objective-picker button:hover, #objective-picker button:focus-visible { border-color: var(--bone); color: var(--bone); outline: none; }
#objective-picker button.chosen { border-color: var(--amber); color: var(--amber); background: rgba(60, 36, 8, .55); }
#objective-picker .blurb { color: var(--dim); font-size: 13px; max-width: 560px; min-height: 1.4em; line-height: 1.35; }
#objective {
  position: absolute; top: 28px; left: 36px; max-width: 360px; color: var(--bone);
  font-size: 16px; text-shadow: 0 0 4px #000; line-height: 1.45;
}
#objective b { display: block; color: var(--amber); font-weight: 600; letter-spacing: .14em; text-transform: uppercase; font-size: 13px; }
#objective .line { display: block; }
#objective .done { color: var(--green); }
#objective .warn { color: #ff6a4a; }
#objective .track { margin-top: 5px; width: 220px; height: 6px; background: rgba(217, 210, 192, .18); }
#objective .track i { display: block; height: 100%; width: 0; background: var(--amber); }
`;

function injectStyle() {
  if (document.getElementById('objective-style')) return;
  const style = document.createElement('style');
  style.id = 'objective-style';
  style.textContent = STYLE;
  document.head.append(style);
}

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clock = (seconds) => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- placement

/** Walking distance in cells from one cell to every reachable cell. */
function walkDistances(level, from) {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  for (const cell of queue) {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const next = level.at(cell.row + dr, cell.col + dc);
      if (!next || dist.has(next) || level.blocksMovement(next)) continue;
      dist.set(next, dist.get(cell) + 1);
      queue.push(next);
    }
  }
  return dist;
}

/**
 * Picks `count` floor cells spread around the map: each next spot is the one furthest (by walking) from the start,
 * the exit and every spot already chosen. Deterministic, and only uses cells the player can stand on.
 */
export function spreadSpots(level, count, { avoid = [], minFromStart = 4 } = {}) {
  const [start] = level.find('S');
  const [exit] = level.find('X');
  const exitSide = level.nearestFloor(exit.x, exit.z);
  const fromStart = walkDistances(level, start);
  const fromExit = walkDistances(level, exitSide);
  const candidates = level.floor.filter((cell) => cell.char === '.' && fromStart.has(cell) && (fromStart.get(cell) ?? 0) >= minFromStart
    && !avoid.some((spot) => between(spot, cell) < CELL * 1.5));
  const pool = candidates.length >= count ? candidates : level.floor.filter((cell) => fromStart.has(cell) && cell !== start);
  const chosen = [];
  const maps = [fromStart, fromExit];
  while (chosen.length < count && pool.length) {
    let best = null;
    let bestScore = -1;
    for (const cell of pool) {
      if (chosen.includes(cell)) continue;
      // Distance to the nearest thing already placed, measured by walking.
      let score = Infinity;
      for (const map of maps) {
        // map is distances from an anchor; walking distance between two cells needs its own search for chosen spots.
        score = Math.min(score, map.get(cell) ?? 0);
      }
      for (const spot of chosen) score = Math.min(score, walkDistances(level, spot).get(cell) ?? 0);
      // Tie-break on row/col so the result never depends on iteration accidents.
      if (score > bestScore) { best = cell; bestScore = score; }
    }
    if (!best) break;
    chosen.push(best);
  }
  return chosen;
}

/** The floor cell next to the exit door, where someone would stand to use it. */
function exitApproach(level) {
  const [exit] = level.find('X');
  return level.nearestFloor(exit.x, exit.z);
}

// ---------------------------------------------------------------- props

const mat = (options) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...options });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function labelTexture(lines, { colour = '#2a2418', paper = '#d8cfb4', size = 256 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size * 0.75;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.font = `${i === lines.length - 1 && lines.length > 1 ? 'bold 64px' : '28px'} "Courier New", monospace`;
    ctx.fillText(line, canvas.width / 2, (canvas.height * (i + 1)) / (lines.length + 1));
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildNote(digit, index) {
  const group = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ map: labelTexture([`CODE ${index + 1} OF 3`, String(digit)]), roughness: 0.9, emissive: 0x333026 });
  // Propped up on a small stand so it reads from standing eye height.
  group.add(mesh(new THREE.BoxGeometry(0.5, 0.72, 0.36), mat({ color: 0x4a3b2a, roughness: 0.95 }), 0, 0.36, 0));
  const sheet = mesh(new THREE.PlaneGeometry(0.42, 0.32), paper, 0, 0.735, 0);
  sheet.rotation.x = -Math.PI / 2 + 0.35;
  sheet.rotation.z = (index - 1) * 0.25;
  group.add(sheet);
  return group;
}

function buildKeycard() {
  const group = new THREE.Group();
  const card = mesh(new THREE.BoxGeometry(0.3, 0.02, 0.19), mat({ color: 0xe8e2cf, emissive: 0x3a4a66, roughness: 0.4 }), 0, 0.02, 0);
  card.rotation.y = 0.4;
  const stripe = mesh(new THREE.BoxGeometry(0.3, 0.022, 0.04), mat({ color: 0x1d3f8f, emissive: 0x0a1a44 }), 0, 0.02, -0.05);
  stripe.rotation.y = 0.4;
  group.add(card, stripe);
  return group;
}

function buildRadio() {
  const group = new THREE.Group();
  group.add(
    mesh(new THREE.BoxGeometry(0.46, 0.3, 0.2), mat({ color: 0x5a4a32, roughness: 0.6 }), 0, 0.15, 0),
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), mat({ color: 0x999999, metalness: 0.6 }), 0.17, 0.56, 0),
    mesh(new THREE.BoxGeometry(0.2, 0.16, 0.01), mat({ color: 0x111111 }), -0.08, 0.16, 0.105),
  );
  const lamp = mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 3 }), 0.13, 0.24, 0.105);
  group.add(lamp);
  group.userData.lamp = lamp;
  return group;
}

function buildCradle() {
  const group = new THREE.Group();
  group.add(
    mesh(new THREE.BoxGeometry(0.8, 0.9, 0.6), mat({ color: 0x3d4440, metalness: 0.3 }), 0, 0.45, 0),
    mesh(new THREE.BoxGeometry(0.6, 0.06, 0.36), mat({ color: 0x0c0c0c }), 0, 0.92, 0),
  );
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color: 0xe79a37 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  group.add(ring);
  group.userData.ring = ring;
  return group;
}

function buildDeskRadio() {
  const group = new THREE.Group();
  group.add(
    mesh(new THREE.BoxGeometry(1.1, 0.8, 0.6), mat({ color: 0x4a4034 }), 0, 0.4, 0),
    mesh(new THREE.BoxGeometry(0.7, 0.36, 0.3), mat({ color: 0x2d3a2d, metalness: 0.3 }), 0, 0.98, 0),
    mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 6), mat({ color: 0xaaaaaa, metalness: 0.6 }), 0.28, 1.5, 0),
  );
  const lamp = mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffaa33, emissiveIntensity: 3 }), -0.24, 1.06, 0.16);
  group.add(lamp);
  group.userData.lamp = lamp;
  return group;
}

function buildSurvivor() {
  return new SurvivorModel();
}

// ---------------------------------------------------------------- missions

export const MISSIONS = [
  { id: 'fuses', name: 'Fuse Run', blurb: 'Find 3 fuses, power the generator, and get out before it finds you.' },
  { id: 'keycard', name: 'Keycard & Code', blurb: 'The exit has a card reader and a keypad. Find the keycard and the 3 code notes, then unlock the door.' },
  { id: 'radio', name: 'The Crying Radio', blurb: 'Carry the crying radio to the relay cradle. It wails as you carry it, and it draws the monster.' },
  { id: 'rescue', name: 'Bring Them Out', blurb: 'Find the survivor hiding in the dark. They follow you, and they are not quiet. Get you both to the exit.' },
];

const STORE_KEY = 'holdStill.objective';

/** Which mission to play: ?mode= in the URL wins, then the title-screen choice, otherwise the fuse run. */
export function chosenMission() {
  const fromUrl = new URLSearchParams(location.search).get('mode');
  let stored = null;
  try { stored = sessionStorage.getItem(STORE_KEY); } catch { /* storage can be blocked */ }
  const id = fromUrl ?? stored ?? 'fuses';
  return MISSIONS.some((m) => m.id === id) ? id : 'fuses';
}

/** Adds the mission picker to the title screen. Picking one remembers it for "Go back in" too. */
export function installObjectivePicker() {
  injectStyle();
  const title = document.getElementById('screen-title');
  if (!title || document.getElementById('objective-picker')) return;
  const picker = document.createElement('div');
  picker.id = 'objective-picker';
  picker.innerHTML = '<span class="picker-label">Mission</span><div class="choices"></div><p class="blurb"></p>';
  const choices = picker.querySelector('.choices');
  const blurb = picker.querySelector('.blurb');
  let current = chosenMission();
  const paint = () => {
    for (const button of choices.children) button.classList.toggle('chosen', button.dataset.mode === current);
    blurb.textContent = MISSIONS.find((m) => m.id === current).blurb;
  };
  for (const mission of MISSIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.mode = mission.id;
    button.textContent = mission.name;
    button.onclick = () => {
      current = mission.id;
      try { sessionStorage.setItem(STORE_KEY, mission.id); } catch { /* ignore */ }
      const url = new URL(location.href);
      if (mission.id === 'fuses') url.searchParams.delete('mode');
      else url.searchParams.set('mode', mission.id);
      history.replaceState(null, '', url);
      paint();
    };
    choices.append(button);
  }
  const start = document.getElementById('start');
  title.insertBefore(picker, start);
  paint();
}

// ---------------------------------------------------------------- the objectives object

const RADIO_CRY_EVERY = 3.2;
const RADIO_CRY_RANGE = 34;
const RESCUE_CALL_EVERY = 7;

export class Objectives {
  constructor(game) {
    this.game = game;
    injectStyle();
    this.panel = document.createElement('div');
    this.panel.id = 'objective';
    document.getElementById('hud')?.append(this.panel);
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.things = [];
    this.mission = 'fuses';
  }

  get active() {
    return this.mission !== 'fuses';
  }

  /** Called at the start of every run, after the world has reset. */
  reset() {
    const { game } = this;
    this.mission = chosenMission();
    this.group.clear();
    this.heldRadio?.removeFromParent();
    this.heldRadio = null;
    this.things = [];
    this.survivor = null;
    this.carrier = null;
    this.time = 0;
    this.exitUnlocked = false;
    this.failed = null;
    this.panel.innerHTML = '';
    this.panel.style.display = this.active ? '' : 'none';
    this.relabelCarrying();
    if (!this.active) return;

    // The fuse run's props stay in the building but stop mattering: hide the fuses.
    for (const item of game.world.items) if (item.kind === 'fuse') game.world.setTaken(item, true);

    if (this.mission === 'keycard') this.setupKeycard();
    else if (this.mission === 'radio') this.setupRadio();
    else if (this.mission === 'rescue') this.setupRescue();
  }

  relabelCarrying() {
    const label = document.querySelector('.carrying .item span');
    if (!label) return;
    label.textContent = { fuses: 'Fuses', keycard: 'Code', radio: 'Radio', rescue: 'Survivor' }[this.mission] ?? 'Fuses';
  }

  addThing(thing) {
    this.things.push(thing);
    return thing;
  }

  placeProp(object, cell, y = 0) {
    object.position.set(cell.x, cell.y + y, cell.z);
    this.group.add(object);
    return object;
  }

  glow(cell, colour, y = 0.6) {
    const light = new THREE.PointLight(colour, 1.2, 3.5, 1.8);
    light.position.set(cell.x, cell.y + y, cell.z);
    this.group.add(light);
    return light;
  }

  // ------------------------------------------------ keycard & code

  setupKeycard() {
    const { level, world } = this.game;
    const avoid = world.items.filter((i) => i.kind !== 'fuse');
    const [cardSpot, ...noteSpots] = spreadSpots(level, 4, { avoid });
    this.code = Array.from({ length: 3 }, () => Math.floor(Math.random() * 10));
    this.hasCard = false;
    this.notes = [];
    const card = buildKeycard();
    card.add(mesh(new THREE.BoxGeometry(0.5, 0.7, 0.4), mat({ color: 0x4a3b2a, roughness: 0.95 }), 0, -0.35, 0));
    this.placeProp(card, cardSpot, 0.7);
    this.cardLight = this.glow(cardSpot, 0x6f9cff, 0.4);
    this.addThing({ kind: 'keycard', x: cardSpot.x, z: cardSpot.z, object: card, cell: cardSpot });
    noteSpots.forEach((cell, i) => {
      const note = this.placeProp(buildNote(this.code[i], i), cell);
      this.glow(cell, 0xffe2a0, 0.5);
      this.notes.push(this.addThing({ kind: 'note', index: i, x: cell.x, z: cell.z, object: note, cell }));
    });
    this.game.hud.say('The exit is locked by a card reader. Find the keycard and the 3 notes with the code.', 8);
  }

  /** Client: every player rolls their own code, so the notes are rebuilt with the host's. */
  setCode(code) {
    this.code = code;
    for (const note of this.notes) {
      this.group.remove(note.object);
      note.object = this.placeProp(buildNote(code[note.index], note.index), note.cell);
      note.object.visible = !note.taken;
    }
  }

  get notesFound() {
    return this.notes.filter((note) => note.taken).length;
  }

  get codeText() {
    return this.code.map((digit, i) => (this.notes[i].taken ? Number(digit) : '_')).join(' ');
  }

  // ------------------------------------------------ crying radio

  setupRadio() {
    const { level, world } = this.game;
    const avoid = world.items.filter((i) => i.kind !== 'fuse');
    const spots = spreadSpots(level, 2, { avoid });
    // The radio goes on the spot furthest from the exit approach so the carry crosses the building.
    const approach = exitApproach(level);
    spots.sort((a, b) => between(b, approach) - between(a, approach));
    const [radioSpot, cradleSpot] = spots;
    this.radio = buildRadio();
    this.radio.add(mesh(new THREE.BoxGeometry(0.6, 0.62, 0.45), mat({ color: 0x4a3b2a, roughness: 0.95 }), 0, -0.31, 0));
    this.placeProp(this.radio, radioSpot, 0.62);
    this.radioStand = this.radio.children[this.radio.children.length - 1];
    this.radioLight = this.glow(radioSpot, 0xff5533, 0.6);
    this.radioThing = this.addThing({ kind: 'radio', x: radioSpot.x, z: radioSpot.z, cell: radioSpot });
    this.cradle = this.placeProp(buildCradle(), cradleSpot);
    this.cradleLight = this.glow(cradleSpot, 0xe79a37, 1.2);
    this.cradleThing = this.addThing({ kind: 'cradle', x: cradleSpot.x, z: cradleSpot.z, reach: 2.4, cell: cradleSpot });
    this.carryingRadio = false;
    this.radioPlaced = false;
    this.nextCry = RADIO_CRY_EVERY;
    this.wails = 0;
    this.heldRadio = buildRadio();
    this.heldRadio.scale.setScalar(0.42);
    this.heldRadio.position.set(-0.26, -0.34, -0.62);
    this.heldRadio.rotation.set(0.25, 0.5, 0);
    this.heldRadio.visible = false;
    this.game.camera.add(this.heldRadio);
    if (!this.game.scene.children.includes(this.game.camera)) this.game.scene.add(this.game.camera);
    this.game.hud.say('A radio somewhere is crying. Carry it to the relay cradle, but it will call the monster.', 8);
  }

  // ------------------------------------------------ rescue

  setupRescue() {
    const { level, world } = this.game;
    const avoid = world.items.filter((i) => i.kind !== 'fuse');
    const [spot] = spreadSpots(level, 1, { avoid, minFromStart: 8 });
    this.survivorModel = buildSurvivor();
    this.placeProp(this.survivorModel.group, spot);
    this.survivorModel.group.rotation.y = Math.random() * Math.PI * 2;
    this.survivor = { x: spot.x, z: spot.z, following: false, path: [], repathIn: 0, stride: 0, moving: false, speed: 0 };
    this.poseSurvivor('curled');
    this.survivorLight = this.glow(spot, 0xffd9a0, 1.2);
    this.survivorThing = this.addThing({ kind: 'survivor', x: spot.x, z: spot.z, reach: 2.3 });
    this.nextCall = RESCUE_CALL_EVERY;
    this.exitThing = this.addThing({ kind: 'rescueExit', ...this.exitPoint() , reach: 2.6 });
    this.game.hud.say('Someone else is still in here. Find them, and get you both to the exit.', 8);
  }

  exitPoint() {
    const cell = exitApproach(this.game.level);
    return { x: cell.x, z: cell.z };
  }

  poseSurvivor(pose, dt = 0) {
    const s = this.survivor;
    this.survivorModel.update(dt, {
      following: pose !== 'curled' && Boolean(s.following),
      moving: Boolean(s.moving),
      speed: s.speed ?? 0,
    });
  }

  // ------------------------------------------------ co-op

  /** Host: the mission's progress, for the other players. */
  snapshot() {
    if (!this.active) return null;
    const { survivor } = this;
    return {
      taken: this.things.map((thing) => !!thing.taken),
      exitUnlocked: this.exitUnlocked,
      code: this.code,
      carryingRadio: this.carryingRadio,
      carrierId: this.carryingRadio ? this.carrier?.id ?? this.game.coop.playerId : null,
      radioPlaced: this.radioPlaced,
      wails: this.wails,
      survivor: survivor && {
        x: survivor.x, z: survivor.z, yaw: this.survivorModel.group.rotation.y,
        following: survivor.following, moving: survivor.moving, speed: survivor.speed,
      },
    };
  }

  /** Client: takes the host's progress. */
  applySnapshot(state, playerId) {
    if (!state || !this.active || (this.mission === 'rescue' && !state.survivor)) return;
    this.exitUnlocked = state.exitUnlocked;
    this.things.forEach((thing, i) => {
      if (state.taken[i] === !!thing.taken) return;
      thing.taken = state.taken[i];
      if (thing.object) thing.object.visible = !thing.taken;
    });
    if (this.mission === 'keycard') {
      this.hasCard = !!this.things.find((thing) => thing.kind === 'keycard').taken;
      if (state.code.join() !== this.code.join()) this.setCode(state.code);
    } else if (this.mission === 'radio') {
      this.carryingRadio = state.carryingRadio;
      this.heldRadio.visible = state.carrierId === playerId;
      if (state.radioPlaced && !this.radioPlaced) this.standRadioInCradle();
      this.radioPlaced = state.radioPlaced;
      this.radio.visible = !this.radioThing.taken || this.radioPlaced;
      this.radioLight.intensity = this.radioThing.taken ? 0 : 1.2;
      if (state.wails > this.wails) this.wailFor(state.carrierId, playerId);
      this.wails = state.wails;
    } else if (this.mission === 'rescue') {
      Object.assign(this.survivor, state.survivor);
      this.survivorModel.group.position.set(state.survivor.x, this.game.level.heightAt(state.survivor.x, state.survivor.z), state.survivor.z);
      this.survivorModel.group.rotation.y = state.survivor.yaw;
    }
  }

  /** Client: the radio wails, in its cradle or in someone's hands. */
  wailFor(carrierId, playerId) {
    const { game } = this;
    const carrier = carrierId === playerId ? game.player : game.coop.remotes.get(carrierId)?.at;
    const at = this.radioPlaced ? this.cradleThing : carrier;
    if (at) game.audio.growl({ x: at.x, z: at.z });
  }

  /** Client: keeps the mission's props moving between snapshots. */
  follow(dt) {
    if (!this.active) return;
    this.time += dt;
    if (this.mission === 'keycard') this.cardLight.intensity = this.hasCard ? 0 : 1 + Math.sin(this.time * 3) * 0.4;
    if (this.mission === 'rescue') this.poseSurvivor(this.survivor.following ? 'stand' : 'curled', dt);
    this.drawPanel();
  }

  // ------------------------------------------------ per frame

  update(dt) {
    if (!this.active || this.game.mode !== 'playing') return;
    this.time += dt;
    if (this.mission === 'radio') this.updateRadio(dt);
    if (this.mission === 'rescue') this.updateRescue(dt);
    if (this.mission === 'keycard') this.cardLight.intensity = 1 + Math.sin(this.time * 3) * 0.4;
    this.drawPanel();
  }

  updateRadio(dt) {
    const { game } = this;
    const crying = this.carryingRadio || this.radioPlaced;
    const lamp = (this.carryingRadio ? this.heldRadio : this.radio).userData.lamp;
    if (lamp) lamp.material.emissiveIntensity = crying && Math.sin(this.time * 9) > -0.2 ? 4 : 0.6;
    if (!crying) return;
    this.nextCry -= dt;
    if (this.nextCry > 0) return;
    this.nextCry = RADIO_CRY_EVERY * (0.8 + Math.random() * 0.4);
    const at = this.radioPlaced ? this.cradleThing : this.radioCarrier();
    // Placed in the cradle, it keeps wailing there, which pulls the monster away from the exit.
    game.makeNoise(at.x, at.z, this.radioPlaced ? RADIO_CRY_RANGE * 1.3 : RADIO_CRY_RANGE);
    game.audio.growl?.({ x: at.x, z: at.z });
    this.wails++;
    if (this.carryingRadio) game.announce('The radio wails. It heard that.', 1.6);
  }

  /** Where the radio is while it is carried. */
  radioCarrier() {
    return this.game.coop?.remotes.get(this.carrier?.id)?.at ?? this.game.player;
  }

  updateRescue(dt) {
    const { game, survivor } = this;
    const { monster, level } = game;
    // Co-op: follow the nearest living player.
    const party = game.coop?.livingSurvivors?.() ?? [game.player];
    const player = party.reduce((best, s) => (between(survivor, s) < between(survivor, best) ? s : best), party[0] || game.player);
    if (!survivor.following) {
      this.poseSurvivor('curled', dt);
      // Now and then the hidden survivor whimpers, which can draw the monster to them.
      this.nextCall -= dt;
      if (this.nextCall <= 0) {
        this.nextCall = RESCUE_CALL_EVERY * 1.6;
        SurvivorSounds.whimper(game.audio, survivor);
        game.makeNoise(survivor.x, survivor.z, 16);
      }
      return;
    }

    // Follow the nearest living player, keeping a short gap, and wait outside if they hide.
    const gap = between(survivor, player);
    survivor.repathIn -= dt;
    if (survivor.repathIn <= 0) {
      survivor.repathIn = 0.5;
      survivor.path = level.findPath(survivor.x, survivor.z, player.x, player.z);
    }
    survivor.moving = false;
    const wants = player.locker ? 1.2 : 1.6;
    if (gap > wants && !player.locker || (player.locker && gap > wants)) {
      const next = survivor.path[0];
      const goal = next && survivor.path.length > 1 ? next : player;
      if (next && between(survivor, next) < 0.35) survivor.path.shift();
      const dx = goal.x - survivor.x;
      const dz = goal.z - survivor.z;
      const d = Math.hypot(dx, dz) || 1;
      const speed = gap > 6 ? 4.6 : 2.9;
      const step = Math.min(d, speed * dt);
      survivor.x += (dx / d) * step;
      survivor.z += (dz / d) * step;
      level.collide(survivor, 0.3);
      survivor.moving = step > 0.001;
      survivor.speed = speed;
      this.survivorModel.group.rotation.y = Math.atan2(dx, dz);
    }
    this.survivorModel.group.position.set(survivor.x, level.heightAt(survivor.x, survivor.z), survivor.z);
    this.poseSurvivor('stand', dt);

    // Their footsteps and frightened breathing carry.
    if (survivor.moving) {
      survivor.stepIn = (survivor.stepIn ?? 0) - dt;
      if (survivor.stepIn <= 0) {
        const running = survivor.speed > 3;
        survivor.stepCount = (survivor.stepCount ?? 0) + 1;
        survivor.stepIn = running ? 0.45 : 0.6;
        SurvivorSounds.limpStep(game.audio, survivor, running, survivor.stepCount % 2 === 1);
        if (survivor.stepCount % 4 === 0) SurvivorSounds.raggedBreath(game.audio, survivor);
        game.makeNoise(survivor.x, survivor.z, running ? 22 : 13);
      }
    }
    this.nextCall -= dt;
    if (this.nextCall <= 0) {
      this.nextCall = RESCUE_CALL_EVERY * (0.8 + Math.random() * 0.5);
      SurvivorSounds.hushedPlea(game.audio, survivor);
      game.makeNoise(survivor.x, survivor.z, 18);
      if (between(survivor, player) < 14) game.hud.say('"Please… don\'t leave me." They are making noise.', 2.2);
    }

    // The monster takes them if it gets hold of them while it is out and active.
    const anyoneHiding = party.every((s) => s.locker);
    const harmless = monster.state === 'stunned' || monster.state === 'vent' || monster.watched || monster.pinned > 0;
    if (!harmless && between(monster, survivor) < 1.3 && level.canSee(monster.x, monster.z, survivor.x, survivor.z) && !anyoneHiding) {
      this.failed = 'survivor';
      game.caught('survivor');
    }
  }

  // ------------------------------------------------ interaction

  /** Extra things the player can use with [E]. */
  interactables() {
    if (!this.active) return [];
    const list = this.things.filter((thing) => !thing.taken);
    if (this.mission !== 'rescue') {
      const exit = this.game.world.exit;
      list.push({ kind: 'lockedExit', x: exit.x, z: exit.z - 0.1 });
    }
    return list;
  }

  hidesFuseThings(kind) {
    return this.active && (kind === 'generator' || kind === 'exit' || kind === 'fuse');
  }

  promptFor(target) {
    if (!this.active || !target) return undefined;
    switch (target.kind) {
      case 'keycard': return '[E] Take keycard';
      case 'note': return '[E] Read note';
      case 'radio': return '[E] Pick up the crying radio';
      case 'cradle':
        if (this.radioPlaced) return 'The radio is screaming in the cradle';
        return this.carryingRadio ? '[E] Put the radio in the cradle' : 'The relay cradle is empty';
      case 'survivor': return this.survivor.following ? '' : '[E] Help them up';
      case 'rescueExit':
        if (!this.survivor.following) return 'The exit is sealed. Someone else is still inside.';
        return '[E] Force the exit open together';
      case 'lockedExit':
        if (this.exitUnlocked) return undefined;
        if (this.mission === 'keycard') {
          if (this.hasCard && this.notesFound === 3) return '[E] Swipe the keycard and enter the code';
          if (!this.hasCard && this.notesFound < 3) return `Locked: needs the keycard and ${3 - this.notesFound} more code ${3 - this.notesFound === 1 ? 'note' : 'notes'}`;
          if (!this.hasCard) return 'Locked: needs the keycard';
          return `Locked: needs ${3 - this.notesFound} more code ${3 - this.notesFound === 1 ? 'note' : 'notes'}`;
        }
        if (this.mission === 'radio') return this.radioPlaced ? '' : 'The exit is dead. The relay cradle needs the radio.';
        return undefined;
      case 'generator': return 'The generator is dead. It won’t help tonight.';
      default: return undefined;
    }
  }

  /** Returns true if the interaction was handled here. `actor` is who did it: { x, z, id } for a co-op teammate. */
  interact(target, actor = this.game.player) {
    if (!this.active || !target) return false;
    const { game } = this;
    switch (target.kind) {
      case 'keycard':
        target.taken = true;
        target.object.visible = false;
        this.cardLight.intensity = 0;
        this.hasCard = true;
        game.audio.pickUp(actor === game.player ? null : actor);
        game.makeNoise(actor.x, actor.z, 6);
        game.announce('A keycard. Now find the notes with the code.', 4);
        return true;
      case 'note':
        target.taken = true;
        target.object.visible = false;
        game.audio.pickUp(actor === game.player ? null : actor);
        game.makeNoise(actor.x, actor.z, 6);
        game.announce(`Note ${target.index + 1}: the digit is ${this.code[target.index]}. Code so far: ${this.codeText}`, 5);
        return true;
      case 'lockedExit':
        if (this.exitUnlocked) return true;
        if (this.mission === 'keycard' && this.hasCard && this.notesFound === 3) {
          this.unlockExit();
          game.announce(`Code ${this.code.join('')} accepted. The door is open. GO.`, 5);
        } else game.audio.denied();
        return true;
      case 'radio':
        target.taken = true;
        this.radio.visible = false;
        this.radioLight.intensity = 0;
        this.carryingRadio = true;
        this.carrier = actor;
        this.heldRadio.visible = actor === game.player;
        this.nextCry = 1.2;
        game.audio.pickUp(actor === game.player ? null : actor);
        game.announce('It starts crying the moment you lift it. Get it to the cradle.', 5);
        return true;
      case 'cradle':
        if (!this.carryingRadio || this.radioPlaced) {
          if (!this.radioPlaced) game.audio.denied();
          return true;
        }
        this.carryingRadio = false;
        this.radioPlaced = true;
        this.heldRadio.visible = false;
        this.standRadioInCradle();
        this.nextCry = 0.5;
        this.unlockExit();
        game.monster.anger = Math.max(game.monster.anger, 0.5);
        game.announce('The relay wakes the exit, and the radio screams from the cradle. Get to the door.', 6);
        return true;
      case 'survivor':
        if (this.survivor.following) return true;
        this.survivor.following = true;
        this.survivorThing.taken = true;
        SurvivorSounds.hushedPlea(game.audio, this.survivor);
        game.announce('They get up and follow you. Keep them close, and keep them quiet.', 5);
        return true;
      case 'rescueExit': {
        if (!this.survivor.following) {
          game.audio.denied();
          return true;
        }
        if (between(this.survivor, this.exitThing) > 5) {
          game.announce('They are too far behind. Wait for them.', 3);
          game.audio.denied();
          return true;
        }
        this.unlockExit();
        game.makeNoise(actor.x, actor.z, 40);
        game.announce('The door grinds open. GO, both of you.', 4);
        return true;
      }
      case 'generator':
        game.audio.denied();
        return true;
      default:
        return false;
    }
  }

  standRadioInCradle() {
    this.radio.visible = true;
    this.radio.position.set(this.cradleThing.x, this.cradleThing.cell.y + 0.95, this.cradleThing.z);
    if (this.radioStand) this.radioStand.visible = false;
  }

  unlockExit() {
    this.exitUnlocked = true;
    this.game.world.restorePower();
    this.game.audio.powerUp(this.game.world.exit);
  }

  /** Whether stepping into the exit wins. */
  canEscape(who = this.game.player) {
    if (!this.active) return true;
    if (this.mission === 'rescue') return this.exitUnlocked && between(this.survivor, who) < 6;
    return this.exitUnlocked;
  }

  /** Custom end-screen text, or null to keep the default. */
  ending(escaped, reason) {
    if (reason === 'survivor') return ['They took them', 'It found the survivor. You were supposed to get them out.'];
    if (!this.active) return null;
    if (!escaped) return null;
    return {
      keycard: ['You got out', 'The code worked. It is still down there.'],
      radio: ['You got out', 'The radio is still crying in the cradle.'],
      rescue: ['You both got out', 'Neither of you looks back.'],
    }[this.mission] ?? null;
  }

  // ------------------------------------------------ HUD

  drawPanel() {
    const lines = [];
    let title = '';
    let progress = null;
    if (this.mission === 'keycard') {
      title = 'Keycard & Code';
      lines.push(`<span class="line ${this.hasCard ? 'done' : ''}">${this.hasCard ? '✓' : '•'} Keycard</span>`);
      lines.push(`<span class="line ${this.notesFound === 3 ? 'done' : ''}">${this.notesFound === 3 ? '✓' : '•'} Code notes ${this.notesFound}/3 &nbsp; ${this.codeText}</span>`);
      lines.push(`<span class="line ${this.exitUnlocked ? 'done' : ''}">${this.exitUnlocked ? '✓ Exit unlocked. Get out.' : 'Unlock the exit'}</span>`);
    } else if (this.mission === 'radio') {
      title = 'The Crying Radio';
      const state = this.radioPlaced ? 'In the cradle' : this.carryingRadio ? 'Carrying it. It is crying.' : 'Find the crying radio';
      lines.push(`<span class="line ${this.radioPlaced ? 'done' : this.carryingRadio ? 'warn' : ''}">${state}</span>`);
      lines.push(`<span class="line ${this.exitUnlocked ? 'done' : ''}">${this.exitUnlocked ? '✓ Exit open. Get out.' : 'Put it in the relay cradle'}</span>`);
    } else if (this.mission === 'rescue') {
      title = 'Bring Them Out';
      const s = this.survivor;
      lines.push(`<span class="line ${s.following ? 'done' : ''}">${s.following ? '✓ They are following you' : 'Find the survivor'}</span>`);
      if (s.following) lines.push(`<span class="line">${Math.round(between(s, this.game.player))} m behind you</span>`);
      lines.push(`<span class="line ${this.exitUnlocked ? 'done' : ''}">${this.exitUnlocked ? '✓ Exit open. Get out together.' : 'Open the exit together'}</span>`);
    }
    const html = `<b>${title}</b>${lines.join('')}`;
    if (html !== this.panelHtml) {
      this.panelHtml = html;
      this.panel.innerHTML = html;
    }
    this.drawCarrying();
  }

  /** Replaces the fuse pips with mission progress. */
  drawCarrying() {
    const pips = document.getElementById('fuses');
    if (!pips) return;
    let html = '';
    if (this.mission === 'keycard') {
      const states = [this.hasCard ? 'fitted' : '', ...this.notes.map((n) => (n.taken ? 'carried' : ''))];
      html = states.map((s) => `<i class="${s}"></i>`).join('');
    } else if (this.mission === 'radio') {
      html = `<i class="${this.radioPlaced ? 'fitted' : this.carryingRadio ? 'carried' : ''}"></i>`;
    } else if (this.mission === 'rescue') {
      html = `<i class="${this.exitUnlocked ? 'fitted' : this.survivor?.following ? 'carried' : ''}"></i>`;
    }
    if (html !== this.pipsHtml) {
      this.pipsHtml = html;
      pips.innerHTML = html;
    }
  }
}

