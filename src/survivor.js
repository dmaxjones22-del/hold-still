// Survivor mission audio (Bring Them Out). Visuals use rigged survivor GLBs.
const rand = (min, max) => min + Math.random() * (max - min);

const earPos = (pos) => ({ x: pos.x, y: 1.35, z: pos.z });

export const SurvivorSounds = {
  whimper(audio, pos) {
    const at = earPos(pos);
    const pitch = rand(0.92, 1.08);
    audio.burst({ at, duration: 0.18, freq: 1100 * pitch, sweepTo: 1500 * pitch, type: 'bandpass', q: 4, gain: 0.65, attack: 0.06, echo: 0.45 });
    audio.tone({ at, type: 'triangle', from: 430 * pitch, to: 300 * pitch, duration: 0.42, gain: 0.11, attack: 0.07, delay: 0.18, echo: 0.55 });
    audio.tone({ at, type: 'sine', from: 860 * pitch, to: 580 * pitch, duration: 0.36, gain: 0.045, attack: 0.08, delay: 0.19, echo: 0.5 });
    audio.burst({ at, duration: 0.35, freq: 950 * pitch, sweepTo: 650 * pitch, type: 'bandpass', q: 5, gain: 0.45, attack: 0.06, delay: 0.18, echo: 0.45 });
  },

  hushedPlea(audio, pos) {
    const at = earPos(pos);
    const pitch = rand(0.94, 1.06);
    audio.burst({ at, duration: 0.11, freq: 1450 * pitch, sweepTo: 950 * pitch, type: 'bandpass', q: 3.5, gain: 0.7, attack: 0.02, echo: 0.4 });
    audio.tone({ at, type: 'triangle', from: 350 * pitch, to: 265 * pitch, duration: 0.34, gain: 0.1, attack: 0.04, delay: 0.05, echo: 0.5 });
    audio.burst({ at, duration: 0.24, freq: 1200 * pitch, sweepTo: 820 * pitch, type: 'bandpass', q: 5, gain: 0.5, attack: 0.03, delay: 0.07, echo: 0.45 });
    audio.burst({ at, duration: 0.22, freq: 1900, sweepTo: 1100, type: 'bandpass', q: 3, gain: 0.35, attack: 0.04, delay: 0.34, echo: 0.35 });
  },

  raggedBreath(audio, pos) {
    const at = earPos(pos);
    audio.burst({ at, duration: 0.16, freq: 820, sweepTo: 1250, type: 'bandpass', q: 3.5, gain: 0.55, attack: 0.05, echo: 0.3 });
    audio.burst({ at, duration: 0.24, freq: 1050, sweepTo: 620, type: 'bandpass', q: 3, gain: 0.48, attack: 0.04, delay: 0.2, echo: 0.3 });
  },

  limpStep(audio, pos, running = false, drag = false) {
    const at = { x: pos.x, y: 0.1, z: pos.z };
    const weight = running ? 1.1 : 0.7;
    if (drag) {
      audio.burst({ at, duration: 0.14, freq: 950, sweepTo: 520, type: 'bandpass', q: 2, gain: 0.75 * weight, attack: 0.02, echo: 0.25 });
    } else {
      audio.burst({ at, duration: 0.08, freq: 280, sweepTo: 140, type: 'lowpass', gain: 0.9 * weight, echo: 0.2 });
      audio.burst({ at, duration: 0.06, freq: 1400, type: 'bandpass', q: 2, gain: 0.4 * weight, delay: 0.02, echo: 0.2 });
    }
  },
};