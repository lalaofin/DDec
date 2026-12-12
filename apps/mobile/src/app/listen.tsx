import { useEffect, useRef, useState } from "react";
import { AppState, Text, View } from "react-native";
import { Link } from "expo-router";
import type { AudioRecorder } from "react-native-audio-api";
import { ACOUSTIC_CUE_TEXT, AcousticCueDetector, featuresFromPcm, type AcousticState } from "@ddec/shared";
import { usePrefs } from "@/lib/prefs";
import { Button, Choice, H1, H2, Notice, P, Screen, s } from "@/components/ui";

/**
 * Optional, experimental on-device acoustic cue.
 * - Requires a development build (react-native-audio-api is a native module; not available in Expo Go).
 *   It is loaded lazily so the rest of the app still runs in Expo Go.
 * - Foreground only: stops when the app leaves the foreground or the screen closes.
 * - Each PCM buffer is reduced to three numbers by the shared detector and dropped. No file output is enabled.
 */
export default function ListenScreen() {
  const { prefs, update } = usePrefs();
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<AcousticState["kind"] | "idle" | "denied" | "unavailable">("idle");
  const recorderRef = useRef<AudioRecorder | null>(null);

  function audioApi(): typeof import("react-native-audio-api") | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require("react-native-audio-api");
    } catch {
      return null;
    }
  }

  async function stop() {
    const r = recorderRef.current;
    recorderRef.current = null;
    if (r) {
      r.clearOnAudioReady?.();
      await r.stop().catch(() => {});
    }
    await audioApi()?.AudioManager.setAudioSessionActivity(false).catch(() => {});
    setRunning(false);
  }

  async function start() {
    try {
      const lib = audioApi();
      if (!lib) throw new Error("native audio module unavailable");
      const { AudioManager, AudioRecorder } = lib;
      const perm = await AudioManager.requestRecordingPermissions();
      if (perm !== "Granted") {
        setState("denied");
        return;
      }
      AudioManager.setSystemOptions({ ios: { category: "record", mode: "measurement" } });
      await AudioManager.setAudioSessionActivity(true);
      const recorder = new AudioRecorder({ androidInputPreset: "unprocessed", iosVoiceProcessing: false });
      const detector = new AcousticCueDetector();
      recorder.onAudioReady({ sampleRate: 16000, bufferLength: 1600, channelCount: 1 }, (event) => {
        const pcm = event.buffer.getChannelData(0);
        const result = detector.push(featuresFromPcm(pcm, event.buffer.sampleRate));
        setState(result.kind);
        if (result.kind === "session_ended") void stop();
      });
      const res = await recorder.start();
      if (res.status !== "success") throw new Error("start failed");
      recorderRef.current = recorder;
      setRunning(true);
      setState("listening");
    } catch {
      setState("unavailable");
      await stop();
    }
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") void stop();
    });
    return () => {
      sub.remove();
      void stop();
    };
  }, []);

  return (
    <Screen>
      <H1>Listening feature (experimental)</H1>
      <Notice tone="warn">
        <Text style={[s.p, s.bold]}>This is not a detector and not an alert.</Text>
        <Text style={s.p}>It may notice a sustained engine-like sound near your phone. Rely on official alert systems first.</Text>
      </Notice>
      <H2>Limitations</H2>
      {ACOUSTIC_CUE_TEXT.limitations.map((l) => (
        <P key={l}>• {l}</P>
      ))}
      <Choice
        kind="checkbox"
        selected={prefs.acousticCueEnabled}
        onPress={() => {
          if (prefs.acousticCueEnabled) void stop();
          update({ acousticCueEnabled: !prefs.acousticCueEnabled });
        }}
        label="I want to use the experimental listening feature on this device"
      />
      {prefs.acousticCueEnabled &&
        (running ? (
          <Button variant="danger" label="Stop listening" onPress={stop} />
        ) : (
          <Button label="Start listening (uses microphone)" onPress={start} />
        ))}
      <View accessibilityLiveRegion="polite">
        {running && state !== "cue" && state !== "cooldown" && (
          <Notice>● Microphone on. Listening on this device only. Nothing is recorded.</Notice>
        )}
        {state === "denied" && <Notice>Microphone permission was not granted. The feature stays off.</Notice>}
        {state === "unavailable" && (
          <Notice>Listening is not available in this build (it needs a development build of the app).</Notice>
        )}
        {state === "session_ended" && <Notice>Listening stopped automatically after 10 minutes.</Notice>}
      </View>
      {(state === "cue" || state === "cooldown") && (
        <Notice tone="warn">
          <Text style={[s.h2, { marginTop: 0 }]} accessibilityRole="header">
            {ACOUSTIC_CUE_TEXT.title}
          </Text>
          <Text style={s.p}>{ACOUSTIC_CUE_TEXT.body}</Text>
          <Link href="/guidance" style={[s.p, { color: "#0B4F8A", textDecorationLine: "underline" }]}>
            Open shelter guidance
          </Link>
          <Link href="/report?category=acoustic_cue" style={[s.p, { color: "#0B4F8A", textDecorationLine: "underline" }]}>
            Optional, once you are safe: send a private report
          </Link>
        </Notice>
      )}
    </Screen>
  );
}
