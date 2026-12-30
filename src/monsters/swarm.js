// The Swarm — a drifting cloud that makes noise around you and draws the main threat. Wildcard-only.
// Banish: light a flare in its path twice.
import { Walker, between, pick, rand } from './common.js';
import { cry } from './sounds.js';

const SPEED = { drift: 1.5, boil: 2.2 };
const STUN_SECONDS = 2.5;
const OPENING = 4;
const NOISE_RADIUS = 28;
export const SWARM_FLARE_HITS = 2;

export class Swarm extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      cloud: ['The swarm covered you', 'It draws the other one with noise. Burn it with a flare — twice.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.stunFor = STUN_SECONDS;
    this.banished = false;
    this.banishProgress = 0;
    this.flareHits = 0;
    this.buzzIn = 0.6;
    this.notice = null;
    this.enter('drift');
  }

  applyWildcardScale(scale) {
    this._speedMul = scale?.speed ?? 0.75;
  }

  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
  }
  isInEarshot() { return false; }
  isComingFor() { return false; }

  /** A flare burning near the cloud counts as a hit toward banish. */
  flareHit(at) {
    if (this.banished || !at) return false;
    if (this.distanceTo(at) > 3.2) return false;
    this.flareHits += 1;
    this.banishProgress = Math.min(1, this.flareHits / SWARM_FLARE_HITS);
    cry(this, 'swarmBurn', 1);
    if (this.flareHits >= SWARM_FLARE_HITS) {
      this.game?.banishWildcard?.('swarm');
      return true;
    }
    this.goal = this.wanderSpot(at, true);
    this._playScatter = true;
    this.enter('boil');
    return true;
  }

  update(dt, player, party = null) {
    if (this.banished) {
      this.animate(dt);
      return;
    }
    const survivors = (party?.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0] || player;
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('drift');
      this.animate(dt);
      return;
    }

    this.buzzIn -= dt;
    if (this.buzzIn <= 0 && this.alive > OPENING) {
      this.buzzIn = rand(1.5, 2.8);
      cry(this, 'swarmBuzz', 0.7);
      // Noise that pulls the main monster toward the cloud / survivors.
      const at = Math.random() < 0.5 ? this : focus;
      this.game?.makeNoise?.(at.x, at.z, NOISE_RADIUS);
      if (!this.notice) this.notice = 'Something is buzzing in the dark.';
    }

    // Soft contact: only matters if somehow used as main; as wildcard it harasses via noise.
    for (const s of survivors) {
      if (s.locker) continue;
      if (this.distanceTo(s) < 0.7) {
        s.rotSlow = Math.min(s.rotSlow ?? 1, 0.7);
      }
    }

    const mul = this._speedMul ?? 1;
    const pace = (this.state === 'boil' ? SPEED.boil : SPEED.drift) * mul;
    if (!this.goal || this.walkTo(this.goal, pace, dt)) {
      this.goal = this.level.nearestFloor(
        focus.x + rand(-5, 5),
        focus.z + rand(-5, 5),
      );
    }
    if (this.state === 'boil' && this.stateTime < 0.15) this._playScatter = true;
    if (this.state === 'boil' && this.stateTime > 3) this.enter('drift');
    this.animate(dt);
  }

  animate(dt) {
    this.model.root.position.x = this.x;
    this.model.root.position.z = this.z;
    this.model.root.rotation.y = this.heading;
    this.model.boil = this.state === 'boil' ? 1 : 0.4;
    this.model.update?.(dt, {
      threat: this,
      speed: this.speed,
      reach: 0.3,
      jaw: 0,
      stunned: this.state === 'stunned' ? 1 : 0,
      swarm: 1,
    });
  }
}
