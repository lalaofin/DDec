/**
 * OPTIONAL, EXPERIMENTAL ON-DEVICE ACOUSTIC CUE
 *
 * What it is: a simple heuristic that notices a *sustained, harmonic,
 * engine-like* sound in the phone's microphone input. Many small rotor
 * aircraft produce such sounds, but so do motorbikes, cars, generators,
 * lawnmowers, fans, aircraft, appliances and music. It is NOT a drone
 * detector and is not validated against real-world data.
 *
 * What it is not (by design):
 *  - no confirmation: the output is only an unverified personal cue;
 *  - no direction, bearing, distance, speed, "approaching/leaving" trend or
 *    location estimate of any kind;
 *  - no multi-device fusion, no upload: nothing about detections is sent to
 *    the server automatically;
 *  - no audio retention: each buffer is reduced to a few scalar features in
 *    memory and discarded immediately.
 *
 * The UI must present a cue as "a sustained engine-like sound was noticed"
 * and point to shelter guidance and official instructions, never as an alert.
 */

export interface AcousticFrameFeatures {
  /** Overall level in dBFS (negative number). */
  levelDb: number;
  /** Estimated fundamental of the strongest harmonic series in Hz, or null. */
  f0: number | null;
  /** Ratio (dB) of energy at harmonics of f0 versus the band median. */
  harmonicity: number;
}

export interface AcousticPolicy {
  minF0: number;
  maxF0: number;
  harmonics: number;
  minHarmonicityDb: number;
  minLevelDb: number;
  /** Rolling window over which the sound must persist. */
  windowFrames: number;
  /** Fraction of frames in the window that must qualify. */
  minQualifyingFraction: number;
  /** Max relative spread of f0 across qualifying frames (stability). */
  maxF0Spread: number;
  /** After a cue, stay quiet for this many frames to avoid alarm fatigue. */
  cooldownFrames: number;
  /** Listening session stops automatically after this many frames. */
  maxSessionFrames: number;
}

/** Defaults assume ~10 frames per second. */
export const DEFAULT_ACOUSTIC_POLICY: AcousticPolicy = {
  minF0: 80,
  maxF0: 600,
  harmonics: 5,
  minHarmonicityDb: 12,
  minLevelDb: -55,
  windowFrames: 50, // ~5 s
  minQualifyingFraction: 0.7,
  maxF0Spread: 0.15,
  cooldownFrames: 1200, // ~2 min
  maxSessionFrames: 6000, // ~10 min
};

/* ---------- Spectrum helpers (pure TS, no native code) ---------- */

/** In-place iterative radix-2 FFT. `re` and `im` lengths must be a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/** Magnitude spectrum (linear) of a PCM frame using a Hann window. Uses the largest power-of-two prefix. */
export function magnitudeSpectrum(pcm: ArrayLike<number>): Float64Array {
  let n = 1;
  while (n * 2 <= pcm.length) n *= 2;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (pcm[i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  fft(re, im);
  const mag = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i]!, im[i]!) / n;
  return mag;
}

export function rmsDb(pcm: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < pcm.length; i++) s += (pcm[i] ?? 0) ** 2;
  const rms = Math.sqrt(s / Math.max(1, pcm.length));
  return rms > 0 ? 20 * Math.log10(rms) : -120;
}

/**
 * Finds the f0 in [minF0, maxF0] whose harmonic series carries the most
 * energy relative to the median of the analysis band.
 * `mag` is a linear magnitude spectrum; `binHz` is the bin width.
 */
export function harmonicFeatures(
  mag: ArrayLike<number>,
  binHz: number,
  levelDb: number,
  policy: AcousticPolicy = DEFAULT_ACOUSTIC_POLICY,
): AcousticFrameFeatures {
  const bandEnd = Math.min(mag.length - 1, Math.round((policy.maxF0 * (policy.harmonics + 1)) / binHz));
  const bandStart = Math.max(1, Math.round(policy.minF0 / 2 / binHz));
  const band: number[] = [];
  for (let i = bandStart; i <= bandEnd; i++) band.push(mag[i] ?? 0);
  band.sort((a, b) => a - b);
  const median = band[Math.floor(band.length / 2)] ?? 0;
  const bandMax = band[band.length - 1] ?? 0;
  if (median <= 1e-9 || bandMax <= 0) return { levelDb, f0: null, harmonicity: 0 };
  // A harmonic counts as present only if it is a clear peak above the noise floor
  // AND within 26 dB of the strongest component (rejects window leakage of a pure tone).
  const presenceThreshold = Math.max(median * 4, bandMax * 0.05);

  const peakAround = (hz: number) => {
    const c = Math.round(hz / binHz);
    let m = 0;
    for (let i = c - 1; i <= c + 1; i++) m = Math.max(m, mag[i] ?? 0);
    return m;
  };

  let best = { f0: null as number | null, score: 0 };
  const step = Math.max(binHz / 2, 2);
  for (let f = policy.minF0; f <= policy.maxF0; f += step) {
    let sum = 0;
    let present = 0;
    for (let h = 1; h <= policy.harmonics; h++) {
      const p = peakAround(f * h);
      sum += p;
      if (p > presenceThreshold) present += 1;
    }
    // Require several harmonics to be present, not a single tone.
    if (present < 3) continue;
    const score = sum / policy.harmonics;
    if (score > best.score) best = { f0: f, score };
  }
  const harmonicity = best.f0 ? 20 * Math.log10(best.score / median) : 0;
  return { levelDb, f0: best.f0, harmonicity };
}

export function featuresFromPcm(pcm: ArrayLike<number>, sampleRate: number, policy = DEFAULT_ACOUSTIC_POLICY) {
  const mag = magnitudeSpectrum(pcm);
  const binHz = sampleRate / (mag.length * 2);
  return harmonicFeatures(mag, binHz, rmsDb(pcm), policy);
}

/* ---------- Detector state machine ---------- */

export type AcousticState =
  | { kind: "listening" }
  | { kind: "cue" }
  | { kind: "cooldown" }
  | { kind: "session_ended" };

/**
 * Keeps only a rolling window of scalar features (no audio). Emits a "cue"
 * when a harmonic, engine-like sound persists for several seconds.
 * Deliberately exposes no level trend, direction or distance.
 */
export class AcousticCueDetector {
  private window: AcousticFrameFeatures[] = [];
  private frames = 0;
  private cooldownUntil = -1;

  constructor(private policy: AcousticPolicy = DEFAULT_ACOUSTIC_POLICY) {}

  push(features: AcousticFrameFeatures): AcousticState {
    this.frames += 1;
    if (this.frames > this.policy.maxSessionFrames) {
      this.window = [];
      return { kind: "session_ended" };
    }
    this.window.push(features);
    if (this.window.length > this.policy.windowFrames) this.window.shift();
    if (this.frames < this.cooldownUntil) return { kind: "cooldown" };
    if (this.window.length < this.policy.windowFrames) return { kind: "listening" };

    const qualifying = this.window.filter(
      (f) => f.f0 !== null && f.harmonicity >= this.policy.minHarmonicityDb && f.levelDb >= this.policy.minLevelDb,
    );
    if (qualifying.length / this.window.length < this.policy.minQualifyingFraction) return { kind: "listening" };
    const f0s = qualifying.map((f) => f.f0!).sort((a, b) => a - b);
    const med = f0s[Math.floor(f0s.length / 2)]!;
    const stable = f0s.filter((f) => Math.abs(f - med) / med <= this.policy.maxF0Spread).length / f0s.length >= 0.8;
    if (!stable) return { kind: "listening" };

    this.cooldownUntil = this.frames + this.policy.cooldownFrames;
    this.window = [];
    return { kind: "cue" };
  }

  reset() {
    this.window = [];
    this.frames = 0;
    this.cooldownUntil = -1;
  }
}

export const ACOUSTIC_CUE_TEXT = {
  title: "A sustained engine-like sound was noticed",
  body:
    "This is NOT a confirmation of anything. Engines, generators, vehicles, aircraft, appliances and wind can sound similar. " +
    "If you are worried, move to shelter and follow official instructions. Do not go outside to look.",
  limitations: [
    "Experimental and not validated: expect false alarms and missed sounds.",
    "Silence from this feature never means you are safe.",
    "It cannot tell what made a sound, where it is, how far, or where it is going.",
    "Works only while this screen is open. Listening stops automatically after 10 minutes.",
    "Audio is analysed on this device and immediately discarded. Nothing is recorded or uploaded.",
  ],
};
