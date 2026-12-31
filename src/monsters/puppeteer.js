// The Puppeteer — never shows itself. Drags a puppet as bait. Wildcard-only.
// Rescue: fake survivor. Co-op: sometimes a limp teammate. Else a ragdoll.
// Touch: heavy stamina drain + held ~2 s (very loud). Banish: cut the strings at the perch.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { drag: 1.15, yank: 2.4 };
const CATCH_DISTANCE = 1.25;
const HOLD_SECONDS = 2;
const CUT_SECONDS = 3;
const STUN_SECONDS = 2.5;
const OPENING = 6;
const TOUCH_COOLDOWN = 8;

export class Puppeteer extends Walker {
  blind = false;
  silent = true;

  constructor(options) {
    super(options);
    this.deaths = {
      snatch: ['The puppet took you', 'Follow the glinting strings up and cut them at the perch — or break the knot with a bottle.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.stunFor = STUN_SECONDS;
    this.banished = false;
    this.banishProgress = 0;
    this.cutFor = 0;
    this.holdVictim = null;
    this.holdFor = 0;
    this.touchIn = 0;
    this.notice = null;
    this.hint = null;
    this.waveIn = rand(2, 4);
    this.perch = this.pickPerch();
    this.knot = { x: this.perch.x, z: this.perch.z };
    // Body stays on the floor as the puppet; the Puppeteer itself is at the perch.
    const floor = this.level.nearestFloor(this.perch.x + rand(-4, 4), this.perch.z + rand(-4, 4));
    this.x = floor.x;
    this.z = floor.z;
    this.level.collide(this, 0.3);
    this.puppetKind = 'ragdoll';
    this.goal = null;
    this.enter('drag');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.72;
  }

  pickPerch() {
    const listed = this.level.map?.strays?.perches;
    if (listed?.length) {
      const spot = pick(listed);
      const cell = this.level.at(spot.row, spot.col);
      if (cell) return { x: cell.x, z: cell.z, y: 3.4 };
    }
    const start = this.level.find('S')[0];
    const far = this.level.floor.filter((c) => between(c, start) > 10);
    const spot = pick(far.length ? far : this.level.floor);
    return { x: spot.x, z: spot.z, y: 3.4 };
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
  }
  isInEarshot() { return false; }
  isComingFor(player) {
    return this.distanceTo(player) < 6 && this.state === 'drag';
  }

  /** Bottle smash near the knot / perch. */
  hitByBottle(at) {
    if (this.banished || !at) return false;
    if (between(at, this.knot) > 2.2) return false;
    this.cutStrings();
    return true;
  }

  /** Hold E near the perch to cut the strings. */
  cutAtPerch(dt, player) {
    if (this.banished || !player) return false;
    if (between(player, this.knot) > 2.4) {
      this.cutFor = 0;
      return false;
    }
    this.cutFor += dt;
    this.banishProgress = Math.min(1, this.cutFor / CUT_SECONDS);
    if (this.cutFor < CUT_SECONDS) return false;
    this.cutStrings();
    return true;
  }

  cutStrings() {
    if (this.banished) return;
    this.banishProgress = 1;
    cry(this, 'puppetCut', 1.2);
    this.game?.banishWildcard?.('puppeteer');
    this.game?.hud?.say?.('The strings fall. The puppet goes still.', 3.2);
  }

  choosePuppetKind(party, player) {
    const mission = this.game?.objectives?.kind ?? this.game?.objectives?.id;
    if (mission === 'rescue' || this.game?.objectives?.active?.kind === 'rescue') {
      this.puppetKind = 'rescue';
      return;
    }
    const teammates = (party ?? []).filter((s) => s && s !== player && !s.downed);
    if (teammates.length && Math.random() < 0.45) {
      this.puppetKind = 'teammate';
      this.teammateName = teammates[0].name ?? teammates[0].label ?? 'Teammate';
      return;
    }
    this.puppetKind = 'ragdoll';
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    this.touchIn = Math.max(0, this.touchIn - dt);

    if (this.alive < 0.5) this.choosePuppetKind(survivors, player);

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('drag');
      this.animate(dt);
      return;
    }

    // Release a held victim.
    if (this.holdFor > 0) {
      this.holdFor -= dt;
      const victim = this.holdVictim || focus;
      if (victim) {
        victim.heldFor = Math.max(victim.heldFor ?? 0, this.holdFor);
        victim.stamina = Math.max(0.02, (victim.stamina ?? 1) - 0.35 * dt);
        this.game?.makeNoise?.(victim.x, victim.z, 40);
      }
      if (this.holdFor <= 0) {
        this.holdVictim = null;
        this.touchIn = TOUCH_COOLDOWN;
      }
      this.animate(dt);
      return;
    }

    const mul = this._speedMul ?? 1;
    if (this.alive > OPENING) {
      // Jerky drag toward the nearest survivor, then yank past them toward the main threat.
      const main = this.game?.monster;
      const baitGoal = main && between(focus, main) < 18
        ? { x: (focus.x + main.x) * 0.5, z: (focus.z + main.z) * 0.5 }
        : focus;
      if (!this.goal || this.walkTo(this.goal, SPEED.drag * mul, dt, 0.6)) {
        this.goal = this.level.nearestFloor(baitGoal.x + rand(-2, 2), baitGoal.z + rand(-2, 2));
      }
      // Occasional yank stutter.
      if (Math.random() < dt * 0.8) this.walkTo(focus, SPEED.yank * mul, dt * 0.5, 0.8);
    } else if (!this.goal || this.walkTo(this.goal, SPEED.drag * 0.6 * mul, dt)) {
      this.goal = this.wanderSpot(focus, true);
    }

    this.waveIn -= dt;
    if (this.waveIn <= 0) {
      this.waveIn = rand(2.5, 5);
      cry(this, 'puppetCall', 0.7);
      if (!this.notice) this.notice = 'Something is waving you over.';
    }

    // Strings glint when a flashlight is near.
    const lit = survivors.some((s) => s.flashlightOn && this.distanceTo(s) < 9);
    this.stringsGlint = lit ? 1 : 0;
    if (lit && !this.hint) this.hint = 'Strings run up from the puppet. Find the knot.';

    if (this.touchIn <= 0 && this.distanceTo(focus) < CATCH_DISTANCE && !focus.locker) {
      this.holdVictim = focus;
      this.holdFor = HOLD_SECONDS;
      focus.heldFor = HOLD_SECONDS;
      focus.stamina = Math.max(0.05, (focus.stamina ?? 1) - 0.55);
      cry(this, 'puppetSnap', 1.2);
      this.game?.makeNoise?.(focus.x, focus.z, 45);
      this.game?.hud?.say?.('The strings snap tight around you.', 2.5);
    }

    this.animate(dt);
  }

  animate(dt) {
    // Puppet on the floor; face toward next tug.
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.root.visible = !this.banished;
    this.model.puppetKind = this.puppetKind;
    this.model.glint = this.stringsGlint ?? 0;
    this.model.perch = this.perch;
    this.model.attachPerch?.(this.game?.scene, this.knot ?? this.perch);
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: this.holdFor > 0 ? 1 : 0.3,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      jerk: Math.sin(this.alive * 9) * 0.5 + 0.5,
      glint: this.stringsGlint ?? 0,
      wave: this.waveIn < 0.4 ? 1 : 0,
    });
  }
}
