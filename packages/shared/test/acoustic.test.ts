import { describe, expect, it } from "vitest";
import { AcousticCueDetector, DEFAULT_ACOUSTIC_POLICY, featuresFromPcm, fft } from "../src";

const SR = 16000;
const N = 1600;

function harmonicFrame(f0: number, frame: number, amp = 0.2): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = (frame * N + i) / SR;
    let v = 0;
    for (let h = 1; h <= 6; h++) v += (amp / h) * Math.sin(2 * Math.PI * f0 * h * t);
    out[i] = v;
  }
  return out;
}
let seed = 1;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
function noiseFrame(amp = 0.1): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) out[i] = rand() * amp;
  return out;
}
function toneFrame(f: number, frame: number): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) out[i] = 0.3 * Math.sin((2 * Math.PI * f * (frame * N + i)) / SR);
  return out;
}

function run(frames: (i: number) => Float32Array, count: number) {
  const d = new AcousticCueDetector();
  const states: string[] = [];
  for (let i = 0; i < count; i++) states.push(d.push(featuresFromPcm(frames(i), SR)).kind);
  return states;
}

describe("acoustic cue (experimental heuristic)", () => {
  it("fft finds a pure bin", () => {
    const n = 64;
    const re = new Float64Array(n).map((_, i) => Math.cos((2 * Math.PI * 4 * i) / n));
    const im = new Float64Array(n);
    fft(re, im);
    const mags = Array.from(re, (r, i) => Math.hypot(r, im[i]!));
    expect(mags.indexOf(Math.max(...mags.slice(0, n / 2)))).toBe(4);
  });

  it("gives a cue for a sustained harmonic engine-like sound after several seconds", () => {
    const states = run((i) => harmonicFrame(180, i), 60);
    expect(states.slice(0, DEFAULT_ACOUSTIC_POLICY.windowFrames - 1).every((s) => s === "listening")).toBe(true);
    expect(states).toContain("cue");
  });

  it("still cues with background noise and at a web sample rate (48 kHz, 4096 samples)", () => {
    const mixed = run((i) => {
      const h = harmonicFrame(300, i);
      const n = noiseFrame(0.03);
      return h.map((v, k) => v + n[k]!);
    }, 60);
    expect(mixed).toContain("cue");
    const d = new AcousticCueDetector();
    const states: string[] = [];
    for (let fr = 0; fr < 60; fr++) {
      const buf = new Float32Array(4096);
      for (let i = 0; i < 4096; i++) {
        const t = (fr * 4800 + i) / 48000;
        for (let h = 1; h <= 6; h++) buf[i]! += (0.2 / h) * Math.sin(2 * Math.PI * 220 * h * t);
      }
      states.push(d.push(featuresFromPcm(buf, 48000)).kind);
    }
    expect(states).toContain("cue");
  });

  it("does not cue on broadband noise, a single pure tone, or silence", () => {
    expect(run(() => noiseFrame(), 80)).not.toContain("cue");
    expect(run((i) => toneFrame(440, i), 80)).not.toContain("cue");
    expect(run(() => new Float32Array(N), 80)).not.toContain("cue");
  });

  it("does not cue on a brief harmonic burst", () => {
    expect(run((i) => (i < 20 ? harmonicFrame(180, i) : noiseFrame()), 80)).not.toContain("cue");
  });

  it("enters cooldown after a cue to avoid repeated alarms", () => {
    const states = run((i) => harmonicFrame(180, i), 200);
    expect(states.filter((s) => s === "cue").length).toBe(1);
    expect(states.at(-1)).toBe("cooldown");
  });

  it("ends the session automatically", () => {
    const d = new AcousticCueDetector({ ...DEFAULT_ACOUSTIC_POLICY, maxSessionFrames: 5 });
    const f = featuresFromPcm(noiseFrame(), SR);
    let last = "";
    for (let i = 0; i < 6; i++) last = d.push(f).kind;
    expect(last).toBe("session_ended");
  });

  it("exposes no direction, distance or level trend", () => {
    const d = new AcousticCueDetector();
    const out = d.push(featuresFromPcm(harmonicFrame(180, 0), SR));
    expect(Object.keys(out)).toEqual(["kind"]);
  });
});
