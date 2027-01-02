// The Hostess. She walks the halls like she belongs there. The moment nobody is looking, she undoes a little
// of the night: closes lockers, dims lamps, puts a taken fuse or a mission scrap back where it was.
// Catch her mid-reset and she takes you. Keep her in sight and the building stays as you left it.
//
//   roam -> resetting (unseen, one undo) -> roam / flee / stalk        any -> stunned
//
// Integrator: assign this.world and this.game after make(). She reads world.lockers via level.lockers,
// world.lamps, world.items, and game.objectives / game.installed.
import { Walker, between, isWatched, pick, rand } from './common.js';
import { Sounds, cry } from './sounds.js';

const SPEED = { roam: 1.55, flee: 3.4, stalk: 2.6 };
const RESET_RANGE = 1.2;
const UNDO_WAIT = [8, 14];
const RESET_SECONDS = 1.6;
const STUN_SECONDS = 4.5;
const OPENING_SECONDS = 10;
/** Catch her mid-reset in the beam this many times to banish. */
export const HOSTESS_CATCHES = 3;

export class Hostess extends Walker {
  blind = false;

  constructor(options) {
    super(options);
    this.deaths = {
      caught: ['She caught you looking', 'If you see her resetting the building, stay back. Walking in on her is how she takes you.'],
    };
    this.reset();
  }

  reset() {
    this.placeAtStart();
    this.alive = 0;
    this.goal = null;
    this.undoIn = rand(...UNDO_WAIT);
    this.lastUndo = null;
    this.stunFor = STUN_SECONDS;
    this.seen = false;
    this.catches = 0;
    this.banishProgress = 0;
    this.banished = false;
    this.resetOffence = 0;
    this.enter('roam');
  }

  applyWildcardScale(scale) {
    this._undoRate = scale?.undoRate ?? 1;
    this._speedMul = (scale?.speed ?? 1) >= 0.99 ? 1 : 0.75;
  }

  speedOf(kind) {
    return SPEED[kind] * (this._speedMul ?? 1);
  }

  /** Flashlight on her while she is mid-reset — flinch, and the third catch banishes her. */
  catchReset(player) {
    if (this.banished || this.state !== 'resetting') return false;
    if (!player?.flashlightOn || !player.camera) return false;
    if (!isWatched(player.camera, this.level, this, { slack: 0.08, range: 14 })) return false;
    this.catches += 1;
    this.banishProgress = Math.min(1, this.catches / HOSTESS_CATCHES);
    this.undoIn = rand(...UNDO_WAIT);
    cry(this, 'hostessHum', 1.2);
    if (this.catches >= HOSTESS_CATCHES) {
      this.game?.banishWildcard?.('hostess');
      return true;
    }
    this.enter('flee');
    return true;
  }


  stun(seconds = STUN_SECONDS) {
    this.stunFor = seconds;
    this.enter('stunned');
    cry(this, 'hurt');
  }

  isInEarshot() {
    return false;
  }

  isComingFor(player) {
    return this.state === 'stalk' && this.distanceTo(player) < 12;
  }

  get chasing() {
    return this.state === 'stalk' && this.lastPlayerDistance < 10;
  }

  update(dt, player, party = null) {
    if (this.banished) return;
    if ((this.snareHold ?? 0) > 0) {
      this.speed = 0;
      this.animate(dt);
      return;
    }
    const survivors = (party && party.length ? party : [player]).filter((s) => s && !s.downed && !s.escaped);
    const focus = survivors[0]
      ? survivors.reduce((best, s) => (this.distanceTo(s) < this.distanceTo(best) ? s : best))
      : player;
    this.lastPlayerDistance = this.distanceTo(focus);
    this.alive += dt;
    this.stateTime += dt;
    this.speed = 0;

    const seen = survivors.some((s) => s.camera && isWatched(s.camera, this.level, { x: this.x, z: this.z, centreHeight: 1.55 }));
    this.seen = seen;

    if (this.state === 'resetting') {
      const beamer = survivors.find((s) => s.flashlightOn && s.camera && isWatched(s.camera, this.level, this, { slack: 0.08, range: 14 }));
      if (beamer) {
        this.catchReset(beamer);
        // Interrupting the reset already starts her fleeing; do not kill the beamer on the same frame.
        return;
      }
      const witness = survivors.find((s) => !s.locker && this.distanceTo(s) < RESET_RANGE);
      if (witness) {
        if (this.resetOffence < 1) {
          this.resetOffence += 1;
          this.stagger(witness);
          this.enter('flee');
          return;
        }
        if (witness.id != null && this.onCatchRemote) this.onCatchRemote(witness.id, 'caught');
        else this.onCatch('caught');
        return;
      }
    }

    switch (this.state) {
      case 'roam': this.roam(dt, focus, seen); break;
      case 'resetting': this.resetting(dt, seen); break;
      case 'flee': this.flee(dt, focus, seen); break;
      case 'stalk': this.stalk(dt, focus, seen); break;
      case 'stunned': if (this.stateTime > this.stunFor) this.enter('roam'); break;
    }
    this.flickerNearUndo(dt);
    this.animate(dt);
  }

  roam(dt, player, seen) {
    if (!seen && this.alive > OPENING_SECONDS) {
      this.undoIn -= dt * (this._undoRate ?? 1);
      if (this.undoIn <= 0) {
        this.enter('resetting');
        cry(this, 'hostessHum');
        return;
      }
    } else if (seen) this.undoIn = Math.max(this.undoIn, 2);

    if (!this.goal || this.walkTo(this.goal, this.speedOf('roam'), dt)) this.goal = this.wanderSpot(player, this.alive < OPENING_SECONDS);
    if (seen && this.distanceTo(player) < 6) this.enter('flee');
  }

  resetting(dt, seen) {
    this.heading += Math.sin(this.stateTime * 4) * dt;
    if (seen) {
      this.undoIn = rand(...UNDO_WAIT);
      this.enter('flee');
      return;
    }
    if (this.stateTime < RESET_SECONDS) return;
    this.undoOne();
    this.undoIn = rand(...UNDO_WAIT);
    this.enter('roam');
  }

  flee(dt, player, seen) {
    if (!this.goal || this.walkTo(this.goal, this.speedOf('flee'), dt)) this.goal = this.wanderSpot(player, true);
    if (!seen && this.stateTime > 2.5) this.enter('roam');
    if (seen && this.stateTime > 5) this.enter('stalk');
  }

  stalk(dt, player, seen) {
    this.walkTo(player, this.speedOf('stalk'), dt, 1.4);
    if (!seen && this.stateTime > 3) this.enter('roam');
  }

  /** One completed step undone per reset. Installed fuses are never reduced. */
  undoOne() {
    const world = this.world ?? this.game?.world;
    const game = this.game;
    if (!world) return;

    const openLocker = this.level.lockers?.find((locker) => locker.open);
    if (openLocker) {
      openLocker.open = false;
      this.markUndo(openLocker);
      return;
    }

    const lamp = world.lamps?.find((item) => item.level > 0.2);
    if (lamp && Math.random() < 0.55) {
      lamp.haunted = true;
      lamp.level = 0.05;
      this.markUndo(lamp);
      return;
    }

    if (this.restoreFuse(world, game)) return;
    if (this.restoreObjective(game)) return;

    if (lamp) {
      lamp.haunted = true;
      lamp.level = 0.05;
      this.markUndo(lamp);
    }
  }

  restoreFuse(world, game) {
    const taken = world.items?.filter((item) => item.kind === 'fuse' && item.taken) ?? [];
    if (!taken.length) return false;
    const installed = game?.installed ?? 0;
    const carried = (game?.player?.fuses ?? 0);
    // Only put back a fuse that is sitting in a pocket, never one already in the generator.
    if (carried <= 0) return false;
    const fuse = taken[taken.length - 1];
    world.setTaken(fuse, false);
    if (game?.player) game.player.fuses = Math.max(0, game.player.fuses - 1);
    this.markUndo(fuse);
    void installed;
    return true;
  }

  restoreObjective(game) {
    const objectives = game?.objectives;
    if (!objectives?.active) return false;
    if (objectives.exitUnlocked || objectives.radioPlaced) return false;

    if (objectives.mission === 'keycard') {
      const card = objectives.things?.find((thing) => thing.kind === 'keycard' && thing.taken);
      if (card && objectives.hasCard) {
        card.taken = false;
        if (card.object) card.object.visible = true;
        objectives.hasCard = false;
        this.markUndo(card);
        return true;
      }
      const note = objectives.notes?.find((item) => item.taken);
      if (note) {
        note.taken = false;
        if (note.object) note.object.visible = true;
        this.markUndo(note);
        return true;
      }
    }

    if (objectives.mission === 'radio' && objectives.carryingRadio && objectives.radioThing) {
      objectives.carryingRadio = false;
      objectives.radioThing.taken = false;
      if (objectives.radio) objectives.radio.visible = true;
      if (objectives.heldRadio) objectives.heldRadio.visible = false;
      if (objectives.radioLight) objectives.radioLight.intensity = 1.2;
      this.markUndo(objectives.radioThing);
      return true;
    }
    return false;
  }

  stagger(player) {
    player.heldFor = Math.max(player.heldFor ?? 0, 0.7);
    const slots = player.inventory?.slots;
    if (slots) {
      const index = slots.findIndex((kind) => kind && kind !== 'flashlight');
      if (index >= 0) {
        if (typeof this.game?._dropFrom === 'function') this.game._dropFrom(player, player.inventory, index);
        else {
          slots[index] = null;
          if (player.inventory.charges) player.inventory.charges[index] = null;
        }
      }
    }
    this.game?.hud?.say?.('She knocks you back and something hits the floor.', 2.5);
    cry(this, 'hostessHum', 1.1);
  }

  markUndo(place) {
    this.lastUndo = { x: place.x, z: place.z, left: 4 };
  }

  flickerNearUndo() {
    if (!this.lastUndo) return;
    this.lastUndo.left -= 0.016;
    const lamps = this.world?.lamps ?? this.game?.world?.lamps;
    if (lamps) {
      for (const lamp of lamps) {
        if (between(lamp, this.lastUndo) < 6) {
          lamp.haunted = true;
          if (Math.random() < 0.2) lamp.level = rand(0.05, 0.35);
        }
      }
    }
    if (this.lastUndo.left <= 0) this.lastUndo = null;
  }

  stepSound(weight) {
    Sounds.hostessHum?.(this.audio, this, weight);
  }

  animate(dt) {
    const { model } = this;
    this.pace = this.speed;
    model.root.position.x = this.x;
    model.root.position.z = this.z;
    model.root.rotation.y = this.heading;
    model.update(dt, {
      threat: this,
      speed: this.speed,
      reach: this.state === 'resetting' || this.state === 'stalk' ? 0.8 : 0.1,
      jaw: this.state === 'resetting' ? 1 : 0.35,
      stunned: this.state === 'stunned' ? 1 : 0,
    });
    model.alignFace?.(null, 1);
  }
}
