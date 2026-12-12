"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { LANGUAGES, NOTIFICATION_CATEGORIES, t, type Language } from "@ddec/shared";
import { usePrefs } from "@/lib/prefs";
import { RegionPicker } from "@/components/RegionPicker";
import { NOTIFICATION_LABELS } from "@/lib/labels";

export default function Onboarding() {
  const { prefs, update } = usePrefs();
  const router = useRouter();
  const [regionId, setRegionId] = useState<string | null>(prefs.regionId);
  const [language, setLanguage] = useState<Language>(prefs.language);
  const [notifications, setNotifications] = useState(prefs.notifications);
  const L = language;

  function finish(demo: boolean) {
    update({ onboarded: true, regionId: demo ? "demo-northvale" : regionId, language, notifications });
    router.push("/");
  }

  return (
    <>
      <h1>{t(L, "onboarding.title")}</h1>
      <p>{t(L, "onboarding.intro")}</p>
      <p className="notice">
        <strong>{t(L, "notice.noGuarantee")}</strong>
      </p>

      <section aria-labelledby="sources-h">
        <h2 id="sources-h">Where alerts come from</h2>
        <p>{t(L, "onboarding.sources")}</p>
      </section>

      <section aria-labelledby="data-h">
        <h2 id="data-h">What we ask for and why</h2>
        <p>{t(L, "onboarding.data")}</p>
        <ul>
          <li>No continuous or background location access, ever.</li>
          <li>We never show your position, or anyone else's, on a map.</li>
          <li>
            Reports are private, reviewed by moderators and only published as approximate, delayed counts. See{" "}
            <Link href="/settings#privacy">data and retention rules</Link>.
          </li>
        </ul>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          finish(false);
        }}
      >
        <h2>Your preferences</h2>
        <RegionPicker value={regionId} onChange={setRegionId} />
        <label htmlFor="lang">Language</label>
        <select id="lang" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {l === "en" ? "English" : "Français"}
            </option>
          ))}
        </select>
        <fieldset>
          <legend>Notifications (you can change these later)</legend>
          {NOTIFICATION_CATEGORIES.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={notifications[c]}
                onChange={(e) => setNotifications({ ...notifications, [c]: e.target.checked })}
              />
              {NOTIFICATION_LABELS[c].label}
              <span className="hint">{NOTIFICATION_LABELS[c].hint}</span>
            </label>
          ))}
        </fieldset>
        <p className="small muted">Accounts are optional. You only need one to send reports.</p>
        <p style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          <button type="submit">{t(L, "action.continue")}</button>
          <button type="button" className="secondary" onClick={() => finish(true)}>
            {t(L, "action.tryDemo")}
          </button>
        </p>
      </form>
    </>
  );
}
