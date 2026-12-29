// The Grinner — lingers in peripheral vision only. Creeps closer while unchallenged;
// a direct look pushes it back. Brief "blinks" let it jump closer. Tall thin grin that glows.
import * as THREE from 'three';
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { creep: 1.4, jump: 4.5 };
const CATCH_DISTANCE = 1.15;
const STUN_SECONDS = 3;
const OPENING = 8;
const PERIPH_MIN = THREE.MathUtils.degToRad(50);
const PERIPH_MAX = THREE.MathUtils.degToRad(80);
const DIRECT = THREE.MathUtils.degToRad(28);
const PUSH_BACK = 2.2;
const NOISE_BLINK = 3;

export class Grinner extends Walker {
  blind = false;
  silent = true;

  constructor(options) {
    super(options);
    this.deaths = {
      grin: ['It smiled from the edge', 'Don’t leave it in the corner of your eye. Look at it to push it back — but every blink lets it jump.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.stunFor = STUN_SECONDS;
    this.target = null;
    this.retreat = null;
    this.periphFor = 0;
    this.blinkIn = rand(6, 12);
    this.switchIn = rand(18, 30);
    this.visible = false;
    this.stareFor = 0;
    this.enter('lurk');
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }
  isInEarshot() { return false; }

  /** A noise beside it brings the next blink forward. */
  onNoise() {
    this.blinkIn = Math.min(this.blinkIn, NOISE_BLINK);
  }

  isComingFor(player) {
    return this.target === player && this.distanceTo(player) < 8;
  }

  /** Hand Mirror: catching the Grinner in the glass holds it and pushes it back. */
  onMirror(player) {
    if (!player || this.target !== player) return;
    const dist = this.distanceTo(player);
    if (dist > 16) return;
    this.visible = true;
    this.periphFor = 0;
    this.stareFor = 0;
    this.blinkIn = Math.max(this.blinkIn, 4);
    const back = this.peripheralSpot(player, Math.min(18, dist + PUSH_BACK * 1.5));
    this.x = back.x;
    this.z = back.z;
    this.heading = Math.atan2(player.x - this.x, player.z - this.z);
    this.model.root.visible = true;
    cry(this, 'grinnerGlint', 0.5);
  }

  viewAngle(camera, at) {
    if (!camera?.position || !camera.quaternion) return Math.PI;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const dx = at.x - camera.position.x;
    const dz = at.z - camera.position.z;
    const flat = Math.hypot(dx, dz) || 1;
    const dot = THREE.MathUtils.clamp((forward.x * dx + forward.z * dz) / flat, -1, 1);
    return Math.acos(dot);
  }

  peripheralSpot(player, distance) {
    const yaw = player.yaw ?? 0;
    const side = Math.random() < 0.5 ? 1 : -1;
    const angle = yaw + side * rand(PERIPH_MIN + 0.05, PERIPH_MAX - 0.05);
    const x = player.x - Math.sin(angle) * distance;
    const z = player.z - Math.cos(angle) * distance;
    return this.level.nearestFloor(x, z);
  }

  pickTarget(survivors, player) {
    if (this.target && survivors.includes(this.target)) return this.target;
    return pick(survivors) || player;
  }

  update(dt, player, party = null) {
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    this.switchIn -= dt;
    if (this.switchIn <= 0 || !this.target || !survivors.includes(this.target)) {
      this.target = this.pickTarget(survivors, player);
      this.switchIn = rand(16, 28);
      // Relocate into the new target's periphery.
      const spot = this.peripheralSpot(this.target, rand(10, 16));
      this.x = spot.x;
      this.z = spot.z;
      this.periphFor = 0;
      this.stareFor = 0;
    }
    const focus = this.target || player;

    if (this.state === 'stunned') {
      this.visible = false;
      if (this.stateTime > this.stunFor) this.enter('lurk');
      this.animate(dt, focus, false, false);
      return;
    }

    // Blink: brief screen darkening; jump closer, bigger after a long stare.
    // Smelling Salts on the focus survivor suppress blinking (and thus the jump).
    const saltsHold = (focus.saltsFor ?? 0) > 0;
    const fear = this.game?.look?.fear ?? 0;
    this.blinkIn -= saltsHold ? 0 : dt * (1 + fear * 0.8);
    let blinked = false;
    if (!saltsHold && this.alive > OPENING && this.blinkIn <= 0) {
      this.blinkIn = rand(6, 12) * (fear > 0.55 ? 0.7 : 1);
      blinked = true;
      if (this.game?.look) this.game.look.blink = 1;
      const jump = 1.6 + Math.min(4, this.stareFor * 0.55);
      const toward = this.level.nearestFloor(
        this.x + (focus.x - this.x) * 0.35,
        this.z + (focus.z - this.z) * 0.35,
      );
      // Pull closer by `jump` metres.
      const dist = between(this, focus);
      const next = Math.max(1.2, dist - jump);
      const spot = this.peripheralSpot(focus, next);
      this.x = spot.x;
      this.z = spot.z;
      this.heading = Math.atan2(focus.x - this.x, focus.z - this.z);
      cry(this, 'grinnerGlint', 1);
      this.stareFor = 0;
    }
    if (this.game?.look?.blink > 0) {
      this.game.look.blink = Math.max(0, this.game.look.blink - dt * 3.5);
      this.game.look.fade = Math.max(this.game.look.fade ?? 0, this.game.look.blink * 0.85);
    }

    if (this.alive <= OPENING) {
      this.visible = false;
      this.animate(dt, focus, false, false);
      return;
    }

    const cam = focus.camera;
    const angle = this.viewAngle(cam, this);
    const canSee = cam && this.level.canSee(cam.position.x, cam.position.z, this.x, this.z);
    const direct = canSee && angle < DIRECT;
    const peripheral = canSee && angle >= PERIPH_MIN && angle <= PERIPH_MAX;

    if (direct) {
      this.visible = false;
      this.periphFor = 0;
      this.stareFor = 0;
      // Push back slightly.
      this.retreat ??= this.peripheralSpot(focus, Math.min(18, this.distanceTo(focus) + PUSH_BACK));
      if (this.walkTo(this.retreat, SPEED.jump, dt, 0.5)) this.retreat = null;
      this.animate(dt, focus, false, true);
      return;
    }

    this.retreat = null;

    if (peripheral) {
      this.visible = true;
      this.periphFor += dt;
      this.stareFor += dt;
      this.heading = Math.atan2(focus.x - this.x, focus.z - this.z);
      // Creep closer while unchallenged.
      const pace = SPEED.creep * (1 + Math.min(1.2, this.periphFor / 20));
      this.walkTo(focus, pace, dt, 0.5);
      if (this.distanceTo(focus) < CATCH_DISTANCE && !focus.locker) {
        if (focus.id != null && this.onCatchRemote) this.onCatchRemote(focus.id, 'grin');
        else this.onCatch('grin');
        return;
      }
      this.animate(dt, focus, true, false);
      return;
    }

    // Off to the side / behind: invisible, slowly re-seat into periphery.
    this.visible = false;
    this.periphFor = Math.max(0, this.periphFor - dt);
    if (!blinked && Math.random() < dt * 0.35) {
      const spot = this.peripheralSpot(focus, Math.max(4, this.distanceTo(focus)));
      this.x = spot.x;
      this.z = spot.z;
    }
    this.animate(dt, focus, false, false);
  }

  animate(dt, focus, show, pushed) {
    this.model.root.visible = show;
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.grin = show ? 1 : 0;
    this.model.update?.(dt, {
      speed: this.speed,
      reach: 0,
      jaw: show ? 1 : 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      grin: show ? 1 : 0,
      pushed: pushed ? 1 : 0,
    });
  }
}
