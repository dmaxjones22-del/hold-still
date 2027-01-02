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
  /** Claws dragging along wall plaster / ductwork. */
  wallScrape(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.35, freq: 380, sweepTo: 160, type: 'bandpass', q: 2.2, gain: 2.8 * weight, attack: 0.05, echo: 0.7 });
    for (let i = 0; i < 3; i++) {
      audio.burst({ at: at(monster), duration: 0.05, freq: 2100, type: 'bandpass', q: 3, gain: 1.4 * weight, delay: i * 0.07, echo: 0.4 });
    }
  },
  /** Soft knuckle taps on the ceiling when it hangs above you. */
  ceilingTap(audio, monster, weight = 1) {
    for (let i = 0; i < 2; i++) {
      audio.burst({ at: at(monster), duration: 0.06, freq: 900, type: 'bandpass', q: 4, gain: 1.8 * weight, delay: i * 0.11, echo: 0.5 });
    }
    audio.tone({ at: at(monster), type: 'triangle', from: 220, to: 110, duration: 0.2, gain: 0.2 * weight, echo: 0.4 });
  },
  /** Body dropping from wall/ceiling onto the floor. */
  wallFall(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.28, freq: 180, sweepTo: 60, gain: 5.5 * weight, echo: 0.8 });
    audio.burst({ at: at(monster), duration: 0.1, freq: 1400, type: 'highpass', gain: 2.2 * weight, delay: 0.04, echo: 0.5 });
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
  gasHiss(audio, monster, weight = 1) {
    audio?.burst?.({ at: at(monster), duration: 0.55, freq: 1800, sweepTo: 700, type: 'bandpass', q: 0.8, gain: 0.55 * weight, echo: 0.4 });
  },
  snore(audio, monster, weight = 1) {
    audio?.tone?.({ at: at(monster), type: 'sawtooth', from: 90, to: 55, duration: 0.45, gain: 0.18 * weight, echo: 0.25 });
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
  hushRing(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 4200, to: 3800, duration: 0.6, gain: 0.08 * weight, echo: 0.9 });
    audio.burst({ at: at(monster), duration: 0.2, freq: 900, type: 'bandpass', q: 4, gain: 0.6 * weight, echo: 0.4 });
  },
  hushShatter(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.45, freq: 1600, sweepTo: 200, gain: 5 * weight, echo: 1 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 900, to: 80, duration: 0.5, gain: 0.5 * weight, echo: 0.8 });
  },
  shadowPeel(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 90, to: 40, duration: 0.7, gain: 0.3 * weight, echo: 0.7 });
  },
  shadowMerge(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 160, to: 60, duration: 0.9, gain: 0.28 * weight, echo: 0.6 });
  },
  puppetCall(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 420, to: 360, duration: 0.35, gain: 0.28 * weight, echo: 0.9 });
    audio.burst({ at: at(monster), duration: 0.08, freq: 900, type: 'bandpass', gain: 0.8 * weight, echo: 0.3 });
  },
  puppetSnap(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.2, freq: 700, sweepTo: 120, gain: 5 * weight, echo: 0.8 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 200, to: 60, duration: 0.4, gain: 0.4 * weight, echo: 0.6 });
  },
  puppetCut(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.15, freq: 2400, type: 'highpass', gain: 2.5 * weight, echo: 0.5 });
    audio.tone({ at: at(monster), type: 'triangle', from: 600, to: 200, duration: 0.5, gain: 0.3 * weight, echo: 0.7 });
  },
  taxidermistBuzz(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.35, freq: 120, type: 'bandpass', q: 2, gain: 2.2 * weight, echo: 0.4 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 90, to: 70, duration: 0.4, gain: 0.18 * weight, echo: 0.3 });
  },
  taxidermistScrape(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.25, freq: 400, sweepTo: 180, gain: 3 * weight, echo: 0.6 });
  },
  grinnerGlint(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 1800, to: 2400, duration: 0.12, gain: 0.22 * weight, echo: 0.3 });
    audio.burst({ at: at(monster), duration: 0.06, freq: 3200, type: 'bandpass', q: 6, gain: 1.4 * weight, echo: 0.2 });
  },
  swarmBuzz(audio, monster, weight = 1) {
    for (let i = 0; i < 5; i++) audio.burst({ at: at(monster), duration: 0.04, freq: 1800 + i * 80, type: 'bandpass', gain: 1.2 * weight, delay: i * 0.04, echo: 0.2 });
  },
  swarmBurn(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.4, freq: 600, sweepTo: 200, gain: 4 * weight, echo: 0.7 });
  },
  wraithRise(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 1.3, freq: 300, sweepTo: 1500, type: 'bandpass', q: 2.5, gain: 2.4 * weight, attack: 0.7, echo: 0.9 });
    audio.tone({ at: at(monster), type: 'sine', from: 140, to: 420, duration: 1.3, gain: 0.3 * weight, attack: 0.6, echo: 0.9 });
  },
  wraithFly(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 1.1, freq: 1600, sweepTo: 500, type: 'bandpass', q: 1.2, gain: 3.6 * weight, attack: 0.05, echo: 0.8 });
    audio.tone({ at: at(monster), type: 'triangle', from: 760, to: 240, duration: 0.9, gain: 0.4 * weight, echo: 0.9 });
  },
  wraithLunge(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.45, freq: 2200, sweepTo: 260, gain: 4 * weight, echo: 0.8 });
  },
  wraithRecoil(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.5, freq: 4200, type: 'highpass', gain: 1.6 * weight, echo: 0.5 });
    audio.tone({ at: at(monster), type: 'sine', from: 620, to: 180, duration: 0.6, gain: 0.35 * weight, echo: 0.8 });
  },
  mournerSniff(audio, monster, weight = 1) {
    for (let i = 0; i < 4; i++) {
      audio.burst({ at: at(monster), duration: 0.2, freq: 700, sweepTo: 1300, type: 'bandpass', q: 2.4, gain: 1.8 * weight, attack: 0.09, delay: i * 0.28, echo: 0.3 });
    }
  },
  mournerSob(audio, monster, weight = 1) {
    for (let i = 0; i < 3; i++) {
      audio.tone({ at: at(monster), type: 'triangle', from: 420 - i * 40, to: 300 - i * 40, duration: 0.32, gain: 0.3 * weight, attack: 0.08, delay: i * 0.36, echo: 0.8 });
    }
  },
  iceCreak(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 240, to: 130, duration: 0.7, gain: 0.14 * weight, echo: 0.7 });
    for (let i = 0; i < 4; i++) audio.burst({ at: at(monster), duration: 0.04, freq: rand(2600, 4200), type: 'bandpass', q: 6, gain: 1.5 * weight, delay: rand(0, 0.7), echo: 0.5 });
  },
  chainSettle(audio, monster, weight = 1) {
    for (let i = 0; i < 4; i++) audio.burst({ at: at(monster), duration: 0.05, freq: 2300 + i * 240, type: 'bandpass', q: 7, gain: 1.6 * weight, delay: i * 0.08, echo: 0.5 });
  },
  chainPull(audio, monster, weight = 1) {
    for (let i = 0; i < 9; i++) audio.burst({ at: at(monster), duration: 0.05, freq: rand(1900, 3400), type: 'bandpass', q: 6, gain: 2.4 * weight, delay: i * 0.045, echo: 0.5 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 90, to: 150, duration: 0.5, gain: 0.4 * weight, echo: 0.6 });
  },
  interrogate(audio, monster, weight = 1) {
    for (let i = 0; i < 6; i++) audio.tone({ at: at(monster), type: 'sawtooth', from: rand(95, 130), to: 80, duration: 0.3, gain: 0.35 * weight, attack: 0.05, delay: i * 0.55, echo: 0.6 });
  },
  /** Loud sting for the teammate the Inquisitor just learned about: chain rattle, then a shouted question. */
  inquisitorReveal(audio, monster, weight = 1) {
    for (let i = 0; i < 10; i++) audio.burst({ at: at(monster), duration: 0.05, freq: 2100 + i * 180, type: 'bandpass', q: 7, gain: 3.2 * weight, delay: i * 0.04, echo: 0.7 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 180, to: 90, duration: 0.55, gain: 0.85 * weight, attack: 0.02, echo: 0.9 });
    audio.burst({ duration: 0.35, freq: 700, sweepTo: 240, type: 'bandpass', q: 1.4, gain: 2.4 * weight, attack: 0.02, echo: 0.8 });
  },
  sleeperWake(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 1.6, freq: 260, sweepTo: 900, type: 'bandpass', q: 1.4, gain: 4 * weight, attack: 0.9, echo: 0.9 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 55, to: 160, duration: 1.7, gain: 0.7 * weight, attack: 0.6, echo: 1 });
  },
  rotSizzle(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.8, freq: 3600, sweepTo: 1800, type: 'highpass', gain: 1.4 * weight, attack: 0.03, echo: 0.3 });
  },
  /** Two of the same muffled words, one after the other. */
  callerVoice(audio, monster, weight = 1) {
    for (const start of [0, 0.95]) {
      [230, 270, 205].forEach((note, i) => {
        audio.tone({ at: at(monster), type: 'triangle', from: note, to: note * 0.86, duration: 0.2, gain: 0.45 * weight, attack: 0.04, delay: start + i * 0.22, echo: 0.8 });
        audio.burst({ at: at(monster), duration: 0.16, freq: 900 + i * 260, type: 'bandpass', q: 4, gain: 1.3 * weight, attack: 0.04, delay: start + i * 0.22, echo: 0.6 });
      });
    }
  },
  callerUnhinge(audio, monster, weight = 1) {
    for (let i = 0; i < 5; i++) audio.burst({ at: at(monster), duration: 0.05, freq: 1100 - i * 120, type: 'bandpass', q: 3, gain: 2.8 * weight, delay: i * 0.06, echo: 0.4 });
    audio.tone({ at: at(monster), type: 'sawtooth', from: 240, to: 620, duration: 0.9, gain: 0.55 * weight, attack: 0.25, echo: 0.9 });
  },
  callerHangUp(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'square', from: 420, to: 60, duration: 0.35, gain: 0.35 * weight, echo: 0.5 });
  },
  glassStep(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 1500, to: 900, duration: 0.7, gain: 0.25 * weight, attack: 0.15, echo: 0.8 });
    audio.burst({ at: at(monster), duration: 0.5, freq: 3000, sweepTo: 1200, type: 'bandpass', q: 3, gain: 1.8 * weight, attack: 0.2, echo: 0.6 });
  },
  glassCrack(audio, monster, weight = 1) {
    for (let i = 0; i < 3; i++) audio.burst({ at: at(monster), duration: 0.05, freq: 4200 - i * 700, type: 'bandpass', q: 4, gain: 3 * weight, delay: i * 0.06, echo: 0.6 });
  },
  fakeVanish(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 900, to: 1900, duration: 0.3, gain: 0.2 * weight, echo: 0.7 });
  },
  fakeScream(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 1300, to: 700, duration: 0.8, gain: 0.7 * weight, echo: 1 });
    audio.burst({ at: at(monster), duration: 0.5, freq: 2400, sweepTo: 900, gain: 3.5 * weight, echo: 0.8 });
  },
  illusionReach(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 300, to: 780, duration: 0.65, gain: 0.35 * weight, attack: 0.3, echo: 0.8 });
  },
  wendigoGrow(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 60, to: 40, duration: 0.8, gain: 0.5 * weight, echo: 0.7 });
  },
  wendigoClimb(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.4, freq: 240, sweepTo: 90, type: 'lowpass', gain: 3 * weight, echo: 0.6 });
  },
  wendigoDrop(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.35, freq: 120, sweepTo: 40, gain: 6 * weight, echo: 0.7 });
  },
  shuckMark(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 110, to: 70, duration: 0.4, gain: 0.35 * weight, echo: 0.5 });
  },
  gashaChatter(audio, monster, weight = 1) {
    for (let i = 0; i < 4; i++) audio.burst({ at: at(monster), duration: 0.04, freq: 1600 + i * 40, type: 'bandpass', q: 5, gain: 2 * weight, delay: i * 0.05, echo: 0.25 });
  },
  gashaReach(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.5, freq: 180, sweepTo: 70, gain: 4 * weight, echo: 0.8 });
  },
  lloronaWeep(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 340, to: 220, duration: 0.7, gain: 0.28 * weight, echo: 0.8 });
  },
  lloronaWail(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 480, to: 200, duration: 1.1, gain: 0.55 * weight, echo: 0.9 });
  },
  kuchisakeAsk(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 280, to: 240, duration: 0.35, gain: 0.3 * weight, echo: 0.5 });
  },
  kuchisakeReveal(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.3, freq: 900, sweepTo: 300, gain: 4 * weight, echo: 0.6 });
  },
  kuchisakeAdmire(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 520, to: 400, duration: 0.6, gain: 0.25 * weight, echo: 0.6 });
  },
  domovoiSalt(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.2, freq: 3200, type: 'highpass', gain: 1.2 * weight, echo: 0.3 });
  },
  domovoiGrow(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 80, to: 50, duration: 1, gain: 0.45 * weight, echo: 0.7 });
  },
  domovoiStir(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.12, freq: 200, type: 'lowpass', gain: 1.6 * weight, echo: 0.4 });
  },
  ghostDrain(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sine', from: 90, to: 50, duration: 0.8, gain: 0.3 * weight, echo: 0.7 });
  },
  ghostCalm(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 400, to: 260, duration: 0.7, gain: 0.22 * weight, echo: 0.6 });
  },
  bansheeWail(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'sawtooth', from: 720, to: 380, duration: 1.2, gain: 0.5 * weight, echo: 1 });
  },
  bansheePoint(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.15, freq: 1400, type: 'bandpass', gain: 2.4 * weight, echo: 0.5 });
  },
  bansheeWrap(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.4, freq: 500, sweepTo: 180, type: 'lowpass', gain: 2 * weight, echo: 0.5 });
  },
  krasueDart(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.12, freq: 1100, sweepTo: 400, gain: 2.2 * weight, echo: 0.4 });
  },
  krasueSalt(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.3, freq: 2800, type: 'highpass', gain: 1.5 * weight, echo: 0.4 });
  },
  jorogumoRise(audio, monster, weight = 1) {
    audio.tone({ at: at(monster), type: 'triangle', from: 140, to: 90, duration: 0.8, gain: 0.4 * weight, echo: 0.6 });
  },
  jorogumoBurn(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.9, freq: 900, sweepTo: 200, type: 'bandpass', gain: 3 * weight, echo: 0.5 });
  },
  kappaLunge(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.25, freq: 400, sweepTo: 120, gain: 4 * weight, echo: 0.5 });
  },
  kappaSpill(audio, monster, weight = 1) {
    audio.burst({ at: at(monster), duration: 0.4, freq: 1200, sweepTo: 400, type: 'bandpass', gain: 2.5 * weight, echo: 0.6 });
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
  'wallScrape', 'ceilingTap', 'wallFall',
  'mimicWhisper', 'rotDrip', 'rotCreak', 'hungerPulse', 'tallyInhale', 'tallyGasp',
  'hostessHum', 'mothFlutter', 'echoGlitch', 'collectorClick',
  'lullabyTune', 'lullabyWind', 'gasHiss', 'snore', 'tenantJingle', 'tenantLock', 'facelessShriek', 'banishSting',
  'hushRing', 'hushShatter', 'shadowPeel', 'shadowMerge',
  'puppetCall', 'puppetSnap', 'puppetCut',
  'taxidermistBuzz', 'taxidermistScrape', 'grinnerGlint',
  'swarmBuzz', 'swarmBurn',
  'wraithRise', 'wraithFly', 'wraithLunge', 'wraithRecoil', 'mournerSniff', 'mournerSob', 'iceCreak',
  'chainSettle', 'chainPull', 'interrogate', 'inquisitorReveal', 'sleeperWake', 'rotSizzle',
  'callerVoice', 'callerUnhinge', 'callerHangUp', 'glassStep', 'glassCrack', 'fakeVanish', 'fakeScream', 'illusionReach',
  'wendigoGrow', 'wendigoClimb', 'wendigoDrop', 'shuckMark', 'gashaChatter', 'gashaReach',
  'lloronaWeep', 'lloronaWail', 'kuchisakeAsk', 'kuchisakeReveal', 'kuchisakeAdmire',
  'domovoiSalt', 'domovoiGrow', 'domovoiStir', 'ghostDrain', 'ghostCalm',
  'bansheeWail', 'bansheePoint', 'bansheeWrap', 'krasueDart', 'krasueSalt',
  'jorogumoRise', 'jorogumoBurn', 'kappaLunge', 'kappaSpill',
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
