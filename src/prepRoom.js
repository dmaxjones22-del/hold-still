import * as THREE from 'three';
import { cloneInstance, isKeyLoaded, loadKeys, SURVIVOR_VARIANTS } from './models/glbCache.js';
import { applySurvivorLook, clearSurvivorLook } from './cosmeticView.js';
import { jacketVariantKey } from './cosmetics.js';

function lampMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xffd9a0, emissive: 0xffc070, emissiveIntensity: 0.85, roughness: 0.4,
  });
}

function buildSafehouse() {
  const g = new THREE.Group();
  g.name = 'safehouse';
  const wall = new THREE.MeshStandardMaterial({ color: 0x1c1814, roughness: 0.95 });
  const floor = new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: 0.9 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 4.2), floor);
  plank.position.y = -0.04;
  const back = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 0.12), wall);
  back.position.set(0, 1.2, -1.6);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 3.4), wall);
  left.position.set(-2.0, 1.2, -0.1);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.45), new THREE.MeshStandardMaterial({ color: 0x3a2e22, roughness: 1 }));
  crate.position.set(1.15, 0.2, -0.85);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.18, 8, 1, true), lampMaterial());
  shade.position.set(-0.85, 1.85, -0.4);
  g.add(plank, back, left, crate, shade);
  return g;
}

function playFlashlight(inst) {
  const action = inst.actions?.Flashlight ?? inst.actions?.Idle ?? inst.actions?.idle;
  if (!action) return;
  action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
}

function playIdle(inst) {
  const action = inst.actions?.Idle
    ?? inst.actions?.idle
    ?? Object.values(inst.actions ?? {}).find((a) => /idle/i.test(a._clip?.name ?? ''));
  if (!action) return;
  action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
  action.timeScale = 0.85;
}

export function createStage({ maxPixelRatio = 1.25 } = {}) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let pivot = null;
  let mixer = null;
  let raf = 0;
  let canvas = null;
  let last = 0;
  let yaw = 0.35;
  let dragging = false;
  let lastX = 0;
  let lookKey = '';
  let lamp = null;
  const SHOTS = {
    overview:   { target: 0.82, distance: 4.85, center: 0.50 },
    perks:      { target: 1.25, distance: 3.20, center: 0.765 },
    charms:     { target: 1.18, distance: 3.05, center: 0.765 },
    stash:      { target: 0.88, distance: 3.35, center: 0.235 },
    challenges: { target: 0.84, distance: 5.05, center: 0.235 },
    look:       { target: 0.84, distance: 4.85, center: 0.422 },
    head:       { target: 1.58, distance: 1.55, center: 0.422 },
    jacket:     { target: 1.23, distance: 2.20, center: 0.422 },
    pants:      { target: 0.60, distance: 2.60, center: 0.422 },
    shoes:      { target: 0.25, distance: 1.95, center: 0.422 },
    backpack:   { target: 1.15, distance: 2.75, center: 0.422 },
  };
  const APPEARANCE = new Set(['look', 'head', 'hair', 'hat', 'glasses', 'jacket', 'pants', 'shoes', 'backpack']);
  const normalizeShot = (name) => {
    // Appearance always uses the full-body look shot. Cosmetic mesh bounds must not reframe the camera.
    if (APPEARANCE.has(name) || name === 'trophies'
      || ['hair', 'face', 'hat', 'glasses', 'gloves', 'neck', 'cloak', 'chest', 'shoulder', 'arm'].includes(name)) {
      return 'look';
    }
    return SHOTS[name] ? name : 'overview';
  };
  let shotName = 'overview';
  let cam = { ...SHOTS.overview };
  let camFrom = { ...cam };
  let camStart = null;
  let desiredYaw = null;
  let initializedCamera = false;
  let lastCssW = 0;
  let lastCssH = 0;

  const onDown = (e) => {
    desiredYaw = null;
    dragging = true;
    lastX = e.clientX;
    canvas?.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!dragging) return;
    yaw += (e.clientX - lastX) * 0.008;
    lastX = e.clientX;
    if (pivot) pivot.rotation.y = yaw;
  };
  const onUp = () => { dragging = false; };

  function resize() {
    if (!renderer || !canvas || !canvas.isConnected) return;
    const w = Math.max(64, canvas.clientWidth || 400);
    const h = Math.max(64, canvas.clientHeight || 400);
    lastCssW = w;
    lastCssH = h;
    const pr = Math.min(maxPixelRatio, window.devicePixelRatio || 1);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function tick(now) {
    if (!renderer) return;
    raf = requestAnimationFrame(tick);
    if (document.hidden) return;
    if (!canvas?.isConnected) return;
    if (canvas.clientWidth !== lastCssW || canvas.clientHeight !== lastCssH) resize();
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      || !!canvas?.getRootNode()?.querySelector?.('[data-motion="reduced"]');
    if (camStart === null) camStart = now;
    const t = reduced ? 1 : Math.min(1, (now - camStart) / 450);
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const target = SHOTS[shotName];
    cam = {
      target: camFrom.target + (target.target - camFrom.target) * e,
      distance: camFrom.distance + (target.distance - camFrom.distance) * e,
      center: camFrom.center + (target.center - camFrom.center) * e,
    };
    // Keep narrow portrait viewports from cutting off the survivor.
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    const stacked = w < 1 || window.innerWidth <= 760;
    const cx = stacked ? 0.5 : cam.center;
    const narrow = Math.max(1, 1.45 / Math.max(0.1, camera.aspect));
    const distance = cam.distance * narrow;
    const azimuth = Math.atan2(0.9, 3.15);
    camera.position.set(Math.sin(azimuth) * distance, cam.target + 0.10, Math.cos(azimuth) * distance);
    camera.lookAt(0, cam.target, 0);
    camera.setViewOffset(w, h, (0.5 - cx) * w, 0, w, h);
    if (desiredYaw !== null && pivot && !dragging) {
      const delta = Math.atan2(Math.sin(desiredYaw - yaw), Math.cos(desiredYaw - yaw));
      yaw += reduced ? delta : delta * (1 - Math.exp(-dt * 10));
      pivot.rotation.y = yaw;
      if (Math.abs(delta) < 0.002) desiredYaw = null;
    }
    mixer?.update(dt);
    pivot?.traverse((node) => node.userData?.torchEmbers?.update?.(dt));
    if (lamp) lamp.intensity = 1.35 + Math.sin(now * 0.0016) * 0.12;
    renderer.render(scene, camera);
  }

  async function mount(target, look) {
    canvas = target;
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x0a0908, 1);
      scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x0a0908, 4.5, 9);
      camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
      camera.position.set(0.9, 1.35, 3.15);
      camera.lookAt(0, 1.05, 0);
      scene.add(new THREE.AmbientLight(0x3a342c, 0.28));
      lamp = new THREE.PointLight(0xffc080, 2.8, 8, 1.4);
      lamp.position.set(-0.7, 1.9, 0.2);
      scene.add(lamp);
      scene.add(buildSafehouse());
      pivot = new THREE.Group();
      pivot.position.set(0, 0, 0);
      scene.add(pivot);
    }
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('resize', resize);
    resize();
    await setLook(look);
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  async function setLook(look = {}) {
    const jacket = jacketVariantKey(look.cosmetics);
    const key = jacket + '|' + JSON.stringify(look.cosmetics ?? {}) + '|' + (look.charmIds ?? []).join(',') + '|' + JSON.stringify(look.colors ?? {}) + '|' + JSON.stringify(look.hungTrophies ?? {});
    if (key === lookKey && pivot?.children.length) return;
    lookKey = key;
    if (!isKeyLoaded(jacket)) await loadKeys(SURVIVOR_VARIANTS);
    if (!isKeyLoaded(jacket)) return;
    while (pivot?.children.length) {
      const ch = pivot.children[0];
      clearSurvivorLook(ch);
      pivot.remove(ch);
    }
    mixer = null;
    const inst = cloneInstance(jacket);
    if (!inst?.root) return;
    playIdle(inst);
    // Attach cosmetics on the bind/idle start pose. The mixer must not advance
    // until the look is on the pivot, or rigid face/hair meshes bind to a walked pose.
    await applySurvivorLook(inst.root, { ...look, holdFlashlight: true });
    if (lookKey !== key) return;
    playFlashlight(inst);
    pivot.add(inst.root);
    pivot.rotation.y = yaw;
    mixer = inst.mixer;
    resize();
  }

  function unmount() {
    cancelAnimationFrame(raf);
    raf = 0;
    canvas?.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('resize', resize);
    lastCssW = 0;
    lastCssH = 0;
    lookKey = '';
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    scene = null;
    camera = null;
    pivot = null;
    mixer = null;
    lamp = null;
    canvas = null;
  }

  function running() {
    return !!renderer;
  }

  function setCamera(name) {
    const next = normalizeShot(name);
    shotName = next;
    const dest = { ...SHOTS[next] };
    if (!initializedCamera) {
      cam = { ...dest };
      initializedCamera = true;
    }
    camFrom = { ...cam };
    camStart = null;
    // Re-apply the look shot whenever appearance is picked so a leftover close-up cannot stay.
    // Face / head picks rebuild the survivor; keep the same full-body framing.
    if (next === 'look') {
      camFrom = { ...dest };
      cam = { ...dest };
    }
    resize();
    if (next === 'backpack') desiredYaw = Math.PI - 0.35;
    else if (['charms', 'perks'].includes(next)) desiredYaw = 0.15;
    else desiredYaw = null;
  }

  return { mount, setLook, setCamera, unmount, running, resize, get shotName() { return shotName; }, get cam() { return cam; } };
}

/** Cheap lobby lineup: one renderer, up to four idle figures. */
export function createLobbyLineup({ maxPixelRatio = 1.1 } = {}) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let row = null;
  let mixers = [];
  let raf = 0;
  let canvas = null;
  let last = 0;
  let sig = '';

  function resize() {
    if (!renderer || !canvas) return;
    const w = Math.max(64, canvas.clientWidth || 480);
    const h = Math.max(48, canvas.clientHeight || 180);
    renderer.setPixelRatio(Math.min(maxPixelRatio, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function tick(now) {
    if (!renderer) return;
    raf = requestAnimationFrame(tick);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    for (const m of mixers) m.update(dt);
    renderer.render(scene, camera);
  }

  async function setPlayers(players) {
    const list = (players ?? []).slice(0, 4);
    const next = list.map((p) => jacketVariantKey(p.cosmetics) + JSON.stringify(p.cosmetics) + (p.charmIds ?? []).join(',') + JSON.stringify(p.colors ?? {}) + JSON.stringify(p.hungTrophies ?? {}) + (p.name ?? '')).join('|');
    if (next === sig && row?.children.length) return;
    sig = next;
    await loadKeys(SURVIVOR_VARIANTS);
    mixers = [];
    while (row?.children.length) {
      const ch = row.children[0];
      clearSurvivorLook(ch);
      row.remove(ch);
    }
    const n = Math.max(1, list.length);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const jacket = jacketVariantKey(p.cosmetics);
      if (!isKeyLoaded(jacket)) continue;
      const inst = cloneInstance(jacket);
      if (!inst?.root) continue;
      playIdle(inst);
      if (inst.mixer) mixers.push(inst.mixer);
      await applySurvivorLook(inst.root, p);
      inst.root.position.x = (i - (n - 1) / 2) * 1.15;
      row.add(inst.root);
    }
  }

  return {
    async mount(target, players) {
      canvas = target;
      if (!renderer) {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setClearColor(0x0c0b0a, 1);
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
        camera.position.set(0, 1.4, 4.2);
        camera.lookAt(0, 1.0, 0);
        scene.add(new THREE.AmbientLight(0x3a342c, 0.35));
        const lamp = new THREE.PointLight(0xffc080, 1.2, 8, 1.4);
        lamp.position.set(0.4, 2.2, 1.4);
        scene.add(lamp);
        const floor = new THREE.Mesh(
          new THREE.BoxGeometry(8, 0.06, 3),
          new THREE.MeshStandardMaterial({ color: 0x161310, roughness: 0.95 }),
        );
        scene.add(floor);
        row = new THREE.Group();
        scene.add(row);
      }
      window.addEventListener('resize', resize);
      resize();
      await setPlayers(players);
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    },
    setPlayers,
    unmount() {
      cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener('resize', resize);
      sig = '';
      renderer?.dispose();
      renderer = null;
      scene = null;
      camera = null;
      row = null;
      mixers = [];
      canvas = null;
    },
    running() { return !!renderer; },
  };
}
