// Procedural cues for the new monsters, built from the same WebAudio blocks as audio.js (burst, tone, panner).
// Nothing plays until the audio engine has been started by a click, exactly like the rest of the game.

const rand = (min, max) => min + Math.random() * (max - min);

const at = (monster) => ({ x: monster.x, z: monster.z });

export const Sounds = {
  // ---- The Still One: stone grinding on concrete, only while it moves.
  stoneScrape(audio, monster, weight = 0.6) {
    audio.burst({ at: at(monster), duration: 0.55, freq: 320, sweepTo: 140, type: 'bandpass', q: 2.5, gain: 3.2 * weight, attack: 0.08, echo: 0.7 });
    audio.burst({ at: at(monster), duration: 0.18, freq: 120, gain: 4 * weight, echo: 0.5 });
  },
  /** A sharp crack of stone as it stops dead the moment you look at it. */
  stoneLock(audio, monster) {
    audio.burst({ at: at(monster), duration: 0.12, freq: 1800, type: 'bandpass', q: 1.5, gain: 3.5, echo: 0.6 });
    audio.tone({ at: at(monster), type: 'triangle', from: 180, to: 70, duration: 0.3, gain: 0.5, echo: 0.5 });
  },

  // ---- The Hollow: wet sniffing and a clicking throat.
  sniff(audio, monster) {
    for (let i = 0; i < 3; i++) {
      audio.burst({ at: at(monster), duration: 0.16, freq: 900, sweepTo: 1800, type: 'bandpass', q: 3, gain: 1.6, attack: 0.06, delay: i * 0.19, echo: 0.3 });
    }
  },
  hollowCall(audio, monster, pitch = 1) {
    for (let i = 0; i < 5; i++) {
      audio.tone({ at: at(monster), type: 'square', from: 1400 * pitch * rand(0.9, 1.1), to: 700 * pitch, duration: 0.05, gain: 0.35, delay: i * 0.07, echo: 0.6 });
    }
    audio.tone({ at: at(monster), type: 'sawtooth', from: 70 * pitch, to: 45 * pitch, duration: 0.9, gain: 0.6, attack: 0.1, echo: 0.7 });
  },
  hollowStep(audio, monster, weight) {
    audio.burst({ at: at(monster), duration: 0.12, freq: 500, type: 'bandpass', q: 1.2, gain: 3.2 * weight, echo: 0.5 });
    audio.burst({ at: at(monster), duration: 0.08, freq: 2400, type: 'highpass', gain: 1.2 * weight, delay: 0.04, echo: 0.4 });
  },

  // ---- The Crawler: skittering claws and rattling sheet metal in the vents.
  ventRattle(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.7, freq: 420, sweepTo: 260, type: 'bandpass', q: 4, gain: 2.6 * weight, attack: 0.1, echo: 0.9 });
    for (let i = 0; i < 4; i++) audio.burst({ at: at(monster), duration: 0.05, freq: 1500, type: 'bandpass', q: 3, gain: 1.8 * weight, delay: rand(0, 0.6), echo: 0.6 });
  },
  skitter(audio, monster, weight = 0.6) {
    for (let i = 0; i < 3; i++) audio.burst({ at: at(monster), duration: 0.04, freq: 2600, type: 'bandpass', q: 2, gain: 1.6 * weight, delay: i * 0.05, echo: 0.3 });
  },
  grateBurst(audio, monster) {
    audio.burst({ at: at(monster), duration: 0.35, freq: 700, sweepTo: 200, gain: 5, echo: 1 });
    audio.tone({ at: at(monster), type: 'square', from: 220, to: 90, duration: 0.5, gain: 0.4, echo: 0.9 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 900, to: 300, duration: 0.8, gain: 0.35, attack: 0.05, echo: 0.8 });
  },

  mimicWhisper(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 180, to: 90, duration: 0.5, gain: 0.25 * weight, echo: 0.7 });
    audio.burst({ at: at(monster), duration: 0.2, freq: 900, type: 'bandpass', q: 4, gain: 1.2 * weight, echo: 0.5 });
  },
  rotDrip(audio, monster, weight = 1) {
    for (let i = 0; i < 3; i++) audio.burst({ at: at(monster), duration: 0.08, freq: 600, sweepTo: 200, gain: 1.4 * weight, delay: i * 0.22, echo: 0.4 });
  },
  rotCreak(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 90, to: 50, duration: 0.7, gain: 0.35 * weight, echo: 0.8 });
  },
  hungerPulse(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.35, freq: 80, sweepTo: 40, gain: 3 * weight, echo: 0.6 });
  },
  tallyInhale(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.35, freq: 500, sweepTo: 900, type: 'bandpass', q: 2, gain: 1.5 * weight, attack: 0.1, echo: 0.3 });
  },
  tallyGasp(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.25, freq: 1400, sweepTo: 400, gain: 4 * weight, echo: 0.7 });
  },
  hostessHum(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 110, to: 100, duration: 1.2, gain: 0.3 * weight, echo: 0.9 });
  },
  mothFlutter(audio, monster, weight = 1) {
    for (let i = 0; i < 5; i++) audio.burst({ at: at(monster), duration: 0.04, freq: 2200, type: 'bandpass', gain: 1.2 * weight, delay: i * 0.05, echo: 0.2 });
  },
  echoGlitch(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'square', from: 400, to: 80, duration: 0.2, gain: 0.35 * weight, echo: 0.5 });
    audio.burst({ at: at(monster), duration: 0.1, freq: 3000, type: 'highpass', gain: 2 * weight, echo: 0.4 });
  },
  collectorClick(audio, monster, weight = 1) {
    for (let i = 0; i < 4; i++) audio.burst({ at: at(monster), duration: 0.03, freq: 1800, type: 'bandpass', gain: 1.8 * weight, delay: i * 0.07, echo: 0.3 });
  },
  lullabyTune(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 660, to: 440, duration: 0.7, gain: 0.35 * weight, echo: 0.8 });
  },
  lullabyWind(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.15, freq: 400, type: 'bandpass', gain: 1.2 * weight, echo: 0.3 });
  },
  tenantJingle(audio, monster, weight = 1) {
    for (let i = 0; i < 3; i++) audio.tone({ at: at(monster), type: 'triangle', from: 1200 + i * 200, to: 900, duration: 0.08, gain: 0.2 * weight, delay: i * 0.05, echo: 0.4 });
  },
  tenantLock(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.12, freq: 500, gain: 3 * weight, echo: 0.5 });
  },
  facelessShriek(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 900, to: 200, duration: 0.9, gain: 0.7 * weight, echo: 1 });
    audio.burst({ at: at(monster), duration: 0.4, freq: 1600, sweepTo: 200, gain: 4 * weight, echo: 0.9 });
  },
  patientScratch(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.2, freq: 400, sweepTo: 180, gain: 2.2 * weight, echo: 0.5 });
  },
  undertowWash(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.5, freq: 200, sweepTo: 80, type: 'lowpass', gain: 2.5 * weight, echo: 0.8 });
  },
  undertowDrain(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 120, to: 40, duration: 0.9, gain: 0.4 * weight, echo: 0.7 });
  },
  undertowZap(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.3, freq: 2800, sweepTo: 400, gain: 5 * weight, echo: 0.9 });
  },
  weeperSob(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 480, to: 320, duration: 0.55, gain: 0.3 * weight, echo: 1 });
  },
  weeperQuiet(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 360, to: 180, duration: 0.7, gain: 0.25 * weight, echo: 0.6 });
  },
  swarmBuzz(audio, monster, weight = 1) {
    for (let i = 0; i < 5; i++) audio.burst({ at: at(monster), duration: 0.04, freq: 1800 + i * 80, type: 'bandpass', gain: 1.2 * weight, delay: i * 0.04, echo: 0.2 });
  },
  swarmBurn(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.4, freq: 600, sweepTo: 200, gain: 4 * weight, echo: 0.7 });
  },
  /** Quiet win sting when a wildcard is banished. */
  banishSting(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 520, to: 260, duration: 0.35, gain: 0.35 * weight, echo: 0.6 });
    audio.tone({ at: at(monster), type: 'triangle', from: 780, to: 390, duration: 0.45, gain: 0.22 * weight, delay: 0.08, echo: 0.7 });
    audio.burst({ at: at(monster), duration: 0.12, freq: 1400, type: 'bandpass', q: 2, gain: 1.4 * weight, echo: 0.4 });
  },
};

/** What a monster lets out when it notices, loses or suffers something. Its footsteps are not in here. */
const CRIES = {
  alert: (monster) => monster.audio.alert(monster),
  growl: (monster) => monster.audio.growl(monster),
  hurt: (monster) => monster.audio.hurt(monster),
};
for (const kind of [
  'sniff', 'hollowCall', 'stoneLock', 'ventRattle', 'grateBurst',
  'mimicWhisper', 'rotDrip', 'rotCreak', 'hungerPulse', 'tallyInhale', 'tallyGasp',
  'hostessHum', 'mothFlutter', 'echoGlitch', 'collectorClick',
  'lullabyTune', 'lullabyWind', 'tenantJingle', 'tenantLock', 'facelessShriek', 'banishSting',
  'patientScratch', 'undertowWash', 'undertowDrain', 'undertowZap',
  'weeperSob', 'weeperQuiet', 'swarmBuzz', 'swarmBurn',
]) {
  CRIES[kind] = (monster, strength) => Sounds[kind](monster.audio, monster, strength);
}

export const isCry = (kind) => typeof kind === 'string' && Object.hasOwn(CRIES, kind);

export function playCry(monster, kind, strength) {
  CRIES[kind](monster, strength);
}

/** For a monster's own code: makes the sound, and lets a co-op host pass it on. Guests don't run that code. */
export function cry(monster, kind, strength) {
  playCry(monster, kind, strength);
  monster.onCry?.(kind, strength);
}
