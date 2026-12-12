"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ACOUSTIC_CUE_TEXT, AcousticCueDetector, featuresFromPcm, type AcousticState } from "@ddec/shared";
import { usePrefs } from "@/lib/prefs";

/**
 * Optional, experimental, on-device acoustic cue. Audio never leaves this page:
 * each 4096-sample frame is reduced to three numbers and discarded.
 */
export default function ListenPage() {
  const { prefs, update } = usePrefs();
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<AcousticState["kind"] | "idle" | "denied" | "unsupported">("idle");
  const stopRef = useRef<() => void>(() => {});

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
    } catch {
      setState("denied");
      return;
    }
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    src.connect(analyser); // not connected to the speakers, not recorded
    const buf = new Float32Array(analyser.fftSize);
    const detector = new AcousticCueDetector();
    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      const s = detector.push(featuresFromPcm(buf, ctx.sampleRate));
      buf.fill(0);
      setState(s.kind);
      if (s.kind === "session_ended") stop();
    }, 100);
    const stop = () => {
      window.clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      setRunning(false);
    };
    stopRef.current = stop;
    setRunning(true);
    setState("listening");
  }

  // Stop whenever the page is hidden or left: no background listening.
  useEffect(() => {
    const onHide = () => document.hidden && stopRef.current();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stopRef.current();
    };
  }, []);

  return (
    <>
      <h1>Listening feature (experimental)</h1>
      <div className="notice notice-stale">
        <strong>This is not a detector and not an alert.</strong> It may notice a sustained engine-like sound near your phone. Rely
        on official alert systems first.
      </div>
      <h2>Limitations</h2>
      <ul>
        {ACOUSTIC_CUE_TEXT.limitations.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>

      <label>
        <input
          type="checkbox"
          checked={prefs.acousticCueEnabled}
          onChange={(e) => {
            if (!e.target.checked) stopRef.current();
            update({ acousticCueEnabled: e.target.checked });
          }}
        />
        I want to use the experimental listening feature on this device
      </label>

      {prefs.acousticCueEnabled && (
        <p>
          {!running ? (
            <button type="button" onClick={start}>
              Start listening (uses microphone)
            </button>
          ) : (
            <button type="button" className="danger" onClick={() => stopRef.current()}>
              Stop listening
            </button>
          )}
        </p>
      )}

      <div aria-live="polite" role="status">
        {running && state !== "cue" && (
          <p className="notice">
            <span aria-hidden="true">● </span>Microphone on. Listening on this device only. Nothing is recorded.
          </p>
        )}
        {state === "denied" && <p className="notice">Microphone permission was not granted. The feature stays off.</p>}
        {state === "unsupported" && <p className="notice">This browser does not support microphone access.</p>}
        {state === "session_ended" && <p className="notice">Listening stopped automatically after 10 minutes.</p>}
      </div>

      {(state === "cue" || state === "cooldown") && (
        <div className="notice notice-stale" role="alert">
          <h2>{ACOUSTIC_CUE_TEXT.title}</h2>
          <p>{ACOUSTIC_CUE_TEXT.body}</p>
          <p>
            <Link href="/guidance">Open shelter guidance</Link>
          </p>
          <p className="small">
            Optional: once you are safe, you may <Link href="/report?category=acoustic_cue">send a private report</Link>. Nothing is
            sent unless you do.
          </p>
        </div>
      )}
    </>
  );
}
