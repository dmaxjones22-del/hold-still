import * as THREE from 'three';
import { cloneInstance, isKeyLoaded, loadKeys, SURVIVOR_VARIANTS } from './models/glbCache.js';
import { applySurvivorLook } from './cosmeticView.js';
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

  const onDown = (e) => {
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
    if (!renderer || !canvas) return;
    const w = Math.max(64, canvas.clientWidth || 400);
    const h = Math.max(64, canvas.clientHeight || 400);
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
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    mixer?.update(dt);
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
      lamp = new THREE.PointLight(0xffc080, 1.4, 7, 1.6);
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
    const key = jacket + '|' + JSON.stringify(look.cosmetics ?? {}) + '|' + (look.charmIds ?? []).join(',');
    if (key === lookKey && pivot?.children.length) return;
    lookKey = key;
    if (!isKeyLoaded(jacket)) await loadKeys(SURVIVOR_VARIANTS);
    if (!isKeyLoaded(jacket)) return;
    while (pivot?.children.length) pivot.remove(pivot.children[0]);
    mixer = null;
    const inst = cloneInstance(jacket);
    if (!inst?.root) return;
    playIdle(inst);
    mixer = inst.mixer;
    applySurvivorLook(inst.root, look);
    pivot.add(inst.root);
    pivot.rotation.y = yaw;
  }

  function unmount() {
    cancelAnimationFrame(raf);
    raf = 0;
    canvas?.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('resize', resize);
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

  return { mount, setLook, unmount, running, resize };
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
    const next = list.map((p) => jacketVariantKey(p.cosmetics) + JSON.stringify(p.cosmetics) + (p.charmIds ?? []).join(',') + (p.name ?? '')).join('|');
    if (next === sig && row?.children.length) return;
    sig = next;
    await loadKeys(SURVIVOR_VARIANTS);
    mixers = [];
    while (row?.children.length) row.remove(row.children[0]);
    const n = Math.max(1, list.length);
    list.forEach((p, i) => {
      const jacket = jacketVariantKey(p.cosmetics);
      if (!isKeyLoaded(jacket)) return;
      const inst = cloneInstance(jacket);
      if (!inst?.root) return;
      playIdle(inst);
      if (inst.mixer) mixers.push(inst.mixer);
      applySurvivorLook(inst.root, p);
      inst.root.position.x = (i - (n - 1) / 2) * 1.15;
      row.add(inst.root);
    });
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
