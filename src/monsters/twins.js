// The Twins. Watcher twin stands and looks; Hunter twin hunts blind.
// If the Watcher sees you, the Hunter knows where you are. Watched (co-op), the Watcher cannot move — a soft Still One.
// Hand mirror or stun on the Watcher blinds the link for a few seconds.
import { Walker, isWatched, pick, rand } from './common.js';
import { cry } from './sounds.js';

const HUNT = 4.2;
const WANDER = 1.4;
const CATCH = 1.22;
const STUN = 2.6;
const OPENING = 9;
const LINK_BLIND = 3.5;

export class Twins extends Walker {
  blind = true;

  constructor(options) {
    super(options);
    this.deaths = {
      hunt: ['The Hunter found you', 'Keep eyes on the Watcher so it cannot turn and spot you. A hand mirror or a stun on it blinds the link.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    const floors = this.level.floor.filter((c) => this.distanceTo(c) > 8);
    const spot = pick(floors.length ? floors : this.level.floor);
    this.watch = { x: spot?.x ?? this.x + 4, z: spot?.z ?? this.z, heading: 0 };
    this.alive = 0;
    this.goal = null;
    this.lock = null;
    this.linkBlind = 0;
    this.stunFor = STUN;
    this.watchedTwin = false;
    this.enter('hunt');
    this.syncWatchModel();
  }

  syncWatchModel() {
    if (!this.watchModel && this.model?.root?.parent && this._watchFactory) {
      this.watchModel = this._watchFactory();
      this.model.root.parent.add(this.watchModel.root);
    }
    if (!this.watchModel) return;
    const y = this.level.standHeightAt(this.watch.x, this.watch.z);
    this.watchModel.root.position.set(this.watch.x, y, this.watch.z);
    this.watchModel.root.rotation.y = this.watch.heading;
  }

  attachWatchModel(factory) {
    this._watchFactory = factory;
    this.syncWatchModel();
  }

  attachCord(factory) {
    this._cordFactory = factory;
    this.syncCord();
  }

  syncCord() {
    if (!this.cord && this.model?.root?.parent && this._cordFactory) {
      this.cord = this._cordFactory();
      this.model.root.parent.add(this.cord.root);
    }
    this.cord?.follow(this.watchModel?.root, this.model?.root);
  }

  stun(seconds = STUN) {
    this.stunFor = seconds;
    this.linkBlind = Math.max(this.linkBlind, LINK_BLIND);
    this.lock = null;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  hitStun(seconds) { this.stun(seconds); }

  onMirror(player) {
    if (!player) return;
    const nearWatch = Math.hypot(player.x - this.watch.x, player.z - this.watch.z) < 14;
    if (nearWatch || this.distanceTo(player) < 14) {
      this.linkBlind = LINK_BLIND;
      this.lock = null;
      this.game?.hud?.say?.('The link goes dark.', 2.5);
    }
  }

  /** The Watcher sees you; holding still does not muffle the Hunter. */
  isInEarshot() { return false; }

  isComingFor(player) { return this.lock && this.distanceTo(player) < 12; }
  get chasing() { return !!this.lock; }

  watcherSees(s) {
    if (!s || s.locker || this.linkBlind > 0) return false;
    const d = Math.hypot(s.x - this.watch.x, s.z - this.watch.z);
    if (d > 18) return false;
    return this.level.canSee(this.watch.x, this.watch.z, s.x, s.z);
  }

  update(dt, player, party = null) {
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    this.alive += dt;
    this.stateTime += dt;
    this.linkBlind = Math.max(0, this.linkBlind - dt);
    this.speed = 0;

    this.watchedTwin = survivors.some((s) => s.camera && isWatched(s.camera, this.level, {
      x: this.watch.x, z: this.watch.z, centreHeight: 1.6,
    }, { range: s.flashlightOn ? 26 : 5 }));
    if (!this.watchedTwin) {
      const look = survivors[0] || player;
      const ang = Math.atan2(look.x - this.watch.x, look.z - this.watch.z);
      this.watch.heading += (ang - this.watch.heading) * Math.min(1, dt * 2);
    }

    if (this.linkBlind <= 0) {
      const seen = survivors.find((s) => this.watcherSees(s));
      if (seen) this.lock = { x: seen.x, z: seen.z };
    }

    if (this.state !== 'stunned') {
      const victim = survivors.find((s) => !s.locker && this.distanceTo(s) < CATCH);
      if (victim) {
        if (victim.id != null && this.onCatchRemote) this.onCatchRemote(victim.id, 'hunt');
        else this.onCatch('hunt');
        return;
      }
    }

    if (this.state === 'stunned') {
      if (this.stateTime > this.stunFor) this.enter('hunt');
    } else if (this.alive < OPENING) {
      if (!this.goal || this.walkTo(this.goal, WANDER, dt)) this.goal = this.wanderSpot(player, true);
    } else if (this.lock) {
      this.walkTo(this.lock, HUNT, dt, 0.45);
    } else if (!this.goal || this.walkTo(this.goal, WANDER, dt)) {
      this.goal = this.wanderSpot(player, true);
    }
    this.syncWatchModel();
    const watchKill = this._playKill && {
      'Kill 2 Both ends of the cord': 'Kill 1 Both ends of the cord',
      'Gore Kill 2 Torn between them': 'Gore Kill 1 Torn between them',
    }[this._killClipName];
    if (watchKill && this.watchModel?.playClip && this.watchModel._lastClipName !== watchKill) {
      this.watchModel.playClip(watchKill, { once: true });
    }
    this.watchModel?.update?.(dt, {
      speed: 0,
      frozen: this.watchedTwin ? 1 : 0,
      threat: {
        kind: 'twins-watch',
        state: this.watchedTwin ? 'idle' : 'look',
        speed: 0,
        _playKill: Boolean(watchKill),
        _killClipName: watchKill || undefined,
      },
    });
    this.syncCord();
    this.animate(dt);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, { speed: this.speed, reach: this.lock ? 0.55 : 0, stunned: this.state === 'stunned' ? 1 : 0 });
  }
}
