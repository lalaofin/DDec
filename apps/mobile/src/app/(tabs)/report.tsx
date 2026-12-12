import { useCallback, useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Link, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import {
  DESCRIPTION_MAX,
  OBSERVATION_CATEGORIES,
  OBSERVATION_CATEGORY_LABELS,
  REPORT_STATE_LABELS,
  formatDateTime,
  nearestZoneId,
  reportInputSchema,
  t,
  type CreateReportResponse,
  type MyReportsResponse,
  type ObservationCategory,
  type ObservationReport,
} from "@ddec/shared";
import { api, ApiRequestError, API_URL, tokenStore } from "@/lib/api";
import { usePrefs, useCurrentRegion } from "@/lib/prefs";
import { sanitizePhoto } from "@/lib/photo";
import { Button, CategoryBadge, Choice, H1, H2, Notice, P, Screen, s } from "@/components/ui";

const WHEN = [
  { id: "now", label: "Within the last 30 minutes", startMin: 30, endMin: 0 },
  { id: "1h", label: "Between 30 minutes and 2 hours ago", startMin: 120, endMin: 30 },
  { id: "6h", label: "Between 2 and 6 hours ago", startMin: 360, endMin: 120 },
  { id: "today", label: "Between 6 and 12 hours ago", startMin: 720, endMin: 360 },
];

export default function ReportScreen() {
  const { prefs, user } = usePrefs();
  const { region } = useCurrentRegion();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState<ObservationCategory | "">("");
  const [zoneId, setZoneId] = useState("");
  const [when, setWhen] = useState("now");
  const [description, setDescription] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<ObservationReport[]>([]);

  const loadMine = useCallback(async () => {
    if (!user) return;
    const r = await api<MyReportsResponse>("/v1/me/reports").catch(() => null);
    if (r) setMine(r.reports);
  }, [user]);
  useEffect(() => {
    void loadMine();
  }, [loadMine]);
  useEffect(() => {
    if (params.category && (OBSERVATION_CATEGORIES as readonly string[]).includes(params.category)) {
      setCategory(params.category as ObservationCategory);
    }
  }, [params.category]);

  async function areaFromLocationOnce() {
    if (!region) return;
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      setStatus("Location permission not granted. Please choose the area from the list.");
      return;
    }
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest });
      // Mapped to a broad area on the device; the coordinates are dropped here and never sent.
      const id = nearestZoneId({ lat: pos.coords.latitude, lon: pos.coords.longitude }, region.zones);
      if (id) {
        setZoneId(id);
        setStatus("Area selected from your approximate location. Your position was not sent.");
      } else setStatus("Your position is not within a known area of this region. Please choose the area from the list.");
    } catch {
      setStatus("Location not available. Please choose the area from the list.");
    }
  }

  async function pickPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], exif: false, quality: 0.8 });
    if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri);
  }

  async function submit() {
    if (!region) return;
    setErrors({});
    setStatus(null);
    const opt = WHEN.find((w) => w.id === when)!;
    const now = Date.now();
    const parsed = reportInputSchema().safeParse({
      regionId: region.id,
      zoneId,
      category,
      windowStart: new Date(now - opt.startMin * 60_000).toISOString(),
      windowEnd: new Date(now - opt.endMin * 60_000).toISOString(),
      description: description.trim() || null,
      acknowledgedNotConfirmation: ack,
    });
    if (!parsed.success) {
      const f: Record<string, string> = {};
      for (const i of parsed.error.issues) f[String(i.path[0] ?? "_")] = i.message;
      if (f.zoneId) f.zoneId = "Choose an area.";
      if (f.category) f.category = "Choose what you observed.";
      if (f.acknowledgedNotConfirmation) f.acknowledgedNotConfirmation = "Please confirm you have read this.";
      setErrors(f);
      setStatus("Please check the highlighted fields.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<CreateReportResponse>("/v1/me/reports", { method: "POST", body: JSON.stringify(parsed.data) });
      let msg = "Thank you. Your report was sent privately and is under review. It is not a confirmation.";
      if (photoUri) {
        try {
          const clean = await sanitizePhoto(photoUri);
          const blob = await (await fetch(clean)).blob();
          const token = await tokenStore.get();
          const up = await fetch(`${API_URL}/v1/me/reports/${res.report.id}/photo`, {
            method: "PUT",
            body: blob,
            headers: { "content-type": "image/jpeg", ...(token ? { authorization: `Bearer ${token}` } : {}) },
          });
          if (!up.ok) msg = "Report sent, but the photo could not be attached.";
        } catch {
          msg = "Report sent, but the photo could not be attached.";
        }
      }
      setStatus(msg);
      setCategory("");
      setDescription("");
      setPhotoUri(null);
      setAck(false);
      void loadMine();
    } catch (e) {
      if (e instanceof ApiRequestError) {
        setErrors(e.fields ?? {});
        setStatus(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Report an observation</H1>
      <Notice tone="warn">
        <Text style={[s.p, s.bold]}>{t(prefs.language, "notice.reportNotConfirmation")}</Text>
        <Text style={s.p}>If someone is in danger, call your local emergency number first.</Text>
      </Notice>
      {region?.isDemo && <CategoryBadge category="demo" />}
      {!user && (
        <Notice>
          <Link href="/account" style={[s.p, { color: "#0B4F8A", textDecorationLine: "underline" }]}>
            Sign in or create an account to send a report.
          </Link>
        </Notice>
      )}
      {!region && user && <Notice>Choose a region in Settings first.</Notice>}
      {status && (
        <View accessibilityLiveRegion="polite">
          <Notice>{status}</Notice>
        </View>
      )}
      {user && region && (
        <>
          <H2>What did you notice?</H2>
          {OBSERVATION_CATEGORIES.map((c) => (
            <Choice key={c} kind="radio" label={OBSERVATION_CATEGORY_LABELS[c]} selected={category === c} onPress={() => setCategory(c)} />
          ))}
          {errors.category && <Text style={{ color: "#A4000F", fontWeight: "700" }}>{errors.category}</Text>}

          <H2>Approximately when?</H2>
          {WHEN.map((w) => (
            <Choice key={w.id} kind="radio" label={w.label} selected={when === w.id} onPress={() => setWhen(w.id)} />
          ))}

          <H2>Which broad area?</H2>
          <P muted>Choose the area, not an exact place.</P>
          {region.zones.map((z) => (
            <Choice key={z.id} kind="radio" label={z.name} selected={zoneId === z.id} onPress={() => setZoneId(z.id)} />
          ))}
          {errors.zoneId && <Text style={{ color: "#A4000F", fontWeight: "700" }}>{errors.zoneId}</Text>}
          <Button variant="secondary" label="Use my approximate location once" onPress={areaFromLocationOnce} />

          <Text style={s.label} nativeID="descLabel">
            Short description (optional)
          </Text>
          <P muted>Up to {DESCRIPTION_MAX} characters. No names, addresses, coordinates or links.</P>
          <TextInput
            accessibilityLabelledBy="descLabel"
            accessibilityLabel="Short description"
            style={[s.input, { minHeight: 90 }]}
            multiline
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChangeText={setDescription}
          />
          {errors.description && <Text style={{ color: "#A4000F", fontWeight: "700" }}>{errors.description}</Text>}

          <H2>Photo (optional)</H2>
          <P muted>Only if you already have one. Do not go closer or stay to take a photo. Location and camera details are removed.</P>
          <Button variant="secondary" label={photoUri ? "Change photo" : "Choose an existing photo"} onPress={pickPhoto} />
          {photoUri && <Button variant="secondary" label="Remove photo" onPress={() => setPhotoUri(null)} />}

          <Choice
            kind="checkbox"
            selected={ack}
            onPress={() => setAck(!ack)}
            label="I understand that my report is not a confirmation and will be reviewed before anything is published."
          />
          {errors.acknowledgedNotConfirmation && (
            <Text style={{ color: "#A4000F", fontWeight: "700" }}>{errors.acknowledgedNotConfirmation}</Text>
          )}
          <Button label="Send private report" onPress={submit} disabled={busy} />
        </>
      )}
      {user && (
        <>
          <H2>Your reports</H2>
          {mine.length === 0 && <P muted>You have not sent any reports.</P>}
          {mine.map((r) => (
            <View key={r.id} style={s.card}>
              {r.isDemo && <CategoryBadge category="demo" />}
              <Text style={[s.p, s.bold]}>{OBSERVATION_CATEGORY_LABELS[r.category]}</Text>
              <Text style={s.p}>{REPORT_STATE_LABELS[r.state]}</Text>
              <Text style={[s.small, s.muted]}>
                {formatDateTime(r.windowStart)} to {formatDateTime(r.windowEnd)}
              </Text>
              <Button
                variant="danger"
                label="Delete this report"
                onPress={async () => {
                  await api(`/v1/me/reports/${r.id}`, { method: "DELETE" }).catch(() => {});
                  void loadMine();
                }}
              />
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
