// The Lantern Man. Inverse of the Moth: it sees you in the dark and is nearly blind in light.
// Flashlight, work lamps, flares and lit ceiling lamps hide you. A dead battery in the dark is fatal.
import { Walker, between, rand } from './common.js';
import { Sounds, cry } from './sounds.js';

const SPEED = { lost: 0.7, hunt: 3.8, rush: 5.1 };
const CATCH = 1.18;
const LAMP_LIT = 0.55;
const LIGHT_RANGE = 7.5;
const STUN_SECONDS = 2.4;
const OPENING = 8;

function litItems(game) {
  return (game?.activeItems?.active ?? []).filter((item) =>
    item.landed && ['flare', 'worklamp', 'soulcandle'].includes(item.kind));
}

export class LanternMan extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.lamps = this.level.find('*');
    this.deaths = {
      dark: ['It found you in the dark', 'Stay in the light. Flares, work lamps and a live flashlight hide you.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.enter('lost');
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  hitStun(seconds) { this.stun(seconds); }

  /** Light hides you, not stillness. */
  isInEarshot() { return false; }

  isComingFor(player) {
    return this.state === 'hunt' && this.distanceTo(player) < 14;
  }

  get chasing() { return this.state === 'hunt'; }

  playerLit(s) {
    if (!s || s.locker) return true;
    if (s.flashlightOn || (s.burst ?? 0) > 0.2) return true;
    if ((s.battery ?? 1) <= 0 && !s.flashlightOn) {
      const nearbyLamp = (this.world?.lamps ?? this.lamps).some((lamp) =>
        (lamp.level ?? 1) >= LAMP_LIT && between(lamp, s) < LIGHT_RANGE);
      const nearbyItem = litItems(this.game).some((item) => between(item.mesh?.position ?? item, s) < 9);
      return nearbyLamp || nearbyItem;
    }
    const lamps = this.world?.lamps ?? this.lamps;
    if (lamps.some((lamp) => (lamp.level ?? 1) >= LAMP_LIT && between(lamp, s) < LIGHT_RANGE)) return true;
    return litItems(this.game).some((item) => between(item.mesh?.position ?? item, s) < 9);
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const dark = survivors.filter((s) => !this.playerLit(s));
    const focus = (dark[0]
      ? dark.reduce((b, s) => (this.distanceTo(s) < this.distanceTo(b) ? s : b))
      : survivors[0]) || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;
    if (this.state !== 'stunned') {
      const victim = dark.find((s) => !s.locker && this.distanceTo(s) < CATCH && this.level.canSee(this.x, this.z, s.x, s.z));
      if (victim) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'dark');
        else this.onCatch('dark');
        return;
      }
    }
    switch (this.state) {
      case 'lost':
        if (this.alive > OPENING && dark.length) this.enter('hunt');
        else if (!this.goal || this.walkTo(this.goal, SPEED.lost, dt)) this.goal = this.wanderSpot(focus, true);
        break;
      case 'hunt': {
        if (!dark.length) { this.enter('lost'); break; }
        const deadBatt = dark.some((s) => (s.battery ?? 1) <= 0);
        this.walkTo(focus, deadBatt ? SPEED.rush : SPEED.hunt, dt, 0.5);
        break;
      }
      case 'stunned':
        if (this.stateTime > this.stunFor) this.enter(dark.length ? 'hunt' : 'lost');
        break;
    }
    this.animate(dt);
  }

  stepSound(weight) { Sounds.mothFlutter?.(this.audio, this, weight); }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, { speed: this.speed, reach: this.state === 'hunt' ? 0.7 : 0, stunned: this.state === 'stunned' ? 1 : 0 });
    model.alignFace?.(null, 1);
  }
}
