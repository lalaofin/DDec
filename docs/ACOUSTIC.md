# Optional listening feature (experimental)

## What it does

On request, while its screen is open, the app analyses microphone input **on the device** and may show: *"A sustained engine-like sound was noticed"*, with a link to shelter guidance. It uses a simple heuristic (`packages/shared/src/acoustic.ts`): for each ~0.1 s frame it estimates whether a harmonic series with a fundamental between 80 and 600 Hz stands clearly above the noise floor; if that persists for ~5 s with a stable pitch, a cue is shown, then the feature stays quiet for ~2 minutes.

This is acoustic analysis of sound, not radar micro-Doppler.

## What it deliberately does not do

- No confirmation and no alert: the result is an unverified personal cue.
- No direction, bearing, distance, speed, approach/leave trend or location estimate.
- No upload, no multi-device fusion, no network calls at all. Detections are never sent automatically.
- No recording: no file output is enabled; each buffer is reduced to three numbers (level, pitch estimate, harmonicity) and dropped.
- No background listening: it stops when the screen closes or the app/page goes to the background, and after 10 minutes.

A user may, separately and manually, send a normal moderated report with the category "Engine-like sound noticed by the app's listening feature (unverified)". It follows the same rules as every report (zone only, delayed, k-threshold, moderation).

## Limitations and false-positive risk

- **Not validated** on real recordings. Expect frequent false cues from motorbikes, cars, generators, lawnmowers, fans, aircraft, appliances, music and wind, and missed sounds when distant, masked by noise or attenuated by buildings.
- Silence from the feature never means safety. The UI says so.
- Phone microphones and OS processing vary; on iOS the session uses measurement mode and on Android the unprocessed input preset to avoid noise suppression removing hums.
- Tests cover synthetic signals only (harmonic tones, noise, pure tones, bursts).

## Before enabling in a release

Evaluate false-positive and false-negative rates with a competent organisation, decide whether the benefit outweighs alarm fatigue, and keep it off by default.

## Platform notes

- Web: `getUserMedia` + Web Audio `AnalyserNode` (time-domain data only).
- Mobile: `react-native-audio-api` recorder callback; requires a development build. Background audio modes are disabled in `app.json`.
