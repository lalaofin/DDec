"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DEMO_SOURCES,
  LANGUAGES,
  NOTIFICATION_CATEGORIES,
  t,
  type ExportResponse,
  type Language,
  type MetaResponse,
} from "@ddec/shared";
import { api, useApi } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { RegionPicker } from "@/components/RegionPicker";
import { NOTIFICATION_LABELS } from "@/lib/labels";
import { ErrorState } from "@/components/States";

export default function Settings() {
  const { prefs, update, user, setUser } = usePrefs();
  const meta = useApi<MetaResponse>("/v1/meta");
  const [permission, setPermission] = useState<string>("unknown");
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (typeof Notification !== "undefined") setPermission(Notification.permission);
    else setPermission("unsupported");
  }, []);

  async function requestNotificationPermission() {
    if (typeof Notification === "undefined") return;
    setPermission(await Notification.requestPermission());
  }

  async function exportData() {
    const data = await api<ExportResponse>("/v1/me/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-data.json";
    a.click();
    URL.revokeObjectURL(url);
    setMessage("Your data was exported to a file on this device.");
  }

  async function deleteAccount() {
    await api("/v1/me", { method: "DELETE" });
    setUser(null);
    setConfirmDelete(false);
    setMessage("Your account and all your reports were deleted.");
  }

  async function signOut() {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setMessage("Signed out.");
  }

  return (
    <>
      <h1>{t(prefs.language, "nav.settings")}</h1>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}

      <section aria-labelledby="pref-h">
        <h2 id="pref-h">Region and language</h2>
        <RegionPicker value={prefs.regionId} onChange={(regionId) => update({ regionId })} />
        <label htmlFor="lang">Language</label>
        <select id="lang" value={prefs.language} onChange={(e) => update({ language: e.target.value as Language })}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {l === "en" ? "English" : "Français"}
            </option>
          ))}
        </select>
      </section>

      <section aria-labelledby="notif-h">
        <h2 id="notif-h">Notifications</h2>
        <p className="small">
          Browser permission: <strong>{permission}</strong>.{" "}
          {permission === "default" && (
            <button type="button" className="secondary" onClick={requestNotificationPermission}>
              Allow browser notifications
            </button>
          )}
          {permission === "denied" && " Notifications are blocked in your browser settings. You can change this there."}
        </p>
        <fieldset>
          <legend>Choose what you want to be notified about</legend>
          {NOTIFICATION_CATEGORIES.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={prefs.notifications[c]}
                onChange={(e) => update({ notifications: { ...prefs.notifications, [c]: e.target.checked } })}
              />
              {NOTIFICATION_LABELS[c].label}
              <span className="hint">{NOTIFICATION_LABELS[c].hint}</span>
            </label>
          ))}
        </fieldset>
        <p className="small muted">
          Notifications are kept brief and are limited to a few per hour. Push delivery requires a provider to be configured on the
          server; until then, preferences are saved but nothing is sent.
        </p>
      </section>

      <section aria-labelledby="loc-h">
        <h2 id="loc-h">Location</h2>
        <p>
          This app never requests continuous or background location. When you send a report you may choose &quot;use my approximate
          location once&quot;: your browser asks for permission, the position is converted to a broad area on this device and then
          discarded. You can always pick the area by hand instead. To revoke permission, use your browser&apos;s site settings.
        </p>
      </section>

      <section aria-labelledby="mic-h">
        <h2 id="mic-h">Microphone (optional, experimental)</h2>
        <p>
          The <Link href="/listen">listening feature</Link> is off by default. When you start it, the microphone is used only while
          that page is open, the sound is analysed on this device and immediately discarded, and nothing is uploaded.
          Status: <strong>{prefs.acousticCueEnabled ? "allowed by you" : "off"}</strong>.
        </p>
        {prefs.acousticCueEnabled && (
          <button type="button" className="secondary" onClick={() => update({ acousticCueEnabled: false })}>
            Turn off the listening feature
          </button>
        )}
      </section>

      <section aria-labelledby="src-h">
        <h2 id="src-h">Sources used</h2>
        {meta.error && <ErrorState error={meta.error} onRetry={meta.reload} />}
        {meta.data && (
          <ul>
            {!meta.data.liveSourcesConfigured && <li>No authorised live alert source is configured. Live alerts are unavailable.</li>}
            {meta.data.demoModeEnabled &&
              DEMO_SOURCES.map((s) => (
                <li key={s.id}>
                  <strong>DEMO:</strong> {s.name} – {s.provenance}
                </li>
              ))}
            <li>General safety guidance bundled with the app (pending validation by a competent organisation).</li>
          </ul>
        )}
      </section>

      <section aria-labelledby="acc-h">
        <h2 id="acc-h">Account and your data</h2>
        {user ? (
          <>
            <p>Signed in as {user.email}.</p>
            <ul>
              <li>
                <Link href="/report#mine">See and delete your reports</Link>
              </li>
            </ul>
            <p style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
              <button type="button" className="secondary" onClick={exportData}>
                Export my data
              </button>
              <button type="button" className="secondary" onClick={signOut}>
                Sign out
              </button>
              <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>
                Delete my account
              </button>
            </p>
            {confirmDelete && (
              <div role="alertdialog" aria-labelledby="del-h" className="notice notice-error">
                <p id="del-h">
                  <strong>Delete your account and all your reports permanently?</strong> This cannot be undone.
                </p>
                <button type="button" className="danger" onClick={deleteAccount}>
                  Yes, delete everything
                </button>{" "}
                <button type="button" className="secondary" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </button>
              </div>
            )}
          </>
        ) : (
          <p>
            You are not signed in. <Link href="/account">Sign in or create an account</Link> (only needed to send reports).
          </p>
        )}
      </section>

      <section aria-labelledby="privacy" id="privacy">
        <h2 id="privacy-h">Data retention and map limits</h2>
        {meta.data && <p>{meta.data.retention.summary}</p>}
        <p>
          The map only shows broad areas and counts. Unconfirmed reports appear only when at least 3 exist for the same area, and
          only after a delay of at least one hour. The map never shows people, precise places, trajectories or real-time movement,
          and may be incomplete.
        </p>
        <p>No IP addresses, device identifiers or precise locations are stored with reports.</p>
      </section>
    </>
  );
}
