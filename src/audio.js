// Procedural WebAudio: every sound is synthesised, and anything with a place in the building is positioned in 3D.
import { selectedMap } from './maps.js';
import { occlusionEcho, occlusionGain, occlusionLowpass, soundOcclusion } from './occlusion.js';

const rand = (min, max) => min + Math.random() * (max - min);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.heartIn = 0;
    this.ambienceIn = 6;
    this.alarmIn = 0;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  init() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    this.ctx = new AudioContext();
    const { ctx } = this;

    // Everything goes through a limiter, so scares are loud but never clip.
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 6, ratio: 14, attack: 0.002, release: 0.25 });
    this.master = new GainNode(ctx, { gain: 0.85 });
    this.master.connect(limiter).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    // One bus per volume setting. Each has its own echo, or turning one down would leave its echo behind.
    const room = this.concreteEcho(2.6);
    this.sfx = this.bus(room);
    this.ambience = this.bus(room);
    this.music = this.bus();

    this.buildAmbience();
    this.buildMonsterVoice();
    // Music bus remains for volume settings / residual stings; chase strings were removed
    // so proximity no longer telegraphs a hunt with non-diegetic music.
    this.strings = new GainNode(ctx, { gain: 0 });
    this.strings.connect(this.music);
  }

  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }

  /** 0..1 muffling from The Hush — ducks master gain and adds a faint ring. */
  set hushAmount(value) {
    this._hushAmount = Math.min(1, Math.max(0, value ?? 0));
    if (!this.ctx || !this.master) return;
    const duck = 1 - this._hushAmount * 0.92;
    this.master.gain.setTargetAtTime(0.85 * duck, this.ctx.currentTime, 0.15);
    if (this._hushAmount > 0.2 && (!this._hushRingIn || this._hushRingIn < 0)) {
      this._hushRingIn = 0.8;
      this.tone({ type: 'sine', from: 4100, to: 3900, duration: 0.5, gain: 0.04 * this._hushAmount, echo: 0.9 });
    }
  }
  get hushAmount() { return this._hushAmount ?? 0; }

  // ---------------------------------------------------------------- building blocks

  /** Impulse response of a big hard room: noise with an exponential tail. */
  concreteEcho(seconds) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
    }
    return buffer;
  }

  bus(room) {
    const bus = new GainNode(this.ctx);
    bus.connect(this.master);
    if (room) {
      bus.echo = new ConvolverNode(this.ctx, { buffer: room });
      bus.echo.connect(new GainNode(this.ctx, { gain: 0.5 })).connect(bus);
    }
    return bus;
  }

  oscillator(type, frequency) {
    const osc = new OscillatorNode(this.ctx, { type, frequency });
    osc.start();
    return osc;
  }

  noiseLoop() {
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    source.start(0, rand(0, 1.5));
    return source;
  }

  /** Distance (metres) at which a positional sound is completely silent. */
  static MAX_HEAR = 48;

  /**
   * 1 nearby, 0 from MAX_HEAR on. The panner's inverse curve sounds natural but only levels off at its
   * maxDistance, so this takes sounds the rest of the way down to silence.
   */
  static audibility(distance) {
    return Math.min(1, Math.max(0, (AudioEngine.MAX_HEAR - distance) / (AudioEngine.MAX_HEAR * 0.4)));
  }

  /** Where a sound comes from: overhead or underfoot, if it is on another storey than the listener. */
  placeOf(at) {
    const { ear, _occlusionLevel: level } = this;
    if (!level?.storeys) return { x: at.x, y: 1.3, z: at.z };
    const there = level.fold(at, (ear ?? at).x);
    return { x: there.x, y: there.y + 1.3, z: at.z };
  }

  /** How much of a sound at this spot reaches the listener. Before the first frame nobody is listening from anywhere yet. */
  reach(at) {
    const { x, y, z } = this.placeOf(at);
    const rise = this._occlusionLevel?.storeys && this.ear ? (this.ear.y ?? y) - y : 0;
    const base = this.ear ? AudioEngine.audibility(Math.hypot(this.ear.x - x, rise, this.ear.z - z)) : 1;
    const mul = this.monsterHearMul ?? 1;
    return Math.min(1, base * mul);
  }

  panner(at) {
    const { x, y, z } = this.placeOf(at);
    return new PannerNode(this.ctx, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 2.8,
      rolloffFactor: 1.35,
      maxDistance: AudioEngine.MAX_HEAR,
      positionX: x,
      positionY: y,
      positionZ: z,
    });
  }

  /**
   * Where a sound plays: at a spot in the building, or in your head when `at` is omitted.
   * Through walls / closed doors: graded low-pass + gain from shared occlusion (see occlusion.js).
   */
  output(at, echo, bus = this.sfx) {
    const reach = at ? this.reach(at) : 1;
    if (reach === 0) return new GainNode(this.ctx, { gain: 0 });
    const out = at ? this.panner(at) : new GainNode(this.ctx);
    let chain = out;
    if (reach < 1) {
      const fade = new GainNode(this.ctx, { gain: reach });
      chain.connect(fade);
      chain = fade;
    }
    const transmission = at ? this.occlusionAt(at).transmission : 1;
    if (transmission < 0.999) {
      const muffler = new BiquadFilterNode(this.ctx, {
        type: 'lowpass',
        frequency: occlusionLowpass(transmission),
        Q: 0.7,
      });
      const duck = new GainNode(this.ctx, { gain: occlusionGain(transmission) });
      chain.connect(muffler).connect(duck);
      chain = duck;
      echo *= occlusionEcho(transmission);
    }
    chain.connect(bus);
    if (bus.echo) chain.connect(new GainNode(this.ctx, { gain: echo })).connect(bus.echo);
    return out;
  }

  /** Transmission 0..1 from the listener's ear to a world point (direct / diffract / wall). */
  occlusionAt(at) {
    const { ear, _occlusionLevel: level } = this;
    const x = at?.x, z = at?.z;
    if (!ear || !level || Math.hypot(ear.x - x, ear.z - z) < 1.2) {
      return { transmission: 1, path: 'direct' };
    }
    // The monster's voice asks every frame; reuse the last answer for up to 125 ms while neither end moved far.
    if (at === this._voiceSource) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const c = this._voiceOcc;
      if (c && now - c.at < 125 && Math.hypot(ear.x - c.ex, ear.z - c.ez) < 0.5 && Math.hypot(x - c.x, z - c.z) < 0.5) return c.value;
      const value = soundOcclusion(level, ear.x, ear.z, x, z);
      this._voiceOcc = { at: now, ex: ear.x, ez: ear.z, x, z, value };
      return value;
    }
    return soundOcclusion(level, ear.x, ear.z, x, z);
  }

  /** Wire map geometry so positional SFX and the monster voice muffle through solids. */
  setOcclusion(level) {
    this._occlusionLevel = level;
  }

  envelope({ gain, attack, duration, delay }) {
    const start = this.ctx.currentTime + delay;
    const node = new GainNode(this.ctx, { gain: 0 });
    node.gain.setValueAtTime(0, start);
    node.gain.linearRampToValueAtTime(gain, start + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    return { node, start, end: start + duration + 0.05 };
  }

  /** Filtered noise with a fast envelope: steps, hits, breath, glass. */
  burst({ at, duration, freq, sweepTo = freq, type = 'lowpass', q = 1, gain = 0.5, attack = 0.003, delay = 0, echo = 0.3, bus }) {
    if (!this.ctx) return;
    const { node, start, end } = this.envelope({ gain, attack, duration, delay });
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(this.ctx, { type, frequency: freq, Q: q });
    filter.frequency.setValueAtTime(freq, start);
    filter.frequency.exponentialRampToValueAtTime(sweepTo, start + duration);
    source.connect(filter).connect(node).connect(this.output(at, echo, bus));
    source.start(start, rand(0, 1.5));
    source.stop(end);
  }

  /** A single gliding note. */
  tone({ at, type = 'sine', from, to = from, duration, gain = 0.3, attack = 0.005, delay = 0, echo = 0.3, bus }) {
    if (!this.ctx) return;
    const { node, start, end } = this.envelope({ gain, attack, duration, delay });
    const osc = new OscillatorNode(this.ctx, { type, frequency: from });
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    osc.connect(node).connect(this.output(at, echo, bus));
    osc.start(start);
    osc.stop(end);
  }

  /** Several rough, frequency-modulated voices that rise together and tear apart. */
  screech({ at, duration, gain, pitch }) {
    if (!this.ctx) return;
    const { ctx } = this;
    const { node, start, end } = this.envelope({ gain, attack: 0.03, duration, delay: 0 });
    const throat = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1500 * pitch, Q: 0.7 });
    throat.connect(node).connect(this.output(at, 0.6));
    for (const ratio of [1, 1.48, 2.17, 3.1]) {
      const base = 330 * pitch * ratio;
      const voice = new OscillatorNode(ctx, { type: 'sawtooth', frequency: base });
      voice.frequency.setValueAtTime(base, start);
      voice.frequency.exponentialRampToValueAtTime(base * 2.6, start + duration * 0.18);
      voice.frequency.exponentialRampToValueAtTime(base * rand(0.6, 0.9), start + duration);
      const rasp = new OscillatorNode(ctx, { type: 'square', frequency: rand(48, 95) });
      rasp.connect(new GainNode(ctx, { gain: base * 0.45 })).connect(voice.frequency);
      voice.connect(new GainNode(ctx, { gain: 0.3 })).connect(throat);
      for (const osc of [voice, rasp]) { osc.start(start); osc.stop(end); }
    }
    this.burst({ at, duration: duration * 0.9, freq: 2600 * pitch, sweepTo: 900, type: 'bandpass', q: 0.8, gain: gain * 0.6, attack: 0.02, echo: 0.6 });
  }

  // ---------------------------------------------------------------- continuous layers

  buildAmbience() {
    const { ctx } = this;
    // Map themes may tune the drone / draught so outdoors, warehouses and wards feel distinct.
    const profile = selectedMap.theme?.ambience ?? { drone: 41, draught: 260, gain: 0.045 };
    const base = profile.drone ?? 41;
    const drone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.max(90, base * 4) });
    for (const [type, frequency] of [['sawtooth', base], ['sawtooth', base * 1.056], ['triangle', base * 1.5]]) {
      this.oscillator(type, frequency).connect(drone);
    }
    drone.connect(new GainNode(ctx, { gain: profile.gain ?? 0.045 })).connect(this.ambience);

    // Air moving through the vents (or trees / ducts), rising and falling.
    const draught = new GainNode(ctx, { gain: 0.035 });
    this.oscillator('sine', 0.07).connect(new GainNode(ctx, { gain: 0.025 })).connect(draught.gain);
    this.noiseLoop().connect(new BiquadFilterNode(ctx, {
      type: 'bandpass', frequency: profile.draught ?? 260, Q: 1.4,
    })).connect(draught).connect(this.ambience);
  }

  /** A wet clicking rattle that follows the monster around. */
  buildMonsterVoice() {
    const { ctx } = this;
    this.voice = this.panner({ x: 0, z: 0 });
    // Occlusion muffler sits after the panner so walls duck clarity as well as level.
    this.voiceMuffler = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 14000, Q: 0.7 });
    this.voiceOcclusion = new GainNode(ctx, { gain: 1 });
    this.voice.connect(this.voiceMuffler).connect(this.voiceOcclusion);
    this.voiceOcclusion.connect(this.sfx);
    this.voiceOcclusion.connect(new GainNode(ctx, { gain: 0.35 })).connect(this.sfx.echo);
    this.voiceLevel = new GainNode(ctx, { gain: 0 });
    this.voiceLevel.connect(this.voice);

    const clicks = new GainNode(ctx, { gain: 0 });
    this.rattle = this.oscillator('sawtooth', 17);
    this.rattle.connect(new GainNode(ctx, { gain: 1.2 })).connect(clicks.gain);
    this.noiseLoop().connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 620, Q: 5 })).connect(clicks).connect(this.voiceLevel);
    const chest = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 210 });
    this.oscillator('sawtooth', 52).connect(chest);
    this.oscillator('sawtooth', 55.4).connect(chest);
    chest.connect(new GainNode(ctx, { gain: 0.35 })).connect(this.voiceLevel);
  }

  // ---------------------------------------------------------------- per frame

  /** `siren` is where the generator's alarm sounds from, once it is running. */
  update(dt, { camera, forward, monster, fear, siren }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const { listener } = this.ctx;
    this.ear = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    const ease = (param, value, time = 0.05) => param.setTargetAtTime(value, now, time);
    ease(listener.positionX, camera.position.x);
    ease(listener.positionY, camera.position.y);
    ease(listener.positionZ, camera.position.z);
    ease(listener.forwardX, forward.x);
    ease(listener.forwardY, forward.y);
    ease(listener.forwardZ, forward.z);

    const voiceAt = this.placeOf(monster);
    ease(this.voice.positionX, voiceAt.x);
    ease(this.voice.positionY, voiceAt.y);
    ease(this.voice.positionZ, voiceAt.z);
    const excited = ['alert', 'hunt', 'chase', 'stunned'].includes(monster.state);
    const listening = ['listen', 'peek'].includes(monster.state);
    this._voiceSource = monster;
    const voiceOcc = this.occlusionAt(monster);
    ease(this.voiceLevel.gain, monster.silent ? 0 : (excited ? 2.2 : listening ? 1.6 : 1) * this.reach(monster), 0.2);
    if (this.voiceMuffler) ease(this.voiceMuffler.frequency, occlusionLowpass(voiceOcc.transmission), 0.12);
    if (this.voiceOcclusion) ease(this.voiceOcclusion.gain, occlusionGain(voiceOcc.transmission), 0.12);
    ease(this.rattle.frequency, excited ? 31 : listening ? 9 : 17, 0.2);
    // Keep leftover string gain silent (chase music removed).
    if (this.strings) ease(this.strings.gain, 0, 0.4);

    if (this._hushRingIn != null) this._hushRingIn -= dt;

    this.heartIn -= dt;
    if (this.heartIn <= 0) {
      this.heartIn = 1.15 - fear * 0.72;
      if (fear > 0.12 && (this._hushAmount ?? 0) < 0.5) this.heartbeat(fear);
    }
    this.ambienceIn -= dt;
    if (this.ambienceIn <= 0) {
      this.ambienceIn = rand(9, 24);
      this.somethingFarAway(camera.position);
    }
    if (siren) {
      this.alarmIn -= dt;
      if (this.alarmIn <= 0) {
        this.alarmIn = 1.9;
        this.tone({ at: siren, type: 'square', from: 470, to: 350, duration: 0.95, gain: 0.5, attack: 0.02, echo: 0.8 });
      }
    }
  }

  heartbeat(fear) {
    // Triangles rather than sines: the overtones are what small speakers can actually play.
    this.tone({ type: 'triangle', from: 84, to: 44, duration: 0.17, gain: 0.2 + fear * 0.55, echo: 0 });
    this.tone({ type: 'triangle', from: 72, to: 38, duration: 0.2, gain: 0.15 + fear * 0.4, delay: 0.17, echo: 0 });
  }

  /** Pipes, doors and footsteps that aren't really there. */
  somethingFarAway(listener) {
    const angle = rand(0, Math.PI * 2);
    const at = { x: listener.x + Math.cos(angle) * 13, z: listener.z + Math.sin(angle) * 13 };
    const bus = this.ambience;
    const kind = Math.floor(rand(0, 4));
    if (kind === 0) {
      for (let i = 0; i < 3; i++) this.tone({ at, bus, type: 'triangle', from: rand(180, 420), duration: 0.5, gain: 0.8, delay: i * rand(0.2, 0.5), echo: 1.2 });
    } else if (kind === 1) {
      this.tone({ at, bus, type: 'sawtooth', from: 90, to: 260, duration: 1.5, gain: 0.35, attack: 0.4, echo: 1.2 });
    } else if (kind === 2) {
      this.burst({ at, bus, duration: 0.7, freq: 130, gain: 2.4, echo: 1.3 });
    } else {
      this.burst({ at, bus, duration: 1.7, freq: 1900, sweepTo: 700, type: 'bandpass', q: 6, gain: 1.1, attack: 0.6, echo: 1.2 });
    }
  }

  // ---------------------------------------------------------------- player

  /** Local footsteps stay in-head (you feel them); remotes pass `at` for distance falloff. */
  footstep(volume, at = null) {
    this.burst({ at, duration: 0.11, freq: rand(300, 440), gain: volume * 2.8, echo: 0.25 });
    this.burst({ at, duration: 0.05, freq: rand(1700, 2400), type: 'bandpass', gain: volume * 0.6, delay: 0.015, echo: 0.2 });
  }

  click() {
    this.burst({ duration: 0.03, freq: 2600, type: 'bandpass', q: 3, gain: 0.35 });
  }

  denied() {
    this.click();
    this.tone({ type: 'square', from: 110, duration: 0.09, gain: 0.05, delay: 0.03 });
  }

  /** `at` is for a teammate's; your own plays in your head. The same goes for the squeal and throws. */
  pickUp(at = null) {
    this.burst({ at, duration: 0.06, freq: 1500, type: 'bandpass', q: 2, gain: 0.45 });
    this.tone({ at, type: 'triangle', from: 520, to: 780, duration: 0.14, gain: 0.16, delay: 0.03 });
  }

  pickUpFuse() {
    this.pickUp();
    this.burst({ duration: 0.35, freq: 4200, type: 'highpass', gain: 0.22, delay: 0.05 });
    this.tone({ type: 'sawtooth', from: 118, duration: 0.45, gain: 0.12, delay: 0.05 });
  }

  /** The overloaded flashlight: a pop, then two notes of feedback grinding against each other. */
  squeal(at = null) {
    this.burst({ at, duration: 0.35, freq: 1400, sweepTo: 180, gain: 1.4, echo: 0.6 });
    this.tone({ at, type: 'square', from: 2350, to: 3900, duration: 0.8, gain: 0.14, attack: 0.02, echo: 0.7 });
    this.tone({ at, type: 'sawtooth', from: 2420, to: 3760, duration: 0.8, gain: 0.16, attack: 0.02, echo: 0.7 });
  }

  roomDoor(at, closed, forced = false) {
    if (forced) {
      this.burst({ at, duration: 0.4, freq: 900, sweepTo: 120, type: 'lowpass', gain: 3.2, echo: 0.8 });
      this.tone({ at, type: 'sawtooth', from: 180, to: 75, duration: 0.35, gain: 0.22, attack: 0.01 });
    } else if (closed) {
      this.tone({ at, type: 'sawtooth', from: 260, to: 170, duration: 0.3, gain: 0.07, attack: 0.05 });
      this.burst({ at, duration: 0.24, freq: 480, sweepTo: 160, type: 'bandpass', q: 2, gain: 2.2, delay: 0.3, echo: 0.6 });
    } else {
      this.tone({ at, type: 'sawtooth', from: 180, to: 310, duration: 0.38, gain: 0.09, attack: 0.06 });
      this.burst({ at, duration: 0.36, freq: 700, sweepTo: 1100, type: 'bandpass', q: 3, gain: 0.65, attack: 0.04, echo: 0.5 });
    }
  }

  lockerDoor(at) {
    this.tone({ at, type: 'sawtooth', from: 310, to: 520, duration: 0.3, gain: 0.16, attack: 0.05 });
    this.burst({ at, duration: 0.25, freq: 420, type: 'bandpass', q: 3, gain: 2.6, delay: 0.26, echo: 0.6 });
  }

  throwBottle(at = null) {
    this.burst({ at, duration: 0.22, freq: 700, sweepTo: 1500, type: 'bandpass', gain: 0.25, attack: 0.08 });
  }

  shatter(at) {
    this.burst({ at, duration: 0.35, freq: 2800, type: 'highpass', gain: 2, echo: 0.9 });
    for (let i = 0; i < 9; i++) this.tone({ at, from: rand(2200, 6400), duration: rand(0.08, 0.3), gain: 0.5, delay: rand(0, 0.28), echo: 0.8 });
  }

  installFuse(at) {
    this.burst({ at, duration: 0.2, freq: 300, gain: 1.6, echo: 0.8 });
    this.tone({ at, type: 'sawtooth', from: 60, to: 118, duration: 0.8, gain: 0.5, attack: 0.05, echo: 0.6 });
  }

  powerUp(at) {
    this.tone({ at, type: 'sawtooth', from: 28, to: 120, duration: 3.2, gain: 1.4, attack: 1.2, echo: 0.8 });
    for (let i = 0; i < 4; i++) this.burst({ at, duration: 0.5, freq: 200, gain: 2.2, delay: 0.8 + i * 0.45, echo: 1.2 });
  }

  // ---------------------------------------------------------------- monster

  monsterStep(at, weight) {
    // A heavy thud for good speakers, and a wet slap that carries on bad ones.
    this.burst({ at: { x: at.x, z: at.z }, duration: 0.24, freq: 190, gain: 6 * weight, echo: 0.6 });
    this.burst({ at: { x: at.x, z: at.z }, duration: 0.1, freq: 760, type: 'bandpass', gain: 3.8 * weight, delay: 0.03, echo: 0.6 });
  }

  growl({ x, z }) {
    this.screech({ at: { x, z }, duration: 1.1, gain: 2.4, pitch: 0.34 });
  }

  alert({ x, z }) {
    this.screech({ at: { x, z }, duration: 1, gain: 3, pitch: 0.95 });
  }

  hurt({ x, z }) {
    this.screech({ at: { x, z }, duration: 1.7, gain: 2.8, pitch: 1.35 });
  }

  /** Fades out everything that follows the monster, for when a run ends. */
  hush() {
    if (!this.ctx) return;
    for (const layer of [this.strings, this.voiceLevel]) layer.gain.setTargetAtTime(0, this.ctx.currentTime, 0.35);
  }

  /** The jump scare. Plays in your head, not in the room. */
  caught() {
    this.hush();
    this.screech({ duration: 1.5, gain: 1.3, pitch: 1.15 });
    this.screech({ duration: 1.3, gain: 0.8, pitch: 0.4 });
    this.tone({ from: 95, to: 24, duration: 1.4, gain: 1, echo: 0.2 });
  }

  escaped() {
    this.hush();
    for (const frequency of [130.8, 196, 293.7]) this.tone({ from: frequency, duration: 5, gain: 0.12, attack: 1.4, echo: 0.8 });
  }
}
