// Optional microphone loudness → in-game noise. Audio never leaves this machine:
// co-op only reports a 0..1 level. Proximity voice can reuse MicMonitor.stream later.

export const MIC_MAX_RADIUS = 42;
export const MIC_MIN_RADIUS = 10;
export const MIC_REPORT_MS = 120;

/** Sensitivity 0..100. Higher hears quieter speech. Default 55 sits above room tone. */
export function micThreshold(sensitivity = 55) {
  const s = Math.min(100, Math.max(0, Number(sensitivity) || 0));
  return 0.22 - (s / 100) * 0.16;
}

export function rmsLevel(samples) {
  if (!samples?.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * 3.2);
}

/** Metres of loudness, or 0 when the mic is below the threshold. */
export function micNoiseRadius(level, sensitivity = 55) {
  const loud = Math.min(1, Math.max(0, Number(level) || 0));
  const gate = micThreshold(sensitivity);
  if (loud < gate) return 0;
  const t = (loud - gate) / Math.max(0.05, 1 - gate);
  return MIC_MIN_RADIUS + t * (MIC_MAX_RADIUS - MIC_MIN_RADIUS);
}

/**
 * Holds the local mic graph. `voice` is reserved so proximity chat can attach later
 * without opening a second capture or sending samples through the current noise path.
 */
export class MicMonitor {
  constructor() {
    this.enabled = false;
    this.level = 0;
    this.stream = null;
    this.voice = { enabled: false, peers: new Map() };
    this._ctx = null;
    this._analyser = null;
    this._source = null;
    this._buf = null;
    this._wanted = false;
  }

  async setEnabled(on) {
    this._wanted = !!on;
    if (!on) {
      this.stop();
      return false;
    }
    return this.start();
  }

  async start() {
    if (this.enabled && this.stream) return true;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
        video: false,
      });
    } catch {
      this.stop();
      return false;
    }
    if (!this._wanted) {
      this.stop();
      return false;
    }
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) {
      this.stop();
      return false;
    }
    this._ctx = this._ctx ?? new Ctx();
    if (this._ctx.state === 'suspended') await this._ctx.resume().catch(() => {});
    this._source = this._ctx.createMediaStreamSource(this.stream);
    this._analyser = this._ctx.createAnalyser();
    this._analyser.fftSize = 1024;
    this._source.connect(this._analyser);
    this._buf = new Float32Array(this._analyser.fftSize);
    this.enabled = true;
    return true;
  }

  stop() {
    this.enabled = false;
    this.level = 0;
    try { this._source?.disconnect(); } catch { /* already closed */ }
    this._source = null;
    this._analyser = null;
    this._buf = null;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
  }

  sample() {
    if (!this.enabled || !this._analyser || !this._buf) {
      this.level = 0;
      return 0;
    }
    this._analyser.getFloatTimeDomainData(this._buf);
    this.level = rmsLevel(this._buf);
    return this.level;
  }
}

/** Payload a co-op client may send: a loudness number, never samples. */
export function micReport(level) {
  const n = Number(level);
  if (!Number.isFinite(n)) return null;
  return { level: Math.min(1, Math.max(0, n)) };
}
