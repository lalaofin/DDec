"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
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
import { api, ApiRequestError } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { useCurrentRegion } from "@/lib/regions";
import { sanitizePhoto } from "@/lib/photo";
import { CategoryBadge } from "@/components/StatusBadge";
import { Empty } from "@/components/States";

const WHEN_OPTIONS = [
  { id: "now", label: "Within the last 30 minutes", startMin: 30, endMin: 0 },
  { id: "1h", label: "Between 30 minutes and 2 hours ago", startMin: 120, endMin: 30 },
  { id: "6h", label: "Between 2 and 6 hours ago", startMin: 360, endMin: 120 },
  { id: "today", label: "Between 6 and 12 hours ago", startMin: 720, endMin: 360 },
];

export default function ReportPage() {
  const { prefs, user } = usePrefs();
  const { region } = useCurrentRegion();
  const L = prefs.language;
  const [category, setCategory] = useState<ObservationCategory | "">("");
  const [zoneId, setZoneId] = useState("");
  const [when, setWhen] = useState("now");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [ack, setAck] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<ObservationReport[]>([]);

  async function loadMine() {
    if (!user) return;
    const r = await api<MyReportsResponse>("/v1/me/reports").catch(() => null);
    if (r) setMine(r.reports);
  }
  useEffect(() => {
    void loadMine();
  }, [user]);
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    if (c && (OBSERVATION_CATEGORIES as readonly string[]).includes(c)) setCategory(c as ObservationCategory);
  }, []);

  function selectAreaFromLocationOnce() {
    if (!region || !navigator.geolocation) return;
    setStatus("Asking your browser for an approximate position…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Converted to an area on this device; coordinates are not stored or sent.
        const id = nearestZoneId({ lat: pos.coords.latitude, lon: pos.coords.longitude }, region.zones);
        if (id) {
          setZoneId(id);
          setStatus("Area selected from your approximate location. Your position was not sent.");
        } else {
          setStatus("Your position is not within a known area of this region. Please choose the area from the list.");
        }
      },
      () => setStatus("Location not available. Please choose the area from the list."),
      { enableHighAccuracy: false, maximumAge: 10 * 60_000, timeout: 15_000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!region) return;
    setErrors({});
    setStatus(null);
    const opt = WHEN_OPTIONS.find((w) => w.id === when)!;
    const now = Date.now();
    const input = {
      regionId: region.id,
      zoneId,
      category,
      windowStart: new Date(now - opt.startMin * 60_000).toISOString(),
      windowEnd: new Date(now - opt.endMin * 60_000).toISOString(),
      description: description.trim() || null,
      acknowledgedNotConfirmation: ack,
    };
    const parsed = reportInputSchema().safeParse(input);
    if (!parsed.success) {
      const f: Record<string, string> = {};
      for (const i of parsed.error.issues) f[String(i.path[0] ?? "_")] = i.message;
      if (f.zoneId) f.zoneId = "Choose an area.";
      if (f.category) f.category = "Choose what you observed.";
      if (f.acknowledgedNotConfirmation) f.acknowledgedNotConfirmation = "Please confirm you have read this.";
      setErrors(f);
      return;
    }
    setBusy(true);
    try {
      const res = await api<CreateReportResponse>("/v1/me/reports", { method: "POST", body: JSON.stringify(parsed.data) });
      if (photo) {
        try {
          const clean = await sanitizePhoto(photo);
          await api(`/v1/me/reports/${res.report.id}/photo`, { method: "PUT", body: clean, headers: { "content-type": "image/jpeg" } });
        } catch {
          setStatus("Report sent, but the photo could not be attached.");
        }
      }
      setStatus((s) => s ?? "Thank you. Your report was sent privately and is under review. It is not a confirmation.");
      setCategory("");
      setDescription("");
      setPhoto(null);
      setAck(false);
      void loadMine();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrors(err.fields ?? {});
        setStatus(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await api(`/v1/me/reports/${id}`, { method: "DELETE" }).catch(() => {});
    void loadMine();
  }

  return (
    <>
      <h1>Report an observation</h1>
      <div className="notice notice-health notice-stale" role="note">
        <strong>{t(L, "notice.reportNotConfirmation")}</strong>
        <p>If someone is in danger, call your local emergency number first.</p>
      </div>
      {region?.isDemo && (
        <p>
          <CategoryBadge category="demo" /> You are in a demo region. Reports you send here are stored as demonstration data.
        </p>
      )}
      {!user && (
        <Empty>
          <Link href="/account">Sign in or create an account</Link> to send a report. This lets you see and delete your reports and
          protects against abuse.
        </Empty>
      )}
      {!region && user && (
        <Empty>
          <Link href="/settings">Choose a region</Link> first.
        </Empty>
      )}
      {status && (
        <p role="status" className="notice">
          {status}
        </p>
      )}
      {user && region && (
        <form onSubmit={submit} noValidate>
          <fieldset aria-describedby={errors.category ? "err-category" : undefined}>
            <legend>What did you notice?</legend>
            {OBSERVATION_CATEGORIES.map((c) => (
              <label key={c}>
                <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
                {OBSERVATION_CATEGORY_LABELS[c]}
              </label>
            ))}
            {errors.category && (
              <p id="err-category" className="field-error">
                {errors.category}
              </p>
            )}
          </fieldset>

          <label htmlFor="when">Approximately when?</label>
          <select id="when" value={when} onChange={(e) => setWhen(e.target.value)}>
            {WHEN_OPTIONS.map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
              </option>
            ))}
          </select>

          <label htmlFor="zone">
            Which broad area?
            <span className="hint">Choose the area, not an exact place.</span>
          </label>
          <select
            id="zone"
            value={zoneId}
            onChange={(e) => setZoneId(e.target.value)}
            aria-invalid={!!errors.zoneId}
            aria-describedby={errors.zoneId ? "err-zone" : undefined}
          >
            <option value="">Choose an area…</option>
            {region.zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
          {errors.zoneId && (
            <p id="err-zone" className="field-error">
              {errors.zoneId}
            </p>
          )}
          <p>
            <button type="button" className="secondary" onClick={selectAreaFromLocationOnce}>
              Use my approximate location once
            </button>
          </p>

          <label htmlFor="desc">
            Short description (optional)
            <span className="hint">
              Up to {DESCRIPTION_MAX} characters. Do not include names, addresses, coordinates or links. Reviewed by moderators.
            </span>
          </label>
          <textarea
            id="desc"
            rows={3}
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-invalid={!!errors.description}
            aria-describedby={errors.description ? "err-desc" : undefined}
          />
          {errors.description && (
            <p id="err-desc" className="field-error">
              {errors.description}
            </p>
          )}

          <label htmlFor="photo">
            Photo (optional)
            <span className="hint">
              Only if you already have one. Do not go closer or stay to take a photo. Location and camera details are removed.
            </span>
          </label>
          <input id="photo" type="file" accept="image/jpeg,image/png,image/heic" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />

          <label>
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I understand that my report is not a
            confirmation and will be reviewed before anything is published.
          </label>
          {errors.acknowledgedNotConfirmation && <p className="field-error">{errors.acknowledgedNotConfirmation}</p>}

          <p>
            <button type="submit" disabled={busy}>
              Send private report
            </button>
          </p>
        </form>
      )}

      {user && (
        <section aria-labelledby="mine" id="mine">
          <h2 id="mine-h">Your reports</h2>
          {mine.length === 0 ? (
            <p className="muted">You have not sent any reports.</p>
          ) : (
            <ul>
              {mine.map((r) => (
                <li key={r.id} className="card">
                  {r.isDemo && <CategoryBadge category="demo" />} <strong>{OBSERVATION_CATEGORY_LABELS[r.category]}</strong> –{" "}
                  {REPORT_STATE_LABELS[r.state]}
                  <br />
                  <span className="small">
                    {formatDateTime(r.windowStart)} to {formatDateTime(r.windowEnd)}
                    {r.hasPhoto && " · photo attached"}
                  </span>
                  <br />
                  <button type="button" className="danger" onClick={() => remove(r.id)}>
                    Delete this report
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
